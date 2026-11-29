import { readBilling, readUser } from "@/lib/api";
import type { PrintClinic } from "@/lib/print-kit";

/** The clinic's own name, logo, branch and TIN for the header of every printed document. */
export function printClinic(): PrintClinic {
  const user = readUser();
  const billing = readBilling();
  return {
    clinicName: user?.clinic_name || billing?.clinic_name || "Clinic",
    clinicTin: user?.clinic_tin || billing?.clinic_tin,
    branchName: user?.branch_name || billing?.branch_name,
    logoUrl: user?.logoUrl || billing?.logo_url,
    opsMode: billing?.ops_mode,
  };
}
