"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Tip } from "./tooltip";

export const buttonStyles = cva(
  "touch inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-colors duration-150 disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-hover",
        secondary: "border border-line bg-surface text-text hover:border-line-strong hover:bg-hover",
        ghost: "text-muted hover:bg-hover hover:text-text",
        ai: "border border-cyan/35 bg-cyan-soft text-cyan-text hover:border-cyan/70",
        danger: "bg-danger-soft text-danger hover:bg-danger/20",
      },
      size: { sm: "h-8 px-2.5 text-sm", md: "h-9 px-3.5 text-base", icon: "size-8" },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> & VariantProps<typeof buttonStyles> & { asChild?: boolean; busy?: boolean };

export function Button({ className, variant, size, asChild, busy, children, disabled, type = "button", ...props }: ButtonProps) {
  const styles = cn(buttonStyles({ variant, size }), className);
  if (asChild) return <Slot.Root className={styles} {...props}>{children}</Slot.Root>;
  return (
    <button type={type} className={styles} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {busy && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/** An icon-only control. The label is its accessible name and its tooltip. */
export function IconButton({ label, shortcut, side, pressed, className, ...props }: ButtonProps & { label: string; shortcut?: string; side?: "top" | "bottom" | "left" | "right"; pressed?: boolean; children: ReactNode }) {
  return (
    <Tip label={label} shortcut={shortcut} side={side}>
      <Button variant="ghost" size="icon" aria-label={label} aria-pressed={pressed} className={cn(pressed && "bg-violet-soft text-violet-text hover:text-violet-text", className)} {...props} />
    </Tip>
  );
}
