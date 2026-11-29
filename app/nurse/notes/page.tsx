"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Info, NotebookPen, Save } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { SelectedVisitBanner } from "@/components/selected-visit-banner";
import { VisitPatientStrip } from "@/components/visit-patient-strip";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { StatusPill, ctaButtonClass, SectionCard } from "@/components/ui-chrome";
import { api } from "@/lib/api";
import { type NurseNote } from "@/lib/clinic";
import { apiErrorDetail } from "@/lib/parallelBatch";
import { useEncounterBoard } from "@/hooks/use-encounter-board";
import { cn } from "@/lib/utils";

type VitalField = {
  key: string;
  label: string;
  unit: string;
  kind: "number" | "bp" | "choice";
  placeholder?: string;
  hint?: string;
  choices?: string[];
  computed?: boolean;
};

type VitalsConfig = {
  stages: { value: string; label: string; repeating: boolean }[];
  assessments: {
    value: string;
    label: string;
    stages: Record<string, { fields: VitalField[]; note_required: boolean }>;
  }[];
  default_assessment: string;
  default_stage: string;
};

const NOTE_KINDS = [
  { label: "Assessment", value: "assessment" },
  { label: "Monitoring", value: "monitoring" },
  { label: "Triage", value: "triage" },
  { label: "Med administration", value: "med_admin" },
  { label: "General note", value: "note" },
];

function bmiOf(values: Record<string, string>): string | null {
  const weight = Number(values.weight);
  const height = Number(values.height) / 100;
  if (!weight || !height || weight <= 0 || height <= 0) return null;
  return (weight / (height * height)).toFixed(1);
}

export default function NurseNotesPage() {
  const { current, load } = useEncounterBoard("nurse");
  const [config, setConfig] = useState<VitalsConfig | null>(null);
  const [assessment, setAssessment] = useState("general_adult");
  const [stage, setStage] = useState("initial");
  const [noteKind, setNoteKind] = useState("assessment");
  const [content, setContent] = useState("");
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get("/clinic/nurse-notes/vitals-config/")
      .then((res) => {
        const data = res.data as VitalsConfig;
        setConfig(data);
        setAssessment(data.default_assessment);
        setStage(data.default_stage);
      })
      .catch(() => toast.error("Could not load the vitals form", { id: "vitals-config" }));
  }, []);

  const assessmentConfig = config?.assessments.find((a) => a.value === assessment);
  const stageConfig = assessmentConfig?.stages[stage];
  const stageInfo = config?.stages.find((s) => s.value === stage);
  const repeating = Boolean(stageInfo?.repeating);

  // Saving again for the same visit, type and stage edits that record (except under observation).
  const saved: NurseNote | undefined = useMemo(() => {
    if (repeating) return undefined;
    return (current?.nurse_notes ?? [])
      .filter((n) => (n.assessment_type ?? "general_adult") === assessment && (n.stage ?? "initial") === stage)
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  }, [current?.nurse_notes, assessment, stage, repeating]);

  const observationCount = repeating
    ? (current?.nurse_notes ?? []).filter((n) => n.stage === "observation" && n.assessment_type === assessment).length
    : 0;

  // Start from what is already saved for this combination, or empty.
  const savedId = saved?.id;
  const savedVitals = saved?.vitals;
  const savedContent = saved?.content;
  const savedKind = saved?.note_type;
  useEffect(() => {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries(savedVitals ?? {})) next[k] = String(v ?? "");
    setValues(next);
    setContent(savedContent ?? "");
    if (savedKind) setNoteKind(savedKind);
  }, [savedId, savedVitals, savedContent, savedKind, assessment, stage, current?.id]);

  const bmi = bmiOf(values);
  const fields = stageConfig?.fields ?? [];

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!current || !stageConfig) return;
    if (stageConfig.note_required && !content.trim()) {
      toast.error("Write a short note before discharge.");
      return;
    }
    const vitals: Record<string, string> = {};
    for (const f of fields) {
      if (f.computed) continue;
      const v = (values[f.key] ?? "").trim();
      if (v) vitals[f.key] = v;
    }
    if (!Object.keys(vitals).length && !content.trim()) {
      toast.error("Record at least one reading or write a note.");
      return;
    }
    setSaving(true);
    try {
      const res = await api.post("/clinic/nurse-notes/", {
        encounter: current.id,
        assessment_type: assessment,
        stage,
        note_type: noteKind,
        content,
        vitals,
      });
      toast.success(res.data?.edited_existing ? "Saved record updated" : "Nursing note saved");
      if (repeating) {
        setValues({});
        setContent("");
      }
      await load(true);
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not save the note"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ClinicShell
      title="Notes & vitals"
      subtitle="Choose the assessment type and the stage of the visit. The form shows the vitals that belong to them."
    >
      <SelectedVisitBanner encounter={current} boardHref="/nurse" boardLabel="open encounters" />
      {current ? (
        <SectionCard
          className="mx-auto w-full max-w-2xl"
          kicker="Documentation"
          title="Nursing assessment"
          description="Readings and notes show on the doctor chart for this visit."
        >
          <VisitPatientStrip encounter={current} />
          {!config ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading the vitals form…</p>
          ) : (
            <form className="space-y-4" onSubmit={(e) => void submit(e)} noValidate>
              <div className="space-y-4 rounded-3xl border border-primary/10 bg-linear-to-br from-white via-white to-primary/3 p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex size-8 items-center justify-center rounded-lg bg-linear-to-br from-(--role) to-(--role-2) text-white shadow-md shadow-(--role)/25">
                    <NotebookPen className="size-3.5" />
                  </span>
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-(--role-ink) uppercase">
                    Assessment
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="assessment-type" className="text-sm font-medium">
                    Assessment type
                  </label>
                  <Combobox
                    id="assessment-type"
                    value={assessment}
                    onValueChange={setAssessment}
                    options={config.assessments.map((a) => ({ value: a.value, label: a.label }))}
                    className="h-11"
                    searchable={false}
                  />
                </div>

                <div className="space-y-1.5">
                  <p className="text-sm font-medium">Stage of the visit</p>
                  <RadioGroup value={stage} onValueChange={setStage} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {config.stages.map((s) => (
                      <label
                        key={s.value}
                        htmlFor={`stage-${s.value}`}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 text-sm transition-colors hover:border-(--role)/40 has-checked:border-(--role) has-checked:bg-(--role)/8 has-checked:shadow-sm"
                      >
                        <RadioGroupItem id={`stage-${s.value}`} value={s.value} />
                        <span className="leading-tight">{s.label}</span>
                      </label>
                    ))}
                  </RadioGroup>
                </div>

                {saved ? (
                  <p className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                    <Info className="mt-0.5 size-3.5 shrink-0" />
                    This visit already has a {stageInfo?.label.toLowerCase()} record for {assessmentConfig?.label}.
                    Saving updates it.
                  </p>
                ) : repeating && observationCount > 0 ? (
                  <p className="flex items-start gap-2 rounded-xl bg-primary/5 px-3 py-2 text-xs leading-5 text-primary/80">
                    <Info className="mt-0.5 size-3.5 shrink-0" />
                    {observationCount} reading{observationCount === 1 ? "" : "s"} saved so far. Each save adds a
                    new timed reading.
                  </p>
                ) : null}
              </div>

              <div className="space-y-3.5 rounded-3xl border border-primary/10 bg-linear-to-br from-white via-white to-cta/5 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-(--role-ink) uppercase">
                    <Activity className="size-3.5" />
                    Vitals
                  </p>
                  <StatusPill tone="navy">
                    {stageInfo?.label} · {assessmentConfig?.label}
                  </StatusPill>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {fields.map((f) => (
                    <div key={f.key} className="space-y-1.5">
                      <label htmlFor={`vital-${f.key}`} className="text-sm font-medium">
                        {f.label}
                        {f.unit ? <span className="ml-1 text-xs font-normal text-muted-foreground">({f.unit})</span> : null}
                      </label>
                      {f.computed ? (
                        <div
                          id={`vital-${f.key}`}
                          className="flex h-11 items-center rounded-xl border border-dashed border-primary/20 bg-slate-50 px-3 text-sm tabular-nums text-primary/80"
                        >
                          {bmi ?? "Calculated from weight and height"}
                        </div>
                      ) : f.kind === "choice" ? (
                        <Combobox
                          id={`vital-${f.key}`}
                          value={values[f.key] ?? ""}
                          onValueChange={(v) => setValues((prev) => ({ ...prev, [f.key]: v }))}
                          options={(f.choices ?? []).map((c) => ({ value: c, label: c }))}
                          placeholder="Choose"
                          className="h-11"
                          searchable={false}
                        />
                      ) : (
                        <Input
                          id={`vital-${f.key}`}
                          value={values[f.key] ?? ""}
                          onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))}
                          inputMode={f.kind === "bp" ? "text" : "decimal"}
                          placeholder={f.placeholder ?? ""}
                          autoComplete="off"
                          className="h-11 rounded-xl tabular-nums"
                        />
                      )}
                      {f.hint ? <p className="text-xs text-muted-foreground">{f.hint}</p> : null}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3.5 rounded-3xl border border-primary/10 bg-white p-4 sm:p-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="note-kind" className="text-sm font-medium">
                      Note kind
                    </label>
                    <Combobox
                      id="note-kind"
                      value={noteKind}
                      onValueChange={setNoteKind}
                      options={NOTE_KINDS}
                      className="h-11"
                      searchable={false}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="note-content" className="text-sm font-medium">
                    Notes
                    {stageConfig?.note_required ? (
                      <span className="ml-1 text-xs font-normal text-rose-600">Required before discharge</span>
                    ) : null}
                  </label>
                  <Textarea
                    id="note-content"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    rows={4}
                    className={cn("rounded-xl", stageConfig?.note_required && !content.trim() && "border-amber-300")}
                  />
                </div>
              </div>

              <div className="sticky bottom-3 z-10 rounded-2xl border border-primary/10 bg-white/95 p-3 shadow-lg shadow-primary/10 backdrop-blur-sm">
                <SubmitButton
                  className={cn("h-11 w-full rounded-xl", ctaButtonClass)}
                  loading={saving}
                  loadingLabel="Saving…"
                >
                  <Save className="size-4" />
                  {saved ? "Update record" : repeating ? "Add reading" : "Save note"}
                </SubmitButton>
              </div>
            </form>
          )}
        </SectionCard>
      ) : null}
    </ClinicShell>
  );
}
