"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, Printer, Send, Share2 } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { Button } from "@/components/ui/button";
import {
  EmptyState,
  QueueItem,
  ScrollableCatalog,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, results } from "@/lib/api";
import { printClinic } from "@/lib/print-clinic";
import { PRIORITY_LABEL, type Referral } from "@/lib/clinic";
import { printCheckoutDocuments, type CheckoutPrintPayload } from "@/lib/checkout-print";
import { printReferralSlip } from "@/lib/referral-print";
import { invalidateEncounterBoardCache } from "@/hooks/use-encounter-board";
import { apiErrorDetail } from "@/lib/parallelBatch";

type Stage = { label: string; tone: "green" | "orange" | "navy" | "muted" | "red" };

function stageOf(r: Referral): Stage {
  if (r.approval_status === "disqualified") return { label: "Disqualified", tone: "muted" };
  if (r.printed_at) return { label: "Printed · patient checked out", tone: "green" };
  if (r.destination_kind === "external") return { label: r.print_blocker ? "Waiting for payments" : "Ready to print", tone: r.print_blocker ? "orange" : "green" };
  if (!r.reception_approved_at) return { label: "Needs your approval", tone: "orange" };
  if (r.approval_status === "rejected") return { label: "Rejected by receiving branch", tone: "red" };
  if (r.print_blocker) return { label: "Waiting for payments", tone: "orange" };
  return { label: "Ready to print", tone: "green" };
}

export default function ReceptionReferralsPage() {
  const [rows, setRows] = useState<Referral[]>([]);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    const { data } = await api.get("/clinic/referrals/", { params: { page_size: 100 } });
    setRows(results<Referral>(data));
  }, []);
  usePageRefresh(() => load());

  useEffect(() => {
    load().catch(() => toast.error("Could not load referrals"));
  }, [load]);

  const live = useMemo(() => rows.filter((r) => r.approval_status !== "disqualified"), [rows]);
  const needApproval = live.filter((r) => r.destination_kind !== "external" && !r.reception_approved_at).length;
  const ready = live.filter((r) => !r.print_blocker && !r.printed_at).length;

  const clinic = printClinic();

  const approve = async (r: Referral) => {
    setBusy(r.id);
    try {
      await api.post(`/clinic/referrals/${r.id}/reception-approve/`);
      toast.success("Approved. The receiving branch's manager can now see it.");
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not approve the referral"));
    } finally {
      setBusy(null);
    }
  };

  // Printing hands the referral over, which also checks the patient out.
  const print = async (r: Referral) => {
    setBusy(r.id);
    try {
      const { data } = await api.post<{ referral: Referral; checkout: CheckoutPrintPayload }>(
        `/clinic/referrals/${r.id}/print/`,
      );
      const slip = printReferralSlip(data.referral, clinic);
      const docs = printCheckoutDocuments(data.checkout, clinic);
      if (!slip || !docs.printed) toast.message("Allow pop-ups to print the referral and the visit summary");
      toast.success("Referral printed and the patient is checked out");
      invalidateEncounterBoardCache();
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not print the referral"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <ClinicShell
      title="Referral prints"
      subtitle="Approve branch-to-branch referrals, then print once every payment is approved. Printing checks the patient out."
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Ready to print" value={ready} tone="green" />
        <StatTile label="Need your approval" value={needApproval} tone="orange" />
        <StatTile label="Total" value={rows.length} tone="navy" />
      </div>

      <SectionCard
        kicker="Print desk"
        title="Referrals"
        description="Branch-to-branch referrals need your approval first. Outside referrals print as soon as everything is paid."
      >
        {rows.length === 0 ? (
          <EmptyState title="No referrals yet" hint="Doctor referrals appear here." icon={<Share2 className="size-5" />} />
        ) : (
          <ScrollableCatalog itemCount={rows.length}>
            <div className="space-y-3">
              {rows.map((r) => {
                const stage = stageOf(r);
                const outside = r.destination_kind === "external";
                const dead = r.approval_status === "disqualified";
                const needsApproval = !outside && !dead && !r.reception_approved_at;
                return (
                  <QueueItem key={r.id} className={dead ? "opacity-60" : undefined}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-heading font-semibold text-primary">{r.patient_name || "Patient"}</p>
                          <StatusPill tone={stage.tone}>{stage.label}</StatusPill>
                          <StatusPill tone={outside ? "orange" : "navy"}>{outside ? "Outside" : "Branch to branch"}</StatusPill>
                          {r.priority && r.priority !== "normal" ? (
                            <StatusPill tone={r.priority === "very_high" ? "red" : "orange"}>{PRIORITY_LABEL[r.priority]}</StatusPill>
                          ) : null}
                        </div>
                        <p className="text-sm text-muted-foreground">Visit {r.encounter_number || "—"}</p>
                        <p className="text-sm">
                          {outside
                            ? r.external_institution?.trim() || "Outside organization (no institution named)"
                            : `${r.to_branch} · ${r.to_department}`}
                        </p>
                        {dead && r.disqualified_reason ? <p className="text-xs text-muted-foreground">{r.disqualified_reason}</p> : null}
                        {!dead && !r.printed_at && r.print_blocker ? <p className="text-xs font-medium text-amber-800">{r.print_blocker}</p> : null}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {needsApproval ? (
                          <Button size="sm" variant="outline" className="rounded-xl" disabled={busy === r.id} onClick={() => void approve(r)}>
                            <Send className="size-4" /> Approve &amp; send
                          </Button>
                        ) : null}
                        {!dead && !needsApproval && r.reception_approved_at && !outside ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                            <BadgeCheck className="size-4" /> Sent to {r.to_branch}
                          </span>
                        ) : null}
                        {dead ? null : r.print_blocker ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span>
                                <Button size="sm" variant="outline" className="rounded-xl" disabled>
                                  <Printer className="size-4" /> Print referral
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>{r.print_blocker}</TooltipContent>
                          </Tooltip>
                        ) : (
                          <Button size="sm" className="rounded-xl" disabled={busy === r.id} onClick={() => void print(r)}>
                            <Printer className="size-4" /> {r.printed_at ? "Print again" : "Print & check out"}
                          </Button>
                        )}
                      </div>
                    </div>
                  </QueueItem>
                );
              })}
            </div>
          </ScrollableCatalog>
        )}
      </SectionCard>
    </ClinicShell>
  );
}
