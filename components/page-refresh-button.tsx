"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { hasPageRefresh, runPageRefresh } from "@/lib/page-refresh";
import { cn } from "@/lib/utils";

/** The one refresh button, in the top bar. It reloads whatever the current page showed from the server. */
export function PageRefreshButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (hasPageRefresh()) {
        const { failed } = await runPageRefresh();
        if (failed > 0) toast.error("Some data could not be refreshed. Try again.");
        else toast.success("Up to date", { duration: 1400 });
      } else {
        router.refresh();
        toast.success("Page refreshed", { duration: 1400 });
      }
    } finally {
      // Keep the spin visible long enough to read as feedback, even when the reload is instant.
      setTimeout(() => setBusy(false), 350);
    }
  };

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Refresh this page"
          disabled={busy}
          onClick={() => void refresh()}
        >
          <RefreshCw className={cn("size-4", busy && "animate-spin")} />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Refresh this page</TooltipContent>
    </Tooltip>
  );
}
