import { asConflict, type Conflict } from "@/lib/duplicate";

export type OverlapChoice = "merge" | "cancel_saved";

export type Overlap = Conflict & {
  overlaps?: { id: number; patient_name: string; kind: string; scheduled_at: string }[];
};

/**
 * Run `send`. When the server says another appointment sits at the exact same date and time, ask with `choose`:
 * "merge" or "cancel_saved" send it again with that choice; null (change the day or time) stops quietly.
 */
export async function sendWithOverlapCheck<T>(
  send: (extra: { overlap?: OverlapChoice }) => Promise<T>,
  choose: (overlap: Overlap) => Promise<OverlapChoice | null>,
): Promise<T | null> {
  try {
    return await send({});
  } catch (error) {
    const conflict = asConflict(error);
    if (conflict?.code !== "appointment_overlap") throw error;
    const choice = await choose(conflict as Overlap);
    if (!choice) return null;
    return send({ overlap: choice });
  }
}
