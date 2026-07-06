import type React from "react";
import { useTheme } from "@/themes";

interface GlassThemeConfig {
  blobs: string | null;
  sidebarBg: string;
  sidebarBorder: string;
  sidebarShadow: string;
}

const GLASS_CONFIG: Record<string, GlassThemeConfig> = {
  "liquid-glass": {
    blobs: null,
    sidebarBg: "rgba(0,0,0,0.28)",
    sidebarBorder: "1px solid rgba(255,255,255,0.10)",
    sidebarShadow: "inset -1px 0 0 rgba(255,255,255,0.06)",
  },
  "visionos": {
    blobs: [
      "radial-gradient(ellipse 140% 120% at 5% 10%,  rgba(225, 148, 18, 0.92) 0%, transparent 65%)",
      "radial-gradient(ellipse 100% 110% at 98% 2%,  rgba(200, 115, 12, 0.88) 0%, transparent 62%)",
      "radial-gradient(ellipse 110%  90% at 50% 108%, rgba(42, 118, 200, 0.82) 0%, transparent 65%)",
      "radial-gradient(ellipse  85%  95% at 85% 65%,  rgba(230, 158, 28, 0.85) 0%, transparent 58%)",
    ].join(", "),
    sidebarBg: "rgba(155, 110, 40, 0.07)",
    sidebarBorder: "1px solid rgba(255, 235, 170, 0.12)",
    sidebarShadow: [
      "0 0 0 1px rgba(255,255,255,0.08) inset",
      "0 1px 0 0 rgba(255,255,255,0.42) inset",
      "0 -1px 0 0 rgba(0,0,0,0.16) inset",
    ].join(", "),
  },
};

export function GlassScrim() {
  const { themeName } = useTheme();
  const config = GLASS_CONFIG[themeName];
  if (!config || !config.blobs) return null;

  return (
    <div
      aria-hidden
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2,
        pointerEvents: "none",
        background: config.blobs,
      }}
    />
  );
}

export function getGlassSidebarStyle(themeName: string): React.CSSProperties {
  const config = GLASS_CONFIG[themeName];
  if (!config) return {};
  // Smoked-glass sidebar: gradient shows through, dark enough for light sidebar text
  if (themeName === "liquid-glass") {
    return {
      backdropFilter: "blur(40px) saturate(180%) brightness(0.55)",
      WebkitBackdropFilter: "blur(40px) saturate(180%) brightness(0.55)",
      background: config.sidebarBg,
      borderRight: config.sidebarBorder,
      boxShadow: config.sidebarShadow,
    };
  }
  return {
    backdropFilter: "blur(32px) saturate(140%) brightness(1.12)",
    WebkitBackdropFilter: "blur(32px) saturate(140%) brightness(1.12)",
    background: config.sidebarBg,
    borderRight: config.sidebarBorder,
    boxShadow: config.sidebarShadow,
  };
}
