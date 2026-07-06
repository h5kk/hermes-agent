/**
 * ChatPage — embeds `hermes --tui` inside the dashboard.
 *
 *   <div host> (dashboard chrome)                                         .
 *     └─ <div wrapper> (rounded, dark bg, padded — the "terminal window"  .
 *         look that gives the page a distinct visual identity)            .
 *         └─ @xterm/xterm Terminal (WebGL renderer, Unicode 11 widths)    .
 *              │ onData      keystrokes → WebSocket → PTY master          .
 *              │ onResize    terminal resize → `\x1b[RESIZE:cols;rows]`   .
 *              │ write(data) PTY output bytes → VT100 parser              .
 *              ▼                                                          .
 *     WebSocket /api/pty?token=<session>                                  .
 *          ▼                                                              .
 *     FastAPI pty_ws  (hermes_cli/web_server.py)                          .
 *          ▼                                                              .
 *     POSIX PTY → `node ui-tui/dist/entry.js` → tui_gateway + AIAgent     .
 */

import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { Terminal } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";
import { Button } from "@nous-research/ui/ui/components/button";
import { Input } from "@nous-research/ui/ui/components/input";

import { cn } from "@/lib/utils";
import {
  Brain,
  ChevronDown,
  Bot,
  Copy,
  FolderOpen,
  ImagePlus,
  Loader2,
  MessageSquare,
  PanelRight,
  RotateCcw,
  SendHorizontal,
  SquareTerminal,
  User,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { useSearchParams } from "react-router-dom";

import { ChatSidebar } from "@/components/ChatSidebar";
import { ChatSessionList } from "@/components/ChatSessionList";
import { ChatThread } from "@/components/ChatThread";
import { Markdown } from "@/components/Markdown";
import { ModelPickerDialog } from "@/components/ModelPickerDialog";
import { ModelReloadConfirm } from "@/components/ModelReloadConfirm";
import { ReasoningPicker } from "@/components/ReasoningPicker";
import { SlashPopover, type SlashPopoverHandle } from "@/components/SlashPopover";
import { usePageHeader } from "@/contexts/usePageHeader";
import { useI18n } from "@/i18n";
import { api, type ProjectInfo, type SessionMessage } from "@/lib/api";
import {
  composePromptForSubmit,
  isImageAttachmentFile,
  mergeSessionMessagesPreservingLocal,
} from "@/lib/chat-composer";
import { normalizeSessionTitle } from "@/lib/chat-title";
import { GatewayClient, type ConnectionState, type GatewayEvent } from "@/lib/gatewayClient";
import { executeSlash } from "@/lib/slashExec";
import { PluginSlot } from "@/plugins";
import { useTheme } from "@/themes";
import { getGlassSidebarStyle } from "@/components/GlassScrim";
import { useProfileScope } from "@/contexts/useProfileScope";

// Channel id ties this chat tab's PTY child (publisher) to its sidebar
// (subscriber).  Generated once per mount so a tab refresh starts a fresh
// channel — the previous PTY child terminates with the old WS, and its
// channel auto-evicts when no subscribers remain.
function generateChannelId(scope?: string): string {
  const prefix = scope ? "chat" : "chat-fresh";
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2)}-${Date.now().toString(
    36,
  )}`;
}

// Colors for the terminal body.  Matches the dashboard's dark teal canvas
// with cream foreground — we intentionally don't pick monokai or a loud
// theme, because the TUI's skin engine already paints the content; the
// terminal chrome just needs to sit quietly inside the dashboard.
// `background` is omitted here — it's supplied dynamically from the active
// theme's `terminalBackground` field so users can control it via YAML themes.
const TERMINAL_THEME_STATIC = {
  foreground: "#f0e6d2",
  cursor: "#f0e6d2",
  cursorAccent: "#0d2626",
  selectionBackground: "#f0e6d244",
};

const TERMINAL_FONT_FAMILY_FALLBACK =
  "ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, Consolas, monospace";
const CHAT_SIDEBAR_WIDTH_STORAGE_KEY = "hermes-chat-sidebar-width";
const LEGACY_CHAT_SIDEBAR_WIDTH_STORAGE_KEY =
  "hermes-chat-session-panel-width";
const CHAT_WORKSPACE_PATH_STORAGE_KEY = "hermes-chat-workspace-path";
const CHAT_SIDEBAR_DEFAULT_WIDTH = 302;
const CHAT_SIDEBAR_MIN_WIDTH = 216;
const CHAT_SIDEBAR_MAX_WIDTH = 486;
const CHAT_COMPOSER_MAX_LINES = 10;

function clampChatSidebarWidth(width: number): number {
  return Math.min(
    CHAT_SIDEBAR_MAX_WIDTH,
    Math.max(CHAT_SIDEBAR_MIN_WIDTH, width),
  );
}

function parseStoredChatSidebarWidth(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? clampChatSidebarWidth(parsed) : null;
}

function readThemeFontVar(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  return (
    window
      .getComputedStyle(document.documentElement)
      .getPropertyValue(name)
      .trim() || fallback
  );
}

/**
 * CSS width for xterm font tiers.
 *
 * Prefer the terminal host's `clientWidth` — Chrome DevTools device mode often
 * keeps `window.innerWidth` at the full desktop value while the *drawn* layout
 * is phone-sized, which made us pick desktop font sizes (~14px) and look huge.
 */
function terminalTierWidthPx(host: HTMLElement | null): number {
  if (typeof window === "undefined") return 1280;
  const fromHost = host?.clientWidth ?? 0;
  if (fromHost > 2) return Math.round(fromHost);
  const doc = document.documentElement?.clientWidth ?? 0;
  const vv = window.visualViewport;
  const inner = window.innerWidth;
  const vvw = vv?.width ?? inner;
  const layout = Math.min(inner, vvw, doc > 0 ? doc : inner);
  return Math.max(1, Math.round(layout));
}

function terminalFontSizeForWidth(layoutWidthPx: number): number {
  if (layoutWidthPx < 300) return 7;
  if (layoutWidthPx < 360) return 8;
  if (layoutWidthPx < 420) return 9;
  if (layoutWidthPx < 520) return 10;
  if (layoutWidthPx < 720) return 11;
  if (layoutWidthPx < 1024) return 12;
  return 14;
}

function terminalLineHeightForWidth(layoutWidthPx: number): number {
  return layoutWidthPx < 1024 ? 1.02 : 1.15;
}

interface ChatGatewayPayload {
  message?: string;
  session_id?: string;
  status?: string;
  text?: string;
  title?: string;
  warning?: string;
}

interface ChatSessionCreateResponse {
  messages?: SessionMessage[];
  session_id: string;
  stored_session_id?: string | null;
}

interface ChatSessionResumeResponse {
  messages?: SessionMessage[];
  resumed?: string;
  running?: boolean;
  session_id: string;
  session_key?: string;
  status?: string;
}

interface ChatUiMessage {
  id: string;
  role: "assistant" | "system" | "user";
  content: string;
  attachments?: ChatImageAttachment[];
  pending?: boolean;
  error?: string;
}

interface ChatImageAttachment {
  dataUrl: string;
  id: string;
  name: string;
  size: number;
  type: string;
}

function chatMessageId(prefix: ChatUiMessage["role"]): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function attachmentId(file: Pick<File, "name" | "size" | "type">): string {
  return `img-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${file.name}-${file.size}-${file.type}`;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function filesToImageAttachments(files: Iterable<File>): Promise<ChatImageAttachment[]> {
  const imageFiles = Array.from(files).filter(isImageAttachmentFile);
  const attachments = await Promise.all(
    imageFiles.map(async (file) => ({
      dataUrl: await readFileAsDataUrl(file),
      id: attachmentId(file),
      name: file.name || "pasted-image.png",
      size: file.size,
      type: file.type || "image/*",
    })),
  );
  return attachments;
}

function clipboardImageFiles(event: ReactClipboardEvent<HTMLTextAreaElement>): File[] {
  const items = Array.from(event.clipboardData?.items ?? []);
  return items
    .filter((item) => item.kind === "file")
    .map((item) => item.getAsFile())
    .filter((file): file is File => !!file && isImageAttachmentFile(file));
}

function dropImageFiles(event: ReactDragEvent<HTMLElement>): File[] {
  return Array.from(event.dataTransfer?.files ?? []).filter(isImageAttachmentFile);
}

function toChatUiMessages(messages: SessionMessage[] | undefined): ChatUiMessage[] {
  return (messages ?? [])
    .filter(
      (message) =>
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.trim().length > 0,
    )
    .map((message, index) => ({
      id: `${message.role}-${index}`,
      role: message.role === "user" ? "user" : "assistant",
      content: message.content ?? "",
    }));
}

function projectPrimaryPath(project: ProjectInfo): string {
  const direct = project.primary_path?.trim();
  if (direct) return direct;
  const primary = project.folders?.find((folder) => folder.is_primary && folder.path?.trim());
  if (primary?.path) return primary.path.trim();
  return project.folders?.find((folder) => folder.path?.trim())?.path.trim() ?? "";
}

function compactPathLabel(path: string): string {
  const value = path.trim();
  if (!value) return "default";
  const parts = value.split(/[\\/]+/).filter(Boolean);
  if (parts.length === 0) return value;
  const leaf = parts.at(-1) ?? value;
  return leaf.length > 24 ? `${leaf.slice(0, 21)}…` : leaf;
}

function isReconnectableGatewayError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /websocket closed|gateway not connected|connection failed/i.test(message);
}

function isAmbiguousSubmitDisconnect(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /websocket closed/i.test(message);
}

export default function ChatPage({ isActive = true }: { isActive?: boolean }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const chatComposerRef = useRef<HTMLTextAreaElement | null>(null);
  const structuredChatBottomRef = useRef<HTMLDivElement | null>(null);
  const slashPopoverRef = useRef<SlashPopoverHandle | null>(null);
  const chatRuntimeSessionIdRef = useRef<string | null>(null);
  const chatStoredSessionIdRef = useRef<string | null>(null);
  const chatAssistantMessageIdRef = useRef<string | null>(null);
  const chatSubmittingRef = useRef(false);
  // Exposed to the main metrics-sync effect so it can refit the terminal
  // the moment `isActive` flips back to true (display:none → display:flex
  // collapses the host's box, so ResizeObserver never fires on return).
  const syncMetricsRef = useRef<(() => void) | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  // Lazy-init: the missing-token check happens at construction so the effect
  // body doesn't have to setState (React 19's set-state-in-effect rule).
  // In gated (OAuth) mode the server intentionally omits the session token —
  // the dashboard API layer authenticates the WS via a single-use ticket,
  // so a missing token there is expected, not an error.
  const [banner, setBanner] = useState<string | null>(() =>
    typeof window !== "undefined" &&
    !window.__HERMES_SESSION_TOKEN__ &&
    !window.__HERMES_AUTH_REQUIRED__
      ? "Session token unavailable. Open this page through `hermes dashboard`, not directly."
      : null,
  );
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");
  const copyResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const forceFreshPtyRef = useRef(false);
  // NS-504: when the agent process exits cleanly (the user typed `/exit`, or
  // started a new session that ended the current PTY child), the PTY socket
  // closes with a normal code. Before this fix the terminal just printed
  // "[session ended]" and went dead — the only recovery was a full page
  // refresh. `sessionEnded` flips on that clean close and renders an explicit
  // "Start new session" affordance; clicking it bumps `reconnectNonce`, which
  // is a dependency of the connect effect, so a fresh PTY spawns in place.
  const [sessionEnded, setSessionEnded] = useState(false);
  const [reconnectNonce, setReconnectNonce] = useState(0);
  // Default to the embedded TUI because it owns the real chat composer.
  const [viewMode, setViewMode] = useState<"chat" | "terminal">("terminal");
  const [chatInput, setChatInput] = useState("");
  const [chatImageAttachments, setChatImageAttachments] = useState<ChatImageAttachment[]>([]);
  const [chatDropActive, setChatDropActive] = useState(false);
  const [chatRuntimeSessionId, setChatRuntimeSessionId] = useState<string | null>(null);
  const [chatStoredSessionId, setChatStoredSessionId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatUiMessage[]>([]);
  const [chatGatewayState, setChatGatewayState] = useState<ConnectionState>("idle");
  const [chatSubmitting, setChatSubmitting] = useState(false);
  const [chatComposerError, setChatComposerError] = useState<string | null>(null);
  const chatGw = useMemo(() => new GatewayClient(), []);
  const [sessionPanelWidth, setSessionPanelWidth] = useState<number>(() => {
    try {
      return (
        parseStoredChatSidebarWidth(
          localStorage.getItem(CHAT_SIDEBAR_WIDTH_STORAGE_KEY),
        ) ??
        parseStoredChatSidebarWidth(
          localStorage.getItem(LEGACY_CHAT_SIDEBAR_WIDTH_STORAGE_KEY),
        ) ??
        CHAT_SIDEBAR_DEFAULT_WIDTH
      );
    } catch { return CHAT_SIDEBAR_DEFAULT_WIDTH; }
  });
  const handleSessionDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sessionPanelWidth;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    function onMove(ev: MouseEvent) {
      const next = clampChatSidebarWidth(startW + ev.clientX - startX);
      setSessionPanelWidth(next);
    }
    function onUp(ev: MouseEvent) {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      const next = clampChatSidebarWidth(startW + ev.clientX - startX);
      try {
        localStorage.setItem(CHAT_SIDEBAR_WIDTH_STORAGE_KEY, String(next));
      } catch { /* */ }
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }, [sessionPanelWidth]);
  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const resizeStructuredComposer = useCallback(() => {
    const el = chatComposerRef.current;
    if (!el) return;
    const computed = window.getComputedStyle(el);
    const lineHeight = Number.parseFloat(computed.lineHeight) || 20;
    const paddingTop = Number.parseFloat(computed.paddingTop) || 0;
    const paddingBottom = Number.parseFloat(computed.paddingBottom) || 0;
    const maxHeight = lineHeight * CHAT_COMPOSER_MAX_LINES + paddingTop + paddingBottom;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    resizeStructuredComposer();
  }, [chatInput, resizeStructuredComposer]);

  useEffect(() => {
    if (!isActive || viewMode !== "chat") return;
    const id = requestAnimationFrame(() => {
      structuredChatBottomRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    });
    return () => cancelAnimationFrame(id);
  }, [chatMessages, isActive, viewMode]);

  const reconnect = useCallback(() => {
    forceFreshPtyRef.current = true;
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    setSessionEnded(false);
    setBanner(null);
    setReconnectNonce((n) => n + 1);
  }, [clearReconnectTimer]);
  const resetStructuredChat = useCallback((storedSessionId: string | null = null) => {
    chatRuntimeSessionIdRef.current = null;
    chatStoredSessionIdRef.current = storedSessionId;
    chatAssistantMessageIdRef.current = null;
    chatSubmittingRef.current = false;
    setChatRuntimeSessionId(null);
    setChatStoredSessionId(storedSessionId);
    setChatMessages([]);
    setChatInput("");
    setChatImageAttachments([]);
    setChatDropActive(false);
    setChatSubmitting(false);
    setChatComposerError(null);
  }, []);
  const startFreshDashboardChat = useCallback(() => {
    const next = new URLSearchParams(searchParams);

    next.delete("resume");
    resetStructuredChat(null);
    forceFreshPtyRef.current = true;
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    setSearchParams(next, { replace: true });
    setSessionEnded(false);
    setBanner(null);
    setReconnectNonce((n) => n + 1);
  }, [clearReconnectTimer, resetStructuredChat, searchParams, setSearchParams]);
  // Raw state for the mobile side-sheet + a derived value that force-
  // closes whenever the chat tab isn't active.  The *derived* value is
  // what side-effects (body-scroll lock, keydown listener, portal render)
  // key on — that way switching to another tab triggers the effect's
  // cleanup, releasing the scroll-lock on /sessions etc.  Returning to
  // /chat re-runs the effect (derived flips back to true) and re-locks.
  // Keying on the raw state would leak the body.overflow="hidden" across
  // tabs because the dep wouldn't change on tab switch.
  const [mobilePanelOpenRaw, setMobilePanelOpenRaw] = useState(false);
  const mobilePanelOpen = isActive && mobilePanelOpenRaw;
  const { setEnd, setTitle } = usePageHeader();
  const [sessionTitleState, setSessionTitleState] = useState<{
    scope: string;
    title: string | null;
  }>({ scope: "", title: null });
  const { t } = useI18n();
  const closeMobilePanel = useCallback(() => setMobilePanelOpenRaw(false), []);
  const modelToolsLabel = useMemo(
    () => `${t.app.modelToolsSheetTitle} ${t.app.modelToolsSheetSubtitle}`,
    [t.app.modelToolsSheetSubtitle, t.app.modelToolsSheetTitle],
  );
  const [portalRoot] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" ? document.body : null,
  );
  const [narrow, setNarrow] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 1023px)").matches
      : false,
  );

  const { theme, themeName } = useTheme();
  const terminalBg = theme.terminalBackground ?? "#000000";
  const terminalTheme = useMemo(
    () => ({ ...TERMINAL_THEME_STATIC, background: terminalBg }),
    [terminalBg],
  );

  // The dashboard keeps ChatPage mounted persistently so the PTY survives tab
  // switches. That is great for ordinary /chat navigation, but it means query
  // param changes do NOT remount the component. Resume-in-chat from the
  // Sessions page relies on `/chat?resume=<id>` changing at runtime, so we must
  // treat the current resume target as part of the PTY identity and rebuild the
  // terminal session when it changes.
  const resumeParam = searchParams.get("resume");
  // Profile-scoped chat: spawn the PTY under the globally selected
  // management profile. Changing it remounts the terminal (key below /
  // effect dep) so the user explicitly starts a fresh scoped session.
  const { profile: scopedProfile } = useProfileScope();
  const [workspacePath, setWorkspacePath] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(CHAT_WORKSPACE_PATH_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [workspaceDraft, setWorkspaceDraft] = useState(workspacePath);
  const [defaultWorkspacePath, setDefaultWorkspacePath] = useState("");
  const [workspaceNotice, setWorkspaceNotice] = useState<string | null>(null);
  const [workspaceToolbarOpen, setWorkspaceToolbarOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [modelOpen, setModelOpen] = useState(false);
  const [effectiveModel, setEffectiveModel] = useState("");
  const [supportsReasoning, setSupportsReasoning] = useState(false);
  const [modelRefreshKey, setModelRefreshKey] = useState(0);
  const [modelNotice, setModelNotice] = useState<string | null>(null);
  const [pendingReloadModel, setPendingReloadModel] = useState<string | null>(null);
  const selectedWorkspacePath = workspacePath.trim();
  const modelName = effectiveModel || "—";
  const modelLabel = modelName.split("/").slice(-1)[0] ?? "—";
  const channel = useMemo(
    () => generateChannelId(`${resumeParam ?? ""}\0${scopedProfile}\0${selectedWorkspacePath}`),
    [resumeParam, scopedProfile, selectedWorkspacePath],
  );
  const titleScope = `${channel}\0${reconnectNonce}`;
  const sessionTitle =
    sessionTitleState.scope === titleScope ? sessionTitleState.title : null;
  const handleSessionTitleChange = useCallback(
    (title: string | null) => setSessionTitleState({ scope: titleScope, title }),
    [titleScope],
  );

  useEffect(() => {
    let cancelled = false;
    api
      .getDefaultCwd()
      .then((result) => {
        if (cancelled) return;
        const cwd = String(result.cwd || "").trim();
        setDefaultWorkspacePath(cwd);
        if (!workspaceDraft.trim()) {
          setWorkspaceDraft(cwd);
        }
      })
      .catch(() => {
        // Best-effort: the workspace input still accepts an explicit path.
      });
    return () => {
      cancelled = true;
    };
    // Only seed the input from the server default on mount/profile boot. Once the
    // user edits it, don't keep replacing their draft while they type.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshEffectiveModel = useCallback(() => {
    void api
      .getModelInfo()
      .then((r) => {
        if (r?.model) setEffectiveModel(String(r.model));
        setSupportsReasoning(!!r?.capabilities?.supports_reasoning);
        setModelRefreshKey((k) => k + 1);
      })
      .catch(() => {
        // Best-effort: keep the last known model label.
      });
  }, []);

  useEffect(() => {
    refreshEffectiveModel();
  }, [refreshEffectiveModel, scopedProfile]);

  useEffect(() => {
    let cancelled = false;
    api
      .getProjects(scopedProfile)
      .then((result) => {
        if (cancelled) return;
        setProjects(result.projects ?? []);
        setActiveProjectId(result.active_id ?? null);
      })
      .catch(() => {
        if (!cancelled) setProjects([]);
      });
    return () => {
      cancelled = true;
    };
  }, [scopedProfile]);

  const applyWorkspacePath = useCallback(() => {
    const nextWorkspacePath = workspaceDraft.trim();
    try {
      if (nextWorkspacePath) {
        localStorage.setItem(CHAT_WORKSPACE_PATH_STORAGE_KEY, nextWorkspacePath);
      } else {
        localStorage.removeItem(CHAT_WORKSPACE_PATH_STORAGE_KEY);
      }
    } catch {
      // Ignore storage failures; the in-memory selection still applies.
    }

    setWorkspacePath(nextWorkspacePath);
    resetStructuredChat(null);
    forceFreshPtyRef.current = true;
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("resume");
      return next;
    }, { replace: true });
    setSessionEnded(false);
    setBanner(null);
    setWorkspaceNotice(
      nextWorkspacePath
        ? `Starting a new chat in ${nextWorkspacePath}`
        : "Starting a new chat in the default workspace",
    );
    setReconnectNonce((n) => n + 1);
  }, [clearReconnectTimer, resetStructuredChat, setSearchParams, workspaceDraft]);

  const clearWorkspaceOverride = useCallback(() => {
    setWorkspaceDraft(defaultWorkspacePath);
    try {
      localStorage.removeItem(CHAT_WORKSPACE_PATH_STORAGE_KEY);
    } catch {
      // Ignore storage failures; the in-memory selection still clears.
    }
    setWorkspacePath("");
    setActiveProjectId(null);
    void api.setActiveProject(null, scopedProfile).catch(() => undefined);
    setWorkspaceNotice("Workspace override cleared; starting a new default chat");
    resetStructuredChat(null);
    forceFreshPtyRef.current = true;
    reconnectAttemptRef.current = 0;
    clearReconnectTimer();
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("resume");
      return next;
    }, { replace: true });
    setSessionEnded(false);
    setBanner(null);
    setReconnectNonce((n) => n + 1);
  }, [clearReconnectTimer, defaultWorkspacePath, resetStructuredChat, scopedProfile, setSearchParams]);

  const handleProjectSelect = useCallback(
    (projectId: string) => {
      if (!projectId) {
        clearWorkspaceOverride();
        return;
      }

      const project = projects.find((item) => item.id === projectId);
      if (!project) return;
      const nextWorkspacePath = projectPrimaryPath(project);
      setActiveProjectId(project.id);
      void api.setActiveProject(project.id, scopedProfile).catch(() => undefined);
      if (!nextWorkspacePath) {
        setWorkspaceNotice(`Project ${project.name} has no workspace path.`);
        return;
      }

      setWorkspaceDraft(nextWorkspacePath);
      try {
        localStorage.setItem(CHAT_WORKSPACE_PATH_STORAGE_KEY, nextWorkspacePath);
      } catch {
        // Ignore storage failures; the in-memory selection still applies.
      }
      setWorkspacePath(nextWorkspacePath);
      resetStructuredChat(null);
      forceFreshPtyRef.current = true;
      reconnectAttemptRef.current = 0;
      clearReconnectTimer();
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("resume");
        return next;
      }, { replace: true });
      setSessionEnded(false);
      setBanner(null);
      setWorkspaceNotice(`Starting a new chat in ${project.name}`);
      setReconnectNonce((n) => n + 1);
    },
    [
      clearReconnectTimer,
      clearWorkspaceOverride,
      projects,
      resetStructuredChat,
      scopedProfile,
      setSearchParams,
    ],
  );

  useEffect(() => {
    chatRuntimeSessionIdRef.current = chatRuntimeSessionId;
  }, [chatRuntimeSessionId]);

  useEffect(() => {
    chatStoredSessionIdRef.current = chatStoredSessionId;
  }, [chatStoredSessionId]);

  useEffect(() => {
    const nextStoredSessionId = resumeParam ?? null;
    if (nextStoredSessionId === chatStoredSessionIdRef.current) return;
    resetStructuredChat(nextStoredSessionId);
  }, [resetStructuredChat, resumeParam]);

  const appendChatSystemMessage = useCallback((content: string) => {
    setChatMessages((messages) => [
      ...messages,
      { id: chatMessageId("system"), role: "system", content },
    ]);
  }, []);

  const ensureAssistantMessage = useCallback(() => {
    let id = chatAssistantMessageIdRef.current;
    if (id) return id;

    id = chatMessageId("assistant");
    chatAssistantMessageIdRef.current = id;
    setChatMessages((messages) => [
      ...messages,
      { id, role: "assistant", content: "", pending: true },
    ]);
    return id;
  }, []);

  const handleChatGatewayEvent = useCallback(
    (event: GatewayEvent<ChatGatewayPayload>) => {
      const runtimeSessionId = chatRuntimeSessionIdRef.current;
      if (event.session_id && event.session_id !== runtimeSessionId) {
        return;
      }

      const payload = event.payload ?? {};

      switch (event.type) {
        case "message.start":
          ensureAssistantMessage();
          setChatSubmitting(true);
          break;

        case "message.delta": {
          const eventText = payload.text ?? "";
          if (!eventText) return;
          const assistantId = ensureAssistantMessage();
          setChatMessages((messages) =>
            messages.map((message) =>
              message.id === assistantId
                ? { ...message, content: `${message.content}${eventText}`, pending: true }
                : message,
            ),
          );
          break;
        }

        case "message.complete": {
          const assistantId = ensureAssistantMessage();
          const eventText = payload.text ?? "";
          const warning = payload.warning ? `\n\n${payload.warning}` : "";
          setChatMessages((messages) =>
            messages.map((message) =>
              message.id === assistantId
                ? {
                    ...message,
                    content: eventText ? `${eventText}${warning}` : message.content || warning.trim(),
                    pending: false,
                    error: payload.status === "error" ? "Hermes reported an error" : undefined,
                  }
                : message,
            ),
          );
          chatAssistantMessageIdRef.current = null;
          chatSubmittingRef.current = false;
          setChatSubmitting(false);
          break;
        }

        case "session.title":
          if (
            payload.session_id &&
            payload.session_id === chatStoredSessionIdRef.current &&
            payload.title
          ) {
            handleSessionTitleChange(normalizeSessionTitle(payload.title));
          }
          break;

        case "error": {
          const message = payload.message ?? "Hermes reported an error";
          setChatMessages((messages) => [
            ...messages,
            { id: chatMessageId("system"), role: "system", content: message, error: message },
          ]);
          chatAssistantMessageIdRef.current = null;
          chatSubmittingRef.current = false;
          setChatSubmitting(false);
          break;
        }
      }
    },
    [ensureAssistantMessage, handleSessionTitleChange],
  );

  useEffect(() => {
    const offState = chatGw.onState(setChatGatewayState);
    const offEvent = chatGw.onEvent((event) =>
      handleChatGatewayEvent(event as GatewayEvent<ChatGatewayPayload>),
    );

    return () => {
      offEvent();
      offState();
      chatGw.close();
    };
  }, [chatGw, handleChatGatewayEvent]);

  const connectStructuredChat = useCallback(async () => {
    await chatGw.connect();
    return chatGw;
  }, [chatGw]);

  const requestStructuredSession = useCallback(
    async <T,>(method: "session.create" | "session.resume", params: Record<string, unknown>) => {
      const gw = await connectStructuredChat();
      try {
        return await gw.request<T>(method, params);
      } catch (error) {
        // Mobile Safari can close idle WebSockets while the keyboard/tab UI is
        // transitioning. Create/resume happens before a prompt is submitted, so
        // one reconnect+retry is safe and avoids surfacing a dead socket bubble.
        if (!isReconnectableGatewayError(error)) throw error;
        gw.close();
        await gw.connect();
        return gw.request<T>(method, params);
      }
    },
    [connectStructuredChat],
  );

  const activateStructuredSession = useCallback(
    (runtimeSessionId: string, storedSessionId: string | null) => {
      chatRuntimeSessionIdRef.current = runtimeSessionId;
      chatStoredSessionIdRef.current = storedSessionId;
      setChatRuntimeSessionId(runtimeSessionId);
      setChatStoredSessionId(storedSessionId);

      if (storedSessionId) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set("resume", storedSessionId);
            return next;
          },
          { replace: true },
        );
      }
    },
    [setSearchParams],
  );

  const ensureStructuredChatSession = useCallback(
    async (preview: string) => {
      const currentRuntimeSessionId = chatRuntimeSessionIdRef.current;
      const gw = await connectStructuredChat();
      if (currentRuntimeSessionId) {
        return { gw, runtimeSessionId: currentRuntimeSessionId };
      }

      const storedSessionId = chatStoredSessionIdRef.current;
      if (storedSessionId) {
        const resumed = await requestStructuredSession<ChatSessionResumeResponse>("session.resume", {
          cols: 96,
          profile: scopedProfile,
          session_id: storedSessionId,
          source: "dashboard",
        });
        activateStructuredSession(
          resumed.session_id,
          resumed.resumed ?? resumed.session_key ?? storedSessionId,
        );
        setChatMessages((current) =>
          mergeSessionMessagesPreservingLocal(toChatUiMessages(resumed.messages), current),
        );
        return { gw, runtimeSessionId: resumed.session_id };
      }

      const createParams: Record<string, unknown> = {
        cols: 96,
        profile: scopedProfile,
        source: "dashboard",
        title: preview.slice(0, 80),
      };
      if (selectedWorkspacePath) {
        createParams.cwd = selectedWorkspacePath;
      }
      const created = await requestStructuredSession<ChatSessionCreateResponse>(
        "session.create",
        createParams,
      );
      const nextStoredSessionId = created.stored_session_id ?? null;
      activateStructuredSession(created.session_id, nextStoredSessionId);
      setChatMessages((current) =>
        mergeSessionMessagesPreservingLocal(toChatUiMessages(created.messages), current),
      );
      return { gw, runtimeSessionId: created.session_id };
    },
    [
      activateStructuredSession,
      connectStructuredChat,
      requestStructuredSession,
      scopedProfile,
      selectedWorkspacePath,
    ],
  );

  const submitRuntimePrompt = useCallback(
    async (
      gw: GatewayClient,
      runtimeSessionId: string,
      promptText: string,
      options: { appendLocal?: boolean; attachments?: ChatImageAttachment[] } = {},
    ) => {
      if (options.appendLocal !== false) {
        setChatMessages((messages) => [
          ...messages,
          {
            id: chatMessageId("user"),
            role: "user",
            content: promptText,
            attachments: options.attachments,
          },
        ]);
      }
      setChatSubmitting(true);
      chatSubmittingRef.current = true;
      await gw.request("prompt.submit", { session_id: runtimeSessionId, text: promptText });
    },
    [],
  );

  const attachImagesToRuntimeSession = useCallback(
    async (
      gw: GatewayClient,
      runtimeSessionId: string,
      attachments: ChatImageAttachment[],
    ) => {
      for (const attachment of attachments) {
        await gw.request("image.attach_bytes", {
          content_base64: attachment.dataUrl,
          filename: attachment.name,
          session_id: runtimeSessionId,
        });
      }
    },
    [],
  );

  const recoverStructuredChatAfterAcceptedSubmit = useCallback(async () => {
    // If the socket closes after the backend accepted prompt.submit but before
    // the ack reaches the browser, retrying would duplicate the user's prompt.
    // Reattach the runtime session instead and keep the visible turn pending.
    ensureAssistantMessage();
    const storedSessionId = chatStoredSessionIdRef.current;
    if (!storedSessionId) return;

    try {
      const resumed = await requestStructuredSession<ChatSessionResumeResponse>("session.resume", {
        cols: 96,
        profile: scopedProfile,
        session_id: storedSessionId,
        source: "dashboard",
      });
      activateStructuredSession(
        resumed.session_id,
        resumed.resumed ?? resumed.session_key ?? storedSessionId,
      );
      const uiMessages = toChatUiMessages(resumed.messages);
      if (uiMessages.length > 0) {
        setChatMessages((current) =>
          uiMessages.length >= current.length ? uiMessages : current,
        );
      }
      if (resumed.running || resumed.status === "streaming") {
        ensureAssistantMessage();
        chatSubmittingRef.current = true;
        setChatSubmitting(true);
      }
    } catch {
      // Best-effort: the pending bubble remains, and the session list/message
      // polling catches the completed transcript once the backend persists it.
    }
  }, [activateStructuredSession, ensureAssistantMessage, requestStructuredSession, scopedProfile]);

  const submitStructuredChat = useCallback(async () => {
    const attachments = chatImageAttachments;
    const promptText = composePromptForSubmit(chatInput, attachments.length);
    if ((!promptText && attachments.length === 0) || chatSubmittingRef.current) return;
    const isSlashCommand = promptText.startsWith("/") && attachments.length === 0;

    chatSubmittingRef.current = true;
    setChatInput("");
    setChatImageAttachments([]);
    setChatComposerError(null);
    setChatSubmitting(true);
    if (!isSlashCommand) {
      setChatMessages((messages) => [
        ...messages,
        {
          id: chatMessageId("user"),
          role: "user",
          content: promptText,
          attachments,
        },
      ]);
    }

    try {
      const { gw, runtimeSessionId } = await ensureStructuredChatSession(promptText);
      if (isSlashCommand) {
        await executeSlash({
          command: promptText,
          sessionId: runtimeSessionId,
          gw,
          callbacks: {
            sys: appendChatSystemMessage,
            send: (message) => submitRuntimePrompt(gw, runtimeSessionId, message),
          },
        });
        if (!chatAssistantMessageIdRef.current) {
          chatSubmittingRef.current = false;
          setChatSubmitting(false);
        }
        return;
      }

      if (attachments.length > 0) {
        await attachImagesToRuntimeSession(gw, runtimeSessionId, attachments);
      }
      await submitRuntimePrompt(gw, runtimeSessionId, promptText, {
        appendLocal: false,
      });
    } catch (error) {
      if (isAmbiguousSubmitDisconnect(error) && chatRuntimeSessionIdRef.current) {
        await recoverStructuredChatAfterAcceptedSubmit();
        return;
      }

      const message = error instanceof Error ? error.message : String(error);
      chatSubmittingRef.current = false;
      chatAssistantMessageIdRef.current = null;
      setChatSubmitting(false);
      setChatComposerError(message);
      setChatInput(promptText);
      setChatImageAttachments(attachments);
      setChatMessages((messages) => [
        ...messages,
        { id: chatMessageId("system"), role: "system", content: message, error: message },
      ]);
    }
  }, [
    appendChatSystemMessage,
    attachImagesToRuntimeSession,
    chatImageAttachments,
    chatInput,
    ensureStructuredChatSession,
    recoverStructuredChatAfterAcceptedSubmit,
    submitRuntimePrompt,
  ]);

  const handleStructuredChatKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
      if (slashPopoverRef.current?.handleKey(event)) return;
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        void submitStructuredChat();
      }
    },
    [submitStructuredChat],
  );

  const addStructuredChatImages = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    try {
      const attachments = await filesToImageAttachments(files);
      if (attachments.length === 0) return;
      setChatImageAttachments((current) => [...current, ...attachments]);
      setChatComposerError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setChatComposerError(message || "Could not attach image");
    }
  }, []);

  const handleStructuredChatPaste = useCallback(
    (event: ReactClipboardEvent<HTMLTextAreaElement>) => {
      const files = clipboardImageFiles(event);
      if (files.length === 0) return;
      event.preventDefault();
      void addStructuredChatImages(files);
    },
    [addStructuredChatImages],
  );

  const handleStructuredChatDrop = useCallback(
    (event: ReactDragEvent<HTMLElement>) => {
      const files = dropImageFiles(event);
      setChatDropActive(false);
      if (files.length === 0) return;
      event.preventDefault();
      void addStructuredChatImages(files);
    },
    [addStructuredChatImages],
  );

  const removeStructuredChatImage = useCallback((id: string) => {
    setChatImageAttachments((current) => current.filter((item) => item.id !== id));
  }, []);

  const selectViewMode = useCallback(
    (mode: "chat" | "terminal") => {
      if (mode !== viewMode) {
        // iOS only opens the software keyboard from a trusted user gesture.
        // The old delayed focus effect ran after React committed the tab swap,
        // which refit xterm but missed Safari's activation window. Force the
        // tab content visible synchronously, then focus in the same tap handler.
        flushSync(() => setViewMode(mode));
      }

      if (mode === "terminal") {
        syncMetricsRef.current?.();
        termRef.current?.focus();
      } else {
        chatComposerRef.current?.focus();
      }
    },
    [viewMode],
  );

  const focusTerminalFromPointer = useCallback(() => {
    if (viewMode === "terminal") {
      termRef.current?.focus();
    }
  }, [viewMode]);

  useEffect(() => {
    if (!isActive) {
      setTitle(null);
      return;
    }

    setTitle(sessionTitle);
    return () => setTitle(null);
  }, [isActive, sessionTitle, setTitle]);

  useEffect(() => {
    if (!resumeParam) return;

    let cancelled = false;

    api
      .getSessionDetail(resumeParam, scopedProfile)
      .then((session) => {
        if (cancelled) return;
        handleSessionTitleChange(normalizeSessionTitle(session.title));
      })
      .catch(() => {
        // Best-effort: the PTY-side session.info stream can still supply it.
      });

    return () => {
      cancelled = true;
    };
  }, [resumeParam, scopedProfile, handleSessionTitleChange]);

  useEffect(() => {
    if (!resumeParam) return;

    let cancelled = false;

    api
      .getSessionLatestDescendant(resumeParam)
      .then((res) => {
        if (cancelled || !res.session_id || res.session_id === resumeParam) {
          return;
        }

        const next = new URLSearchParams(searchParams);
        next.set("resume", res.session_id);
        setSearchParams(next, { replace: true });
      })
      .catch(() => {
        // Best-effort: old servers or missing sessions should not block chat.
      });

    return () => {
      cancelled = true;
    };
  }, [resumeParam, searchParams, setSearchParams]);

  useEffect(() => {
    const mql = window.matchMedia("(max-width: 1023px)");
    const sync = () => setNarrow(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!mobilePanelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMobilePanel();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobilePanelOpen, closeMobilePanel]);

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobilePanelOpenRaw(false);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    // When hidden (non-chat tab) we must not register the header button —
    // another page owns the header's end slot at that point.
    if (!isActive) {
      setEnd(null);
      return;
    }
    if (!narrow) {
      setEnd(null);
      return;
    }
    setEnd(
      <div className="flex items-center gap-1.5">
        <Button
          ghost
          onClick={() => setMobilePanelOpenRaw(true)}
          aria-expanded={mobilePanelOpen}
          aria-controls="chat-side-panel"
          className={cn(
            "shrink-0 rounded border border-white/10",
            "px-2 py-1 text-xs font-medium tracking-wide",
            "text-text-secondary hover:text-midground hover:bg-midground/5",
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <MessageSquare className="h-3 w-3 shrink-0" />
            Sessions
          </span>
        </Button>
        <Button
          ghost
          onClick={() => setMobilePanelOpenRaw(true)}
          aria-expanded={mobilePanelOpen}
          aria-controls="chat-side-panel"
          className={cn(
            "shrink-0 rounded border border-white/10",
            "px-2 py-1 text-xs font-medium tracking-wide",
            "text-text-secondary hover:text-midground hover:bg-midground/5",
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            <PanelRight className="h-3 w-3 shrink-0" />
            {modelToolsLabel}
          </span>
        </Button>
      </div>,
    );
    return () => setEnd(null);
  }, [isActive, narrow, mobilePanelOpen, modelToolsLabel, setEnd]);

  const handleCopyLast = () => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    // Send the slash as a burst, wait long enough for Ink's tokenizer to
    // emit a keypress event for each character (not coalesce them into a
    // paste), then send Return as its own event.  The timing here is
    // empirical — 100ms is safely past Node's default stdin coalescing
    // window and well inside UI responsiveness.
    ws.send("/copy");
    setTimeout(() => {
      const s = wsRef.current;
      if (s && s.readyState === WebSocket.OPEN) s.send("\r");
    }, 100);
    setCopyState("copied");
    if (copyResetRef.current) clearTimeout(copyResetRef.current);
    copyResetRef.current = setTimeout(() => setCopyState("idle"), 1500);
    termRef.current?.focus();
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const token = window.__HERMES_SESSION_TOKEN__;
    const gated = !!window.__HERMES_AUTH_REQUIRED__;
    // Banner already initialised above; just bail before wiring xterm/WS.
    // In gated mode the token is absent by design — api.buildWsUrl() mints
    // a WS ticket instead, so don't bail; let the effect reach that path.
    if (!token && !gated) {
      return;
    }

    const tierW0 = terminalTierWidthPx(host);
    const term = new Terminal({
      allowProposedApi: true,
      cursorBlink: true,
      fontFamily: readThemeFontVar(
        "--theme-font-mono",
        TERMINAL_FONT_FAMILY_FALLBACK,
      ),
      fontSize: terminalFontSizeForWidth(tierW0),
      lineHeight: terminalLineHeightForWidth(tierW0),
      letterSpacing: 0,
      fontWeight: "400",
      fontWeightBold: "700",
      macOptionIsMeta: true,
      // Hold Option (Alt on Linux/Windows) to force native text selection
      // even when the inner Hermes TUI has enabled xterm mouse-events
      // mode (CSI ?1000h family). Without this, click-and-drag in the
      // chat canvas selects nothing and Cmd+C falls back to copying the
      // entire visible buffer, which is rarely what the user wants.
      // See #25720.
      macOptionClickForcesSelection: true,
      // Right-click selects the word under the pointer. xterm.js default
      // is false; enabling it gives users a single-action selection
      // path on top of the modifier-based bypass above.
      rightClickSelectsWord: true,
      // Browser-embedded chat runs the TUI in inline mode. Keep transcript
      // history in xterm.js so the browser wheel can scroll it directly.
      scrollback: 5000,
      theme: terminalTheme,
    });
    termRef.current = term;

    // --- Clipboard integration ---------------------------------------
    //
    // Three independent paths all route to the system clipboard:
    //
    //   1. **Selection → Ctrl+C (or Cmd+C on macOS).**  Ink's own handler
    //      in useInputHandlers.ts turns Ctrl+C into a copy when the
    //      terminal has a selection, then emits an OSC 52 escape.  Our
    //      OSC 52 handler below decodes that escape and writes to the
    //      browser clipboard — so the flow works just like it does in
    //      `hermes --tui`.
    //
    //   2. **Ctrl/Cmd+Shift+C.**  Belt-and-suspenders shortcut that
    //      operates directly on xterm's selection, useful if the TUI
    //      ever stops listening (e.g. overlays / pickers) or if the user
    //      has selected with the mouse outside of Ink's selection model.
    //
    //   3. **Ctrl/Cmd+Shift+V.**  Reads the system clipboard and feeds
    //      it to the terminal as keyboard input.  xterm's paste() wraps
    //      it with bracketed-paste if the host has that mode enabled.
    //
    // OSC 52 reads (terminal asking to read the clipboard) are not
    // supported — that would let any content the TUI renders exfiltrate
    // the user's clipboard.
    term.parser.registerOscHandler(52, (data) => {
      // Format: "<targets>;<base64 | '?'>"
      const semi = data.indexOf(";");
      if (semi < 0) return false;
      const payload = data.slice(semi + 1);
      if (payload === "?" || payload === "") return false; // read/clear — ignore
      try {
        const binary = atob(payload);
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
        const text = new TextDecoder("utf-8").decode(bytes);
        navigator.clipboard.writeText(text).catch((err) => {
          // Most common reason: the Clipboard API requires a user gesture.
          // This can fail when the OSC 52 response arrives outside the
          // original keydown event's activation. Log to aid debugging.
          console.warn("[dashboard clipboard] OSC 52 write failed:", err.message);
        });
      } catch {
        console.warn("[dashboard clipboard] malformed OSC 52 payload");
      }
      return true;
    });

    const isMac =
      typeof navigator !== "undefined" && /Mac/i.test(navigator.platform);

    term.attachCustomKeyEventHandler((ev) => {
      if (ev.type !== "keydown") return true;

      // Copy: Cmd+C on macOS, Ctrl+Shift+C on other platforms. Bare Ctrl+C
      // is reserved for SIGINT to the TUI child — matches xterm / gnome-terminal /
      // konsole / Windows Terminal. Ctrl+Shift+C only copies if a selection exists;
      // without a selection it passes through to the TUI so agents can still
      // react to the keypress.
      // Paste: Cmd+Shift+V on macOS, Ctrl+Shift+V on others.
      const copyModifier = isMac ? ev.metaKey : ev.ctrlKey && ev.shiftKey;
      const pasteModifier = isMac ? ev.metaKey : ev.ctrlKey && ev.shiftKey;

      if (copyModifier && ev.key.toLowerCase() === "c") {
        const sel = term.getSelection();
        if (sel) {
          // Direct writeText inside the keydown handler preserves the user
          // gesture — async round-trips through OSC 52 can lose activation
          // and fail with "Document is not focused".
          navigator.clipboard.writeText(sel).catch((err) => {
            console.warn("[dashboard clipboard] direct copy failed:", err.message);
          });
          // Clear xterm.js's highlight after copy (matches gnome-terminal).
          term.clearSelection();
          ev.preventDefault();
          return false;
        }
        // No selection → fall through so the TUI receives Ctrl+Shift+C
        // (or the bare ev if the user used a different modifier).
      }

      if (pasteModifier && ev.key.toLowerCase() === "v") {
        navigator.clipboard
          .readText()
          .then((text) => {
            if (text) term.paste(text);
          })
          .catch((err) => {
            console.warn("[dashboard clipboard] paste failed:", err.message);
          });
        ev.preventDefault();
        return false;
      }

      return true;
    });

    const fit = new FitAddon();
    fitRef.current = fit;
    term.loadAddon(fit);

    // Dashboard chat should scroll the browser-side transcript, not send
    // mouse-wheel protocol bytes through the PTY.
    term.attachCustomWheelEventHandler((ev) => {
      const delta = ev.deltaY;
      if (!delta) {
        return false;
      }

      const step = Math.max(1, Math.round(Math.abs(delta) / 50));
      term.scrollLines(delta > 0 ? step : -step);

      ev.preventDefault();
      ev.stopPropagation();
      return false;
    });

    const unicode11 = new Unicode11Addon();
    term.loadAddon(unicode11);
    term.unicode.activeVersion = "11";

    term.loadAddon(new WebLinksAddon());

    term.open(host);

    // WebGL draws from a texture atlas sized with device pixels. On phones and
    // in DevTools device mode that often produces *visually* much larger cells
    // than `fontSize` suggests — users see "huge" text even at 7–9px settings.
    // The canvas/DOM renderer tracks `fontSize` faithfully; use it for narrow
    // hosts.  Wide layouts still get WebGL for crisp box-drawing.
    const useWebgl = terminalTierWidthPx(host) >= 768;
    if (useWebgl) {
      try {
        const webgl = new WebglAddon();
        webgl.onContextLoss(() => webgl.dispose());
        term.loadAddon(webgl);
      } catch (err) {
        console.warn(
          "[hermes-chat] WebGL renderer unavailable; falling back to default",
          err,
        );
      }
    }

    // Initial fit + resize observer.  fit.fit() reads the container's
    // current bounding box and resizes the terminal grid to match.
    //
    // The subtle bit: the dashboard has CSS transitions on the container
    // (backdrop fade-in, rounded corners settling as fonts load).  If we
    // call fit() at mount time, the bounding box we measure is often 1-2
    // cell widths off from the final size.  ResizeObserver *does* fire
    // when the container settles, but if the pixel delta happens to be
    // smaller than one cell's width, fit() computes the same integer
    // (cols, rows) as before and doesn't emit onResize — so the PTY
    // never learns the final size.  Users see truncated long lines until
    // they resize the browser window.
    //
    // We force one extra fit + explicit RESIZE send after two animation
    // frames.  rAF→rAF guarantees one layout commit between the two
    // callbacks, giving CSS transitions and font metrics time to finalize
    // before we take the authoritative measurement.
    let hostSyncRaf = 0;
    const scheduleHostSync = () => {
      if (hostSyncRaf) return;
      hostSyncRaf = requestAnimationFrame(() => {
        hostSyncRaf = 0;
        syncTerminalMetrics();
      });
    };

    let metricsDebounce: ReturnType<typeof setTimeout> | null = null;
    const syncTerminalMetrics = () => {
      // display:none hosts have clientWidth/Height = 0, which fit() turns
      // into a 1x1 terminal.  Skip entirely while hidden; the visibility
      // effect below runs another fit as soon as the tab is shown again.
      if (!host.isConnected || host.clientWidth <= 0 || host.clientHeight <= 0) {
        return;
      }
      const w = terminalTierWidthPx(host);
      const nextSize = terminalFontSizeForWidth(w);
      const nextLh = terminalLineHeightForWidth(w);
      const fontChanged =
        term.options.fontSize !== nextSize ||
        term.options.lineHeight !== nextLh;
      if (fontChanged) {
        term.options.fontSize = nextSize;
        term.options.lineHeight = nextLh;
      }
      try {
        fit.fit();
      } catch {
        return;
      }
      if (fontChanged && term.rows > 0) {
        try {
          term.refresh(0, term.rows - 1);
        } catch {
          /* ignore */
        }
      }
      if (
        fontChanged &&
        wsRef.current &&
        wsRef.current.readyState === WebSocket.OPEN
      ) {
        wsRef.current.send(`\x1b[RESIZE:${term.cols};${term.rows}]`);
      }
    };
    syncMetricsRef.current = syncTerminalMetrics;

    const scheduleSyncTerminalMetrics = () => {
      if (metricsDebounce) clearTimeout(metricsDebounce);
      metricsDebounce = setTimeout(() => {
        metricsDebounce = null;
        syncTerminalMetrics();
      }, 60);
    };

    const ro = new ResizeObserver(() => scheduleHostSync());
    ro.observe(host);

    window.addEventListener("resize", scheduleSyncTerminalMetrics);
    window.visualViewport?.addEventListener("resize", scheduleSyncTerminalMetrics);
    scheduleHostSync();
    requestAnimationFrame(() => scheduleHostSync());

    // Double-rAF authoritative fit.  On the second frame the layout has
    // committed at least once since mount; fit.fit() then reads the
    // stable container size.  We always send a RESIZE escape afterwards
    // (even if fit's cols/rows didn't change, so the PTY has the same
    // dims registered as our JS state — prevents a drift where Ink
    // thinks the terminal is one col bigger than what's on screen).
    let settleRaf1 = 0;
    let settleRaf2 = 0;
    settleRaf1 = requestAnimationFrame(() => {
      settleRaf1 = 0;
      settleRaf2 = requestAnimationFrame(() => {
        settleRaf2 = 0;
        syncTerminalMetrics();
      });
    });

    // WebSocket. In gated mode (``window.__HERMES_AUTH_REQUIRED__``) this
    // awaits a single-use ticket via /api/auth/ws-ticket before opening;
    // in loopback mode it resolves synchronously against the injected
    // session token. The IIFE keeps the outer effect synchronous so its
    // ``return cleanup`` stays at the top level; handlers + disposables
    // are hoisted to ``let`` bindings the cleanup closes over.
    let unmounting = false;
    let onDataDisposable: { dispose(): void } | null = null;
    let onResizeDisposable: { dispose(): void } | null = null;
    const forceFresh = forceFreshPtyRef.current;
    forceFreshPtyRef.current = false;
    const scheduleReconnect = (code: number) => {
      if (reconnectTimerRef.current) {
        return;
      }
      const attempt = Math.min(reconnectAttemptRef.current + 1, 5);
      reconnectAttemptRef.current = attempt;
      const delayMs = Math.min(250 * 2 ** (attempt - 1), 3000);
      setSessionEnded(false);
      setBanner(
        `Chat connection interrupted (code ${code}). Reconnecting…`,
      );
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null;
        setReconnectNonce((n) => n + 1);
      }, delayMs);
    };
    void (async () => {
      if (unmounting) return;
      const params: Record<string, string> = { channel };
      if (resumeParam) params.resume = resumeParam;
      if (forceFresh) params.fresh = "1";
      if (selectedWorkspacePath) params.cwd = selectedWorkspacePath;
      // Profile-scoped chat: the PTY child gets HERMES_HOME pointed at the
      // selected profile, so the conversation runs with that profile's model,
      // skills, memory, and sessions (see web_server._resolve_chat_argv).
      if (scopedProfile) params.profile = scopedProfile;
      const url = await api.buildWsUrl("/api/pty", params);
      const ws = new WebSocket(url);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

    ws.onopen = () => {
      clearReconnectTimer();
      reconnectAttemptRef.current = 0;
      setBanner(null);
      setSessionEnded(false);
      // Send the initial RESIZE immediately so Ink has *a* size to lay
      // out against on its first paint.  The double-rAF block above will
      // follow up with the authoritative measurement — at worst Ink
      // reflows once after the PTY boots, which is imperceptible.
      ws.send(`\x1b[RESIZE:${term.cols};${term.rows}]`);
      // One-shot: a ?learn=<text> param (set by the Skills page "Learn a
      // skill" panel) is typed into the composer as a /learn command once the
      // PTY is up. /learn resolves via command.dispatch → a normal agent turn,
      // so this reuses the existing composer path — no special PTY protocol.
      const learnSeed = searchParams.get("learn");
      if (learnSeed) {
        const next = new URLSearchParams(searchParams);
        next.delete("learn");
        setSearchParams(next, { replace: true });
        const cmd = `/learn ${learnSeed}`.trim();
        // Delay so Ink's composer has mounted and grabbed focus before input.
        setTimeout(() => {
          try {
            wsRef.current?.send(cmd + "\r");
          } catch {
            /* PTY not ready / closed — user can retype */
          }
        }, 800);
      }
    };

    ws.onmessage = (ev) => {
      if (typeof ev.data === "string") {
        term.write(ev.data);
      } else {
        term.write(new Uint8Array(ev.data as ArrayBuffer));
      }
    };

    ws.onclose = (ev) => {
      wsRef.current = null;
      if (unmounting) {
        return;
      }
      // Surface the real cause to the browser console on every close so a
      // "chat won't connect" report can be diagnosed without server access.
      // The server sends a machine-parseable reason on every rejection (see
      // pty_ws in web_server.py); echo it verbatim alongside the close code.
      const why = ev.reason ? ` reason=${ev.reason}` : "";
      console.warn(`[chat] PTY WebSocket closed code=${ev.code}${why}`);
      if (ev.code === 4401) {
        setBanner(
          ev.reason
            ? `Auth failed (${ev.reason}). Reload to refresh the session.`
            : "Auth failed. Reload the page to refresh the session token.",
        );
        return;
      }
      if (ev.code === 4403) {
        // Host/Origin mismatch (DNS-rebinding guard).
        setBanner(
          ev.reason
            ? `Refused: ${ev.reason}.`
            : "Refused: request host/origin doesn't match the dashboard.",
        );
        return;
      }
      if (ev.code === 4404) {
        setBanner(
          ev.reason
            ? `Chat websocket unavailable: ${ev.reason}.`
            : "Chat websocket unavailable on this server.",
        );
        return;
      }
      if (ev.code === 4408) {
        setBanner(
          ev.reason
            ? `Refused: ${ev.reason}.`
            : "Refused: your client isn't permitted (server bound to localhost only).",
        );
        return;
      }
      if (ev.code === 1011) {
        // Server already wrote an ANSI error frame.
        return;
      }
      if (!ev.wasClean || ev.code === 1001 || ev.code === 1006) {
        scheduleReconnect(ev.code);
        return;
      }
      // Normal/clean exit: the agent process ended (e.g. the user typed
      // `/exit`, or started a new session). NS-504: surface an explicit
      // restart affordance instead of leaving a dead terminal that only a
      // full page refresh could recover.
      term.write(
        `\r\n\x1b[90m[session ended (code ${ev.code})]\x1b[0m\r\n`,
      );
      setSessionEnded(true);
    };

    // Keystrokes → PTY.
    //
    // IMPORTANT:
    // The embedded web chat has occasionally surfaced stray letters/digits
    // in the input line after a turn completes. The most likely culprit is
    // browser-side terminal control traffic being forwarded back into the
    // PTY as if it were user text. SGR mouse tracking is the highest-risk
    // path here: xterm.js emits raw CSI reports (`\x1b[<...`) that look like
    // ordinary bytes to the backend.
    //
    // For the browser embed we prefer input stability over terminal-style
    // mouse reporting, so we drop SGR mouse reports entirely instead of
    // forwarding them into Hermes. Keyboard input, paste, and resize still
    // behave normally.
      // eslint-disable-next-line no-control-regex -- intentional ESC byte in xterm SGR mouse report parser
      const SGR_MOUSE_RE = /^\x1b\[<(\d+);(\d+);(\d+)([Mm])$/;
      onDataDisposable = term.onData((data) => {
        if (ws.readyState !== WebSocket.OPEN) return;

        if (SGR_MOUSE_RE.test(data)) {
          return;
        }

        ws.send(data);
      });

      onResizeDisposable = term.onResize(({ cols, rows }) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(`\x1b[RESIZE:${cols};${rows}]`);
        }
      });
    })();

    term.focus();

    return () => {
      unmounting = true;
      syncMetricsRef.current = null;
      onDataDisposable?.dispose();
      onResizeDisposable?.dispose();
      if (metricsDebounce) clearTimeout(metricsDebounce);
      window.removeEventListener("resize", scheduleSyncTerminalMetrics);
      window.visualViewport?.removeEventListener(
        "resize",
        scheduleSyncTerminalMetrics,
      );
      ro.disconnect();
      if (hostSyncRaf) cancelAnimationFrame(hostSyncRaf);
      if (settleRaf1) cancelAnimationFrame(settleRaf1);
      if (settleRaf2) cancelAnimationFrame(settleRaf2);
      clearReconnectTimer();
      // Phase 5.3: ``ws`` is local to the IIFE that opens it (the gated-mode
      // ticket fetch makes the open async). The cleanup runs at the outer
      // effect's top level so it can't reach into that scope — close via
      // the ref instead. ``?.`` covers the race where unmount fires before
      // the ticket fetch resolves and ``wsRef.current`` was never assigned.
      wsRef.current?.close();
      wsRef.current = null;
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      if (copyResetRef.current) {
        clearTimeout(copyResetRef.current);
        copyResetRef.current = null;
      }
    };
  }, [
    channel,
    clearReconnectTimer,
    resumeParam,
    scopedProfile,
    selectedWorkspacePath,
    reconnectNonce,
  ]);

  // When the user returns to the chat tab (isActive: false → true), the
  // terminal host just transitioned from display:none to display:flex.
  // ResizeObserver won't fire on that kind of style-driven box change —
  // xterm thinks its grid is still whatever it was when the tab was
  // hidden (or 0×0, if it was hidden before first fit).  Force a refit
  // after two animation frames so layout has committed.
  //
  // Focus handling: we only steal focus back into the terminal when
  // nothing else inside ChatPage was holding it (typically the first
  // activation after mount, where document.activeElement is <body>; or
  // a return after the user had been typing in the terminal, where
  // focus was already on the xterm textarea before the tab got hidden
  // and has since fallen back to <body>).  If the user had clicked
  // into the sidebar (model picker, tool-call entry) before switching
  // tabs, we must not yank focus away from wherever they left it when
  // they come back — that's a surprise and an a11y foot-gun.
  useEffect(() => {
    if (!isActive) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf1 = 0;
      raf2 = requestAnimationFrame(() => {
        raf2 = 0;
        syncMetricsRef.current?.();
        const host = hostRef.current;
        const active = typeof document !== "undefined"
          ? document.activeElement
          : null;
        const focusIsElsewhereInChatPage =
          active !== null &&
          active !== document.body &&
          host !== null &&
          !host.contains(active);
        if (viewMode === "terminal" && !focusIsElsewhereInChatPage) {
          termRef.current?.focus();
        }
      });
    });
    return () => {
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [isActive, viewMode]);

  useEffect(() => {
    if (!isActive || viewMode !== "chat") return;
    const id = requestAnimationFrame(() => chatComposerRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [isActive, viewMode]);

  // When switching back to terminal mode the host had display:none so
  // ResizeObserver never fired.  Force a refit + refocus after two rAFs.
  useEffect(() => {
    if (viewMode !== "terminal") return;
    let r1 = 0;
    let r2 = 0;
    r1 = requestAnimationFrame(() => {
      r1 = 0;
      r2 = requestAnimationFrame(() => {
        r2 = 0;
        syncMetricsRef.current?.();
        termRef.current?.focus();
      });
    });
    return () => {
      if (r1) cancelAnimationFrame(r1);
      if (r2) cancelAnimationFrame(r2);
    };
  }, [viewMode]);

  // Keep the live xterm theme in sync when the active theme changes.
  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.theme = { ...TERMINAL_THEME_STATIC, background: terminalBg };
    term.options.fontFamily = readThemeFontVar(
      "--theme-font-mono",
      TERMINAL_FONT_FAMILY_FALLBACK,
    );
  }, [terminalBg, themeName]);

  // Layout:
  //   outer flex column — sits inside the dashboard's content area
  //   row split — terminal pane (flex-1) + sidebar (fixed width, lg+)
  //   terminal wrapper — rounded, dark, padded — the "terminal window"
  //   floating copy button — bottom-right corner, transparent with a
  //     subtle border; stays out of the way until hovered.  Sends
  //     `/copy\n` to Ink, which emits OSC 52 → our clipboard handler.
  //   sidebar — ChatSidebar opens its own JSON-RPC sidecar; renders
  //     model badge, tool-call list, model picker. Best-effort: if the
  //     sidecar fails to connect the terminal pane keeps working.
  //
  // Mobile model/tools sheet is portaled to `document.body` so it stacks
  // above the app sidebar (`z-50`) and mobile chrome (`z-40`).  The main
  // dashboard column uses `relative z-2`, which traps `position:fixed`
  // descendants below those layers (see Toast.tsx).
  const mobileModelToolsPortal =
    isActive &&
    narrow &&
    portalRoot &&
    createPortal(
      <>
        {mobilePanelOpen && (
          <Button
            ghost
            aria-label={t.app.closeModelTools}
            onClick={closeMobilePanel}
            className={cn(
              "fixed inset-0 z-[55] block rounded-none p-0",
              "bg-black/60 backdrop-blur-sm",
            )}
          />
        )}

        <div
          id="chat-side-panel"
          role="complementary"
          aria-label={modelToolsLabel}
          className={cn(
            "fixed top-0 right-0 z-[60] flex h-dvh max-h-dvh w-72 min-w-0 flex-col antialiased",
            "rounded-l-[20px] [font-family:var(--theme-font-sans)]",
            "border-l border-white/10 text-midground",
            "bg-background-base/95 backdrop-blur-sm",
            "transition-transform duration-200 ease-out",
            "[background:var(--component-sidebar-background)]",
            "[clip-path:var(--component-sidebar-clip-path)]",
            "[border-image:var(--component-sidebar-border-image)]",
            mobilePanelOpen
              ? "translate-x-0"
              : "pointer-events-none translate-x-full",
          )}
        >
          <div
            className={cn(
              "flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/10 px-5",
            )}
          >
            <div
              className="font-semibold text-[1.125rem] leading-[0.95] tracking-normal text-midground"
              style={{ mixBlendMode: "plus-lighter" }}
            >
              {t.app.modelToolsSheetTitle}
              <br />
              {t.app.modelToolsSheetSubtitle}
            </div>

            <Button
              ghost
              size="icon"
              onClick={closeMobilePanel}
              aria-label={t.app.closeModelTools}
              className="rounded-xl text-text-secondary hover:text-midground"
            >
              <X />
            </Button>
          </div>

          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overflow-x-hidden",
              "border-t border-white/10",
            )}
          >
            <div className="border-b border-white/10 px-1 py-2">
              <ChatSessionList
                activeSessionId={resumeParam}
                profile={scopedProfile}
                onPicked={closeMobilePanel}
                onNewChat={startFreshDashboardChat}
              />
            </div>
            <div className="px-1 py-2">
              <ChatSidebar
                channel={channel}
                profile={scopedProfile}
                className="h-auto"
                onDashboardNewSessionRequest={startFreshDashboardChat}
                onSessionTitleChange={handleSessionTitleChange}
              />
            </div>
          </div>
        </div>
      </>,
      portalRoot,
    );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-2 [font-family:var(--theme-font-sans)]">
      <PluginSlot name="chat:top" />
      {mobileModelToolsPortal}
      {modelOpen && (
        <ModelPickerDialog
          loader={api.getModelOptions}
          alwaysGlobal
          onApply={async ({ provider, model, confirmExpensiveModel }) => {
            setModelNotice(null);
            setWorkspaceNotice(null);
            setPendingReloadModel(null);
            const result = await api.setModelAssignment({
              confirm_expensive_model: confirmExpensiveModel,
              scope: "main",
              provider,
              model,
            });
            if (!result.confirm_required) {
              refreshEffectiveModel();
              setPendingReloadModel(model.split("/").slice(-1)[0]);
            }
            return result;
          }}
          onClose={() => {
            setModelOpen(false);
            refreshEffectiveModel();
          }}
        />
      )}
      <ModelReloadConfirm
        model={pendingReloadModel}
        onCancel={() => {
          const m = pendingReloadModel;
          setPendingReloadModel(null);
          setModelNotice(
            `Model set to ${m}. Start a new chat or reload to apply it.`,
          );
        }}
      />

      {banner && (
        <div className="rounded-xl border border-[#FFD60A]/40 bg-[#FFD60A]/10 px-3 py-2 text-xs tracking-normal text-[#FFD60A]">
          {banner}
        </div>
      )}

      {/* Main row: left session sidebar (lg+) + center content */}
      <div className="flex min-h-0 flex-1 gap-3 overflow-hidden">
        {/* LEFT SIDEBAR — session list + model picker, hidden on narrow */}
        {!narrow && (
          <div
            id="chat-side-panel"
            role="complementary"
            aria-label={modelToolsLabel}
            className="relative flex min-h-0 shrink-0 flex-col gap-2 overflow-hidden rounded-[20px]"
            style={{ width: sessionPanelWidth, ...getGlassSidebarStyle(themeName) }}
          >
            {/* Session switcher fills available height */}
            <div className="min-h-0 flex-1 overflow-hidden">
              <ChatSessionList
                activeSessionId={resumeParam}
                profile={scopedProfile}
                onNewChat={startFreshDashboardChat}
              />
            </div>
            {/* Model picker pinned to bottom */}
            <div className="shrink-0">
              <ChatSidebar
                channel={channel}
                profile={scopedProfile}
                onDashboardNewSessionRequest={startFreshDashboardChat}
                onSessionTitleChange={handleSessionTitleChange}
              />
            </div>
            {/* Drag-resize handle — right edge */}
            <div
              className="absolute bottom-0 right-0 top-0 z-10 w-1 cursor-col-resize rounded-r-[20px] transition-colors duration-100 hover:bg-primary/30 active:bg-primary/50"
              onMouseDown={handleSessionDragStart}
              aria-hidden
            />
          </div>
        )}

        {/* CENTER: tab bar + chat thread / terminal */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden">
          {/* Tab bar */}
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex w-fit items-center rounded-xl bg-muted/40 p-0.5">
              {(["chat", "terminal"] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => selectViewMode(mode)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-xs font-medium transition-colors duration-150",
                    viewMode === mode
                      ? "bg-background text-foreground shadow-sm"
                      : "text-text-secondary hover:text-foreground",
                  )}
                >
                  {mode === "chat" ? (
                    <MessageSquare className="h-3 w-3 shrink-0" />
                  ) : (
                    <SquareTerminal className="h-3 w-3 shrink-0" />
                  )}
                  {mode === "chat" ? "Chat" : "Terminal"}
                </button>
              ))}
            </div>
          </div>

          {(workspaceNotice || modelNotice) && (
            <div className="rounded-xl border border-white/10 bg-background/55 px-3 py-1.5 text-xs text-text-secondary">
              {workspaceNotice || modelNotice}
            </div>
          )}

          {/* Chat thread — visible in 'chat' mode */}
          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[20px] border border-border/30 bg-background/60 [font-family:var(--theme-font-sans)]",
              viewMode !== "chat" && "hidden",
            )}
          >
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {chatMessages.length > 0 ? (
                <div className="flex h-full flex-col overflow-y-auto px-4 py-4 gap-4 scroll-smooth">
                  {chatMessages.map((message) => (
                    <StructuredChatBubble key={message.id} message={message} />
                  ))}
                  <div ref={structuredChatBottomRef} className="h-px shrink-0" />
                </div>
              ) : (
                <ChatThread
                  sessionId={chatStoredSessionId ?? resumeParam}
                  profile={scopedProfile}
                  className="min-h-0 flex-1"
                />
              )}
            </div>

            <form
              className={cn(
                "relative shrink-0 border-t border-border/40 bg-background/80 p-3",
                chatDropActive && "bg-primary/10",
              )}
              onDragEnter={(event) => {
                if (dropImageFiles(event).length > 0) setChatDropActive(true);
              }}
              onDragOver={(event) => {
                if (dropImageFiles(event).length > 0) {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "copy";
                  setChatDropActive(true);
                }
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setChatDropActive(false);
                }
              }}
              onDrop={handleStructuredChatDrop}
              onSubmit={(event) => {
                event.preventDefault();
                void submitStructuredChat();
              }}
            >
              <div className="mb-2 rounded-[18px] border border-border/50 bg-card/60 p-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    outlined
                    onClick={() => setWorkspaceToolbarOpen((open) => !open)}
                    aria-expanded={workspaceToolbarOpen}
                    className="h-8 rounded-xl normal-case tracking-normal"
                    title={selectedWorkspacePath || defaultWorkspacePath || "Default workspace"}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {compactPathLabel(selectedWorkspacePath || defaultWorkspacePath)}
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 shrink-0 transition-transform duration-150",
                          workspaceToolbarOpen && "rotate-180",
                        )}
                      />
                    </span>
                  </Button>

                  <label className="relative inline-flex h-8 min-w-[9.5rem] items-center rounded-xl border border-border/60 bg-background/70 px-2 text-xs text-text-secondary">
                    <FolderOpen className="mr-1.5 h-3.5 w-3.5 shrink-0" />
                    <select
                      value={activeProjectId ?? ""}
                      onChange={(event) => handleProjectSelect(event.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-foreground outline-none"
                      aria-label="Project"
                    >
                      <option value="">Projects</option>
                      {projects
                        .filter((project) => !project.archived)
                        .map((project) => (
                          <option key={project.id} value={project.id}>
                            {project.name}
                          </option>
                        ))}
                    </select>
                  </label>

                  <Button
                    type="button"
                    size="sm"
                    outlined
                    onClick={() => setModelOpen(true)}
                    className="h-8 max-w-[16rem] rounded-xl normal-case tracking-normal"
                    title={modelName === "—" ? "Switch model" : modelName}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Bot className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{modelLabel}</span>
                    </span>
                  </Button>

                  {supportsReasoning ? (
                    <div className="min-w-[12rem] rounded-xl border border-border/60 bg-background/70">
                      <ReasoningPicker
                        currentModel={modelName}
                        refreshKey={modelRefreshKey}
                        onChanged={(effort) => {
                          setWorkspaceNotice(null);
                          setModelNotice(
                            `Reasoning effort set to ${effort}. Start a new chat or reload to apply it.`,
                          );
                        }}
                      />
                    </div>
                  ) : (
                    <div className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-border/60 bg-background/70 px-2 text-xs text-text-tertiary">
                      <Brain className="h-3.5 w-3.5" />
                      reasoning n/a
                    </div>
                  )}
                </div>

                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
                    workspaceToolbarOpen
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0",
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <div className="mt-2 flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
                      <Input
                        value={workspaceDraft}
                        onChange={(event) => setWorkspaceDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            applyWorkspacePath();
                          }
                        }}
                        aria-label="Workspace path"
                        placeholder={defaultWorkspacePath || "Workspace path"}
                        title={selectedWorkspacePath || defaultWorkspacePath || "Workspace path"}
                        className="h-8 min-w-0 flex-1 font-mono text-xs"
                      />
                      <Button
                        type="button"
                        size="sm"
                        outlined
                        className="h-8 shrink-0 uppercase"
                        onClick={applyWorkspacePath}
                      >
                        Apply
                      </Button>
                      {selectedWorkspacePath && (
                        <Button
                          type="button"
                          size="sm"
                          ghost
                          className="h-8 shrink-0 uppercase text-text-secondary"
                          onClick={clearWorkspaceOverride}
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <SlashPopover
                ref={slashPopoverRef}
                input={chatInput}
                gw={chatGatewayState === "open" ? chatGw : null}
                onApply={setChatInput}
              />
              <div
                className={cn(
                  "flex flex-col gap-2 rounded-[20px] border border-border/60 bg-card/80 p-2 shadow-sm",
                  chatDropActive && "border-primary/70 ring-2 ring-primary/20",
                )}
              >
                {chatImageAttachments.length > 0 && (
                  <div className="flex flex-wrap gap-2 px-1 pt-1">
                    {chatImageAttachments.map((attachment) => (
                      <div
                        key={attachment.id}
                        className="group relative h-20 w-24 overflow-hidden rounded-xl border border-border/70 bg-background/60"
                        title={attachment.name}
                      >
                        <img
                          src={attachment.dataUrl}
                          alt={attachment.name}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeStructuredChatImage(attachment.id)}
                          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-background/90 text-foreground opacity-90 shadow-sm transition hover:bg-destructive hover:text-destructive-foreground"
                          aria-label={`Remove ${attachment.name}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                        <div className="absolute inset-x-0 bottom-0 truncate bg-background/85 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          {attachment.name || "image"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {chatDropActive && (
                  <div className="mx-1 rounded-xl border border-dashed border-primary/60 bg-primary/10 px-3 py-2 text-xs text-primary">
                    Drop image to attach it to the next message.
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border border-border/60 bg-background/55 text-muted-foreground">
                    <ImagePlus className="h-4 w-4" />
                  </div>
                <textarea
                  ref={chatComposerRef}
                  value={chatInput}
                  onChange={(event) => setChatInput(event.target.value)}
                  onKeyDown={handleStructuredChatKeyDown}
                  onPaste={handleStructuredChatPaste}
                  onInput={resizeStructuredComposer}
                  rows={1}
                  placeholder="Ask Hermes... paste or drop images"
                  className={cn(
                    "min-h-10 max-h-[13.5rem] flex-1 resize-y bg-transparent px-2 py-2 text-sm leading-5 outline-none",
                    "placeholder:text-text-tertiary [font-family:var(--theme-font-sans)]",
                  )}
                  disabled={chatSubmitting}
                />
                <Button
                  size="icon"
                  type="submit"
                  disabled={!composePromptForSubmit(chatInput, chatImageAttachments.length) || chatSubmitting}
                  aria-label="Send message"
                  className="rounded-[16px]"
                >
                  {chatSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <SendHorizontal className="h-4 w-4" />
                  )}
                </Button>
                </div>
              </div>
              {chatComposerError && (
                <div className="mt-2 text-xs text-[#FF453A]">{chatComposerError}</div>
              )}
            </form>
          </div>

          {/* Terminal — always mounted so PTY stays alive, CSS-hidden in chat mode */}
          <div
            className={cn(
              "relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[20px]",
              "p-2 sm:p-3",
              viewMode !== "terminal" && "hidden",
            )}
            onPointerDown={focusTerminalFromPointer}
            style={{
              backgroundColor: terminalBg,
              boxShadow: "0 8px 32px rgba(0, 0, 0, 0.4)",
            }}
          >
            <div
              ref={hostRef}
              className="hermes-chat-xterm-host h-full min-h-0 min-w-0 flex-1 overflow-hidden [font-family:var(--theme-font-mono)]"
            />

            {/* NS-504: agent process exited — offer in-place restart */}
            {sessionEnded && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-[20px] bg-black/60 backdrop-blur-sm">
                <div className="text-sm tracking-wide text-white/80">
                  Session ended.
                </div>
                <Button
                  onClick={reconnect}
                  prefix={<RotateCcw className="h-4 w-4" />}
                  aria-label="Start a new chat session"
                >
                  Start new session
                </Button>
              </div>
            )}

            <Button
              ghost
              onClick={handleCopyLast}
              title="Copy last assistant response as raw markdown"
              aria-label="Copy last assistant response"
              className={cn(
                "absolute z-10",
                "normal-case tracking-normal font-normal",
                "rounded-xl border border-current/30",
                "bg-black/20 backdrop-blur-sm",
                "opacity-70 hover:opacity-100 hover:border-current/60",
                "transition-opacity duration-150",
                "bottom-2 right-2 px-2 py-1 text-xs sm:bottom-3 sm:right-3 sm:px-2.5 sm:py-1.5",
                "lg:bottom-4 lg:right-4",
              )}
              style={{ color: TERMINAL_THEME_STATIC.foreground }}
            >
              <span className="inline-flex items-center gap-1.5">
                <Copy className="h-3 w-3 shrink-0" />
                <span className="hidden min-[400px]:inline tracking-wide">
                  {copyState === "copied" ? "copied" : "copy last response"}
                </span>
              </span>
            </Button>
          </div>
        </div>
      </div>

      <PluginSlot name="chat:bottom" />
    </div>
  );
}

function StructuredChatBubble({ message }: { message: ChatUiMessage }) {
  if (message.role === "system") {
    return (
      <div
        className={cn(
          "self-center rounded-full border px-3 py-1 text-xs",
          message.error
            ? "border-[#FF453A]/30 bg-[#FF453A]/10 text-[#FF453A]"
            : "border-border bg-muted/50 text-text-secondary",
        )}
      >
        {message.content}
      </div>
    );
  }

  if (message.role === "user") {
    return (
      <div className="flex items-end justify-end gap-2">
        <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-primary/15 px-4 py-2.5 text-sm leading-relaxed text-foreground">
          {message.attachments && message.attachments.length > 0 && (
            <div className="mb-2 grid max-w-md grid-cols-2 gap-2 sm:grid-cols-3">
              {message.attachments.map((attachment) => (
                <img
                  key={attachment.id}
                  src={attachment.dataUrl}
                  alt={attachment.name}
                  className="h-24 w-full rounded-xl border border-white/10 object-cover"
                />
              ))}
            </div>
          )}
          {message.content}
        </div>
        <div className="mb-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/20">
          <User className="h-3.5 w-3.5 text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2">
      <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-midground/15">
        <Bot className="h-3.5 w-3.5 text-midground" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div
          className={cn(
            "max-w-[92%] rounded-2xl rounded-tl-sm border border-border/50 bg-card/70 px-4 py-3 text-sm",
            message.error && "border-[#FF453A]/30 bg-[#FF453A]/10",
          )}
        >
          {message.content ? (
            <Markdown content={message.content} />
          ) : (
            <span className="inline-flex items-center gap-2 text-text-tertiary">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Thinking
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

declare global {
  interface Window {
    __HERMES_SESSION_TOKEN__?: string;
    __HERMES_AUTH_REQUIRED__?: boolean;
  }
}
