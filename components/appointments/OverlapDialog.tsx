"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { CalendarClock, GitMerge, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Overlap, OverlapChoice } from "@/lib/appointments";

/**
 * `const [chooseOverlap, overlapDialog] = useOverlapChoice();` Render `{overlapDialog}` once, then pass
 * `chooseOverlap` to `sendWithOverlapCheck`. It resolves "merge", "cancel_saved", or null for "change the time".
 */
export function useOverlapChoice(): [(overlap: Overlap) => Promise<OverlapChoice | null>, ReactNode] {
  const [overlap, setOverlap] = useState<Overlap | null>(null);
  const resolver = useRef<((value: OverlapChoice | null) => void) | null>(null);

  const choose = useCallback((next: Overlap) => {
    return new Promise<OverlapChoice | null>((resolve) => {
      resolver.current = resolve;
      setOverlap(next);
    });
  }, []);

  const answer = (value: OverlapChoice | null) => {
    resolver.current?.(value);
    resolver.current = null;
    setOverlap(null);
  };

  const saved = overlap?.overlaps ?? [];
  const when = saved[0] ? new Date(saved[0].scheduled_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";

  const dialog = (
    <Dialog open={overlap != null} onOpenChange={(open) => (!open ? answer(null) : undefined)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="size-5 text-amber-600" /> Two appointments at the same time
          </DialogTitle>
          <DialogDescription>
            {overlap?.detail} ({when}). What should happen?
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Button type="button" variant="outline" className="h-auto justify-start gap-3 rounded-xl px-4 py-3 text-left" onClick={() => answer("merge")}>
            <GitMerge className="size-5 shrink-0 text-primary" />
            <span>
              <span className="block font-medium">Merge them</span>
              <span className="block text-xs font-normal text-muted-foreground">Keep both at this time, linked together.</span>
            </span>
          </Button>
          <Button type="button" variant="outline" className="h-auto justify-start gap-3 rounded-xl px-4 py-3 text-left" onClick={() => answer(null)}>
            <CalendarClock className="size-5 shrink-0 text-primary" />
            <span>
              <span className="block font-medium">Change the day, the time, or both</span>
              <span className="block text-xs font-normal text-muted-foreground">Go back and pick another date or time for this one.</span>
            </span>
          </Button>
          <Button type="button" variant="outline" className="h-auto justify-start gap-3 rounded-xl border-rose-200 px-4 py-3 text-left" onClick={() => answer("cancel_saved")}>
            <Trash2 className="size-5 shrink-0 text-rose-600" />
            <span>
              <span className="block font-medium text-rose-700">Cancel the saved appointment</span>
              <span className="block text-xs font-normal text-muted-foreground">
                The saved one{saved.length > 1 ? "s are" : " is"} marked cancelled and this one takes the time.
              </span>
            </span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return [choose, dialog];
}
