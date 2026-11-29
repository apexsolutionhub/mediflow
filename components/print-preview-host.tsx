"use client";

import { useEffect, useRef, useState } from "react";
import { Printer, ReceiptText, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PRINT_EVENT, preloadPrintAssets, setPrintHostMounted, type PrintRequest } from "@/lib/print-kit";

/**
 * Shows every printed document in an on-page preview first, then prints it from a hidden frame, the way the
 * hotcol-user receipts work. No blank pop-up window, no waiting for images: the preview is already loaded when
 * Print is pressed. Mounted once in the root layout so it survives page changes (for example after checkout).
 */
export function PrintPreviewHost() {
  const [request, setRequest] = useState<PrintRequest | null>(null);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setPrintHostMounted(true);
    preloadPrintAssets();
    const onPrint = (event: Event) => {
      setReady(false);
      setRequest((event as CustomEvent<PrintRequest>).detail);
    };
    window.addEventListener(PRINT_EVENT, onPrint);
    return () => {
      window.removeEventListener(PRINT_EVENT, onPrint);
      setPrintHostMounted(false);
    };
  }, []);

  const print = () => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  };

  return (
    <Dialog open={request != null} onOpenChange={(open) => !open && setRequest(null)}>
      <DialogContent className="flex max-h-[94vh] w-[min(96vw,64rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl" showCloseButton={false}>
        <div className="h-1 bg-linear-to-r from-[#0b2b63] via-[#12489a] to-[#0d9488]" />
        <DialogHeader className="flex-row items-center justify-between gap-3 border-b border-border/60 bg-muted/20 px-5 py-3 text-left">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-[#0b2b63] to-[#0d9488] text-white shadow-md">
              <ReceiptText className="size-5" />
            </span>
            <div className="min-w-0">
              <DialogTitle className="truncate text-base">{request?.title ?? "Document"}</DialogTitle>
              <DialogDescription className="text-xs">Check it, then press Print. Pick “Save as PDF” to keep a copy.</DialogDescription>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button type="button" className="gap-2 rounded-xl shadow-sm" onClick={print} disabled={!ready}>
              <Printer className="size-4" />
              {ready ? "Print" : "Preparing…"}
            </Button>
            <Button type="button" variant="outline" size="icon" className="rounded-xl" aria-label="Close preview" onClick={() => setRequest(null)}>
              <X className="size-4" />
            </Button>
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto bg-slate-200/80 p-3 sm:p-5">
          {request ? (
            <iframe
              ref={frame}
              title={request.title}
              srcDoc={request.html}
              onLoad={() => setReady(true)}
              className="mx-auto block h-[72vh] w-full max-w-[210mm] rounded-lg border border-slate-300 bg-white shadow-lg"
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
