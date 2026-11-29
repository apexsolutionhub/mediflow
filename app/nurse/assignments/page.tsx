"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck, Save } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  ctaButtonClass,
  EmptyState,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import { flagTone, type TreatmentAssignment } from "@/lib/clinic";
import { apiErrorDetail } from "@/lib/parallelBatch";
import { cn } from "@/lib/utils";

export default function NurseAssignmentsPage() {
  const [rows, setRows] = useState<TreatmentAssignment[]>([]);
  const [values, setValues] = useState<Record<number, Record<number, string>>>({});
  const [saving, setSaving] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const { data } = await api.get("/clinic/treatment-assignments/", { params: { status: "active" } });
    const list = results<TreatmentAssignment>(data).filter((a) => a.encounter_status !== "closed");
    setRows(list);
    // Start each form from what is already recorded.
    setValues((prev) => {
      const next = { ...prev };
      for (const a of list) {
        next[a.id] = { ...Object.fromEntries(a.fields.map((f) => [f.id, f.value])), ...(prev[a.id] ?? {}) };
      }
      return next;
    });
  }, []);
  usePageRefresh(() => load());

  useEffect(() => {
    load()
      .catch(() => toast.error("Could not load the doctor's requests"))
      .finally(() => setLoading(false));
  }, [load]);

  const save = async (a: TreatmentAssignment) => {
    setSaving(a.id);
    try {
      await api.post(`/clinic/treatment-assignments/${a.id}/results/`, { values: values[a.id] ?? {} });
      toast.success(`Saved for ${a.patient_name}. The doctor can see it now.`);
      setValues((prev) => ({ ...prev, [a.id]: {} }));
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not save the results"));
    } finally {
      setSaving(null);
    }
  };

  const waiting = rows.filter((a) => a.filled_count === 0).length;

  return (
    <ClinicShell title="Doctor's requests" subtitle="Measurements the doctor asked for, by patient and stage. They close when the patient checks out.">
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Open requests" value={rows.length} tone="navy" />
        <StatTile label="Not started" value={waiting} tone="orange" />
        <StatTile label="In progress" value={rows.length - waiting} tone="green" />
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState title="Nothing to measure" hint="Requests from the doctor's Status Treatment screen appear here." icon={<ClipboardCheck className="size-5" />} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {rows.map((a) => (
            <SectionCard
              key={a.id}
              kicker={a.stage_label}
              title={a.patient_name}
              description={`${a.encounter_number} · asked by ${a.created_by_name || "the doctor"}`}
              action={<StatusPill tone={a.filled_count ? "orange" : "navy"}>{a.filled_count}/{a.fields.length} done</StatusPill>}
            >
              <div className="grid gap-4">
                {a.fields.map((f) => {
                  const current = values[a.id]?.[f.id] ?? "";
                  const set = (v: string) => setValues((prev) => ({ ...prev, [a.id]: { ...(prev[a.id] ?? {}), [f.id]: v } }));
                  return (
                    <div key={f.id} className="grid gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-sm font-medium" htmlFor={`f-${f.id}`}>
                          {f.name}
                          {f.unit ? <span className="ml-1 text-xs font-normal text-muted-foreground">({f.unit})</span> : null}
                        </label>
                        {f.value ? <StatusPill tone={flagTone(f.flag)}>{f.flag}</StatusPill> : null}
                      </div>
                      {f.result_type === "choice" ? (
                        f.choice_list.length <= 4 ? (
                          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={f.name}>
                            {f.choice_list.map((c) => (
                              <button
                                key={c}
                                type="button"
                                role="radio"
                                aria-checked={current === c}
                                onClick={() => set(current === c ? "" : c)}
                                className={cn(
                                  "min-h-11 rounded-xl border px-4 text-sm font-medium transition-colors",
                                  current === c
                                    ? "border-(--role) bg-(--role)/10 text-(--role-ink) shadow-sm"
                                    : "border-border bg-white text-foreground hover:border-(--role)/40",
                                )}
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <Combobox
                            value={current}
                            onValueChange={set}
                            options={f.choice_list.map((c) => ({ value: c, label: c }))}
                            placeholder="Choose"
                            className="h-11"
                            searchable={false}
                          />
                        )
                      ) : (
                        <Input
                          id={`f-${f.id}`}
                          type={f.result_type === "numeric" ? "number" : "text"}
                          step="any"
                          value={current}
                          onChange={(e) => set(e.target.value)}
                          className="h-11 rounded-xl"
                        />
                      )}
                      {f.reference_text ? <p className="text-xs text-muted-foreground">Reference: {f.reference_text}</p> : null}
                    </div>
                  );
                })}
                <SubmitButton className={ctaButtonClass} loading={saving === a.id} loadingLabel="Saving…" onClick={() => void save(a)} type="button">
                  <Save className="size-4" /> Save results
                </SubmitButton>
              </div>
            </SectionCard>
          ))}
        </div>
      )}
    </ClinicShell>
  );
}
