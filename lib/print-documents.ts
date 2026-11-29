/** The other printed documents: appointment slip, lab / radiology report, pharmacy dispense receipt. */
import type { Appointment, ClinicalOrder } from "@/lib/clinic";
import { formatStatus } from "@/lib/clinic";
import { escapeHtml, formatWhen, infoGrid, nl, printDocument, raw, section, signatureLine, type PrintClinic } from "@/lib/print-kit";

const PRIORITY: Record<string, string> = { very_high: "Very high", high: "High", normal: "Normal" };

/** What the patient takes home after booking: when to come, what to bring, and how to change it. */
export function printAppointmentSlip(
  appt: Pick<Appointment, "id" | "patient_name" | "patient_mrn" | "patient_phone" | "scheduled_at" | "reason" | "kind" | "priority" | "status_label">,
  clinic: PrintClinic,
) {
  const when = new Date(appt.scheduled_at);
  const day = when.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const time = when.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const body =
    `<div class="grand"><div><p class="g-label">Your appointment</p><p class="g-value" style="font-size:22px">${escapeHtml(day)}</p></div>` +
    `<div class="g-side"><div style="font-size:20px;font-weight:800">${escapeHtml(time)}</div><div>${escapeHtml(appt.kind === "follow_up" ? "Follow-up visit" : "Registered appointment")}</div></div></div>` +
    section(
      "Patient",
      infoGrid(
        [
          ["Name", appt.patient_name],
          ["MRN", appt.patient_mrn],
          ["Phone", appt.patient_phone],
          ["Reason", appt.reason],
          ["Priority", PRIORITY[appt.priority ?? "normal"]],
          ["Status", appt.status_label],
        ].filter(([, v]) => v) as [string, string][],
        3,
      ),
    ) +
    section(
      "Please remember",
      `<ul><li>Arrive 10 minutes before your time and tell reception your name.</li><li>Bring this slip and any earlier medical papers or medicines.</li><li>To change or cancel, call or visit the clinic before ${escapeHtml(time)} on the day.</li></ul>`,
    ) +
    signatureLine("Reception", "Patient");
  return printDocument(
    clinic,
    { kind: "Appointment", title: "Appointment slip", subtitle: formatWhen(appt.scheduled_at), chips: [`Ref #${appt.id}`] },
    body,
    "Appointment slip",
  );
}

/** A lab or radiology result the doctor receives. `resultHtml` is already escaped markup. */
export function printDiagnosticReport(
  order: Pick<ClinicalOrder, "id" | "patient_name" | "encounter_number" | "test_name" | "details" | "status" | "order_type">,
  opts: { title: string; resultLabel: string; resultHtml: string; reportedBy?: string },
  clinic: PrintClinic,
) {
  const test = order.test_name || order.details || "";
  const body =
    section(
      "Patient & request",
      infoGrid(
        [
          ["Patient", order.patient_name],
          ["Visit", order.encounter_number],
          ["Request", test],
          ["Type", order.order_type === "lab" ? "Laboratory" : "Radiology"],
          ["Status", formatStatus(order.status)],
          ["Reported by", opts.reportedBy],
        ].filter(([, v]) => v) as [string, string][],
        3,
      ),
    ) +
    (order.test_name && order.details && order.details !== order.test_name
      ? section("Doctor's note", `<p class="value">${nl(order.details)}</p>`)
      : "") +
    section(opts.resultLabel, `<div class="value">${opts.resultHtml}</div>`) +
    signatureLine(order.order_type === "lab" ? "Laboratory" : "Radiology", "Doctor");
  return printDocument(
    clinic,
    { kind: opts.title, title: test || opts.title, subtitle: `Visit ${order.encounter_number ?? ""} · ${order.patient_name ?? ""}`, chips: [`Order #${order.id}`] },
    body,
    opts.title,
  );
}

/** Given to the patient with the medicine: what, how much, how to take it, and any expiry warning. */
export function printDispenseReceipt(
  order: Pick<ClinicalOrder, "id" | "patient_name" | "encounter_number" | "details" | "expiry_warning" | "duration_end" | "till_medicine_ends">,
  dispensed: { medicine: string; quantity: string; dispensedBy?: string },
  clinic: PrintClinic,
) {
  const directions = (order.details || "")
    .split(" · ")
    .map((p) => p.trim())
    .filter((p, i) => p && !/^fulfillment:/i.test(p) && !(i === 0 && p.toLowerCase() === dispensed.medicine.toLowerCase()))
    .join(" · ");
  const body =
    `<div class="grand"><div><p class="g-label">Medicine</p><p class="g-value" style="font-size:22px">${escapeHtml(dispensed.medicine)}</p></div>` +
    `<div class="g-side"><div style="font-size:18px;font-weight:800">${escapeHtml(dispensed.quantity)}</div><div>dispensed today</div></div></div>` +
    section(
      "Patient & prescription",
      infoGrid(
        [
          ["Patient", order.patient_name],
          ["Visit", order.encounter_number],
          ["Dispensed by", dispensed.dispensedBy],
          ["Treatment until", order.till_medicine_ends ? "Till the medicine ends" : order.duration_end ? new Date(order.duration_end).toLocaleDateString(undefined, { dateStyle: "long" }) : ""],
          ["Directions", directions ? raw(nl(directions)) : ""],
        ].filter(([, v]) => v) as [string, string | ReturnType<typeof raw>][],
        2,
      ),
    ) +
    (order.expiry_warning ? `<div class="note"><strong>Please note:</strong> ${escapeHtml(order.expiry_warning)}</div>` : "") +
    signatureLine("Pharmacist", "Patient");
  return printDocument(
    clinic,
    { kind: "Dispense receipt", title: "Medicine dispensed", subtitle: formatWhen(new Date()), chips: [`Order #${order.id}`] },
    body,
    "Pharmacy dispense receipt",
  );
}
