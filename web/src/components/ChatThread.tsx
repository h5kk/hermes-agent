/**
 * ChatThread — renders a session's conversation as styled chat bubbles.
 *
 * Polls `GET /api/sessions/{id}/messages` every 3.5 s so the view stays
 * live while the agent is responding in the Terminal tab. Uses the existing
 * Markdown component for assistant content.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@nous-research/ui/ui/components/button";
import { Spinner } from "@nous-research/ui/ui/components/spinner";
import { AlertCircle, Bot, RefreshCw, User, Wrench } from "lucide-react";

import { Markdown } from "@/components/Markdown";
import { api, type SessionMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

interface ChatThreadProps {
  sessionId: string | null;
  profile?: string;
  className?: string;
}

const POLL_MS = 3500;

export function ChatThread({ sessionId, profile, className }: ChatThreadProps) {
  const [messages, setMessages] = useState<SessionMessage[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const reqRef = useRef(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastMessageKeyRef = useRef<string | null>(null);

  const load = useCallback(
    (id: string, isInitial = false) => {
      const myReq = ++reqRef.current;
      if (isInitial) setLoading(true);
      api
        .getSessionMessages(id, profile)
        .then((res) => {
          if (reqRef.current !== myReq) return;
          setMessages(res.messages);
          setError(null);
          const visible = res.messages.filter(
            (message) =>
              (message.role === "user" || message.role === "assistant") &&
              message.content,
          );
          const lastMessage = visible.at(-1);
          const lastMessageKey = lastMessage
            ? `${lastMessage.role}:${lastMessage.timestamp ?? ""}:${lastMessage.content ?? ""}`
            : null;
          if (isInitial || lastMessageKey !== lastMessageKeyRef.current) {
            lastMessageKeyRef.current = lastMessageKey;
            requestAnimationFrame(() =>
              bottomRef.current?.scrollIntoView({
                behavior: isInitial ? "instant" : "smooth",
                block: "end",
              }),
            );
          }
        })
        .catch((e: Error) => {
          if (reqRef.current !== myReq) return;
          setError(e.message || "Failed to load messages");
        })
        .finally(() => {
          if (reqRef.current === myReq) setLoading(false);
        });
    },
    [profile],
  );

  useEffect(() => {
    if (!sessionId) {
      setMessages(null);
      setError(null);
      lastMessageKeyRef.current = null;
      return;
    }

    lastMessageKeyRef.current = null;
    load(sessionId, true);

    pollRef.current = setInterval(() => load(sessionId), POLL_MS);
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [sessionId, load]);

  if (!sessionId) {
    return (
      <div
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-3 text-text-tertiary",
          className,
        )}
      >
        <Bot className="h-9 w-9 opacity-25" />
        <p className="text-sm">Select a session or start a new chat.</p>
      </div>
    );
  }

  if (loading && messages === null) {
    return (
      <div
        className={cn(
          "flex flex-1 items-center justify-center gap-2 text-sm text-text-secondary",
          className,
        )}
      >
        <Spinner />
        <span>Loading conversation…</span>
      </div>
    );
  }

  if (error && messages === null) {
    return (
      <div
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-3",
          className,
        )}
      >
        <AlertCircle className="h-5 w-5 text-destructive" />
        <p className="text-sm text-destructive">{error}</p>
        <Button
          size="sm"
          outlined
          onClick={() => load(sessionId, true)}
          prefix={<RefreshCw />}
        >
          Retry
        </Button>
      </div>
    );
  }

  const visible = (messages ?? []).filter(
    (m) => (m.role === "user" || m.role === "assistant") && m.content,
  );

  if (visible.length === 0) {
    return (
      <div
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-2 text-text-tertiary",
          className,
        )}
      >
        <Bot className="h-9 w-9 opacity-25" />
        <p className="text-sm">No messages yet.</p>
        <p className="text-xs opacity-50">Switch to Terminal to start chatting.</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-1 flex-col overflow-y-auto px-4 py-4 gap-4 scroll-smooth",
        className,
      )}
    >
      {visible.map((msg, i) => (
        <ChatBubble key={i} msg={msg} />
      ))}
      <div ref={bottomRef} className="h-px shrink-0" />
    </div>
  );
}

function ChatBubble({ msg }: { msg: SessionMessage }) {
  const isUser = msg.role === "user";
  const toolCalls = msg.tool_calls ?? [];

  if (isUser) {
    return (
      <div className="flex items-end justify-end gap-2">
        <div
          className={cn(
            "max-w-[82%] rounded-2xl rounded-tr-sm px-4 py-2.5",
            "bg-primary/15 text-foreground text-sm leading-relaxed",
          )}
        >
          {msg.content}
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
        {msg.content && (
          <div
            className={cn(
              "max-w-[92%] rounded-2xl rounded-tl-sm px-4 py-3",
              "bg-card/70 border border-white/10 text-sm",
            )}
          >
            <Markdown content={msg.content} />
          </div>
        )}
        {toolCalls.length > 0 && (
          <div className="flex flex-wrap gap-1 pl-1">
            {toolCalls.map((tc) => (
              <div
                key={tc.id}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/50 px-2 py-0.5 text-[0.6rem] text-text-secondary"
              >
                <Wrench className="h-2.5 w-2.5 shrink-0 text-primary/50" />
                <span className="font-mono">{tc.function.name}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
