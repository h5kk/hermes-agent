import type { DashboardTheme, ThemeTypography, ThemeLayout } from "./types";

/**
 * Built-in dashboard themes.
 *
 * Each theme defines its own palette, typography, and layout so switching
 * themes produces visible changes beyond just color — fonts, density, and
 * corner-radius all shift to match the theme's personality.
 *
 * Theme names must stay in sync with the backend's
 * `_BUILTIN_DASHBOARD_THEMES` list in `hermes_cli/web_server.py`.
 */

// ---------------------------------------------------------------------------
// Shared typography / layout presets
// ---------------------------------------------------------------------------

/** Default system stack — neutral, safe fallback for every platform. */
const SYSTEM_SANS =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const SYSTEM_MONO =
  'ui-monospace, "SF Mono", "Cascadia Mono", Menlo, Consolas, monospace';

const DEFAULT_TYPOGRAPHY: ThemeTypography = {
  fontSans: SYSTEM_SANS,
  fontMono: SYSTEM_MONO,
  baseSize: "15px",
  lineHeight: "1.55",
  letterSpacing: "0",
};

const DEFAULT_LAYOUT: ThemeLayout = {
  radius: "0.5rem",
  density: "comfortable",
};

// ---------------------------------------------------------------------------
// Themes
// ---------------------------------------------------------------------------

export const defaultTheme: DashboardTheme = {
  name: "default",
  label: "Hermes Teal",
  description: "Classic dark teal — the canonical Hermes look",
  palette: {
    background: { hex: "#041c1c", alpha: 1 },
    midground: { hex: "#ffe6cb", alpha: 1 },
    foreground: { hex: "#ffffff", alpha: 0 },
    warmGlow: "rgba(255, 189, 56, 0.35)",
    noiseOpacity: 1,
  },
  typography: DEFAULT_TYPOGRAPHY,
  layout: DEFAULT_LAYOUT,
  terminalBackground: "#000000",
};

export const midnightTheme: DashboardTheme = {
  name: "midnight",
  label: "Midnight",
  description: "Deep blue-violet with cool accents",
  palette: {
    background: { hex: "#0a0a1f", alpha: 1 },
    midground: { hex: "#d4c8ff", alpha: 1 },
    foreground: { hex: "#ffffff", alpha: 0 },
    warmGlow: "rgba(167, 139, 250, 0.32)",
    noiseOpacity: 0.8,
  },
  typography: {
    ...DEFAULT_TYPOGRAPHY,
    fontSans: `"Inter", ${SYSTEM_SANS}`,
    fontMono: `"JetBrains Mono", ${SYSTEM_MONO}`,
    fontUrl:
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap",
    letterSpacing: "-0.005em",
  },
  layout: {
    ...DEFAULT_LAYOUT,
    radius: "0.75rem",
  },
};

export const emberTheme: DashboardTheme = {
  name: "ember",
  label: "Ember",
  description: "Warm crimson and bronze — forge vibes",
  palette: {
    background: { hex: "#1a0a06", alpha: 1 },
    midground: { hex: "#ffd8b0", alpha: 1 },
    foreground: { hex: "#ffffff", alpha: 0 },
    warmGlow: "rgba(249, 115, 22, 0.38)",
    noiseOpacity: 1,
  },
  typography: {
    ...DEFAULT_TYPOGRAPHY,
    fontSans: `"Spectral", Georgia, "Times New Roman", serif`,
    fontMono: `"IBM Plex Mono", ${SYSTEM_MONO}`,
    fontUrl:
      "https://fonts.googleapis.com/css2?family=Spectral:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;700&display=swap",
  },
  layout: {
    ...DEFAULT_LAYOUT,
    radius: "0.25rem",
  },
  colorOverrides: {
    destructive: "#c92d0f",
    warning: "#f97316",
  },
};

export const monoTheme: DashboardTheme = {
  name: "mono",
  label: "Mono",
  description: "Clean grayscale — minimal and focused",
  palette: {
    background: { hex: "#0e0e0e", alpha: 1 },
    midground: { hex: "#eaeaea", alpha: 1 },
    foreground: { hex: "#ffffff", alpha: 0 },
    warmGlow: "rgba(255, 255, 255, 0.1)",
    noiseOpacity: 0.6,
  },
  typography: {
    ...DEFAULT_TYPOGRAPHY,
    fontSans: `"IBM Plex Sans", ${SYSTEM_SANS}`,
    fontMono: `"IBM Plex Mono", ${SYSTEM_MONO}`,
    fontUrl:
      "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap",
  },
  layout: {
    ...DEFAULT_LAYOUT,
    radius: "0",
  },
};

export const cyberpunkTheme: DashboardTheme = {
  name: "cyberpunk",
  label: "Cyberpunk",
  description: "Neon green on black — matrix terminal",
  palette: {
    background: { hex: "#040608", alpha: 1 },
    midground: { hex: "#9bffcf", alpha: 1 },
    foreground: { hex: "#ffffff", alpha: 0 },
    warmGlow: "rgba(0, 255, 136, 0.22)",
    noiseOpacity: 1.2,
  },
  typography: {
    ...DEFAULT_TYPOGRAPHY,
    fontSans: `"Share Tech Mono", "JetBrains Mono", ${SYSTEM_MONO}`,
    fontMono: `"Share Tech Mono", "JetBrains Mono", ${SYSTEM_MONO}`,
    fontUrl:
      "https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=JetBrains+Mono:wght@400;700&display=swap",
  },
  layout: {
    ...DEFAULT_LAYOUT,
    radius: "0",
  },
  colorOverrides: {
    success: "#00ff88",
    warning: "#ffd700",
    destructive: "#ff0055",
  },
};

export const roseTheme: DashboardTheme = {
  name: "rose",
  label: "Rosé",
  description: "Soft pink and warm ivory — easy on the eyes",
  palette: {
    background: { hex: "#1a0f15", alpha: 1 },
    midground: { hex: "#ffd4e1", alpha: 1 },
    foreground: { hex: "#ffffff", alpha: 0 },
    warmGlow: "rgba(249, 168, 212, 0.3)",
    noiseOpacity: 0.9,
  },
  typography: {
    ...DEFAULT_TYPOGRAPHY,
    fontSans: `"Fraunces", Georgia, serif`,
    fontMono: `"DM Mono", ${SYSTEM_MONO}`,
    fontUrl:
      "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=DM+Mono:wght@400;500&display=swap",
  },
  layout: {
    ...DEFAULT_LAYOUT,
    radius: "1rem",
  },
};

/**
 * Nous Blue — the inverted "light mode" Hermes look, ported from the
 * LENS_5I overlay preset in `@nous-research/ui`.
 *
 * Unlike the other built-ins (which paint dark color directly on the
 * canvas), this theme relies on `<Backdrop />`'s foreground inversion
 * layer: an opaque white sheet at z-200 with `mix-blend-mode: difference`
 * that flips the entire stack below it. Authoring colors stay dark
 * (`#170d02` brown background, `#FFAC02` orange midground), and the
 * inversion converts them to their visual complements at paint time —
 * the orange midground reads as #0053FD Nous-blue on screen, against a
 * cream `#E8F2FD` canvas.
 *
 * Note on bg blend mode: the DS Lens uses `multiply` for LENS_5I because
 * nousnet-web's <body> is white; hermes-agent's App root is `bg-black`,
 * so we leave the bg layer's blend mode at the `difference` default —
 * `difference(#170d02, #000)` passes the bg through unchanged, and the
 * subsequent FG-difference layer then inverts it to cream. Using
 * `multiply` here would collapse the bg to pure black against the
 * `bg-black` root and produce a plain-white canvas instead of the
 * intended cream-blue.
 *
 * Source of truth for the palette: `design-language/src/ui/components/
 * overlays/lens.ts` (LENS_5I export).
 */
export const nousBlueTheme: DashboardTheme = {
  name: "nous-blue",
  label: "Nous Blue",
  description: "Light mode — vivid Nous-blue accents on cream canvas",
  palette: {
    background: { hex: "#170d02", alpha: 1 },
    midground: { hex: "#FFAC02", alpha: 1 },
    foreground: { hex: "#FFFFFF", alpha: 1 },
    // Same warm-amber as nousnet-web's overlay glow; after the FG
    // inversion it reads as a cool ultraviolet vignette in the top-left.
    warmGlow: "rgba(255, 172, 2, 0.18)",
    // Noise sits above the FG inversion and is NOT flipped, so a softer
    // multiplier keeps it from speckling over the bright post-inversion
    // canvas.
    noiseOpacity: 0.4,
  },
  typography: DEFAULT_TYPOGRAPHY,
  layout: DEFAULT_LAYOUT,
  // Inverted page: the embedded terminal is below the FG layer too, so
  // a `#000000` source paints as visual white — i.e. a proper light-mode
  // terminal pane. xterm picks lighter palette colors against the "black"
  // canvas, which then read as dark text on screen post-inversion.
  terminalBackground: "#000000",
  componentStyles: {
    backdrop: {
      // Lower than LENS_5I.Lens.fillerOpacity (0.06). The filler texture
      // gets amplified post-inversion: small variations against the deep
      // `#170d02` source bg are barely visible, but those same variations
      // against the bright `#E8F2FD` post-inversion canvas read as a
      // heavy cloud/marble pattern — especially on near-empty pages
      // (loading spinners, blank states). 0.02 keeps subtle grain
      // without overwhelming the canvas.
      fillerOpacity: "0.02",
    },
  },
  // Pre-invert absolute-hex tokens so they read as their familiar colors
  // through the FG difference layer. e.g. source #04D3C9 (cyan) is what
  // gets painted, and `255 - channel` flips it to #FB2C36 (red) on screen.
  // Without these, the default destructive/success/warning tokens would
  // appear as their unintuitive complements.
  colorOverrides: {
    destructive: "#04d3c9",
    destructiveForeground: "#000000",
    success: "#b5217f",
    warning: "#0042c7",
  },
  // Pre-inverted data-series accents for the Analytics/Models token
  // charts. The defaults (#ffe6cb cream + #34d399 emerald) would render
  // through the FG difference layer as dark navy + hot-coral on the
  // bright Nous-blue canvas — the coral is the "red" users see for
  // Output values without these overrides. Source → on-screen:
  //   Input:  #ffe6cb → #001934 (dark navy)        ← unchanged
  //   Output: #ffac02 → #0053fd (vivid Nous-blue)  ← brand accent
  // Input keeps the cream source so it stays a neutral, low-contrast
  // dark-blue against the cream canvas; output paints as the brand
  // Nous-blue so the "primary" series in token-flow charts reads as
  // the highlight color, matching the rest of the inverted UI chrome.
  seriesColors: {
    inputTokenAccent: "#ffe6cb",
    outputTokenAccent: "#ffac02",
  },
  // Explicit picker swatch — the raw palette hex (`#170d02`, `#FFAC02`,
  // amber rgba) doesn't reflect what users see after the FG inversion,
  // so we paint the post-inversion visual triplet directly:
  //   white → vivid Nous-blue → cream/light-blue
  // matching the actual on-screen rendering of the theme.
  swatchColors: ["#FFFFFF", "#0053FD", "#E8F2FD"],
};

/**
 * Same look as ``defaultTheme`` but with a larger root font size, looser
 * line-height, and ``spacious`` density so every rem-based size in the
 * dashboard scales up. For users who find the default 15px UI too dense.
 */
export const defaultLargeTheme: DashboardTheme = {
  name: "default-large",
  label: "Hermes Teal (Large)",
  description: "Hermes Teal with bigger fonts and roomier spacing",
  palette: defaultTheme.palette,
  typography: {
    ...DEFAULT_TYPOGRAPHY,
    baseSize: "18px",
    lineHeight: "1.65",
  },
  layout: {
    ...DEFAULT_LAYOUT,
    density: "spacious",
  },
};

/**
 * visionOS — translucent "liquid glass" cards floating over a depth
 * wallpaper, ported from `Nezz/homeassistant-visionos-theme`.
 *
 * Design language (themes/visionos.yaml):
 *   - Glass surfaces: rgba fills + `backdrop-filter: blur(20px)`, 0 border,
 *     20px radius, signature inset-highlight + soft drop shadow.
 *   - Full-bleed fixed wallpaper (night.jpg), panels translucent over it.
 *   - Apple system colors (systemBlue #0A84FF interactive, system palette).
 *   - SF Pro typography → `-apple-system` first, self-hosted Inter fallback.
 *
 * Implementation note: most of the look is driven from this preset's
 * `colorOverrides` (translucent shadcn surface tokens) + `customCSS` (glass
 * blur, wallpaper, iOS-card sidebar). customCSS is injected only while this
 * theme is active and removed on switch, so it's fully self-contained and
 * survives `hermes update` as long as this preset file does. Component-level
 * rebuilds (handled separately) cover what CSS can't reach.
 */
const GLASS_SHADOW =
  "0.5px 0.5px 1px 0px rgba(255,255,255,0.40) inset, " +
  "-0.5px -0.5px 1px 0px rgba(255,255,255,0.10) inset, " +
  "0px 1px 2px 0px rgba(0,0,0,0.10), 0px 8px 24px -8px rgba(0,0,0,0.45)";

const VISIONOS_SANS =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", ' +
  '"Inter", system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const VISIONOS_MONO =
  '"SF Mono", ui-monospace, "JetBrains Mono", "Cascadia Code", Menlo, Consolas, monospace';

const VISIONOS_CSS = `
/* ===== visionOS theme — liquid glass over a depth wallpaper ===== */

/* 0. Crisp SF-style text rendering + Inter feature set. */
html, body, button, input, textarea, select, [class*="font-mondwest"], [class*="font-display"] {
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
  font-feature-settings: "cv01","cv02","cv03","cv04","cv11","ss01","ss03";
}
/* 0b. De-Hermes ALL display text. The DS declares its display fonts as CSS
   VARS — --font-mondwest:'Mondwest', --font-rules-compressed:'Rules Compressed',
   --font-rules-expanded:'Rules Expanded', --font-sans:'Collapse' — and the
   text-display / mondwest / rules utilities resolve to them. Override the
   variables at the root so every heading/chip/label renders SF/Inter. */
:root, [data-layout-variant], [data-radix-popper-content-wrapper],
[role="dialog"], [role="listbox"], [role="menu"] {
  --font-mondwest: ${JSON.stringify(VISIONOS_SANS).slice(1, -1)} !important;
  --font-rules-compressed: ${JSON.stringify(VISIONOS_SANS).slice(1, -1)} !important;
  --font-rules-expanded: ${JSON.stringify(VISIONOS_SANS).slice(1, -1)} !important;
  --font-sans: ${JSON.stringify(VISIONOS_SANS).slice(1, -1)} !important;
}
[class*="font-mondwest"], [class*="font-display"], [class*="text-display"],
[class*="font-courier"], [class*="font-rules"], [class*="font-collapse"] {
  font-family: ${JSON.stringify(VISIONOS_SANS).slice(1, -1)} !important;
  letter-spacing: 0 !important;
  text-transform: none !important;
}
[data-layout-variant] [class*="tracking-"] {
  letter-spacing: 0 !important;
}

/* 1. Full-bleed wallpaper at the very back; panels are translucent over it. */
html {
  background:
    var(--theme-asset-bg, url("/visionos/night.jpg")) center / cover no-repeat fixed,
    #191816 !important;
}
/* The app shell is hardcoded bg-black; clear it so the wallpaper shows. A
   darkening scrim over the wallpaper lifts text contrast (readability) —
   kept strong so bright (daytime) wallpapers don't wash out content. */
[data-layout-variant] { background-color: rgba(8,8,11,0.68) !important; }
/* Extra dimming behind the scrolling main content (right of the rail). */
main, [data-layout-variant] > div { background-color: transparent; }

/* 2. Neutralise the legacy <Backdrop/> layers (they assume blend-mode
   compositing over a flat canvas; over a real photo they'd distort it). */
.pointer-events-none.fixed.inset-0.z-\\[1\\],
.pointer-events-none.fixed.inset-0.z-\\[2\\] { display: none !important; }

/* 3. Liquid-glass surfaces — darker, more opaque glass for readability. */
[data-slot="card"],
.bg-card, .bg-popover, .bg-secondary, .bg-muted, .bg-accent,
[class*="bg-card/"], [class*="bg-background/"], [class*="bg-background-base/"],
[class*="bg-muted/"], [class*="bg-secondary/"], [class*="bg-popover/"],
[role="dialog"], [role="menu"], [role="listbox"], [data-radix-popper-content-wrapper] > * {
  backdrop-filter: blur(22px) saturate(150%);
  -webkit-backdrop-filter: blur(22px) saturate(150%);
}
[data-slot="card"], .bg-card, [role="dialog"] > .bg-card, [role="dialog"]:not(.fixed) {
  box-shadow: ${JSON.stringify(GLASS_SHADOW).slice(1, -1)};
  border-color: rgba(255,255,255,0.12) !important;
  border-radius: 20px;
}
[role="dialog"].fixed {
  border-radius: 0 !important;
  box-shadow: none !important;
}

/* 4. Sidebar → translucent rail with iOS "cards" per row, colored icons,
   and clean SF text (drop the Hermes display font + uppercase). */
#app-sidebar {
  background: rgba(22,22,27,0.82) !important;
  backdrop-filter: blur(28px) saturate(150%);
  -webkit-backdrop-filter: blur(28px) saturate(150%);
  border-right: 1px solid rgba(255,255,255,0.06) !important;
}
#app-sidebar [class*="font-mondwest"],
#app-sidebar [class*="font-display"],
#app-sidebar nav a,
#app-sidebar a {
  font-family: ${JSON.stringify(VISIONOS_SANS).slice(1, -1)} !important;
  text-transform: none !important;
  letter-spacing: 0 !important;
  font-weight: 510 !important;
}
/* Each nav row becomes a rounded translucent card. */
#app-sidebar nav a {
  margin: 2px 8px !important;
  padding: 9px 12px !important;
  border-radius: 14px !important;
  transition: background-color 160ms ease, box-shadow 160ms ease;
}
#app-sidebar nav a:hover { background: rgba(255,255,255,0.10) !important; }
#app-sidebar nav a.active,
#app-sidebar nav a[aria-current="page"] {
  background: rgba(255,255,255,0.16) !important;
  box-shadow: ${JSON.stringify(GLASS_SHADOW).slice(1, -1)};
}
#app-sidebar nav a > span.absolute { display: none !important; }
#app-sidebar [class*="border-t"] { border-top-color: rgba(255,255,255,0.06) !important; }

/* iOS-style colored icons — cycle the Apple system palette per nav row. */
#app-sidebar nav li:nth-child(10n+1) a svg { color: #0A84FF !important; }
#app-sidebar nav li:nth-child(10n+2) a svg { color: #32D74B !important; }
#app-sidebar nav li:nth-child(10n+3) a svg { color: #FF9F0A !important; }
#app-sidebar nav li:nth-child(10n+4) a svg { color: #FF375F !important; }
#app-sidebar nav li:nth-child(10n+5) a svg { color: #BF5AF2 !important; }
#app-sidebar nav li:nth-child(10n+6) a svg { color: #6AC4DC !important; }
#app-sidebar nav li:nth-child(10n+7) a svg { color: #FF453A !important; }
#app-sidebar nav li:nth-child(10n+8) a svg { color: #5E5CE6 !important; }
#app-sidebar nav li:nth-child(10n+9) a svg { color: #FFD60A !important; }
#app-sidebar nav li:nth-child(10n)   a svg { color: #5AC8F5 !important; }

/* 6. Inputs / buttons — glass, rounded, systemBlue focus ring. */
input, textarea, select, [data-slot="input"] {
  background: rgba(255,255,255,0.08) !important;
  border-color: rgba(255,255,255,0.14) !important;
  border-radius: 12px !important;
}
textarea, select, pre, code, iframe, details, fieldset,
[class*="border"][class*="bg-background"],
[class*="border"][class*="bg-muted"],
[class*="border"][class*="bg-secondary"] {
  border-radius: 12px !important;
}
pre, code, kbd, samp {
  overflow-wrap: anywhere;
}
pre {
  background: rgba(255,255,255,0.07) !important;
  border-color: rgba(255,255,255,0.12) !important;
}
:focus-visible { outline-color: #0A84FF !important; }

/* 6b. GLOBAL corner-rounding — kill hard square/rectangle edges so every
   surface matches visionOS. Pills (rounded-full) and grouped-edge inputs
   are left alone. */
[class*="rounded-none"] { border-radius: 12px !important; }
.fixed.inset-0[class*="rounded-none"] { border-radius: 0 !important; }
button:not([class*="rounded-full"]):not([class*="rounded-l-"]):not([class*="rounded-r-"]) {
  border-radius: 12px !important;
}
[role="tablist"] { border-radius: 14px !important; overflow: hidden; }
[role="tab"] { border-radius: 10px !important; }
/* Stat chips / pills / bordered mini-boxes in dashboards (e.g. cli:25). */
[class*="border"][class*="px-"][class*="py-"]:not([class*="rounded-full"]) {
  border-radius: 10px;
}
/* Cards/sections that ship with no radius get the card radius. */
[data-slot="card"], .bg-card, section[class*="border"] { border-radius: 20px; }

/* 6c. Dense data surfaces remain usable at narrow widths. */
table {
  border-collapse: separate;
  border-spacing: 0;
}
th, td {
  vertical-align: middle;
}
[data-layout-variant] main {
  min-width: 0;
}
[data-layout-variant] main img,
[data-layout-variant] main svg,
[data-layout-variant] main canvas,
[data-layout-variant] main iframe {
  max-width: 100%;
}
@media (max-width: 767px) {
  [role="dialog"].fixed {
    padding: 0.75rem !important;
  }
  [role="dialog"] > .bg-card,
  [role="dialog"] > [class*="bg-card"] {
    max-width: calc(100dvw - 1.5rem) !important;
    max-height: calc(100dvh - 1.5rem) !important;
  }
  [data-layout-variant] main {
    scrollbar-gutter: auto;
  }
  [data-layout-variant] header[role="banner"] {
    max-width: 100dvw;
  }
}

/* 7. Tame scrollbars to the translucent aesthetic. */
* { scrollbar-width: thin; scrollbar-color: rgba(255,255,255,0.25) transparent; }
*::-webkit-scrollbar { width: 8px; height: 8px; }
*::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.22); border-radius: 8px; }
*::-webkit-scrollbar-track { background: transparent; }

/* 8. Optional light appearance. Dark remains the default; these overrides
   only activate when the visionOS mode toggle sets the root mode attribute. */
:root[data-vos-mode="light"] {
  /* !important required on every var here: ThemeProvider.applyTheme()
     sets --background/--midground/--foreground as inline styles on :root
     (see layerVars() in context.tsx), which always beat a stylesheet rule
     of any specificity unless it's !important. Without this, light mode
     silently kept the dark-mode --midground (near-white #f5f5f7) as body
     text color via .text-midground, reading as white-on-white/illegible
     text against this theme's light background. */
  --theme-asset-bg: url("/visionos/day.jpg") !important;
  --background: rgba(245,245,250,1) !important;
  --background-base: #f5f5fa !important;
  --midground: rgba(0,0,0,0.90) !important;
  --midground-base: #000000 !important;
  --text-primary: rgba(0,0,0,0.90) !important;
  --text-secondary: rgba(0,0,0,0.60) !important;
  --text-tertiary: rgba(0,0,0,0.44) !important;
  --text-display: rgba(0,0,0,0.90) !important;
  --color-foreground: rgba(0,0,0,0.90) !important;
  --color-card: rgba(255,255,255,0.70) !important;
  --color-card-foreground: rgba(0,0,0,0.90) !important;
  --color-popover: rgba(255,255,255,0.86) !important;
  --color-popover-foreground: rgba(0,0,0,0.90) !important;
  --color-secondary: rgba(255,255,255,0.56) !important;
  --color-secondary-foreground: rgba(0,0,0,0.90) !important;
  --color-muted: rgba(255,255,255,0.48) !important;
  --color-muted-foreground: rgba(0,0,0,0.60) !important;
  --color-accent: rgba(255,255,255,0.62) !important;
  --color-accent-foreground: rgba(0,0,0,0.90) !important;
  --color-border: rgba(0,0,0,0.12) !important;
  --color-input: rgba(0,0,0,0.12) !important;
}
:root[data-vos-mode="light"] [data-layout-variant] { background-color: rgba(245,245,250,0.55) !important; }
:root[data-vos-mode="light"] [role="banner"] { background: rgba(255,255,255,0.52) !important; }
:root[data-vos-mode="light"] #app-sidebar {
  background: rgba(255,255,255,0.68) !important;
  border-right-color: rgba(0,0,0,0.08) !important;
}
:root[data-vos-mode="light"] [data-slot="card"],
:root[data-vos-mode="light"] .bg-card,
:root[data-vos-mode="light"] [role="dialog"] {
  border-color: rgba(0,0,0,0.10) !important;
}
:root[data-vos-mode="light"] #app-sidebar nav a:hover { background: rgba(0,0,0,0.06) !important; }
:root[data-vos-mode="light"] #app-sidebar nav a.active,
:root[data-vos-mode="light"] #app-sidebar nav a[aria-current="page"] { background: rgba(255,255,255,0.74) !important; }
:root[data-vos-mode="light"] #app-sidebar [class*="border-t"] { border-top-color: rgba(0,0,0,0.08) !important; }
:root[data-vos-mode="light"] input,
:root[data-vos-mode="light"] textarea,
:root[data-vos-mode="light"] select,
:root[data-vos-mode="light"] [data-slot="input"] {
  background: rgba(255,255,255,0.62) !important;
  border-color: rgba(0,0,0,0.14) !important;
}
:root[data-vos-mode="light"] * { scrollbar-color: rgba(0,0,0,0.24) transparent; }
:root[data-vos-mode="light"] *::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.22); }

@media (prefers-color-scheme: light) {
  :root[data-vos-mode="auto"] {
    --theme-asset-bg: url("/visionos/day.jpg") !important;
    --background: rgba(245,245,250,1) !important;
    --background-base: #f5f5fa !important;
    --midground: rgba(0,0,0,0.90) !important;
    --midground-base: #000000 !important;
    --text-primary: rgba(0,0,0,0.90) !important;
    --text-secondary: rgba(0,0,0,0.60) !important;
    --text-tertiary: rgba(0,0,0,0.44) !important;
    --text-display: rgba(0,0,0,0.90) !important;
    --color-foreground: rgba(0,0,0,0.90) !important;
    --color-card: rgba(255,255,255,0.70) !important;
    --color-card-foreground: rgba(0,0,0,0.90) !important;
    --color-popover: rgba(255,255,255,0.86) !important;
    --color-popover-foreground: rgba(0,0,0,0.90) !important;
    --color-secondary: rgba(255,255,255,0.56) !important;
    --color-secondary-foreground: rgba(0,0,0,0.90) !important;
    --color-muted: rgba(255,255,255,0.48) !important;
    --color-muted-foreground: rgba(0,0,0,0.60) !important;
    --color-accent: rgba(255,255,255,0.62) !important;
    --color-accent-foreground: rgba(0,0,0,0.90) !important;
    --color-border: rgba(0,0,0,0.12) !important;
    --color-input: rgba(0,0,0,0.12) !important;
  }
  :root[data-vos-mode="auto"] [data-layout-variant] { background-color: rgba(245,245,250,0.55) !important; }
  :root[data-vos-mode="auto"] [role="banner"] { background: rgba(255,255,255,0.52) !important; }
  :root[data-vos-mode="auto"] #app-sidebar {
    background: rgba(255,255,255,0.68) !important;
    border-right-color: rgba(0,0,0,0.08) !important;
  }
  :root[data-vos-mode="auto"] [data-slot="card"],
  :root[data-vos-mode="auto"] .bg-card,
  :root[data-vos-mode="auto"] [role="dialog"] {
    border-color: rgba(0,0,0,0.10) !important;
  }
  :root[data-vos-mode="auto"] #app-sidebar nav a:hover { background: rgba(0,0,0,0.06) !important; }
  :root[data-vos-mode="auto"] #app-sidebar nav a.active,
  :root[data-vos-mode="auto"] #app-sidebar nav a[aria-current="page"] { background: rgba(255,255,255,0.74) !important; }
  :root[data-vos-mode="auto"] #app-sidebar [class*="border-t"] { border-top-color: rgba(0,0,0,0.08) !important; }
  :root[data-vos-mode="auto"] input,
  :root[data-vos-mode="auto"] textarea,
  :root[data-vos-mode="auto"] select,
  :root[data-vos-mode="auto"] [data-slot="input"] {
    background: rgba(255,255,255,0.62) !important;
    border-color: rgba(0,0,0,0.14) !important;
  }
  :root[data-vos-mode="auto"] * { scrollbar-color: rgba(0,0,0,0.24) transparent; }
  :root[data-vos-mode="auto"] *::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.22); }
}
@media (prefers-reduced-motion: reduce) {
  #app-sidebar nav a { transition: none; }
}
`;

export const visionosTheme: DashboardTheme = {
  name: "visionos",
  label: "visionOS",
  description:
    "Translucent liquid-glass cards over a depth wallpaper — Apple visionOS",
  palette: {
    background: { hex: "#191816", alpha: 1 }, // rgb(25,24,22)
    midground: { hex: "#f5f5f7", alpha: 1 }, // Apple near-white text/icons
    foreground: { hex: "#ffffff", alpha: 0 }, // alpha 0 → no FG inversion (dark)
    warmGlow: "rgba(120, 140, 180, 0.08)", // subtle cool vignette
    noiseOpacity: 0, // clean glass, no grain
  },
  typography: {
    fontSans: VISIONOS_SANS,
    fontMono: VISIONOS_MONO,
    fontDisplay: VISIONOS_SANS,
    baseSize: "15px",
    lineHeight: "1.5",
    letterSpacing: "0",
  },
  layout: {
    radius: "1.25rem", // 20px visionOS card radius
    density: "comfortable",
  },
  assets: {
    bg: "/visionos/night.jpg",
  },
  terminalBackground: "#0a0a0c",
  colorOverrides: {
    // Darker, more opaque glass for readability (blur added via customCSS).
    card: "rgba(28,28,32,0.82)",
    cardForeground: "#f5f5f7",
    popover: "rgba(22,22,26,0.95)",
    popoverForeground: "#f5f5f7",
    secondary: "rgba(255,255,255,0.14)",
    secondaryForeground: "#f5f5f7",
    muted: "rgba(44,44,50,0.7)",
    mutedForeground: "rgba(235,235,245,0.75)",
    accent: "rgba(255,255,255,0.18)",
    accentForeground: "#ffffff",
    primary: "#0A84FF", // systemBlue
    primaryForeground: "#ffffff",
    destructive: "#FF453A",
    destructiveForeground: "#ffffff",
    success: "#32D74B",
    warning: "#FF9F0A",
    border: "rgba(255,255,255,0.12)",
    input: "rgba(255,255,255,0.10)",
    ring: "#0A84FF",
  },
  componentStyles: {
    // Default filler texture off — we paint a real wallpaper on <html>.
    backdrop: { fillerOpacity: "0" },
    sidebar: { background: "rgba(20,20,24,0.45)" },
    card: { boxShadow: GLASS_SHADOW },
  },
  customCSS: VISIONOS_CSS,
  // Picker swatch: deep glass → systemBlue → cool light.
  swatchColors: ["#1c1c20", "#0A84FF", "#8aa0c8"],
};

/**
 * visionOS (Large) — identical glass look, but bigger root font, looser
 * line-height, `spacious` density, and larger radii so every rem-based
 * size (nav rows, buttons, cards, spacing) scales up. For readability /
 * touch / big-screen use.
 */
export const visionosLargeTheme: DashboardTheme = {
  ...visionosTheme,
  name: "visionos-large",
  label: "visionOS (Large)",
  description: "visionOS glass with bigger fonts, buttons, and roomier spacing",
  typography: {
    ...visionosTheme.typography,
    baseSize: "18px",
    lineHeight: "1.6",
  },
  layout: {
    radius: "1.5rem", // 24px
    density: "spacious",
  },
};

export const BUILTIN_THEMES: Record<string, DashboardTheme> = {
  visionos: visionosTheme,
  "visionos-large": visionosLargeTheme,
  default: defaultTheme,
  "default-large": defaultLargeTheme,
  "nous-blue": nousBlueTheme,
  midnight: midnightTheme,
  ember: emberTheme,
  mono: monoTheme,
  cyberpunk: cyberpunkTheme,
  rose: roseTheme,
};
