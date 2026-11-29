import {
  escapeHtml,
  formatWhen,
  infoGrid,
  linesTable,
  nl,
  printDocument,
  raw,
  section,
  signatureLine,
  type PrintClinic,
} from "@/lib/print-kit";

export type ReferralPrintRow = {
  id: number;
  destination_kind?: string;
  to_department?: string;
  to_branch?: string;
  external_institution?: string;
  diagnosis?: string;
  lab_summary?: string;
  approval_status?: string;
  approved_at?: string | null;
  created_at?: string;
  patient_name?: string;
  encounter_number?: string;
  created_by_name?: string;
  reception_approved_by_name?: string;
  priority?: string;
  handover?: { age: number; sex: string; phone: string; address: string };
  results?: {
    type: string;
    name: string;
    values: { name: string; value: string; unit: string; flag: string }[];
    summary: string;
  }[];
};

export type ReferralPrintClinic = PrintClinic;

const PRIORITY: Record<string, string> = { very_high: "Very high", high: "High", normal: "Normal" };

function destinationLabel(row: ReferralPrintRow) {
  const kind = (row.destination_kind || "internal").toLowerCase();
  if (kind === "external") {
    const inst = (row.external_institution || "").trim();
    return inst ? `Outside organization · ${inst}` : "Outside organization (institution not specified)";
  }
  const branch = (row.to_branch || "").trim() || "—";
  const dept = (row.to_department || "").trim() || "—";
  return `Branch to branch · ${branch} / ${dept}`;
}

/**
 * Prints a referral slip (branch to branch, or to an outside institution). Reception prints it once every
 * payment is approved; printing it also checks the patient out.
 */
export function printReferralSlip(row: ReferralPrintRow, clinic: ReferralPrintClinic) {
  const kind = (row.destination_kind || "internal").toLowerCase();
  const handoffNote =
    kind === "external"
      ? "First-hand referral document for the receiving facility. Please hand it to the patient."
      : "Approved by reception. The receiving branch's manager accepts the patient on arrival and receives this hand-over.";

  const patient = infoGrid(
    [
      ["Name", row.patient_name],
      ["Visit", row.encounter_number],
      ["Age", row.handover?.age != null ? `${row.handover.age} years` : ""],
      ["Sex", row.handover?.sex],
      ["Phone", row.handover?.phone],
      ["Address", row.handover?.address],
      ["Priority", PRIORITY[row.priority || "normal"] || "Normal"],
      ["Referred by", row.created_by_name],
      ["Approved by reception", row.reception_approved_by_name],
    ].filter(([, v]) => v !== "" && v != null) as [string, string][],
    3,
  );

  const destination =
    infoGrid([["Route", destinationLabel(row)], ["Department", kind === "internal" ? row.to_department : ""]].filter(([, v]) => v) as [string, string][], 2) +
    `<p class="note">${escapeHtml(handoffNote)}</p>`;

  const clinical = infoGrid(
    [
      ["Diagnosis", raw(nl(row.diagnosis || "—"))],
      ["Lab / imaging summary", raw(nl(row.lab_summary || "—"))],
    ],
    2,
  );

  const results = (row.results || []).length
    ? linesTable(
        [{ text: "Test" }, { text: "Result" }],
        (row.results || []).map((r) => [
          r.name,
          raw(
            r.values.length
              ? r.values
                  .map((v) => escapeHtml(`${v.name}: ${v.value} ${v.unit}${v.flag && v.flag !== "normal" ? ` (${v.flag})` : ""}`.trim()))
                  .join("<br/>")
              : nl(r.summary),
          ),
        ]),
      )
    : "";

  const body =
    section("Patient", patient) +
    section("Destination", destination) +
    section("Clinical summary", clinical) +
    (results ? section("Results sent with this referral", results) : "") +
    signatureLine("Referring doctor", "Reception");

  return printDocument(
    clinic,
    {
      kind: kind === "external" ? "Outside referral" : "Branch referral",
      title: "Referral slip",
      subtitle: `#${row.id} · ${formatWhen(row.created_at)}`,
      chips: [`Referral #${row.id}`],
    },
    body,
    "Referral slip",
  );
}
