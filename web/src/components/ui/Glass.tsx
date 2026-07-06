import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Reusable visionOS liquid glass primitives for panels, controls, badges, and dividers.
 */

const glassCardShadow =
  "0.5px 0.5px 1px 0px rgba(255,255,255,0.40) inset, -0.5px -0.5px 1px 0px rgba(255,255,255,0.10) inset, 0px 8px 24px -8px rgba(0,0,0,0.45)";

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: string;
}

const GlassCard = React.forwardRef<HTMLDivElement, GlassCardProps>(
  ({ className, padding = "p-4", style, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "rounded-[20px] bg-card/60 border border-white/10 backdrop-blur-xl",
        padding,
        className,
      )}
      style={{ boxShadow: glassCardShadow, ...style }}
      {...props}
    />
  ),
);
GlassCard.displayName = "GlassCard";

type GlassPanelProps = React.HTMLAttributes<HTMLDivElement>;

const GlassPanel = React.forwardRef<HTMLDivElement, GlassPanelProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        "rounded-[20px] bg-card/45 border border-white/10 backdrop-blur-2xl",
        className,
      )}
      {...props}
    />
  ),
);
GlassPanel.displayName = "GlassPanel";

interface GlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  rounded?: boolean;
  size?: "sm" | "md";
  variant?: "primary" | "secondary";
}

const buttonVariants: Record<NonNullable<GlassButtonProps["variant"]>, string> =
  {
    primary: "bg-[#0A84FF] text-white",
    secondary: "bg-white/10 text-foreground border border-white/10",
  };

const buttonSizes: Record<NonNullable<GlassButtonProps["size"]>, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
};

const GlassButton = React.forwardRef<HTMLButtonElement, GlassButtonProps>(
  (
    {
      className,
      rounded = true,
      size = "md",
      variant = "secondary",
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-2 backdrop-blur transition-colors disabled:pointer-events-none disabled:opacity-50",
        rounded ? "rounded-full" : "rounded-[14px]",
        buttonSizes[size],
        buttonVariants[variant],
        className,
      )}
      {...props}
    />
  ),
);
GlassButton.displayName = "GlassButton";

interface GlassBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: "blue" | "green" | "red" | "orange" | "purple" | "yellow";
}

const badgeTones: Record<NonNullable<GlassBadgeProps["tone"]>, string> = {
  blue: "bg-[#0A84FF]/10 text-[#0A84FF]",
  green: "bg-[#30D158]/10 text-[#30D158]",
  red: "bg-[#FF453A]/10 text-[#FF453A]",
  orange: "bg-[#FF9F0A]/10 text-[#FF9F0A]",
  purple: "bg-[#BF5AF2]/10 text-[#BF5AF2]",
  yellow: "bg-[#FFD60A]/10 text-[#FFD60A]",
};

const GlassBadge = React.forwardRef<HTMLSpanElement, GlassBadgeProps>(
  ({ className, tone, ...props }, ref) => (
    <span
      ref={ref}
      className={cn(
        "inline-flex items-center rounded-full bg-white/10 border border-white/10 px-2 py-0.5 text-xs backdrop-blur",
        tone && badgeTones[tone],
        className,
      )}
      {...props}
    />
  ),
);
GlassBadge.displayName = "GlassBadge";

type GlassDividerProps = React.HTMLAttributes<HTMLHRElement>;

const GlassDivider = React.forwardRef<HTMLHRElement, GlassDividerProps>(
  ({ className, ...props }, ref) => (
    <hr ref={ref} className={cn("border-white/10", className)} {...props} />
  ),
);
GlassDivider.displayName = "GlassDivider";

export { GlassBadge, GlassButton, GlassCard, GlassDivider, GlassPanel };