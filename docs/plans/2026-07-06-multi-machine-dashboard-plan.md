# Multi-Machine Hermes Dashboard Plan

> **For Hermes:** Use subagent-driven-development skill to implement this plan task-by-task.

**Goal:** Let a user with two Tailscale-reachable Hermes installs (desktop + laptop) manage/chat with both from one UI without flattening their independent `HERMES_HOME` state.

**Architecture:** Hermes already has strong **single-machine multi-profile** support in the web dashboard and **single-remote-backend** support in the desktop app. It does **not** currently have a web-dashboard concept of multiple remote machines in one shell. Add that as an explicit “instance” layer above the existing profile layer: an instance is a reachable `hermes serve` / `hermes dashboard` backend; each instance then exposes its own profiles via the existing profile switcher.

**Tech Stack:** FastAPI dashboard backend (`hermes_cli/web_server.py`), React web dashboard (`web/src`), shared WS URL helpers (`apps/shared`), existing dashboard auth providers (basic/OAuth/OIDC), Tailscale private networking.

---

## Research Notes

### Existing support that already helps

- `hermes serve` starts the same backend server as `hermes dashboard`, but headless. It is the JSON-RPC/WebSocket backend the desktop app and remote clients connect to. See `website/docs/reference/cli-commands.md:1430`.
- `hermes dashboard` starts the browser UI and backend on port `9119` by default. Non-loopback binds engage the dashboard auth gate. See `website/docs/reference/cli-commands.md:1438`.
- The web dashboard is already a **machine-level** management surface for all profiles on that one machine. It has a URL-synced profile switcher (`?profile=<name>`) and the Chat tab spawns with the selected profile’s `HERMES_HOME`. See `website/docs/user-guide/features/web-dashboard.md:44` and `web/src/contexts/ProfileProvider.tsx:12`.
- The web client routes profile-scoped endpoint families by appending `?profile=<name>` in `web/src/lib/api.ts:46`. Backend support lives in `_profile_scope()` / `_config_profile_scope()` in `hermes_cli/web_server.py:11540`.
- Desktop already supports a remote backend URL over Tailscale: configure a remote `hermes serve` / dashboard URL, authenticate, save, and reconnect. Docs explicitly call out Tailscale as the trusted-network path. See `website/docs/user-guide/desktop.md:151` and `website/docs/user-guide/desktop.md:195`.
- In Docker, one dashboard backend covers every co-located profile through the switcher, while OpenAI-compatible API clients need a separate API-server port per profile. See `website/docs/user-guide/docker.md:230`.
- Open WebUI can talk to multiple Hermes profiles/instances through the OpenAI-compatible API server by adding each as a separate connection, but that is chat-API-only and not the full dashboard/TUI/admin surface. See `website/docs/user-guide/features/api-server.md:458`.

### Current gap

- The **web dashboard** assumes one same-origin backend. `web/src/lib/api.ts` has one `BASE` derived from `window.__HERMES_BASE_PATH__`, and WebSocket helpers build URLs for that same backend.
- The profile switcher solves “multiple Hermes profiles on this machine,” not “multiple machines.” A desktop and laptop each have their own profile roots and server processes; today you open each dashboard URL separately or use Desktop’s per-profile remote backend setting.
- There is no visible `dashboard.instances` registry, instance switcher, or cross-machine proxy layer in the web UI/backend.

### Practical setup available today

For desktop and laptop over Tailscale, run on each machine:

```bash
# Put credentials in each machine's HERMES_HOME/.env
HERMES_DASHBOARD_BASIC_AUTH_USERNAME=admin
HERMES_DASHBOARD_BASIC_AUTH_PASSWORD=<strong password>
HERMES_DASHBOARD_BASIC_AUTH_SECRET=<32+ random bytes>

# Bind only to the Tailscale IP if possible, or 0.0.0.0 behind tailnet firewall.
hermes serve --host <tailscale-ip> --port 9119
# or: hermes dashboard --host <tailscale-ip> --port 9119 --no-open
```

Then use:

- Browser bookmarks: `http://desktop-tailnet:9119` and `http://laptop-tailnet:9119`.
- Hermes Desktop: configure a remote backend per Desktop profile; switching Desktop profiles switches remote host (`website/docs/user-guide/desktop.md:209`).
- Open WebUI only if you just want chat completions; configure each machine/profile API server as a separate OpenAI-compatible connection.

---

## Recommended product direction

Build a **Dashboard Instance Switcher** rather than overloading profiles.

Model:

```yaml
dashboard:
  instances:
    - id: desktop
      label: Desktop
      url: http://100.x.y.z:9119
      kind: dashboard
    - id: laptop
      label: Laptop
      url: http://100.a.b.c:9119
      kind: dashboard
```

UI hierarchy:

```text
Instance: Desktop | Laptop    Profile: default | work | ...
```

Rules:

- Instance selection changes the backend origin.
- Profile selection remains per selected instance and continues using existing `?profile=` semantics.
- Never merge session DBs, memories, skills, or config across machines.
- For `/chat`, open the selected instance’s `/api/pty` / `/api/ws` endpoint, not the hub’s local one.
- Treat auth as per instance. Do not copy API keys or `.env` values between machines.

---

## Implementation Plan

### Task 1: Add instance registry config shape

**Objective:** Introduce a config-backed list of known remote dashboards.

**Files:**
- Modify: `hermes_cli/config.py` (`DEFAULT_CONFIG["dashboard"]`)
- Modify: `website/docs/user-guide/configuration.md`
- Test: config merge/migration tests if an existing dashboard config test exists

**Steps:**
1. Add `dashboard.instances: []` with objects `{id, label, url, enabled}`.
2. Validate IDs as stable slugs in backend endpoints.
3. Document that URLs should be Tailscale/VPN/private or OAuth-protected public URLs.

### Task 2: Expose local instance registry via REST

**Objective:** Let the SPA list configured instances without reading raw config.

**Files:**
- Modify: `hermes_cli/web_server.py`
- Add/modify tests under `tests/hermes_cli/`

**Endpoints:**
- `GET /api/dashboard/instances` → local instance plus configured remotes, redacting credentials.
- Optional later: `PUT /api/dashboard/instances` for UI editing; start read-only to minimize risk.

**Verification:**
- `curl /api/dashboard/instances` returns `local` and configured remotes.
- Public unauthenticated access follows existing dashboard auth rules.

### Task 3: Add an InstanceProvider in the web SPA

**Objective:** Track selected instance separately from selected profile.

**Files:**
- Create: `web/src/contexts/InstanceProvider.tsx`
- Modify: `web/src/App.tsx`
- Modify: sidebar/header component where `ProfileSwitcher` currently renders

**Steps:**
1. Read instances from `/api/dashboard/instances`.
2. Sync selected instance into URL as `?instance=<id>` without breaking existing `?profile=`.
3. Render an instance switcher when more than one instance exists.
4. Keep default behavior unchanged when only local exists.

### Task 4: Route REST and WS calls by selected instance

**Objective:** Make management pages and `/chat` talk to the chosen backend.

**Files:**
- Modify: `web/src/lib/api.ts`
- Modify: `web/src/pages/ChatPage.tsx`
- Modify: `apps/shared` only if existing WS URL helpers need an origin override

**Preferred first implementation:** direct-origin mode for trusted Tailscale URLs.

- Extend `fetchJSON` to accept a selected instance base URL.
- For local instance, preserve current same-origin `BASE` behavior.
- For remote instance, fetch `${remoteUrl}${path}` with `credentials: "include"`.
- WS URLs use the remote instance origin.

**Risk to test early:** browser cross-origin cookie/CORS behavior. If remote dashboard does not allow credentialed CORS, switch to Task 4B.

### Task 4B: Server-side proxy fallback if CORS/cookies block direct-origin mode

**Objective:** Avoid browser CORS/third-party-cookie issues by proxying through the local dashboard.

**Files:**
- Modify: `hermes_cli/web_server.py`
- Add tests for allowlisted proxy paths

**Design:**
- `/api/instances/{id}/proxy/{path:path}` proxies only allowlisted dashboard API paths.
- `/api/instances/{id}/ws-ticket` or `/api/instances/{id}/pty` handles WS proxying if needed.
- Store no remote passwords by default. Prefer OAuth/session handoff or require the user to log into the remote origin separately.
- Do not proxy file downloads/uploads until the core management and chat paths are proven.

### Task 5: Auth UX per instance

**Objective:** Make failed remote auth obvious and recoverable.

**Files:**
- Modify: `web/src/lib/api.ts`
- Add: small `RemoteInstanceAuthBanner` component

**Steps:**
1. If remote `/api/status` returns auth-required/login metadata, show “Sign in to Laptop” with a link to that instance’s `/login`.
2. After login, return to the dashboard route with `?instance=laptop` preserved.
3. Surface `4401` / `4403` WS close codes with the same copy Desktop uses where possible.

### Task 6: Tests and documentation

**Objective:** Lock behavior and document the supported setup.

**Files:**
- Add tests for instance URL selection, profile+instance URL preservation, and REST routing.
- Update `website/docs/user-guide/features/web-dashboard.md` with “Managing multiple machines.”
- Update `website/docs/user-guide/desktop.md` to cross-link “web dashboard instance switcher” once implemented.

**Verification commands:**

```bash
cd web && npm run typecheck && npm run build
# plus focused pytest tests added under tests/hermes_cli/
```

---

## Security constraints

- Do not make `--insecure` meaningful again. Current CLI docs say it is deprecated/no-op for public binds; keep non-loopback dashboards auth-gated.
- Tailscale/private LAN with username/password is acceptable; public internet should use OAuth/OIDC.
- Never store remote dashboard passwords in plaintext config. If credential persistence is needed, use the existing auth/session mechanism or OS credential storage, not `config.yaml`.
- Keep instance selection explicit in the UI. Display both selected instance and selected profile before write operations.

---

## Open questions

1. Should the web dashboard support direct cross-origin calls, or should all remotes go through a local proxy to avoid CORS/cookie problems?
2. Should instance definitions live only in local config, or should the Desktop remote-backend profile settings be reused/shared?
3. Is `/chat` required inside the multi-instance web dashboard, or is management-only enough for v1?
4. Should the instance switcher be local-browser state first (quick user value) before adding config persistence?
