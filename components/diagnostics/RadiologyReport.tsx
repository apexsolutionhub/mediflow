"use client";

import { useRef, useState } from "react";
import { CheckCircle2, ImagePlus, OctagonAlert, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";

import { isCloudinaryConfigured, uploadImageToCloudinary } from "@/lib/cloudinary";
import type { RadiologyReport, ReportTag } from "@/lib/clinic";
import { cn } from "@/lib/utils";

export type RadiologyDraft = {
  technique: string;
  findings: string;
  impression: string;
  tag: ReportTag | "";
  attachments: { url: string; name: string }[];
};

export const emptyRadiologyDraft = (): RadiologyDraft => ({
  technique: "",
  findings: "",
  impression: "",
  tag: "",
  attachments: [],
});

export const isRadiologyDraftComplete = (d: RadiologyDraft | undefined) =>
  Boolean(d && d.findings.trim() && d.impression.trim() && d.tag);

const TAG_SELECTED: Record<ReportTag, string> = {
  normal: "border-emerald-600 bg-emerald-600 text-white shadow-md shadow-emerald-600/25",
  abnormal: "border-amber-500 bg-amber-500 text-white shadow-md shadow-amber-500/25",
  critical: "border-red-600 bg-red-600 text-white shadow-md shadow-red-600/25",
};

const TAG_ICON = { normal: CheckCircle2, abnormal: TriangleAlert, critical: OctagonAlert } as const;

const TAG_EDGE: Record<ReportTag, string> = {
  normal: "border-l-emerald-500",
  abnormal: "border-l-amber-500 bg-amber-50/40",
  critical: "border-l-red-600 bg-red-50/50",
};

const TAG_CLASS: Record<ReportTag, string> = {
  normal: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  abnormal: "bg-orange-50 text-orange-800 ring-orange-200",
  critical: "bg-red-50 text-red-700 ring-red-300",
};

export function ReportTagBadge({ tag }: { tag: ReportTag }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ring-1",
        TAG_CLASS[tag] ?? TAG_CLASS.normal,
      )}
    >
      {tag}
    </span>
  );
}

const areaClass =
  "min-h-20 w-full rounded-xl border border-primary/12 bg-white px-3.5 py-2.5 text-sm leading-6 shadow-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-cta/40 focus:ring-2 focus:ring-cta/20";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold text-primary">{label}</span>
        {hint ? <span className="text-xs font-normal text-muted-foreground">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export function RadiologyReportForm({
  draft,
  onChange,
}: {
  draft: RadiologyDraft;
  onChange: (next: RadiologyDraft) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const canUpload = isCloudinaryConfigured();

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    if (draft.attachments.length + files.length > 10) {
      toast.error("At most 10 images per report");
      return;
    }
    setUploading(true);
    try {
      const added: { url: string; name: string }[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) {
          toast.error(`${file.name} is not an image`);
          continue;
        }
        const url = await uploadImageToCloudinary(file, { folder: "mediflow/radiology" });
        added.push({ url, name: file.name });
      }
      onChange({ ...draft, attachments: [...draft.attachments, ...added] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <Field label="Technique" hint="Optional">
        <textarea
          className={cn(areaClass, "min-h-14")}
          placeholder="e.g. Chest PA erect, no contrast"
          value={draft.technique}
          onChange={(e) => onChange({ ...draft, technique: e.target.value })}
        />
      </Field>
      <Field label="Findings" hint="What the images show">
        <textarea
          className={cn(areaClass, "min-h-28")}
          placeholder="Describe what you see, structure by structure"
          value={draft.findings}
          onChange={(e) => onChange({ ...draft, findings: e.target.value })}
        />
      </Field>
      <Field label="Impression" hint="One-line conclusion">
        <textarea
          className={cn(areaClass, "min-h-14")}
          placeholder="e.g. No acute cardiopulmonary abnormality"
          value={draft.impression}
          onChange={(e) => onChange({ ...draft, impression: e.target.value })}
        />
      </Field>

      <div>
        <p className="mb-1.5 text-sm font-semibold text-primary">Overall result</p>
        <div className="grid grid-cols-3 gap-2">
          {(["normal", "abnormal", "critical"] as const).map((tag) => {
            const Icon = TAG_ICON[tag];
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={draft.tag === tag}
                onClick={() => onChange({ ...draft, tag })}
                className={cn(
                  "flex h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm font-semibold capitalize transition",
                  draft.tag === tag
                    ? TAG_SELECTED[tag]
                    : "border-primary/12 bg-white text-primary/80 hover:border-(--role)/40 hover:bg-(--role)/6",
                )}
              >
                <Icon className="size-4" />
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-primary">Images</span>
          <span className="text-xs text-muted-foreground">Optional · up to 10</span>
        </p>
        <div className="flex flex-wrap gap-2.5">
          {draft.attachments.map((a, i) => (
            <div key={a.url} className="group relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt={a.name} className="size-24 rounded-xl border border-primary/10 object-cover shadow-sm" />
              <button
                type="button"
                aria-label={`Remove ${a.name}`}
                className="absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full bg-red-600 text-white shadow-md transition hover:scale-110"
                onClick={() =>
                  onChange({
                    ...draft,
                    attachments: draft.attachments.filter((_, idx) => idx !== i),
                  })
                }
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          <button
            type="button"
            disabled={uploading || !canUpload}
            onClick={() => fileRef.current?.click()}
            className="inline-flex size-24 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-(--role)/35 bg-(--role)/4 text-xs font-medium text-primary/70 transition-colors hover:border-(--role)/60 hover:bg-(--role)/10 disabled:opacity-50"
          >
            <ImagePlus className="size-6 text-(--role)" />
            {uploading ? "Uploading…" : "Add image"}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void upload(e.target.files)}
          />
        </div>
        {!canUpload ? (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Image upload is not configured (Cloudinary env vars missing).
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function RadiologyReportView({ report }: { report: RadiologyReport }) {
  return (
    <div
      className={cn(
        "space-y-3.5 rounded-2xl border border-l-4 border-primary/10 bg-white p-4 text-sm shadow-sm",
        TAG_EDGE[report.tag] ?? TAG_EDGE.normal,
      )}
    >
      <div className="flex items-center gap-2">
        <ReportTagBadge tag={report.tag} />
      </div>
      {report.technique ? (
        <Section label="Technique" text={report.technique} />
      ) : null}
      <Section label="Findings" text={report.findings} />
      <Section label="Impression" text={report.impression} strong />
      {report.attachments?.length ? (
        <div className="flex flex-wrap gap-2">
          {report.attachments.map((a) => (
            <a key={a.url} href={a.url} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt={a.name} className="size-24 rounded-xl border border-primary/10 object-cover shadow-sm transition hover:scale-105" />
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Section({ label, text, strong }: { label: string; text: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-[10px] font-semibold tracking-[0.14em] text-(--role-ink) uppercase">{label}</p>
      <p className={cn("mt-0.5 whitespace-pre-wrap leading-6", strong ? "font-semibold text-primary" : "text-primary/90")}>
        {text}
      </p>
    </div>
  );
}

export function radiologyReportToHtml(report: RadiologyReport, esc: (s: string) => string) {
  const block = (label: string, text: string) =>
    `<div class="box"><div class="label">${label}</div><p>${esc(text).replaceAll("\n", "<br/>")}</p></div>`;
  const images = (report.attachments ?? [])
    .map((a) => `<img src="${esc(a.url)}" style="width:160px;margin:4px;border-radius:8px"/>`)
    .join("");
  return (
    block("Overall result", report.tag.toUpperCase()) +
    (report.technique ? block("Technique", report.technique) : "") +
    block("Findings", report.findings) +
    block("Impression", report.impression) +
    (images ? `<div class="box">${images}</div>` : "")
  );
}
