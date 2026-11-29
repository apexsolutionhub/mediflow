"use client";

import { useId, type ReactNode } from "react";

import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/**
 * One on/off setting as a tidy card: label and a short hint on the left, the switch on the right.
 * The card tints when the setting is on, so a row of them is easy to scan.
 */
export function ToggleCard({
  label,
  hint,
  checked,
  onCheckedChange,
  icon,
  disabled,
  className,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  icon?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 shadow-xs transition-all duration-200",
        checked
          ? "border-primary/30 bg-linear-to-br from-primary/8 via-white to-primary/3"
          : "border-border bg-white hover:border-primary/20",
        disabled && "cursor-not-allowed opacity-60",
        className,
      )}
    >
      {icon ? (
        <span
          className={cn(
            "inline-flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors",
            checked ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground",
          )}
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-tight font-semibold text-foreground">{label}</span>
        {hint ? <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{hint}</span> : null}
      </span>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} className="shrink-0" />
    </label>
  );
}
