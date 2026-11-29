"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/**
 * `const [confirmDuplicate, duplicateDialog] = useDuplicateConfirm();` then render `{duplicateDialog}` once and
 * call `await confirmDuplicate(message)`: it resolves true when the user chooses to save anyway.
 */
export function useDuplicateConfirm(
  options: { title?: string; confirmLabel?: string } = {},
): [(message: string) => Promise<boolean>, ReactNode] {
  const [message, setMessage] = useState<string | null>(null);
  const resolver = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback((text: string) => {
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setMessage(text);
    });
  }, []);

  const answer = (value: boolean) => {
    resolver.current?.(value);
    resolver.current = null;
    setMessage(null);
  };

  const dialog = (
    <AlertDialog open={message != null} onOpenChange={(open) => (!open ? answer(false) : undefined)}>
      <AlertDialogContent size="default" className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-amber-50 text-amber-700">
            <TriangleAlert />
          </AlertDialogMedia>
          <AlertDialogTitle>{options.title ?? "This looks like a repeat"}</AlertDialogTitle>
          <AlertDialogDescription>{message}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Go back</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              answer(true);
            }}
          >
            {options.confirmLabel ?? "Save anyway"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return [confirm, dialog];
}
