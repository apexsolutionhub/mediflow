import { api } from "@/lib/api";

export type RenewalStatusValue = "active" | "pending" | "rejected" | "renewal_due" | "exempt" | "not_found";

export type RenewalStatusResponse = {
  status: RenewalStatusValue;
  detail?: string;
  clinic_name?: string;
  clinic_tin?: string;
  yearly_fee_etb?: number;
  rejection_reason?: string;
  is_illustration?: boolean;
};

export async function fetchRenewalStatus(username: string): Promise<RenewalStatusResponse | null> {
  try {
    const { data } = await api.get<RenewalStatusResponse>("/billing/renewal-status/", {
      params: { username: username.trim() },
      skipAuth: true,
    });
    return data;
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } })?.response?.status;
    if (status === 404) return null;
    throw error;
  }
}

export type ResubmitYearlyPaymentPayload = {
  username: string;
  payment_channel: string;
  payment_transaction_ref: string;
};

/** Resubmit yearly payment proof after Apex rejection (public endpoint). */
export async function resubmitYearlyPayment(payload: ResubmitYearlyPaymentPayload) {
  const { data } = await api.post<RenewalStatusResponse>(
    "/billing/resubmit-yearly/",
    payload,
    { skipAuth: true },
  );
  return data;
}
