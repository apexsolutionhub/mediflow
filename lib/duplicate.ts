/**
 * The clinic API answers "this looks like a repeat" with HTTP 409 and a `code`:
 *  - `duplicate_warning`: ask the user, then send the same request again with `confirm_duplicate: true`.
 *  - anything else (`patient_exists`, `open_encounter`): the request was refused and the body says why.
 */
export type Conflict = {
  code: string;
  detail: string;
  [key: string]: unknown;
};

export function asConflict(error: unknown): Conflict | null {
  const response = (error as { response?: { status?: number; data?: Record<string, unknown> } })?.response;
  if (response?.status !== 409 || !response.data) return null;
  const { code, detail } = response.data;
  if (typeof code !== "string" || typeof detail !== "string") return null;
  return response.data as Conflict;
}

export function asDuplicateWarning(error: unknown): Conflict | null {
  const conflict = asConflict(error);
  return conflict?.code === "duplicate_warning" ? conflict : null;
}

/** Thrown when the user declines a warning, so callers can stop quietly. */
export class DuplicateDeclined extends Error {
  constructor() {
    super("Duplicate declined");
    this.name = "DuplicateDeclined";
  }
}

/**
 * Run `send`. If the server warns that this is a repeat, ask with `confirm` and, on a yes, send it again
 * with `confirm_duplicate: true`. A no throws DuplicateDeclined.
 */
export async function sendWithDuplicateCheck<T>(
  send: (extra: { confirm_duplicate?: true }) => Promise<T>,
  confirm: (message: string) => Promise<boolean>,
): Promise<T> {
  try {
    return await send({});
  } catch (error) {
    const warning = asDuplicateWarning(error);
    if (!warning) throw error;
    if (!(await confirm(warning.detail))) throw new DuplicateDeclined();
    return send({ confirm_duplicate: true });
  }
}
