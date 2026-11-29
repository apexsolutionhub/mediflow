"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, BookmarkPlus, ClipboardList, Stethoscope, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import {
  BatchAddLineButton,
  BatchField,
  BatchLineCard,
  BatchLinesRegion,
} from "@/components/manager/batch-ops";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  ctaButtonClass,
  EmptyState,
  QueueItem,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { useEncounterBoard } from "@/hooks/use-encounter-board";
import { api, results } from "@/lib/api";
import { flagTone, type TreatmentAssignment } from "@/lib/clinic";
import { apiErrorDetail, newBatchLineKey } from "@/lib/parallelBatch";
import { cn } from "@/lib/utils";

type Stage = { value: string; label: string };

type SavedSet = {
  id: number;
  name: string;
  field_count: number;
  created_by_name: string;
  fields: Partial<Record<keyof Omit<Line, "key">, string>>[];
};

type Line = {
  key: string;
  name: string;
  result_type: "numeric" | "choice" | "text";
  unit: string;
  ref_low: string;
  ref_high: string;
  critical_low: string;
  critical_high: string;
  choices: string;
};

const emptyLine = (): Line => ({
  key: newBatchLineKey(),
  name: "",
  result_type: "numeric",
  unit: "",
  ref_low: "",
  ref_high: "",
  critical_low: "",
  critical_high: "",
  choices: "",
});

const TYPES = [
  { value: "numeric", label: "Numeric" },
  { value: "choice", label: "Choice (e.g. Mild / Severe)" },
  { value: "text", label: "Short text" },
];

function problem(l: Line): string | null {
  if (!l.name.trim()) return "Name the measurement.";
  if (l.result_type === "choice" && l.choices.split(",").filter((c) => c.trim()).length < 2) return "Give at least two choices, separated by commas.";
  if (l.result_type === "numeric" && l.ref_low && l.ref_high && Number(l.ref_low) > Number(l.ref_high)) return "The low reference can't be above the high one.";
  return null;
}

export default function DoctorStatusTreatmentPage() {
  const { encounters } = useEncounterBoard("nurse");
  const [stages, setStages] = useState<Stage[]>([]);
  const [patient, setPatient] = useState("");
  const [stage, setStage] = useState("initial");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [showProblems, setShowProblems] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rows, setRows] = useState<TreatmentAssignment[]>([]);
  const [moving, setMoving] = useState<TreatmentAssignment | null>(null);
  const [target, setTarget] = useState("");
  const [sets, setSets] = useState<SavedSet[]>([]);
  const [setId, setSetId] = useState("");
  const [setName, setSetName] = useState("");
  const [savingSet, setSavingSet] = useState(false);
  const [deletingSet, setDeletingSet] = useState<SavedSet | null>(null);

  const load = useCallback(async () => {
    const { data } = await api.get("/clinic/treatment-assignments/");
    setRows(results<TreatmentAssignment>(data));
  }, []);

  const loadSets = useCallback(async () => {
    const { data } = await api.get<SavedSet[]>("/clinic/treatment-templates/");
    setSets(data);
  }, []);
  usePageRefresh(() => Promise.all([load(), loadSets()]));

  useEffect(() => {
    loadSets().catch(() => toast.error("Could not load the saved sets"));
    void api
      .get("/clinic/nurse-notes/vitals-config/")
      .then(({ data }) => setStages(data.stages as Stage[]))
      .catch(() => toast.error("Could not load the stage list"));
    load().catch(() => toast.error("Could not load assignments"));
  }, [load, loadSets]);

  const openVisits = useMemo(
    () => encounters.filter((e) => e.status !== "closed").map((e) => ({ value: String(e.id), label: `${e.patient.full_name} · ${e.number}` })),
    [encounters],
  );

  const patch = (key: string, next: Partial<Line>) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...next } : l)));

  // Start from a saved set (the lines can still be edited) or write them fresh.
  const loadSet = (id: string) => {
    setSetId(id);
    const chosen = sets.find((x) => String(x.id) === id);
    if (!chosen) return;
    setLines(
      chosen.fields.map((f) => ({
        key: newBatchLineKey(),
        name: f.name ?? "",
        result_type: (f.result_type as Line["result_type"]) ?? "numeric",
        unit: f.unit ?? "",
        ref_low: f.ref_low ?? "",
        ref_high: f.ref_high ?? "",
        critical_low: f.critical_low ?? "",
        critical_high: f.critical_high ?? "",
        choices: f.choices ?? "",
      })),
    );
    setShowProblems(false);
    toast.message(`Loaded “${chosen.name}”. Change anything you need before sending.`);
  };

  const saveSet = async () => {
    if (!setName.trim()) return toast.error("Name the set first");
    setShowProblems(true);
    if (lines.some((l) => problem(l))) return toast.error("Fix the highlighted measurements first");
    setSavingSet(true);
    try {
      const { data } = await api.post<SavedSet>("/clinic/treatment-templates/", {
        name: setName,
        fields: lines.map(({ key: _key, ...rest }) => rest),
      });
      toast.success(`Saved “${data.name}” for next time`);
      setSetName("");
      await loadSets();
      setSetId(String(data.id));
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not save the set"));
    } finally {
      setSavingSet(false);
    }
  };

  const removeSet = async () => {
    if (!deletingSet) return;
    try {
      await api.delete(`/clinic/treatment-templates/${deletingSet.id}/`);
      toast.success("Set deleted");
      if (String(deletingSet.id) === setId) setSetId("");
      setDeletingSet(null);
      await loadSets();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not delete the set"));
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!patient) return toast.error("Choose the patient");
    setShowProblems(true);
    if (lines.some((l) => problem(l))) return toast.error("Fix the highlighted measurements first");
    setSaving(true);
    try {
      await api.post("/clinic/treatment-assignments/", {
        encounter: Number(patient),
        stage,
        fields: lines.map((l) => ({
          name: l.name,
          result_type: l.result_type,
          unit: l.unit,
          ref_low: l.ref_low,
          ref_high: l.ref_high,
          critical_low: l.critical_low,
          critical_high: l.critical_high,
          choices: l.choices,
        })),
      });
      toast.success("Sent to the nurse");
      setLines([emptyLine()]);
      setShowProblems(false);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not send the assignment"));
    } finally {
      setSaving(false);
    }
  };

  const reassign = async () => {
    if (!moving || !target) return toast.error("Choose the other patient");
    try {
      await api.post(`/clinic/treatment-assignments/${moving.id}/reassign/`, { encounter: Number(target) });
      toast.success("Assigned to the other patient. Results start blank.");
      setMoving(null);
      setTarget("");
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not reassign"));
    }
  };

  const active = rows.filter((r) => r.status === "active");
  const withResults = rows.filter((r) => r.filled_count > 0).length;

  return (
    <ClinicShell title="Status Treatment" subtitle="Ask the nurse for measurements at a stage of an open visit, then read the results here.">
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Waiting for the nurse" value={active.length} tone="orange" />
        <StatTile label="With results" value={withResults} tone="green" />
        <StatTile label="Open patients" value={openVisits.length} tone="navy" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard kicker="Assign" title="New assignment" description="Pick a patient with an open visit, the stage, and what to measure. It expires when the patient checks out.">
          <form className="grid gap-4" onSubmit={(e) => void submit(e)} noValidate>
            <BatchField label="Patient (open visits only)">
              <Combobox value={patient} onValueChange={setPatient} options={openVisits} placeholder="Choose a patient" className="h-11" />
            </BatchField>
            <div className="grid gap-2">
              <span className="text-sm font-medium">Stage</span>
              <RadioGroup value={stage} onValueChange={setStage} className="grid gap-2 sm:grid-cols-2">
                {stages.map((s) => (
                  <label key={s.value} htmlFor={`st-${s.value}`} className={cn("flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-sm has-checked:border-(--role) has-checked:bg-(--role)/8")}>
                    <RadioGroupItem id={`st-${s.value}`} value={s.value} />
                    {s.label}
                  </label>
                ))}
              </RadioGroup>
            </div>

            <div className="grid gap-2 rounded-2xl border border-primary/10 bg-linear-to-r from-primary/5 via-transparent to-cta/5 p-4">
              <p className="text-sm font-medium">Measurements</p>
              <p className="text-xs text-muted-foreground">Write them fresh each time, or start from a set you saved earlier.</p>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Combobox
                    value={setId}
                    onValueChange={(v) => (v ? loadSet(v) : setSetId(""))}
                    options={[{ value: "", label: "Write fresh" }, ...sets.map((x) => ({ value: String(x.id), label: `${x.name} · ${x.field_count} measurements` }))]}
                    placeholder="Write fresh, or choose a saved set"
                    className="h-11"
                  />
                </div>
                {setId ? (
                  <Button type="button" variant="outline" size="icon" className="size-11 shrink-0 rounded-xl text-muted-foreground hover:text-destructive" aria-label="Delete this saved set" onClick={() => setDeletingSet(sets.find((x) => String(x.id) === setId) ?? null)}>
                    <Trash2 className="size-4" />
                  </Button>
                ) : null}
              </div>
            </div>

            <BatchLinesRegion lineCount={lines.length}>
              {lines.map((l, index) => {
                const p = showProblems ? problem(l) : null;
                return (
                  <BatchLineCard
                    key={l.key}
                    index={index}
                    canRemove={lines.length > 1}
                    onRemove={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}
                    className={p ? "border-rose-300 ring-rose-200/60" : undefined}
                  >
                    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                      <div className="col-span-2">
                        <BatchField label="Measurement name" htmlFor={`n-${l.key}`}>
                          <Input id={`n-${l.key}`} value={l.name} onChange={(e) => patch(l.key, { name: e.target.value })} placeholder="e.g. Temperature" className="h-11 rounded-xl" />
                        </BatchField>
                      </div>
                      <div className={l.result_type === "numeric" ? "" : "col-span-2"}>
                        <BatchField label="Result type">
                          <Combobox value={l.result_type} onValueChange={(v) => patch(l.key, { result_type: v as Line["result_type"] })} options={TYPES} placeholder="Type" className="h-11" searchable={false} />
                        </BatchField>
                      </div>
                      {l.result_type === "numeric" ? (
                        <BatchField label="Unit" htmlFor={`u-${l.key}`}>
                          <Input id={`u-${l.key}`} value={l.unit} onChange={(e) => patch(l.key, { unit: e.target.value })} placeholder="°C, mmHg…" className="h-11 rounded-xl" />
                        </BatchField>
                      ) : null}
                    </div>
                    {l.result_type === "numeric" ? (
                      <div className="grid gap-3">
                        {(
                          [
                            { title: "Normal range", dot: "bg-emerald-500", box: "border-emerald-200/70 bg-emerald-50/40", keys: [["ref_low", "Low"], ["ref_high", "High"]] },
                            { title: "Critical alert", dot: "bg-rose-500", box: "border-rose-200/70 bg-rose-50/40", keys: [["critical_low", "Below"], ["critical_high", "Above"]] },
                          ] as const
                        ).map((g) => (
                          <div key={g.title} className={`rounded-xl border p-3 ${g.box}`}>
                            <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              <span className={`size-2 rounded-full ${g.dot}`} />
                              {g.title}
                            </p>
                            <div className="grid grid-cols-2 gap-3">
                              {g.keys.map(([k, label]) => (
                                <BatchField key={k} label={label} htmlFor={`${k}-${l.key}`}>
                                  <Input id={`${k}-${l.key}`} type="number" step="any" value={l[k]} onChange={(e) => patch(l.key, { [k]: e.target.value } as Partial<Line>)} placeholder="—" className="h-11 rounded-xl bg-background" />
                                </BatchField>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {l.result_type === "choice" ? (
                      <BatchField label="Choices (comma separated)" htmlFor={`c-${l.key}`}>
                        <Input id={`c-${l.key}`} value={l.choices} onChange={(e) => patch(l.key, { choices: e.target.value })} placeholder="None, Mild, Severe" className="h-11 rounded-xl" />
                      </BatchField>
                    ) : null}
                    {p ? <p className="text-sm text-rose-600">{p}</p> : null}
                  </BatchLineCard>
                );
              })}
            </BatchLinesRegion>
            <BatchAddLineButton onClick={() => setLines((prev) => [...prev, emptyLine()])} label="Add another measurement" />
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-primary/20 p-3">
              <Input value={setName} onChange={(e) => setSetName(e.target.value)} placeholder="Name these measurements to reuse them" className="h-10 min-w-48 flex-1 rounded-xl" />
              <Button type="button" variant="outline" className="h-10 gap-1.5 rounded-xl" disabled={savingSet} onClick={() => void saveSet()}>
                <BookmarkPlus className="size-4" /> Save as a set
              </Button>
            </div>
            <SubmitButton className={ctaButtonClass} loading={saving} loadingLabel="Sending…">
              <Stethoscope className="size-4" /> Send to the nurse
            </SubmitButton>
          </form>
        </SectionCard>

        <SectionCard kicker="Follow" title={`Assignments (${rows.length})`} description="What the nurse recorded appears here. Reassign gives the same measurements to another open patient.">
          {rows.length === 0 ? (
            <EmptyState title="No assignments yet" hint="Create one on the left." icon={<ClipboardList className="size-5" />} />
          ) : (
            <div className="space-y-3">
              {rows.map((a) => (
                <QueueItem key={a.id}>
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-heading font-semibold text-primary">{a.patient_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.encounter_number} · {a.stage_label} · by {a.created_by_name || "doctor"}
                          {a.reassigned_from ? " · reassigned" : ""}
                        </p>
                      </div>
                      <StatusPill tone={a.status === "active" ? "orange" : "muted"}>{a.status === "active" ? (a.filled_count ? "In progress" : "Waiting for nurse") : "Expired at checkout"}</StatusPill>
                    </div>
                    <div className="grid gap-1.5 text-sm">
                      {a.fields.map((f) => (
                        <div key={f.id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-1.5">
                          <span>{f.name}{f.reference_text ? <span className="ml-1 text-xs text-muted-foreground">({f.reference_text}{f.unit ? ` ${f.unit}` : ""})</span> : null}</span>
                          {f.value ? (
                            <span className="flex items-center gap-2 font-semibold">
                              {f.value} {f.unit}
                              <StatusPill tone={flagTone(f.flag)}>{f.flag}</StatusPill>
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">not measured yet</span>
                          )}
                        </div>
                      ))}
                    </div>
                    {a.results_by_name ? <p className="text-xs text-muted-foreground">Recorded by {a.results_by_name}{a.results_at ? ` · ${new Date(a.results_at).toLocaleString()}` : ""}</p> : null}
                    <Button size="sm" variant="outline" className="gap-1.5 rounded-xl" onClick={() => { setMoving(a); setTarget(""); }}>
                      <ArrowRightLeft className="size-4" /> Reassign to another patient
                    </Button>
                  </div>
                </QueueItem>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <Dialog open={Boolean(moving)} onOpenChange={(o) => !o && setMoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reassign to another patient</DialogTitle>
            <DialogDescription>The {moving?.stage_label.toLowerCase()} stage and all {moving?.fields.length} measurements carry over. The results start blank.</DialogDescription>
          </DialogHeader>
          <Combobox
            value={target}
            onValueChange={setTarget}
            options={openVisits.filter((v) => v.value !== String(moving?.encounter))}
            placeholder="Choose a patient with an open visit"
            className="h-11"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoving(null)}>Cancel</Button>
            <Button className={ctaButtonClass} disabled={!target} onClick={() => void reassign()}>Reassign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(deletingSet)} onOpenChange={(o) => !o && setDeletingSet(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deletingSet?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The set is removed from your list. Assignments already sent to the nurse are not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => void removeSet()}>Delete set</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ClinicShell>
  );
}
