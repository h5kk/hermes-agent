import { AlertTriangle, PowerOff, Radio, Wifi, WifiOff } from "lucide-react";
import type { PlatformStatus } from "@/lib/api";
import { isoTimeAgo } from "@/lib/utils";
import { useI18n } from "@/i18n";

const GLASS_OUTER = {
  borderRadius: "1.5rem",
  background: "rgba(255,255,255,0.04)",
  backdropFilter: "blur(40px)",
  WebkitBackdropFilter: "blur(40px)",
  boxShadow: [
    "inset 0 0 0 0.5px rgba(255,255,255,0.55)",
    "inset 0 1px 0 rgba(255,255,255,0.75)",
    "inset 0 -1px 0 rgba(0,0,0,0.12)",
    "0 24px 48px rgba(0,0,0,0.50)",
    "0 6px 16px rgba(0,0,0,0.28)",
  ].join(", "),
};
const GLASS_INNER = {
  position: "relative" as const,
  overflow: "hidden" as const,
};

const BADGE_STYLES: Record<string, { bg: string; color: string; border: string }> = {
  success:     { bg: "rgba(50,215,75,0.18)",   color: "#32D74B", border: "1px solid rgba(50,215,75,0.35)"   },
  warning:     { bg: "rgba(255,159,10,0.18)",  color: "#FF9F0A", border: "1px solid rgba(255,159,10,0.35)"  },
  destructive: { bg: "rgba(255,69,58,0.18)",   color: "#FF453A", border: "1px solid rgba(255,69,58,0.35)"   },
  outline:     { bg: "rgba(255,255,255,0.08)", color: "rgba(200,190,255,0.72)", border: "1px solid rgba(255,255,255,0.18)" },
};

const ICON_COLORS: Record<string, string> = {
  connected: "#32D74B",
  fatal: "#FF453A",
  disabled: "rgba(200,190,255,0.40)",
  disconnected: "#FF9F0A",
};

export function PlatformsCard({ platforms }: PlatformsCardProps) {
  const { t } = useI18n();
  const stateLabel: Record<string, string> = {
    connected: t.status.connected,
    disconnected: t.status.disconnected,
    disabled: t.status.disabled ?? "Disabled",
    fatal: t.status.error,
  };
  const stateTone: Record<string, string> = {
    connected: "success",
    disconnected: "warning",
    disabled: "outline",
    fatal: "destructive",
  };

  return (
    <div style={{ ...GLASS_OUTER, ...GLASS_INNER }}>
      <div aria-hidden style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 55% 35% at 5% 0%, rgba(255,255,255,0.22) 0%, transparent 50%)", pointerEvents: "none" }} />
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          padding: "16px 20px 14px",
          borderBottom: "1px solid rgba(255,255,255,0.10)",
        }}
      >
        <Radio style={{ width: 18, height: 18, color: "#0A84FF", flexShrink: 0 }} />
        <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: "-0.022em", color: "rgba(240,236,255,0.96)" }}>
          {t.status.connectedPlatforms}
        </span>
      </div>

      {/* Platform rows */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "12px 16px 16px" }}>
        {platforms.map(([name, info]) => {
          const tone = stateTone[info.state] ?? "outline";
          const label = stateLabel[info.state] ?? info.state;
          const badge = BADGE_STYLES[tone] ?? BADGE_STYLES.outline;
          const iconColor = ICON_COLORS[info.state] ?? "#FF9F0A";
          const IconComponent =
            info.state === "connected" ? Wifi
            : info.state === "fatal" ? AlertTriangle
            : info.state === "disabled" ? PowerOff
            : WifiOff;

          return (
            <div
              key={name}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "10px 14px",
                borderRadius: "0.875rem",
                background: "rgba(255,255,255,0.07)",
                boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.18), inset 0 1px 0 rgba(255,255,255,0.32)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                <IconComponent style={{ width: 16, height: 16, flexShrink: 0, color: iconColor }} />
                <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                  <span style={{ fontSize: 14, fontWeight: 500, letterSpacing: "-0.015em", color: "rgba(235,230,255,0.95)", textTransform: "capitalize", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {name}
                  </span>
                  {info.error_message && (
                    <span style={{ fontSize: 12, color: info.state === "disabled" ? "rgba(200,190,255,0.45)" : "#FF453A" }}>
                      {info.error_message}
                    </span>
                  )}
                  {info.updated_at && (
                    <span style={{ fontSize: 12, color: "rgba(190,180,240,0.50)" }}>
                      {t.status.lastUpdate}: {isoTimeAgo(info.updated_at)}
                    </span>
                  )}
                </div>
              </div>

              {/* Status pill */}
              <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: "0.5rem", flexShrink: 0, background: badge.bg, border: badge.border }}>
                {tone === "success" && (
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#32D74B", flexShrink: 0, animation: "pulse 2s infinite" }} />
                )}
                <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: "-0.01em", color: badge.color }}>
                  {label}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface PlatformsCardProps {
  platforms: [string, PlatformStatus][];
}
