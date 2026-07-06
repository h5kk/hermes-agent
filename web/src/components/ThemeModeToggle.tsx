import { useCallback, useEffect, useMemo, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { Button } from "@nous-research/ui/ui/components/button";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "hermes-vos-mode";
const LIGHT_QUERY = "(prefers-color-scheme: light)";
const MODES = ["auto", "light", "dark"] as const;

type VisionOSMode = (typeof MODES)[number];

function isVisionOSMode(value: string | null): value is VisionOSMode {
  return value === "auto" || value === "light" || value === "dark";
}

function readStoredMode(): VisionOSMode {
  if (typeof window === "undefined") return "dark";

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isVisionOSMode(stored) ? stored : "dark";
  } catch {
    return "dark";
  }
}

function applyMode(mode: VisionOSMode) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.vosMode = mode;
}

function resolveAutoMode(): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia(LIGHT_QUERY).matches ? "light" : "dark";
}

export function ThemeModeToggle() {
  const [mode, setMode] = useState<VisionOSMode>(() => readStoredMode());
  const [autoResolvedMode, setAutoResolvedMode] = useState<"light" | "dark">(
    () => resolveAutoMode(),
  );

  useEffect(() => {
    applyMode(mode);

    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Storage can be disabled; the DOM attribute still applies for this tab.
    }
  }, [mode]);

  useEffect(() => {
    const media = window.matchMedia(LIGHT_QUERY);
    const sync = () => setAutoResolvedMode(media.matches ? "light" : "dark");

    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const nextMode = useCallback(() => {
    setMode((current) => {
      const currentIndex = MODES.indexOf(current);
      return MODES[(currentIndex + 1) % MODES.length];
    });
  }, []);

  const label = useMemo(() => {
    if (mode === "auto") return `Auto mode (${autoResolvedMode})`;
    return `${mode[0].toUpperCase()}${mode.slice(1)} mode`;
  }, [autoResolvedMode, mode]);

  return (
    <Button
      ghost
      size="icon"
      onClick={nextMode}
      aria-label={`Theme mode: ${label}`}
      title={`Theme mode: ${label}`}
      className={cn(
        "rounded-xl border border-current/15 bg-white/8 text-text-secondary backdrop-blur-xl",
        "hover:bg-white/14 hover:text-midground",
      )}
    >
      {mode === "auto" ? (
        <Monitor className="h-4 w-4" />
      ) : mode === "light" ? (
        <Sun className="h-4 w-4" />
      ) : (
        <Moon className="h-4 w-4" />
      )}
    </Button>
  );
}
