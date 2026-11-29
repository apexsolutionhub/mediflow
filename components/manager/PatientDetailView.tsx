"use client";

import { useEffect, useState } from "react";
import { CalendarDays, FlaskConical, Pill, Receipt, Share2, Stethoscope } from "lucide-react";

import { StatusPill } from "@/components/ui-chrome";
import { api } from "@/lib/api";
import { money, type ClinicalOrder, type PaymentRecord, type Referral } from "@/lib/clinic";
import { tenderLabel } from "@/lib/checkout-print";

type Detail = {
  patient: {
    id: number;
    mrn: string;
    name: string;
    age: number;
    gender: string;
    phone: string;
    address: string;
    allergies: string;
    registered_at: string;
  };
  visits: {
    encounter: number;
    number: string;
    status: string;
    registered_at: string;
    checked_out_at: string | null;
    priority: string;
    referred_from: string;
    chart: {
      chief_complaint?: string;
      examination?: string;
      diagnosis?: string;
      clinical_notes?: string;
      treatment_plan?: string;
    } | null;
    lab_radiology: ClinicalOrder[];
    pharmacy: ClinicalOrder[];
    referrals: Referral[];
    payments: PaymentRecord[];
    refunds: { id: number; amount: string | number; reason: string }[];
    total_paid: number | string;
  }[];
  follow_ups: { id: number; scheduled_at: string; reason: string; status?: string; kind?: string }[];
};

const cache = new Map<number, Detail>();
const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString([], { dateStyle: "medium" }) : "—");
const stamp = (iso?: string | null) => (iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—");

function Block({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-primary/10 bg-white/80 p-3">
      <h4 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-(--role-ink) uppercase">
        {icon} {title}
      </h4>
      <div className="space-y-1.5 text-sm">{children}</div>
    </section>
  );
}

const none = <p className="text-xs text-muted-foreground">Nothing recorded.</p>;

function resultText(o: ClinicalOrder) {
  if (o.result_values?.length) return o.result_values.map((v) => `${v.name} ${v.value} ${v.unit ?? ""}`.trim()).join(", ");
  if (o.radiology_report) return o.radiology_report.impression || o.radiology_report.findings || "";
  return o.result_text || "";
}

/** Everything about one patient, loaded when first shown. Used in the hover card and in the full sheet. */
export function PatientDetailView({ patientId }: { patientId: number }) {
  const [detail, setDetail] = useState<Detail | null>(cache.get(patientId) ?? null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (cache.has(patientId)) return;
    let cancelled = false;
    api
      .get<Detail>(`/clinic/patient-history/${patientId}/`)
      .then(({ data }) => {
        cache.set(patientId, data);
        if (!cancelled) setDetail(data);
      })
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [patientId]);

  if (error) return <p className="p-3 text-sm text-rose-600">Could not load this patient.</p>;
  if (!detail) return <p className="p-3 text-sm text-muted-foreground">Loading…</p>;
  const p = detail.patient;

  return (
    <div className="space-y-3">
      <div>
        <p className="font-heading text-lg font-semibold text-primary">{p.name}</p>
        <p className="text-xs text-muted-foreground">
          {p.mrn} · {p.age} years · {p.gender}
          {p.phone ? ` · ${p.phone}` : ""}
          {p.address ? ` · ${p.address}` : ""}
        </p>
        {p.allergies ? <p className="mt-1 rounded-lg bg-rose-50 px-2 py-1 text-xs text-rose-700">Allergies: {p.allergies}</p> : null}
        <p className="mt-1 text-xs text-muted-foreground">Registered {day(p.registered_at)}</p>
      </div>

      {detail.visits.length === 0 ? <p className="text-sm text-muted-foreground">No visits yet.</p> : null}
      {detail.visits.map((v) => (
        <div key={v.encounter} className="space-y-2 rounded-2xl border border-primary/15 bg-slate-50/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-heading text-sm font-semibold text-primary">Visit {v.number}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {v.referred_from ? <StatusPill tone="navy">Referred from {v.referred_from}</StatusPill> : null}
              <StatusPill tone={v.status === "closed" ? "muted" : "green"}>{v.status}</StatusPill>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Registered {stamp(v.registered_at)} · {v.checked_out_at ? `checked out ${stamp(v.checked_out_at)}` : "not checked out"}
          </p>

          <Block icon={<Stethoscope className="size-3.5" />} title="Doctor chart">
            {v.chart && (v.chart.chief_complaint || v.chart.diagnosis || v.chart.examination || v.chart.clinical_notes || v.chart.treatment_plan) ? (
              <>
                {v.chart.chief_complaint ? <p><span className="font-medium">Complaint:</span> {v.chart.chief_complaint}</p> : null}
                {v.chart.examination ? <p><span className="font-medium">Examination:</span> {v.chart.examination}</p> : null}
                {v.chart.diagnosis ? <p><span className="font-medium">Diagnosis:</span> {v.chart.diagnosis}</p> : null}
                {v.chart.clinical_notes ? <p><span className="font-medium">Notes:</span> {v.chart.clinical_notes}</p> : null}
                {v.chart.treatment_plan ? <p><span className="font-medium">Plan:</span> {v.chart.treatment_plan}</p> : null}
              </>
            ) : (
              none
            )}
          </Block>

          <Block icon={<FlaskConical className="size-3.5" />} title="Lab and radiology">
            {v.lab_radiology.length === 0
              ? none
              : v.lab_radiology.map((o) => (
                  <p key={o.id}>
                    <span className="font-medium">{o.test_name || o.details}</span>{" "}
                    <span className="text-xs text-muted-foreground">({o.order_type}, {o.status})</span>
                    {resultText(o) ? <span className="block text-muted-foreground">{resultText(o)}</span> : null}
                  </p>
                ))}
          </Block>

          <Block icon={<Pill className="size-3.5" />} title="Pharmacy orders">
            {v.pharmacy.length === 0
              ? none
              : v.pharmacy.map((o) => (
                  <p key={o.id}>
                    <span className="font-medium">{o.medicine_name || o.details.split(" · ")[0]}</span>{" "}
                    <span className="text-xs text-muted-foreground">({o.status})</span>
                  </p>
                ))}
          </Block>

          <Block icon={<Share2 className="size-3.5" />} title="Referrals">
            {v.referrals.length === 0
              ? none
              : v.referrals.map((r) => (
                  <p key={r.id}>
                    {r.destination_kind === "external" ? r.external_institution || "Outside organization" : `${r.to_branch} · ${r.to_department}`}
                    <span className="text-xs text-muted-foreground"> ({r.approval_status})</span>
                  </p>
                ))}
          </Block>

          <Block icon={<Receipt className="size-3.5" />} title="Payments">
            {v.payments.length === 0
              ? none
              : v.payments.map((pay) => (
                  <p key={pay.id} className="flex justify-between gap-2">
                    <span>{tenderLabel(pay.tender_method)} · {pay.receipt_number}</span>
                    <span className="font-semibold">{money(pay.amount)} ETB</span>
                  </p>
                ))}
            {v.refunds.map((r) => (
              <p key={`r${r.id}`} className="flex justify-between gap-2 text-rose-700">
                <span>Refund · {r.reason}</span>
                <span>− {money(r.amount)} ETB</span>
              </p>
            ))}
            <p className="flex justify-between border-t border-primary/10 pt-1.5 font-semibold">
              <span>Total paid</span>
              <span>{money(v.total_paid)} ETB</span>
            </p>
          </Block>
        </div>
      ))}

      <Block icon={<CalendarDays className="size-3.5" />} title="Follow-ups and appointments">
        {detail.follow_ups.length === 0
          ? none
          : detail.follow_ups.map((a) => (
              <p key={a.id}>
                {stamp(a.scheduled_at)} · {a.kind === "follow_up" ? "Follow-up" : "Appointment"}
                {a.reason ? ` · ${a.reason}` : ""}
                {a.status ? <span className="text-xs text-muted-foreground"> ({a.status})</span> : null}
              </p>
            ))}
      </Block>
    </div>
  );
}
