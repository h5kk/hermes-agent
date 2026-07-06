/**
 * ChatSessionList — conversation switcher with date grouping and source colors.
 *
 * Sits in the left sidebar on the Chat page. Lists recent sessions grouped by
 * date (Today / Yesterday / This Week / Earlier) with colored dots per source.
 * Navigation-only: delete / rename / export live on the Sessions page.
 */

import { Button } from "@nous-research/ui/ui/components/button";
import { ListItem } from "@nous-research/ui/ui/components/list-item";
import { Spinner } from "@nous-research/ui/ui/components/spinner";
import { AlertCircle, MessageSquarePlus, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useI18n } from "@/i18n";
import { api, type SessionInfo } from "@/lib/api";
import { cn, timeAgo } from "@/lib/utils";

const SESSION_LIMIT = 30;
const SESSION_REFRESH_MS = 4_000;

interface ChatSessionListProps {
  activeSessionId: string | null;
  profile?: string;
  className?: string;
  onPicked?: () => void;
  onNewChat?: () => void;
}

const MS_DAY = 86_400_000;

// Source → dot color, using Apple system accent colors.
// cli gets no dot — it's the default/quiet source.
const SOURCE_DOT: Record<string, string> = {
  telegram: "#0A84FF",
  discord: "#BF5AF2",
  slack: "#32D74B",
  whatsapp: "#32D74B",
  cron: "#FF9F0A",
  api: "#BF5AF2",
};

function rowLabel(session: SessionInfo, untitled: string): string {
  const title = session.title?.trim();
  if (title && title !== "Untitled") return title;
  const preview = session.preview?.trim();
  if (preview) return preview;
  return untitled;
}

export function ChatSessionList({
  activeSessionId,
  profile,
  className,
  onPicked,
  onNewChat,
}: ChatSessionListProps) {
  const { t } = useI18n();
  const [, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState<SessionInfo[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const scopeKey = profile ?? "";
  const reqRef = useRef(0);

  const load = useCallback((showSpinner = true) => {
    const myReq = ++reqRef.current;
    if (showSpinner) setLoading(true);
    if (showSpinner) setError(null);
    api
      .getSessions(SESSION_LIMIT, 0, scopeKey, "recent")
      .then((res) => {
        if (reqRef.current !== myReq) return;
        setSessions(res.sessions);
      })
      .catch((e: Error) => {
        if (reqRef.current !== myReq) return;
        setError(e.message || "failed to load sessions");
      })
      .finally(() => {
        if (reqRef.current === myReq && showSpinner) setLoading(false);
      });
  }, [scopeKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load, reloadNonce]);

  useEffect(() => {
    const id = window.setInterval(() => load(false), SESSION_REFRESH_MS);
    const onFocus = () => load(false);
    const onVisibility = () => {
      if (document.visibilityState === "visible") load(false);
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load]);

  const reload = useCallback(() => setReloadNonce((n) => n + 1), []);

  const pick = useCallback(
    (id: string) => {
      onPicked?.();
      if (id === activeSessionId) return;
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("resume", id);
          return next;
        },
        { replace: false },
      );
    },
    [activeSessionId, onPicked, setSearchParams],
  );

  const startNew = useCallback(() => {
    onPicked?.();
    if (onNewChat) {
      onNewChat();
      return;
    }
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("resume");
        return next;
      },
      { replace: false },
    );
  }, [onNewChat, onPicked, setSearchParams]);

  const content = useMemo(() => {
    if (loading && sessions === null) {
      return (
        <div className="flex items-center justify-center gap-2 px-2 py-6 text-xs text-text-secondary">
          <Spinner /> {t.common.loading}
        </div>
      );
    }
    if (error) {
      return (
        <div className="flex flex-col items-start gap-2 px-2 py-4 text-xs">
          <div className="flex items-start gap-2 text-[#FF453A]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="wrap-break-word">{error}</span>
          </div>
          <Button size="sm" outlined onClick={reload} prefix={<RefreshCw />}>
            {t.common.retry}
          </Button>
        </div>
      );
    }
    if (!sessions || sessions.length === 0) {
      return (
        <div className="px-2 py-6 text-center text-xs text-text-secondary">
          {t.sessions.noSessions}
        </div>
      );
    }

    const rows: React.ReactNode[] = [];
    let insertedOlderDivider = false;
    const now = Date.now();
    for (const [index, s] of sessions.entries()) {
      if (!insertedOlderDivider && now - s.last_active > MS_DAY) {
        insertedOlderDivider = true;
        rows.push(
          <div
            key="older-than-day-divider"
            aria-hidden
            className="my-2 h-px bg-gradient-to-r from-transparent via-border to-transparent"
          />,
        );
      }

      const isActive = s.id === activeSessionId;
      const dotColor = s.source && s.source !== "cli" ? SOURCE_DOT[s.source] : undefined;

      rows.push(
        <ListItem
          key={s.id}
          onClick={() => pick(s.id)}
          aria-current={isActive ? "true" : undefined}
          className={cn(
            "flex-col items-start gap-0.5 rounded-xl px-2.5 py-2",
            "normal-case tracking-normal transition-all duration-200 ease-out",
            isActive
              ? "border border-[#0A84FF]/40 bg-[#0A2F5A] text-foreground"
              : "bg-card text-text-secondary hover:bg-muted hover:text-foreground",
          )}
          style={{ animation: `chat-session-row-in 180ms ease-out ${Math.min(index, 8) * 18}ms both` }}
        >
          <span className="w-full truncate text-[0.9375rem] font-medium">
            {rowLabel(s, t.sessions.untitledSession)}
          </span>
          <span className="flex w-full items-center gap-1.5 text-[0.8125rem] text-text-secondary">
            {dotColor && (
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: dotColor }}
                aria-hidden
              />
            )}
            <span>{timeAgo(s.last_active)}</span>
            {s.message_count > 0 && (
              <>
                <span aria-hidden>·</span>
                <span>{s.message_count} msgs</span>
              </>
            )}
            {s.source && s.source !== "cli" && (
              <>
                <span aria-hidden>·</span>
                <span className="truncate">{s.source}</span>
              </>
            )}
          </span>
        </ListItem>,
      );
    }

    return <div className="flex flex-col gap-0.5">{rows}</div>;
  }, [activeSessionId, error, loading, pick, reload, sessions, t]);

  return (
    <aside
      className={cn(
        "flex h-full w-full min-w-0 shrink-0 flex-col overflow-hidden rounded-[18px] bg-background text-foreground",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 px-2 pb-2">
        <span className="text-xs font-medium text-text-tertiary">
          {t.sessions.title}
        </span>
        <Button
          ghost
          size="icon"
          onClick={reload}
          aria-label={t.common.refresh}
          title={t.common.refresh}
          className="text-text-secondary hover:text-foreground"
        >
          <RefreshCw className={cn(loading && "animate-spin")} />
        </Button>
      </div>

      <Button
        outlined
        size="sm"
        onClick={startNew}
        prefix={<MessageSquarePlus />}
        className="mx-2 mb-2 justify-center"
      >
        {t.sessions.newChat}
      </Button>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-1 pb-1">
        {content}
      </div>
    </aside>
  );
}
