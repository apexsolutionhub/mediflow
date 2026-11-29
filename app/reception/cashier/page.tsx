"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, CircleX, Clock3, CreditCard, HandCoins, Printer, Receipt, Users, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { SelectedVisitBanner } from "@/components/selected-visit-banner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { LoadingButton, SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import {
  ctaButtonClass,
  EmptyState,
  QueueItem,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import {
  formatStatus,
  money,
  paymentTone,
  type Encounter,
  type PaymentRecord,
  type PaymentRule,
} from "@/lib/clinic";
import {
  printCheckoutDocuments,
  printPaymentReceipt,
  tenderLabel,
  type CheckoutPrintPayload,
} from "@/lib/checkout-print";
import { invalidateEncounterBoardCache, useEncounterBoard } from "@/hooks/use-encounter-board";
import { apiErrorDetail } from "@/lib/parallelBatch";
import { printClinic } from "@/lib/print-clinic";
import { cn } from "@/lib/utils";

const TENDERS = [
  { id: "cash", label: "Cash" },
  { id: "bank", label: "Bank" },
  { id: "telebirr", label: "Telebirr" },
  { id: "insurance", label: "Insurance" },
] as const;

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function ReceptionCashierPage() {
  const router = useRouter();
  const { current, encounters, load } = useEncounterBoard("today");
  const [approving, setApproving] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [rules, setRules] = useState<PaymentRule[]>([]);
  const [ruleId, setRuleId] = useState("");
  const [forgiven, setForgiven] = useState("0");
  const [forgivenReason, setForgivenReason] = useState("");
  const [askingForgive, setAskingForgive] = useState(false);
  const [picked, setPicked] = useState<string[]>(["cash"]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [lastReceipts, setLastReceipts] = useState<PaymentRecord[]>([]);

  const billables = useMemo(() => current?.billables ?? [], [current]);
  const amountDue = Number(current?.amount_due || 0);
  const unpaidCount = useMemo(
    () => billables.filter((b) => b.payment_status !== "PaymentApproved").length,
    [billables],
  );
  const forgiveness = current?.forgiveness ?? null;

  useEffect(() => {
    void api
      .get("/clinic/payment-rules/?kind=discount")
      .then(({ data }) => setRules(results<PaymentRule>(data)))
      .catch(() => undefined);
  }, []);

  // A different visit starts clean.
  const visitId = current?.id;
  useEffect(() => {
    setRuleId(current?.discount_rule ? String(current.discount_rule) : "");
    setForgiven("0");
    setForgivenReason("");
    setPicked(["cash"]);
    setAmounts({});
    setLastReceipts([]);
  }, [visitId, current?.discount_rule]);

  // The saved request fills the form, so what reception sees is what the manager saw.
  useEffect(() => {
    if (forgiveness) {
      setForgiven(String(Number(forgiveness.amount)));
      setForgivenReason(forgiveness.reason);
    }
  }, [forgiveness?.id, forgiveness?.amount, forgiveness?.reason, forgiveness]);

  const rule = rules.find((r) => String(r.id) === ruleId);
  const discount = useMemo(() => {
    if (!rule) return 0;
    const pct = Number(rule.percent) / 100;
    return round2(
      billables.reduce((t, b) => {
        if (b.payment_status === "PaymentApproved") return t;
        const covered = rule.all_services || (b.service != null && rule.service_ids.includes(b.service));
        const due = Number(b.total_amount ?? Number(b.unit_price) * b.quantity) - Number(b.paid_amount || 0);
        return covered && due > 0 ? t + due * pct : t;
      }, 0),
    );
  }, [rule, billables]);

  const forgivenNum = Number(forgiven) || 0;
  const forgivenSaved = forgiveness && ["approved"].includes(forgiveness.status) ? Number(forgiveness.amount) : 0;
  const waived = discount + forgivenSaved;
  const payable = Math.max(round2(amountDue - waived), 0);
  const forgivenDirty =
    forgivenNum !== (forgiveness ? Number(forgiveness.amount) : 0) ||
    (forgivenNum > 0 && forgivenReason.trim() !== (forgiveness?.reason ?? "").trim());

  // One type pays everything; several types are split by hand and must add up.
  const effective = useMemo(() => {
    if (picked.length === 1) return { [picked[0]]: String(payable) } as Record<string, string>;
    return amounts;
  }, [picked, amounts, payable]);
  const paidSum = round2(picked.reduce((t, id) => t + (Number(effective[id]) || 0), 0));
  const splitOk = payable === 0 ? true : round2(paidSum) === payable && picked.every((id) => Number(effective[id]) > 0);

  const blockedByManager =
    forgiveness?.status === "pending"
      ? "Waiting for the manager to approve the forgiven amount."
      : forgiveness?.status === "declined"
        ? "The manager declined this amount. Change it or set it to 0 to continue."
        : forgivenDirty && forgivenNum > 0
          ? "Send the forgiven amount to the manager first."
          : "";
  const canApprove =
    Boolean(current) && unpaidCount > 0 && amountDue > 0 && !blockedByManager && splitOk && picked.length > 0;

  const refresh = useCallback(async () => {
    invalidateEncounterBoardCache("today");
    await load(true);
  }, [load]);

  const askForgive = async () => {
    if (!current) return;
    if (forgivenNum < 0) return toast.error("The forgiven amount can't be less than 0.");
    if (forgivenNum > 0 && !forgivenReason.trim()) return toast.error("Give a reason for the forgiven amount.");
    setAskingForgive(true);
    try {
      await api.post("/clinic/payments/forgive/", {
        encounter: current.id,
        amount: forgivenNum,
        reason: forgivenReason,
      });
      toast.success(forgivenNum > 0 ? "Sent to the manager for approval" : "Forgiven amount removed");
      if (forgivenNum === 0) setForgivenReason("");
      await refresh();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not save the forgiven amount"));
    } finally {
      setAskingForgive(false);
    }
  };

  const approvePay = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!current || !canApprove) return;
    setApproving(true);
    try {
      const { data } = await api.post<PaymentRecord & { payments?: PaymentRecord[] }>("/clinic/payments/approve/", {
        encounter: current.id,
        discount_rule: ruleId ? Number(ruleId) : undefined,
        parts: picked.map((id) => ({ method: id, amount: Number(effective[id]) || 0 })),
      });
      setLastReceipts(data.payments ?? [data]);
      toast.success("Payment approved — units unlocked", { description: "Print a receipt for each payment type below." });
      await refresh();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Payment failed"));
    } finally {
      setApproving(false);
    }
  };

  const printReceipt = (payment: PaymentRecord, visit?: Encounter | null) => {
    const v = visit ?? current;
    if (!v) return;
    const ok = printPaymentReceipt(
      payment,
      {
        patientName: v.patient.full_name,
        mrn: v.patient.mrn,
        encounterNumber: v.number,
        age: v.patient.age,
        gender: v.patient.gender,
        phone: v.patient.phone,
        lines: v.billables,
        vatTotal: v.vat_total,
        siblings: [...(v.payments ?? []), ...lastReceipts.filter((p) => p.encounter === v.id)],
      },
      printClinic(),
    );
    if (!ok) toast.message("Allow pop-ups to print the receipt");
  };

  const checkout = async () => {
    if (!current) return;
    if (amountDue > 0) {
      toast.error(`Payment still due: ${money(amountDue)} ETB`, {
        description: `${unpaidCount} billable line${unpaidCount === 1 ? "" : "s"} not approved yet. Approve payment first, then check out.`,
      });
      return;
    }
    setCheckingOut(true);
    try {
      const { data } = await api.post<CheckoutPrintPayload>(`/clinic/encounters/${current.id}/checkout/`);
      toast.success("Patient checked out");
      const { printed, dual } = printCheckoutDocuments(data, printClinic());
      if (!printed) {
        toast.message(dual ? "Health report & external Rx ready" : "Health report ready", {
          description: "Allow pop-ups to print the checkout documents.",
        });
      } else if (dual) {
        toast.message("Printing two sheets", { description: "Overall health report + outside-pharmacy prescription." });
      }
      invalidateEncounterBoardCache();
      // The visit is closed: go back to today's board, where the patient is no longer listed.
      router.push("/reception");
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Checkout blocked"));
    } finally {
      setCheckingOut(false);
    }
  };

  const payments = [...(current?.payments ?? [])].reverse();

  return (
    <ClinicShell
      title="Cashier"
      subtitle="Approve payment to unlock clinical units, print a receipt for each payment type, then check out."
    >
      <SelectedVisitBanner encounter={current} boardHref="/reception" boardLabel="today board" />

      {current ? (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
            <StatTile label="Billable lines" value={billables.length} tone="navy" />
            <StatTile label="Awaiting approval" value={unpaidCount} tone="orange" />
            <StatTile label="Amount due" value={`${money(amountDue)} ETB`} tone="green" />
            <StatTile label="VAT (15%)" value={`${money(current.vat_total ?? 0)} ETB`} tone="navy" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard kicker="Ledger" title="Billable items" description="Each line must be approved before clinical work proceeds. VAT is worked out from the unit price.">
              {billables.length === 0 ? (
                <EmptyState title="No billables" hint="Services attach when the encounter opens." />
              ) : (
                <div className="space-y-3">
                  {billables.map((b) => (
                    <QueueItem key={b.id}>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-heading font-semibold text-primary">{b.description}</p>
                          <p className="text-xs text-muted-foreground">
                            {money(b.total_amount ?? Number(b.unit_price) * b.quantity)} ETB · VAT {money(b.vat_amount ?? 0)} ETB · {b.department}
                          </p>
                        </div>
                        <StatusPill tone={paymentTone(b.payment_status)}>{formatStatus(b.payment_status)}</StatusPill>
                      </div>
                    </QueueItem>
                  ))}
                </div>
              )}

              {payments.length ? (
                <div className="mt-6">
                  <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Receipts for this visit
                  </p>
                  <div className="space-y-2">
                    {payments.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {tenderLabel(p.tender_method)} · {money(p.amount)} ETB
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {p.invoice_number || p.receipt_number}
                            {p.paid_by_name ? ` · paid by ${p.paid_by_name}` : ""}
                          </p>
                        </div>
                        <Button type="button" size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={() => printReceipt(p)}>
                          <Printer className="size-4" /> Print
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </SectionCard>

            <SectionCard
              kicker="Collection"
              title="Payment & checkout"
              description={canApprove ? "Choose how the patient pays, then approve to unlock doctor, lab, and pharmacy." : amountDue > 0 ? "Complete the steps below to approve." : "Nothing is pending — wait for new billables or check the patient out."}
            >
              <form className="grid gap-4" onSubmit={(e) => void approvePay(e)}>
                <div className="grid gap-1">
                  <label className="text-sm font-medium">Amount due (ETB)</label>
                  <Input value={money(amountDue)} disabled className="h-11 rounded-xl" />
                  <p className="text-xs text-muted-foreground">Fixed from the visit ledger — not editable.</p>
                </div>

                {rules.length > 0 ? (
                  <div className="grid gap-1">
                    <label className="text-sm font-medium">Discount rule</label>
                    <Combobox
                      value={ruleId}
                      onValueChange={setRuleId}
                      options={[{ value: "", label: "No discount" }, ...rules.map((r) => ({ value: String(r.id), label: `${r.name} · ${Number(r.percent)}%` }))]}
                      placeholder="No discount"
                      className="h-11"
                    />
                    {rule ? (
                      <p className="text-xs text-emerald-700">
                        {rule.reason}: − {money(discount)} ETB
                      </p>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid gap-2 rounded-2xl border border-amber-200/70 bg-amber-50/50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-sm font-medium" htmlFor="forgiven">
                      <HandCoins className="size-4 text-amber-700" /> Forgiven amount (ETB)
                    </label>
                    {forgiveness ? (
                      <StatusPill tone={forgiveness.status === "approved" ? "green" : forgiveness.status === "declined" ? "red" : "orange"}>
                        {forgiveness.status === "pending" ? <Clock3 className="mr-1 inline size-3" /> : forgiveness.status === "approved" ? <BadgeCheck className="mr-1 inline size-3" /> : <CircleX className="mr-1 inline size-3" />}
                        {forgiveness.status}
                      </StatusPill>
                    ) : null}
                  </div>
                  <Input
                    id="forgiven"
                    type="number"
                    min={0}
                    step="0.01"
                    value={forgiven}
                    onChange={(e) => setForgiven(e.target.value)}
                    className="h-11 rounded-xl bg-white"
                  />
                  {forgivenNum > 0 || forgiveness ? (
                    <Textarea
                      value={forgivenReason}
                      onChange={(e) => setForgivenReason(e.target.value)}
                      placeholder="Reason for forgiving part of the bill"
                      className="rounded-xl bg-white"
                    />
                  ) : null}
                  {forgiveness?.status === "approved" ? (
                    <p className="text-xs text-emerald-700">Approved by {forgiveness.decided_by_name || "the manager"}. Changing it needs approval again.</p>
                  ) : null}
                  {forgiveness?.status === "declined" ? (
                    <p className="text-xs text-rose-700">Declined by {forgiveness.decided_by_name || "the manager"}{forgiveness.decision_note ? `: ${forgiveness.decision_note}` : ""}</p>
                  ) : null}
                  {forgivenDirty ? (
                    <LoadingButton type="button" variant="outline" className="h-10 rounded-xl" loading={askingForgive} loadingLabel="Sending…" onClick={() => void askForgive()}>
                      {forgivenNum > 0 ? "Send for manager approval" : "Remove forgiven amount"}
                    </LoadingButton>
                  ) : null}
                </div>

                <div className="grid gap-2">
                  <label className="text-sm font-medium">Payment types</label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {TENDERS.map((t) => {
                      const on = picked.includes(t.id);
                      return (
                        <div key={t.id} className={cn("flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2", on && "border-primary/40 bg-primary/5")}>
                          <Checkbox
                            id={`tender-${t.id}`}
                            checked={on}
                            disabled={!canApprove && amountDue <= 0}
                            onCheckedChange={(v) =>
                              setPicked((prev) => (v === true ? [...prev, t.id] : prev.length > 1 ? prev.filter((x) => x !== t.id) : prev))
                            }
                          />
                          <label htmlFor={`tender-${t.id}`} className="flex-1 cursor-pointer text-sm">{t.label}</label>
                          {on && picked.length > 1 ? (
                            <Input
                              type="number"
                              min={0}
                              step="0.01"
                              value={amounts[t.id] ?? ""}
                              onChange={(e) => setAmounts((a) => ({ ...a, [t.id]: e.target.value }))}
                              placeholder="0"
                              className="h-9 w-24 rounded-lg bg-white"
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  {picked.length > 1 ? (
                    <p className={cn("text-xs", splitOk ? "text-emerald-700" : "text-amber-700")}>
                      {money(paidSum)} of {money(payable)} ETB entered. Each type gets its own receipt under one invoice.
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between rounded-2xl bg-primary/5 px-4 py-3 text-sm">
                  <span className="text-muted-foreground">
                    {waived > 0 ? `After ${money(waived)} ETB waived, the patient pays` : "The patient pays"}
                  </span>
                  <span className="font-heading text-lg font-bold text-primary">{money(payable)} ETB</span>
                </div>

                {blockedByManager ? <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">{blockedByManager}</p> : null}

                <SubmitButton className={ctaButtonClass} loading={approving} loadingLabel="Approving…" disabled={!canApprove}>
                  <Wallet className="size-4" />
                  Approve payment
                </SubmitButton>
              </form>

              {lastReceipts.length ? (
                <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <p className="mb-2 text-sm font-semibold text-emerald-800">Payment approved. Print the receipts:</p>
                  <div className="flex flex-wrap gap-2">
                    {lastReceipts.map((p) => (
                      <Button key={p.id} type="button" size="sm" variant="outline" className="gap-1.5 bg-white" onClick={() => printReceipt(p)}>
                        <Printer className="size-4" /> {tenderLabel(p.tender_method)} · {money(p.amount)}
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}

              <LoadingButton
                type="button"
                variant="outline"
                className="mt-4 h-11 w-full rounded-xl"
                onClick={() => void checkout()}
                disabled={current.status === "closed"}
                loading={checkingOut}
                loadingLabel="Checking out…"
              >
                <Receipt className="size-4" />
                Checkout patient
              </LoadingButton>
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-primary/10 bg-slate-50/80 px-4 py-3 text-xs text-muted-foreground">
                <CreditCard className="size-4 shrink-0 text-primary/70" />
                Checkout is blocked until all required billables are approved.
              </div>
            </SectionCard>
          </div>

          <PayForOthers
            payer={current}
            candidates={encounters.filter((e) => e.id !== current.id && Number(e.amount_due || 0) > 0 && !e.forgiveness)}
            onDone={refresh}
            onPrint={printReceipt}
          />
        </>
      ) : (
        <EmptyState title="Select a visit" hint="Tap a patient card on the today board to open cashier." />
      )}
    </ClinicShell>
  );
}

function PayForOthers({
  payer,
  candidates,
  onDone,
  onPrint,
}: {
  payer: Encounter;
  candidates: Encounter[];
  onDone: () => Promise<void>;
  onPrint: (payment: PaymentRecord, visit?: Encounter | null) => void;
}) {
  const [ticked, setTicked] = useState<number[]>([]);
  const [method, setMethod] = useState("cash");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [made, setMade] = useState<{ payment: PaymentRecord; visit: Encounter }[]>([]);

  useEffect(() => {
    setTicked([]);
    setMade([]);
  }, [payer.id]);

  const shown = candidates.filter((c) =>
    `${c.patient.full_name} ${c.patient.mrn} ${c.number}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const total = round2(candidates.filter((c) => ticked.includes(c.id)).reduce((t, c) => t + Number(c.amount_due || 0), 0));

  const pay = async () => {
    setBusy(true);
    try {
      const { data } = await api.post<{ payments: PaymentRecord[] }>("/clinic/payments/pay-for/", {
        payer_encounter: payer.id,
        encounters: ticked,
        tender_method: method,
      });
      setMade(
        data.payments.flatMap((payment) => {
          const visit = candidates.find((c) => c.id === payment.encounter);
          return visit ? [{ payment, visit }] : [];
        }),
      );
      toast.success(`Paid ${ticked.length} bill${ticked.length === 1 ? "" : "s"} for ${payer.patient.full_name}'s account`);
      setTicked([]);
      await onDone();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not pay those bills"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6">
      <SectionCard
        kicker="Pay for someone else"
        title={`${payer.patient.full_name} is paying another patient's bill`}
        description="Tick the open bills to settle in one payment. Each bill gets its own receipt, and both records show who paid."
      >
        {candidates.length === 0 ? (
          <EmptyState title="No other open bills" hint="Other patients with money due show up here." />
        ) : (
          <div className="grid gap-4">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, MRN or visit number" className="h-11 rounded-xl" />
            <div className="grid gap-2 sm:grid-cols-2">
              {shown.map((c) => (
                <label key={c.id} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5", ticked.includes(c.id) && "border-primary/40 bg-primary/5")}>
                  <Checkbox
                    checked={ticked.includes(c.id)}
                    onCheckedChange={(v) => setTicked((prev) => (v === true ? [...prev, c.id] : prev.filter((x) => x !== c.id)))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.patient.full_name}</span>
                    <span className="block text-xs text-muted-foreground">{c.patient.mrn} · {c.number}</span>
                  </span>
                  <span className="text-sm font-semibold text-primary">{money(c.amount_due)} ETB</span>
                </label>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-48">
                <Combobox
                  value={method}
                  onValueChange={setMethod}
                  options={TENDERS.map((t) => ({ value: t.id, label: t.label }))}
                  placeholder="Payment type"
                  className="h-11"
                />
              </div>
              <div className="rounded-xl bg-primary/5 px-4 py-2.5 text-sm">
                Combined total <span className="ml-2 font-heading font-bold text-primary">{money(total)} ETB</span>
              </div>
              <LoadingButton type="button" className={cn(ctaButtonClass, "ml-auto")} disabled={ticked.length === 0} loading={busy} loadingLabel="Paying…" onClick={() => void pay()}>
                <Users className="size-4" /> Pay {ticked.length || ""} bill{ticked.length === 1 ? "" : "s"}
              </LoadingButton>
            </div>
          </div>
        )}
        {made.length ? (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="mb-2 text-sm font-semibold text-emerald-800">Receipts, one for each bill:</p>
            <div className="flex flex-wrap gap-2">
              {made.map(({ payment, visit }) => (
                <Button key={payment.id} type="button" size="sm" variant="outline" className="gap-1.5 bg-white" onClick={() => onPrint(payment, visit)}>
                  <Printer className="size-4" /> {visit.patient.full_name} · {money(payment.amount)}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </SectionCard>
    </div>
  );
}
