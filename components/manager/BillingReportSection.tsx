"use client";

import { CircleCheck } from "lucide-react";

import { SectionCard, StatTile } from "@/components/ui-chrome";
import { money, type BillingReport } from "@/lib/clinic";
import { tenderLabel } from "@/lib/checkout-print";

type Row = { key: string; cells: React.ReactNode[] };

function ReportTable({ head, rows, empty }: { head: string[]; rows: Row[]; empty: string }) {
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="max-h-72 overflow-auto rounded-xl border border-primary/10">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="sticky top-0 bg-slate-50 text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-primary/5">
              {r.cells.map((c, i) => (
                <td key={i} className="px-3 py-2 align-top">{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const amount = (v: number | string) => <span className="font-semibold text-primary">{money(v)} ETB</span>;

/** Gross → refunds → net, and every amount that was waived or reduced, with who, when and why. */
export function BillingReportSection({ billing }: { billing: BillingReport }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="Gross revenue" value={`${money(billing.gross_revenue)} ETB`} tone="green" />
        <StatTile label="Refunds (deducted)" value={`− ${money(billing.refunds)} ETB`} tone="rose" />
        <StatTile label="Net revenue" value={`${money(billing.net_revenue)} ETB`} tone="green" />
        <StatTile label="Discounts given" value={`${money(billing.discount_total)} ETB`} tone="orange" />
        <StatTile label="Forgiven amounts" value={`${money(billing.forgiven_total)} ETB`} tone="orange" />
      </div>
      <p className="-mt-3 text-xs text-muted-foreground">
        VAT collected in this period: <span className="font-semibold">{money(billing.vat_collected)} ETB</span> ({Number(billing.vat_percent)}% of the amounts paid).
      </p>

      {(() => {
        // Sections with nothing in them collapse into one slim line, so the page is not full of empty cards.
        const sections = [
          {
            key: "refunds", title: "Refunds", description: "Each refund with the manager who gave it and the reason.",
            head: ["When", "Patient", "Amount", "Reason", "By"],
            rows: billing.refund_rows.map((r, i) => ({ key: `rf${i}`, cells: [r.when, r.patient, amount(r.amount), r.rule ? `${r.reason} (${r.rule})` : r.reason, r.by || "—"] })),
          },
          {
            key: "discounts", title: "Discounts", description: "Reception applied a rule you set up.",
            head: ["When", "Patient", "Amount", "Rule · reason", "By"],
            rows: billing.discounts.map((r, i) => ({ key: `d${i}`, cells: [r.when, r.patient, amount(r.amount), `${r.rule} · ${r.reason}`, r.by || "—"] })),
          },
          {
            key: "forgiven", title: "Forgiven amounts", description: "Waived by approval. Shows who asked and who approved.",
            head: ["When", "Patient", "Amount", "Reason", "Asked by", "Approved by"],
            rows: billing.forgiven.map((r, i) => ({ key: `f${i}`, cells: [r.when, r.patient, amount(r.amount), r.reason, r.by || "—", r.approved_by || "—"] })),
          },
          {
            key: "merged", title: "Merged payments", description: "One invoice paid with more than one payment type.",
            head: ["When", "Patient", "Invoice", "Parts", "Total"],
            rows: billing.merged_payments.map((r) => ({
              key: r.invoice,
              cells: [r.when, r.patient, r.invoice, r.parts.map((p) => `${tenderLabel(p.method)} ${money(p.amount)}`).join(" + "), amount(r.total)],
            })),
          },
          {
            key: "proxy", title: "Paid for someone else", description: "A bill settled by a different patient.",
            head: ["When", "Payer", "Beneficiary", "Amount", "By"],
            rows: billing.paid_for_others.map((r, i) => ({ key: `p${i}`, cells: [r.when, r.payer, r.patient, amount(r.amount), r.by || "—"] })),
          },
        ];
        const filled = sections.filter((x) => x.rows.length > 0);
        const empty = sections.filter((x) => x.rows.length === 0);
        return (
          <>
            {filled.length > 0 ? (
              <div className="grid gap-6 xl:grid-cols-2">
                {filled.map((x) => (
                  <SectionCard key={x.key} kicker="Billing" title={x.title} description={x.description}>
                    <ReportTable head={x.head} rows={x.rows} empty="" />
                  </SectionCard>
                ))}
              </div>
            ) : null}
            {empty.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-primary/10 bg-linear-to-r from-emerald-50/70 via-white to-sky-50/60 px-4 py-3 text-sm">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <CircleCheck className="size-4" /> Nothing to report in this period
                </span>
                {empty.map((x) => (
                  <span key={x.key} className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs text-muted-foreground ring-1 ring-primary/10">
                    {x.title}
                  </span>
                ))}
              </div>
            ) : null}
          </>
        );
      })()}
    </div>
  );
}
