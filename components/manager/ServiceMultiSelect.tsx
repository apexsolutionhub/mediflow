"use client";

import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type ServiceChoice = { id: number; name: string; department?: string };

/** Pick All services, or any number of billable services. */
export function ServiceMultiSelect({
  services,
  allServices,
  selected,
  onChange,
  className,
}: {
  services: ServiceChoice[];
  allServices: boolean;
  selected: number[];
  onChange: (next: { all_services: boolean; service_ids: number[] }) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? services.filter((s) => `${s.name} ${s.department ?? ""}`.toLowerCase().includes(q)) : services;
  }, [services, query]);

  const label = allServices
    ? `All services (${services.length})`
    : selected.length === 0
      ? "Choose services"
      : selected.length === 1
        ? (services.find((s) => s.id === selected[0])?.name ?? "1 service")
        : `${selected.length} services`;

  const toggle = (id: number) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    onChange({ all_services: false, service_ids: next });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("h-11 w-full justify-between rounded-xl font-normal", className)}
        >
          <span className={cn("truncate", !allServices && selected.length === 0 && "text-muted-foreground")}>
            {label}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-2" align="start">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search services…"
          className="mb-2 h-9 rounded-lg"
        />
        <label
          className={cn(
            "mb-1 flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium",
            allServices ? "border-primary/40 bg-primary/5 text-primary" : "border-border",
          )}
        >
          <Checkbox
            checked={allServices}
            onCheckedChange={(v) => onChange({ all_services: v === true, service_ids: [] })}
          />
          All services
          {allServices ? <Check className="ml-auto size-4" /> : null}
        </label>
        <div className="max-h-56 overflow-y-auto">
          {shown.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">No services match.</p>
          ) : (
            shown.map((s) => (
              <label
                key={s.id}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
                  allServices ? "cursor-default bg-primary/5 text-primary" : "cursor-pointer hover:bg-muted/60",
                )}
              >
                <Checkbox
                  checked={allServices || selected.includes(s.id)}
                  disabled={allServices}
                  onCheckedChange={() => toggle(s.id)}
                />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                {s.department ? <span className="text-xs text-muted-foreground">{s.department}</span> : null}
              </label>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
