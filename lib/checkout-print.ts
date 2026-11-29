import type { Appointment, ClinicalOrder, Encounter, PaymentRecord } from "@/lib/clinic";
import {
  documentHtml,
  emptyLine,
  escapeHtml,
  formatWhen,
  grandTotal,
  infoGrid,
  linesTable,
  listItems,
  cutLine,
  money,
  nl,
  openPrintWindow,
  raw,
  section,
  sheetHtml,
  signatureLine,
  totalsBox,
  type PrintClinic,
} from "@/lib/print-kit";

export type CheckoutPrintPayload = Encounter & {
  external_prescriptions?: {
    id: number;
    details: string;
    medicine_name?: string;
  }[];
  follow_up_appointments?: Appointment[];
  referrals?: {
    id: number;
    to_department?: string;
    to_branch?: string;
    diagnosis?: string;
    lab_summary?: string;
    destination_kind?: string;
    external_institution?: string;
    approval_status?: string;
  }[];
};

export type CheckoutPrintClinic = PrintClinic;

const PRIORITY: Record<string, string> = { very_high: "Very high", high: "High", normal: "Normal" };

function isExternalRx(order: ClinicalOrder) {
  return order.order_type === "prescription" && String(order.fulfillment || "").includes("external");
}

function isClinicRx(order: ClinicalOrder) {
  return order.order_type === "prescription" && !isExternalRx(order);
}

const TENDER_LABEL: Record<string, string> = {
  cash: "Cash",
  bank: "Bank",
  telebirr: "Telebirr",
  insurance: "Insurance",
  waived: "Fully waived",
};

export function tenderLabel(method: string) {
  if (method.startsWith("mixed")) return "Mixed";
  return TENDER_LABEL[method] ?? method;
}

function patientLabel(data: CheckoutPrintPayload) {
  return data.patient?.full_name || "Patient";
}

function resultSummary(o: ClinicalOrder) {
  if (o.result_values?.length) {
    return o.result_values
      .map((v) => {
        const flag = v.flag && v.flag !== "normal" ? ` (${v.flag})` : "";
        return `${escapeHtml(v.name)}: <strong>${escapeHtml(v.value)}</strong> ${escapeHtml(v.unit ?? "")}${escapeHtml(flag)}`;
      })
      .join("<br/>");
  }
  if (o.radiology_report) {
    return nl(o.radiology_report.impression || o.radiology_report.findings || "");
  }
  return o.result_text ? nl(o.result_text) : "";
}

function patientBlock(data: CheckoutPrintPayload, extra: [string, string | undefined | null][] = [], withPriority = true) {
  const p = data.patient;
  const rows: [string, string | undefined | null][] = [
    ["Patient", p?.full_name],
    ["MRN", p?.mrn],
    ["Age", p?.age != null ? `${p.age} years` : ""],
    ["Gender", p?.gender],
    ["Phone", p?.phone],
    ["Address", p?.address],
    ["Visit number", data.number],
    ["Visit type", data.arrival_type ? `${data.arrival_type[0].toUpperCase()}${data.arrival_type.slice(1)}` : ""],
    ...(withPriority ? ([["Priority", PRIORITY[data.priority ?? "normal"]]] as [string, string][]) : []),
    ...extra,
  ];
  return infoGrid(rows.filter(([, v]) => v != null && v !== ""), 3);
}

/** Two sections side by side, so the report stays on one page. */
const pair = (left: string, right: string) => `<div class="pair">${left}${right}</div>`;

function buildHealthReportBody(data: CheckoutPrintPayload) {
  const chart = data.chart;
  const orders = data.orders || [];
  const lab = orders.filter((o) => o.order_type === "lab");
  const radiology = orders.filter((o) => o.order_type === "radiology");
  const clinicRx = orders.filter(isClinicRx);
  const externalRx = data.external_prescriptions?.length
    ? data.external_prescriptions
    : orders.filter(isExternalRx).map((o) => ({
        id: o.id,
        details: o.details,
        medicine_name: o.details?.split(" · ")[0] || "Medicine",
      }));
  const appointments = data.follow_up_appointments || [];
  const referrals = data.referrals || [];
  const payments = data.payments || [];
  const refunds = data.refunds || [];
  const nurseNotes = data.nurse_notes || [];

  const patientHtml =
    patientBlock(data, [
      ["Checked out", formatWhen(data.closed_at || new Date().toISOString())],
      ["Referred from", (data as { referred_from_branch?: string }).referred_from_branch],
    ]) + (data.patient?.allergies ? `<p class="note"><strong>Allergies:</strong> ${escapeHtml(data.patient.allergies)}</p>` : "");

  const chartRows: [string, ReturnType<typeof raw>][] = [];
  if (chart?.chief_complaint) chartRows.push(["Chief complaint", raw(nl(chart.chief_complaint))]);
  if (chart?.examination) chartRows.push(["Examination", raw(nl(chart.examination))]);
  if (chart?.clinical_notes) chartRows.push(["Clinical notes", raw(nl(chart.clinical_notes))]);
  if (chart?.treatment_plan) chartRows.push(["Treatment plan", raw(nl(chart.treatment_plan))]);
  const diagnosisHtml = chart?.diagnosis
    ? `<div class="dx"><p class="label">Diagnosis</p><p class="dx-text">${nl(chart.diagnosis)}</p></div>`
    : "";
  const chartHtml =
    diagnosisHtml + (chartRows.length ? infoGrid(chartRows, 2) : diagnosisHtml ? "" : emptyLine("No clinical chart recorded for this visit."));

  const nurseHtml = nurseNotes.length
    ? listItems(
        nurseNotes.map((n) => {
          const vitals = n.vitals_display
            ? n.vitals_display.map((r) => `${r.label}: ${r.value}${r.unit ? ` ${r.unit}` : ""}`).join(", ")
            : n.vitals && typeof n.vitals === "object"
              ? Object.entries(n.vitals)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(", ")
              : "";
          const heading = n.stage_label ? `${n.stage_label} · ${n.assessment_label ?? ""}` : n.note_type || "Note";
          return `<strong>${escapeHtml(heading)}</strong>${n.content ? ` — ${nl(n.content)}` : ""}${
            vitals ? `<br/><span class="muted">${escapeHtml(vitals)}</span>` : ""
          }`;
        }),
      )
    : emptyLine("No nurse notes for this visit.");

  const diagHtml = (rows: ClinicalOrder[], empty: string) =>
    rows.length
      ? linesTable(
          [{ text: "Request" }, { text: "Status" }, { text: "Result" }],
          rows.map((o) => [
            o.test_name || o.details || o.order_type,
            o.status,
            raw(resultSummary(o) || '<span class="muted">Not reported</span>'),
          ]),
        )
      : emptyLine(empty);

  const clinicRxHtml = clinicRx.length
    ? clinicRx
        .map(
          (o) => `<div class="rx-card"><p class="rx-name">${escapeHtml(
            o.medicine_name || o.details?.split(" · ")[0] || "Medicine",
          )}</p><p class="rx-meta">${nl(o.details || "")}</p>
          ${o.expiry_warning ? `<p class="note">${escapeHtml(o.expiry_warning)}</p>` : ""}
          <p class="muted">Clinic pharmacy · ${escapeHtml(o.status)}</p></div>`,
        )
        .join("")
    : emptyLine("No clinic-pharmacy medicines on this visit.");

  const apptHtml = appointments.length
    ? listItems(
        appointments.map(
          (a) => `<strong>${escapeHtml(formatWhen(a.scheduled_at))}</strong>${a.reason ? ` — ${escapeHtml(a.reason)}` : ""}`,
        ),
      )
    : emptyLine("No follow-up appointment scheduled.");

  const referralHtml = referrals.length
    ? listItems(
        referrals.map((r) => {
          const where =
            r.destination_kind === "external"
              ? r.external_institution || "Outside organization"
              : [r.to_branch, r.to_department].filter(Boolean).join(" · ");
          return `<strong>${escapeHtml(where || "Referral")}</strong>${r.diagnosis ? ` — ${escapeHtml(r.diagnosis)}` : ""}${
            r.lab_summary ? `<br/><span class="muted">${nl(r.lab_summary)}</span>` : ""
          }`;
        }),
      )
    : emptyLine("No referrals recorded.");

  const billLines = data.billables || [];
  const lineTotal = (b: (typeof billLines)[number]) => Number(b.total_amount ?? Number(b.unit_price) * b.quantity);
  const billTotal = billLines.reduce((t, b) => t + lineTotal(b), 0);
  const paidTotal = payments.reduce((t, p) => t + Number(p.amount), 0);
  const refundTotal = refunds.reduce((t, r) => t + Number(r.amount), 0);
  const discountTotal = payments.reduce((t, p) => t + Number(p.discount_amount || 0), 0);
  const forgivenTotal = payments.reduce((t, p) => t + Number(p.forgiven_amount || 0), 0);

  const billHtml = billLines.length
    ? linesTable(
        [{ text: "Service" }, { text: "Qty", num: true }, { text: "Unit", num: true }, { text: "Amount", num: true }],
        billLines.map((b) => [
          raw(`${escapeHtml(b.description)}<span class="sub">${escapeHtml(b.department)}</span>`),
          String(b.quantity),
          money(b.unit_price),
          money(lineTotal(b)),
        ]),
      )
    : emptyLine("No billable services on this visit.");

  const payHtml = payments.length
    ? linesTable(
        [{ text: "Receipt" }, { text: "Type" }, { text: "Amount", num: true }],
        payments.map((p) => [
          raw(`${escapeHtml(p.receipt_number || "Receipt")}${p.invoice_number ? `<span class="sub">Invoice ${escapeHtml(p.invoice_number)}</span>` : ""}`),
          tenderLabel(p.tender_method || ""),
          money(p.amount),
        ]),
      )
    : emptyLine("No payments recorded on this visit.");

  const totals: [string, string][] = [["Billed", `${money(billTotal)} ETB`]];
  if (discountTotal > 0) totals.push(["Discount", `− ${money(discountTotal)} ETB`]);
  if (forgivenTotal > 0) totals.push(["Forgiven by the clinic", `− ${money(forgivenTotal)} ETB`]);
  if (refundTotal > 0) totals.push(["Refunded", `− ${money(refundTotal)} ETB`]);
  if (data.vat_total != null) totals.push(["VAT (15%) shown on services", `${money(data.vat_total)} ETB`]);

  const externalNote = externalRx.length
    ? `<div class="note"><strong>${externalRx.length} outside-pharmacy medicine${
        externalRx.length === 1 ? "" : "s"
      }</strong> are printed on a separate prescription sheet for the patient to take to an external pharmacy.</div>`
    : "";

  return [
    section("Patient & visit", patientHtml, "band"),
    pair(section("Clinical assessment", chartHtml), section("Nursing notes & vitals", nurseHtml)),
    pair(section("Laboratory", diagHtml(lab, "No laboratory orders.")), section("Radiology", diagHtml(radiology, "No radiology orders."))),
    section("Clinic pharmacy medicines", clinicRxHtml),
    pair(section("Follow-up appointments", apptHtml), section("Referrals", referralHtml)),
    pair(section("Services billed", billHtml), section("Payments", payHtml + totalsBox(totals))),
    grandTotal("Total paid", `${money(paidTotal - refundTotal)} ETB`, [
      `Visit ${data.number || ""}`,
      refundTotal > 0 ? `After ${money(refundTotal)} ETB refunded` : "All services settled",
    ]),
    externalNote,
    signatureLine("Reception", "Patient"),
  ].join("");
}

function buildExternalRxBody(data: CheckoutPrintPayload) {
  const external = data.external_prescriptions?.length
    ? data.external_prescriptions
    : (data.orders || []).filter(isExternalRx).map((o) => ({
        id: o.id,
        details: o.details,
        medicine_name: o.details?.split(" · ")[0] || "Medicine",
      }));

  const title = `<div class="rx-title"><span class="rx-glyph">&#8478;</span><div><h3>Prescription for an outside pharmacy</h3><p>${external.length} medicine${
    external.length === 1 ? "" : "s"
  } · not dispensed from the clinic pharmacy</p></div></div>`;

  const patient =
    patientBlock(data, [], false) +
    (data.patient?.allergies ? `<p class="note"><strong>Allergies:</strong> ${escapeHtml(data.patient.allergies)}</p>` : "");

  const lines = `<div class="rx-list">${external
    .map(
      (rx) => `<div class="rx-card">
        <p class="rx-name">${escapeHtml(rx.medicine_name || "Medicine")}</p>
        <p class="rx-meta">${nl((rx.details || "").split(" · ").slice(1).join("\n") || rx.details || "")}</p>
      </div>`,
    )
    .join("")}</div>`;

  const foot = `<div class="rx-foot">
    <p class="rx-valid"><strong>For the pharmacist.</strong> Dispense exactly as written. Ask the patient about the allergies above before dispensing. Issued on ${escapeHtml(
      formatWhen(data.closed_at || new Date().toISOString()),
    )}. Valid for 30 days.</p>
    <div class="rx-stamp">Clinic stamp</div>
  </div>`;

  return title + section("Patient", patient, "band") + section("Medicines", lines) + foot + signatureLine("Prescribing doctor", "Pharmacist");
}

/**
 * Prints the visit health report always.
 * When outside-pharmacy medicines exist, appends a second page (same print job, separate sheet).
 */
export function printCheckoutDocuments(
  data: CheckoutPrintPayload,
  clinic: CheckoutPrintClinic,
): { printed: boolean; dual: boolean } {
  const externalCount = data.external_prescriptions?.length || (data.orders || []).filter(isExternalRx).length;
  const dual = externalCount > 0;
  const who = `Visit ${data.number || ""} · ${patientLabel(data)}`;

  const healthSheet = sheetHtml(
    clinic,
    { kind: "Visit summary", title: "Overall health report", subtitle: who, chips: [`Visit ${data.number || ""}`] },
    buildHealthReportBody(data),
    "Visit health summary",
    true,
  );
  const rxSheet = dual
    ? sheetHtml(
        clinic,
        { kind: "Prescription", title: "Outside pharmacy prescription", subtitle: who, chips: [`Visit ${data.number || ""}`] },
        buildExternalRxBody(data),
        "External prescription",
        true,
      )
    : "";

  const title = dual ? "Health report & external prescription" : "Health report";
  const printed = openPrintWindow(documentHtml(title, healthSheet + (dual ? cutLine("Cut here · the page below is for the outside pharmacy only") : "") + rxSheet), dual ? "Health report & external Rx" : "Health report");
  return { printed, dual };
}

export type ReceiptVisit = {
  patientName: string;
  mrn?: string;
  encounterNumber: string;
  age?: number;
  gender?: string;
  phone?: string;
  /** The visit's bill lines, so the receipt shows what was paid for. */
  lines?: { description: string; department: string; quantity: number; unit_price: string | number; total_amount?: string | number }[];
  vatTotal?: string | number;
  /** Other parts of the same invoice (a mixed payment), so the receipt shows the whole picture. */
  siblings?: PaymentRecord[];
};

/** One receipt for one payment type, with the invoice number the parts of a mixed payment share. */
export function printPaymentReceipt(payment: PaymentRecord, visit: ReceiptVisit, clinic: CheckoutPrintClinic): boolean {
  const discount = Number(payment.discount_amount || 0);
  const forgiven = Number(payment.forgiven_amount || 0);
  const parts = (visit.siblings ?? []).filter((s) => s.invoice_number && s.invoice_number === payment.invoice_number);
  const invoiceTotal = parts.length ? parts.reduce((t, s) => t + Number(s.amount), 0) : Number(payment.amount);

  const infoRows: [string, string | undefined | null][] = [
    ["Patient", visit.patientName + (visit.mrn ? ` (${visit.mrn})` : "")],
    ["Visit", visit.encounterNumber],
    ["Age / gender", [visit.age != null ? `${visit.age} years` : "", visit.gender].filter(Boolean).join(" · ")],
    ["Phone", visit.phone],
    ["Invoice number", payment.invoice_number],
    ["Receipt number", payment.receipt_number],
    ["Payment type", tenderLabel(payment.tender_method)],
    ["Paid on", formatWhen(payment.created_at)],
    ["Received by", payment.processed_by_name],
  ];
  if (payment.paid_by_name) infoRows.push(["Paid by", payment.paid_by_name]);
  const who = infoGrid(infoRows, 3);

  const lineTotal = (b: NonNullable<ReceiptVisit["lines"]>[number]) => Number(b.total_amount ?? Number(b.unit_price) * b.quantity);
  const lines = visit.lines?.length
    ? linesTable(
        [{ text: "Service" }, { text: "Qty", num: true }, { text: "Unit", num: true }, { text: "Amount", num: true }],
        visit.lines.map((b) => [
          raw(`${escapeHtml(b.description)}<span class="sub">${escapeHtml(b.department)}</span>`),
          String(b.quantity),
          money(b.unit_price),
          money(lineTotal(b)),
        ]),
      )
    : "";

  const totals: [string, string][] = [];
  if (visit.lines?.length) totals.push(["Services total", `${money(visit.lines.reduce((t, b) => t + lineTotal(b), 0))} ETB`]);
  if (discount > 0) totals.push([`Discount${payment.discount_rule_name ? ` · ${payment.discount_rule_name}` : ""}`, `− ${money(discount)} ETB`]);
  if (forgiven > 0) totals.push(["Forgiven amount (manager approved)", `− ${money(forgiven)} ETB`]);
  if (Number(payment.vat_amount || 0) > 0) totals.push(["VAT (15%) in this payment", `${money(payment.vat_amount)} ETB`]);
  if (visit.vatTotal != null && Number(visit.vatTotal) > 0) totals.push(["VAT (15%) on the services", `${money(visit.vatTotal)} ETB`]);

  const split =
    parts.length > 1
      ? `<div class="note"><strong>One invoice, ${parts.length} payment types:</strong> ${parts
          .map((s) => `${escapeHtml(tenderLabel(s.tender_method))} ${money(s.amount)} ETB`)
          .join(" + ")} = <strong>${money(invoiceTotal)} ETB</strong>. Each type has its own receipt.</div>`
      : "";

  const body =
    grandTotal("Amount received", `${money(payment.amount)} ETB`, [tenderLabel(payment.tender_method), `Receipt ${payment.receipt_number}`]) +
    section("Patient & payment", who) +
    (lines ? section("What was paid for", lines + (totals.length ? totalsBox(totals) : "")) : totals.length ? section("Adjustments", totalsBox(totals)) : "") +
    split +
    signatureLine("Cashier", "Patient");

  const html = documentHtml(
    `Receipt ${payment.receipt_number}`,
    sheetHtml(
      clinic,
      {
        kind: "Payment receipt",
        title: `${tenderLabel(payment.tender_method)} payment`,
        subtitle: formatWhen(payment.created_at),
        chips: payment.invoice_number ? [`Invoice ${payment.invoice_number}`] : [],
      },
      body,
      "Payment receipt · thank you",
    ),
  );
  return openPrintWindow(html, `Receipt ${payment.receipt_number}`);
}

export type RefundReceipt = {
  amount: string | number;
  reason: string;
  rule_name?: string;
  processed_by_name?: string;
  created_at?: string;
  patient_name?: string;
  encounter_number?: string;
};

/** What the manager hands over with a refund: how much, why, and who approved it. */
export function printRefundReceipt(
  refund: RefundReceipt,
  extra: { mrn?: string; paidBefore?: string | number },
  clinic: CheckoutPrintClinic,
): boolean {
  const body =
    grandTotal("Amount refunded", `${money(refund.amount)} ETB`, [refund.rule_name ? `Rule · ${refund.rule_name}` : "Manual refund"]) +
    section(
      "Refund details",
      infoGrid(
        [
          ["Patient", refund.patient_name + (extra.mrn ? ` (${extra.mrn})` : "")],
          ["Visit", refund.encounter_number],
          ["Refunded on", formatWhen(refund.created_at)],
          ["Approved by", refund.processed_by_name],
          ["Paid before refund", extra.paidBefore != null ? `${money(extra.paidBefore)} ETB` : ""],
          ["Reason", raw(nl(refund.reason))],
        ].filter(([, v]) => v !== "" && v != null) as [string, string | ReturnType<typeof raw>][],
        2,
      ),
    ) +
    `<p class="note">This refund is deducted from the clinic's revenue and recorded in the manager's reports.</p>` +
    signatureLine("Manager", "Patient");
  return openPrintWindow(
    documentHtml(
      "Refund receipt",
      sheetHtml(clinic, { kind: "Refund receipt", title: "Refund", subtitle: formatWhen(refund.created_at) }, body, "Refund receipt"),
    ),
    "Refund receipt",
  );
}
