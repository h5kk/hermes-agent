from datetime import datetime, timedelta, timezone

from starlette.testclient import TestClient

from hermes_cli import web_server


def _client_with_app_state():
    prev_auth_required = getattr(web_server.app.state, "auth_required", None)
    prev_bound_host = getattr(web_server.app.state, "bound_host", None)
    web_server.app.state.auth_required = False
    web_server.app.state.bound_host = None
    client = TestClient(web_server.app)
    client.headers[web_server._SESSION_HEADER_NAME] = web_server._SESSION_TOKEN
    return client, prev_auth_required, prev_bound_host


def _restore_app_state(prev_auth_required, prev_bound_host):
    if prev_auth_required is None:
        delattr(web_server.app.state, "auth_required")
    else:
        web_server.app.state.auth_required = prev_auth_required
    if prev_bound_host is None:
        if hasattr(web_server.app.state, "bound_host"):
            delattr(web_server.app.state, "bound_host")
    else:
        web_server.app.state.bound_host = prev_bound_host


def test_bookmarks_endpoint_mines_and_dedupes_bluebubbles_links(monkeypatch):
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    old_ms = int((datetime.now(timezone.utc) - timedelta(days=120)).timestamp() * 1000)
    calls = []

    def fake_request(method, path, *, server_url, password, params=None, body=None, timeout=30.0):
        calls.append((method, path, params, body, server_url, password))
        if path == "chat/query":
            return {
                "status": 200,
                "data": [
                    {
                        "guid": "any;-;+15551234567",
                        "chatIdentifier": "+15551234567",
                        "participants": [{"address": "+15551234567"}],
                    }
                ],
            }
        if path.startswith("chat/any%3B-%3B%2B15551234567/message"):
            return {
                "status": 200,
                "data": [
                    {
                        "guid": "m1",
                        "dateCreated": now_ms,
                        "isFromMe": True,
                        "text": "Read this later https://github.com/NousResearch/Hermes-Agent.",
                    },
                    {
                        "guid": "m2",
                        "dateCreated": now_ms - 1000,
                        "isFromMe": False,
                        "text": "Echo https://github.com/NousResearch/Hermes-Agent",
                    },
                    {
                        "guid": "m3",
                        "dateCreated": old_ms,
                        "isFromMe": True,
                        "text": "Too old https://example.com/old",
                    },
                ],
            }
        raise AssertionError(f"unexpected BlueBubbles call: {method} {path}")

    monkeypatch.setenv("BLUEBUBBLES_SERVER_URL", "http://bluebubbles.local:1234")
    monkeypatch.setenv("BLUEBUBBLES_PASSWORD", "test-password")
    monkeypatch.setattr(web_server, "load_env", lambda: None)
    monkeypatch.setattr(web_server, "_bluebubbles_request_json", fake_request)

    client, prev_auth_required, prev_bound_host = _client_with_app_state()
    try:
        response = client.get(
            "/api/bookmarks",
            params={"address": "+1 (555) 123-4567", "days": 90, "from_me_only": "true"},
        )
    finally:
        client.close()
        _restore_app_state(prev_auth_required, prev_bound_host)

    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["scanned_messages"] == 3
    item = payload["items"][0]
    assert item["url"] == "https://github.com/NousResearch/Hermes-Agent"
    assert item["domain"] == "github.com"
    assert item["sent_by_me"] is True
    assert "github" in item["tags"]
    assert "code" in item["tags"]
    assert "Read this later" in item["summary"]
    assert payload["source"]["server"] == "bluebubbles.local:1234"
    assert all(call[-1] == "test-password" for call in calls)


def test_bookmarks_endpoint_can_use_allowed_users_fallback(monkeypatch):
    def fake_request(method, path, *, server_url, password, params=None, body=None, timeout=30.0):
        if path == "chat/query":
            assert body is not None
            return {
                "data": [
                    {
                        "guid": "any;-;+15550000000",
                        "chatIdentifier": "+15550000000",
                        "participants": [{"address": "+15550000000"}],
                    }
                ]
            }
        return {"data": []}

    monkeypatch.setenv("BLUEBUBBLES_SERVER_URL", "http://bluebubbles.local:1234")
    monkeypatch.setenv("BLUEBUBBLES_PASSWORD", "test-password")
    monkeypatch.setenv("BLUEBUBBLES_ALLOWED_USERS", "+15550000000,+15551111111")
    monkeypatch.setattr(web_server, "load_env", lambda: None)
    monkeypatch.setattr(web_server, "_bluebubbles_request_json", fake_request)

    client, prev_auth_required, prev_bound_host = _client_with_app_state()
    try:
        response = client.get("/api/bookmarks", params={"days": 30})
    finally:
        client.close()
        _restore_app_state(prev_auth_required, prev_bound_host)

    assert response.status_code == 200
    assert response.json()["source"]["address"] == "+15550000000"


def test_bookmarks_endpoint_stops_paging_after_limit(monkeypatch):
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    message_calls = []

    def fake_request(method, path, *, server_url, password, params=None, body=None, timeout=30.0):
        if path == "chat/query":
            return {
                "data": [
                    {
                        "guid": "any;-;+15551234567",
                        "chatIdentifier": "+15551234567",
                        "participants": [{"address": "+15551234567"}],
                    }
                ]
            }
        if path.startswith("chat/any%3B-%3B%2B15551234567/message"):
            message_calls.append(params)
            assert params["offset"] == 0
            return {
                "data": [
                    {
                        "guid": "m1",
                        "dateCreated": now_ms,
                        "isFromMe": True,
                        "text": "First https://example.com/first",
                    },
                    {
                        "guid": "m2",
                        "dateCreated": now_ms - 1000,
                        "isFromMe": True,
                        "text": "Second https://example.com/second",
                    },
                ]
            }
        raise AssertionError(f"unexpected BlueBubbles call: {method} {path}")

    monkeypatch.setenv("BLUEBUBBLES_SERVER_URL", "http://bluebubbles.local:1234")
    monkeypatch.setenv("BLUEBUBBLES_PASSWORD", "test-password")
    monkeypatch.setattr(web_server, "load_env", lambda: None)
    monkeypatch.setattr(web_server, "_bluebubbles_request_json", fake_request)

    client, prev_auth_required, prev_bound_host = _client_with_app_state()
    try:
        response = client.get(
            "/api/bookmarks",
            params={"address": "+1 (555) 123-4567", "days": 90, "limit": 1},
        )
    finally:
        client.close()
        _restore_app_state(prev_auth_required, prev_bound_host)

    assert response.status_code == 200
    payload = response.json()
    assert payload["total"] == 1
    assert payload["scanned_messages"] == 1
    assert len(message_calls) == 1
