"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Inbox, Send, Share2, X } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmptyState,
  QueueItem,
  ScrollableCatalog,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import { PRIORITY_LABEL, type PaymentRule, type Referral } from "@/lib/clinic";
import { asConflict } from "@/lib/duplicate";
import { apiErrorDetail } from "@/lib/parallelBatch";

const tone = (s?: string): "green" | "orange" | "red" | "muted" =>
  s === "approved" ? "green" : s === "rejected" ? "red" : s === "disqualified" ? "muted" : "orange";

function Handover({ r }: { r: Referral }) {
  const h = r.handover;
  if (!h) return null;
  return (
    <div className="mt-2 space-y-2 rounded-2xl border border-primary/10 bg-slate-50/70 p-3 text-sm">
      <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">Hand-over from {h.from_branch}</p>
      <p>
        <span className="font-medium">{h.name}</span> · {h.age} years · {h.sex} · {h.phone || "no phone"} · {h.address || "no address"}
      </p>
      {h.diagnosis ? <p><span className="font-medium">Diagnosis:</span> {h.diagnosis}</p> : null}
      {h.lab_summary ? <p><span className="font-medium">Lab / imaging summary:</span> {h.lab_summary}</p> : null}
      {h.results.length ? (
        <div className="space-y-1">
          <p className="font-medium">Results the doctor sent</p>
          {h.results.map((x, i) => (
            <p key={i} className="text-muted-foreground">
              <span className="text-foreground">{x.name}:</span>{" "}
              {x.values.length ? x.values.map((v) => `${v.name} ${v.value} ${v.unit}`.trim()).join(", ") : x.summary}
            </p>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground">No finished results were sent.</p>
      )}
    </div>
  );
}

function Incoming() {
  const [rows, setRows] = useState<Referral[]>([]);
  const [discounts, setDiscounts] = useState<PaymentRule[]>([]);
  const [refunds, setRefunds] = useState<PaymentRule[]>([]);
  const [picked, setPicked] = useState<Record<number, { discount: string; refund: string }>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [blocked, setBlocked] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    const [inc, rules] = await Promise.all([
      api.get("/clinic/referrals/incoming/"),
      api.get("/clinic/payment-rules/", { params: { page_size: 200 } }),
    ]);
    setRows(results<Referral>(inc.data));
    const all = results<PaymentRule>(rules.data);
    setDiscounts(all.filter((r) => r.kind === "discount"));
    setRefunds(all.filter((r) => r.kind === "refund"));
  }, []);
  usePageRefresh(() => load());

  useEffect(() => {
    load().catch(() => toast.error("Could not load incoming referrals"));
  }, [load]);

  const act = async (r: Referral, action: "approve" | "reject") => {
    setBusy(r.id);
    setBlocked((b) => ({ ...b, [r.id]: "" }));
    try {
      const body = action === "approve"
        ? {
            ...(picked[r.id]?.discount ? { discount_rule: Number(picked[r.id].discount) } : {}),
            ...(picked[r.id]?.refund ? { refund_rule: Number(picked[r.id].refund) } : {}),
          }
        : {};
      const { data } = await api.post<Referral>(`/clinic/referrals/${r.id}/${action}/`, body);
      toast.success(
        action === "approve"
          ? `Approved. ${r.handover?.name ?? "The patient"} is now this branch's patient (visit ${data.received_encounter ?? ""}).`
          : "Referral rejected",
      );
      await load();
    } catch (error: unknown) {
      const message = asConflict(error)?.detail ?? apiErrorDetail(error, `Could not ${action} the referral`);
      setBlocked((b) => ({ ...b, [r.id]: message }));
      toast.error(message);
    } finally {
      setBusy(null);
    }
  };

  const ruleOptions = (rules: PaymentRule[]) => [
    { value: "", label: "None" },
    ...rules.map((x) => ({ value: String(x.id), label: `${x.name} · ${Number(x.percent)}%` })),
  ];

  const pending = rows.filter((r) => r.approval_status === "pending");

  return (
    <SectionCard
      kicker="Other branches"
      title={`Incoming referrals (${rows.length})`}
      description="Patients other branches of this clinic have referred here. Approving makes the patient this branch's patient and opens their visit."
      action={pending.length ? <StatusPill tone="orange">{pending.length} pending</StatusPill> : <StatusPill tone="green">Clear</StatusPill>}
    >
      {rows.length === 0 ? (
        <EmptyState title="No incoming referrals" hint="They appear here once the sending branch's reception releases them." icon={<Inbox className="size-5" />} />
      ) : (
        <ScrollableCatalog itemCount={rows.length}>
          <div className="space-y-3">
            {rows.map((r) => (
              <QueueItem key={r.id}>
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-heading font-semibold text-primary">{r.patient_name}</p>
                        <StatusPill tone={tone(r.approval_status)}>{r.approval_status}</StatusPill>
                        {r.priority && r.priority !== "normal" ? <StatusPill tone={r.priority === "very_high" ? "red" : "orange"}>{PRIORITY_LABEL[r.priority]}</StatusPill> : null}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        From {r.from_branch} · to {r.to_department} · by {r.created_by_name || "doctor"}
                      </p>
                    </div>
                  </div>
                  <Handover r={r} />
                  {r.approval_status === "pending" ? (
                    <div className="space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Combobox
                          value={picked[r.id]?.discount ?? ""}
                          onValueChange={(v) => setPicked((p) => ({ ...p, [r.id]: { discount: v, refund: p[r.id]?.refund ?? "" } }))}
                          options={ruleOptions(discounts)}
                          placeholder="Discount rule (optional)"
                          className="h-10"
                        />
                        <Combobox
                          value={picked[r.id]?.refund ?? ""}
                          onValueChange={(v) => setPicked((p) => ({ ...p, [r.id]: { refund: v, discount: p[r.id]?.discount ?? "" } }))}
                          options={ruleOptions(refunds)}
                          placeholder="Refund rule (optional)"
                          className="h-10"
                        />
                      </div>
                      {blocked[r.id] ? <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{blocked[r.id]}</p> : null}
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" className="rounded-xl border-rose-200 text-rose-700" disabled={busy === r.id} onClick={() => void act(r, "reject")}>
                          <X className="size-4" /> Reject
                        </Button>
                        <Button size="sm" className="rounded-xl" disabled={busy === r.id} onClick={() => void act(r, "approve")}>
                          <Check className="size-4" /> Approve patient
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </QueueItem>
            ))}
          </div>
        </ScrollableCatalog>
      )}
    </SectionCard>
  );
}

function Sent() {
  const [rows, setRows] = useState<Referral[]>([]);
  useEffect(() => {
    api
      .get("/clinic/referrals/", { params: { page_size: 100 } })
      .then(({ data }) => setRows(results<Referral>(data)))
      .catch(() => toast.error("Could not load referrals"));
  }, []);
  return (
    <SectionCard kicker="This branch" title={`Referrals sent (${rows.length})`} description="Referrals your doctors made. Branch-to-branch ones are approved by reception, then by the receiving manager.">
      {rows.length === 0 ? (
        <EmptyState title="Nothing sent yet" hint="Doctor referrals appear here." icon={<Share2 className="size-5" />} />
      ) : (
        <ScrollableCatalog itemCount={rows.length}>
          <div className="space-y-3">
            {rows.map((r) => {
              const outside = r.destination_kind === "external";
              return (
                <QueueItem key={r.id} className={r.approval_status === "disqualified" ? "opacity-60" : undefined}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-heading font-semibold text-primary">{r.patient_name}</p>
                      <p className="text-sm text-muted-foreground">
                        {outside ? r.external_institution?.trim() || "Outside organization" : `${r.to_branch} · ${r.to_department}`} · visit {r.encounter_number}
                      </p>
                      {r.diagnosis ? <p className="text-xs text-muted-foreground">Dx: {r.diagnosis}</p> : null}
                      {r.disqualified_reason ? <p className="text-xs text-muted-foreground">{r.disqualified_reason}</p> : null}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusPill tone={outside ? "orange" : "navy"}>{outside ? "Outside" : "Branch to branch"}</StatusPill>
                      {!outside ? <StatusPill tone={tone(r.approval_status)}>{r.approval_status === "pending" ? (r.reception_approved_at ? "With receiving manager" : "Awaiting reception") : r.approval_status}</StatusPill> : null}
                      {r.printed_at ? <span className="text-[11px] text-emerald-700">Printed</span> : null}
                    </div>
                  </div>
                </QueueItem>
              );
            })}
          </div>
        </ScrollableCatalog>
      )}
    </SectionCard>
  );
}

export default function ManagerReferralsPage() {
  const [tab, setTab] = useState<"incoming" | "sent">("incoming");
  const [counts, setCounts] = useState({ incoming: 0, pending: 0, sent: 0 });

  useEffect(() => {
    void (async () => {
      try {
        const [inc, sent] = await Promise.all([api.get("/clinic/referrals/incoming/"), api.get("/clinic/referrals/", { params: { page_size: 100 } })]);
        const incoming = results<Referral>(inc.data);
        setCounts({ incoming: incoming.length, pending: incoming.filter((r) => r.approval_status === "pending").length, sent: results(sent.data).length });
      } catch {
        /* the panels show their own errors */
      }
    })();
  }, [tab]);

  const badge = useMemo(() => counts, [counts]);

  return (
    <ClinicShell title="Referrals" subtitle="Approve patients other branches send you, and follow the referrals your own doctors made.">
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Incoming pending" value={badge.pending} tone="orange" />
        <StatTile label="Incoming total" value={badge.incoming} tone="navy" />
        <StatTile label="Sent from this branch" value={badge.sent} tone="green" />
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="mb-6">
        <TabsList className="h-11 rounded-xl">
          <TabsTrigger value="incoming" className="gap-2 px-4"><Inbox className="size-4" /> Incoming</TabsTrigger>
          <TabsTrigger value="sent" className="gap-2 px-4"><Send className="size-4" /> Sent</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "incoming" ? <Incoming /> : <Sent />}
    </ClinicShell>
  );
}
