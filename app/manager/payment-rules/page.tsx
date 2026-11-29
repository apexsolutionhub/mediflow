"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pencil, Percent, RotateCcw, Tag, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import {
  BatchAddLineButton,
  BatchField,
  BatchLineCard,
  BatchLinesRegion,
} from "@/components/manager/batch-ops";
import { ServiceMultiSelect, type ServiceChoice } from "@/components/manager/ServiceMultiSelect";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ctaButtonClass, EmptyState, QueueItem, SectionCard, StatTile } from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import type { PaymentRule } from "@/lib/clinic";
import { apiErrorDetail, newBatchLineKey } from "@/lib/parallelBatch";

type Kind = "discount" | "refund";

type Line = {
  key: string;
  name: string;
  reason: string;
  all_services: boolean;
  service_ids: number[];
  percent: string;
};

const COPY: Record<Kind, { title: string; reasonLabel: string; reasonHint: string; percentLabel: string; intro: string }> = {
  discount: {
    title: "Discount rules",
    reasonLabel: "Discount reason",
    reasonHint: "e.g. Staff member, Charity case",
    percentLabel: "Percentage to deduct",
    intro:
      "Reception picks one of these in the cashier. The percentage comes off the services the rule covers, and the patient pays the rest.",
  },
  refund: {
    title: "Refund rules",
    reasonLabel: "Why to refund",
    reasonHint: "e.g. Test not done, Duplicate charge",
    percentLabel: "Percentage to refund",
    intro:
      "The manager picks one when giving a refund. The percentage is taken from what the visit paid for the services the rule covers.",
  },
};

const emptyLine = (): Line => ({
  key: newBatchLineKey(),
  name: "",
  reason: "",
  all_services: false,
  service_ids: [],
  percent: "",
});

function lineProblem(line: Line): string | null {
  if (!line.name.trim() && !line.reason.trim() && !line.percent) return null;
  if (!line.name.trim()) return "Give the rule a name.";
  if (!line.reason.trim()) return "Give a reason.";
  if (!line.all_services && line.service_ids.length === 0) return "Choose All services or at least one service.";
  const p = Number(line.percent);
  if (!line.percent || !Number.isFinite(p) || p <= 0 || p > 100) return "Percentage must be above 0 and at most 100.";
  return null;
}

function RulesPanel({ kind, services }: { kind: Kind; services: ServiceChoice[] }) {
  const copy = COPY[kind];
  const [rules, setRules] = useState<PaymentRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [showProblems, setShowProblems] = useState(false);
  const [editing, setEditing] = useState<PaymentRule | null>(null);
  const [draft, setDraft] = useState<Line | null>(null);
  const [deleting, setDeleting] = useState<PaymentRule | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/clinic/payment-rules/?kind=${kind}`);
      setRules(results<PaymentRule>(data));
    } finally {
      setLoading(false);
    }
  }, [kind]);
  usePageRefresh(() => load());

  useEffect(() => {
    void load();
  }, [load]);

  const patch = (key: string, next: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...next } : l)));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const filled = lines.filter((l) => l.name.trim() || l.reason.trim() || l.percent);
    if (filled.length === 0) return toast.error("Fill in at least one rule");
    setShowProblems(true);
    if (filled.some((l) => lineProblem(l))) return toast.error("Fix the highlighted rules first");
    setSaving(true);
    try {
      await api.post("/clinic/payment-rules/batch/", {
        items: filled.map((l) => ({
          kind,
          name: l.name,
          reason: l.reason,
          all_services: l.all_services,
          service_ids: l.all_services ? [] : l.service_ids,
          percent: l.percent,
        })),
      });
      toast.success(`Saved ${filled.length} ${filled.length === 1 ? "rule" : "rules"}`);
      setLines([emptyLine()]);
      setShowProblems(false);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not save the rules"));
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (rule: PaymentRule) => {
    setEditing(rule);
    setDraft({
      key: String(rule.id),
      name: rule.name,
      reason: rule.reason,
      all_services: rule.all_services,
      service_ids: rule.service_ids ?? [],
      percent: String(Number(rule.percent)),
    });
  };

  const saveEdit = async () => {
    if (!editing || !draft) return;
    const problem = lineProblem(draft);
    if (problem) return toast.error(problem);
    setSaving(true);
    try {
      await api.patch(`/clinic/payment-rules/${editing.id}/`, {
        name: draft.name,
        reason: draft.reason,
        all_services: draft.all_services,
        service_ids: draft.all_services ? [] : draft.service_ids,
        percent: draft.percent,
      });
      toast.success("Rule updated");
      setEditing(null);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not update the rule"));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await api.delete(`/clinic/payment-rules/${deleting.id}/`);
      toast.success("Rule deleted");
      setDeleting(null);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not delete the rule"));
    }
  };

  const accent = kind === "discount" ? "text-emerald-700 bg-emerald-50" : "text-rose-700 bg-rose-50";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SectionCard kicker={copy.title} title={`Add ${kind} rules`} description={copy.intro}>
        <form className="grid gap-4" onSubmit={(e) => void submit(e)} noValidate>
          <BatchLinesRegion lineCount={lines.length}>
            {lines.map((line, index) => {
              const problem = showProblems ? lineProblem(line) : null;
              return (
                <BatchLineCard
                  key={line.key}
                  index={index}
                  canRemove={lines.length > 1}
                  onRemove={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                  className={problem ? "border-rose-300 ring-rose-200/60" : undefined}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <BatchField label="Rule name" htmlFor={`rn-${line.key}`}>
                      <Input
                        id={`rn-${line.key}`}
                        value={line.name}
                        onChange={(e) => patch(line.key, { name: e.target.value })}
                        placeholder="e.g. Staff discount"
                        className="h-11 rounded-xl"
                      />
                    </BatchField>
                    <BatchField label={copy.reasonLabel} htmlFor={`rr-${line.key}`}>
                      <Input
                        id={`rr-${line.key}`}
                        value={line.reason}
                        onChange={(e) => patch(line.key, { reason: e.target.value })}
                        placeholder={copy.reasonHint}
                        className="h-11 rounded-xl"
                      />
                    </BatchField>
                    <BatchField label="Billable services">
                      <ServiceMultiSelect
                        services={services}
                        allServices={line.all_services}
                        selected={line.service_ids}
                        onChange={(v) => patch(line.key, v)}
                      />
                    </BatchField>
                    <BatchField label={`${copy.percentLabel} (%)`} htmlFor={`rp-${line.key}`}>
                      <Input
                        id={`rp-${line.key}`}
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={line.percent}
                        onChange={(e) => patch(line.key, { percent: e.target.value })}
                        placeholder="10"
                        className="h-11 rounded-xl"
                      />
                    </BatchField>
                  </div>
                  {problem ? <p className="text-sm text-rose-600">{problem}</p> : null}
                </BatchLineCard>
              );
            })}
          </BatchLinesRegion>
          <BatchAddLineButton onClick={() => setLines((prev) => [...prev, emptyLine()])} label="Add another rule" />
          <SubmitButton className={ctaButtonClass} loading={saving} loadingLabel="Saving…">
            Save {kind} rules
          </SubmitButton>
        </form>
      </SectionCard>

      <SectionCard kicker="Saved" title={`${copy.title} (${rules.length})`} description="Edit or delete a rule at any time. Past payments keep the rule name they used.">
        {loading ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : rules.length === 0 ? (
          <EmptyState title={`No ${kind} rules yet`} hint="Add the first one on the left." />
        ) : (
          <div className="space-y-3">
            {rules.map((rule) => (
              <QueueItem key={rule.id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-heading font-semibold text-primary">{rule.name}</p>
                    <p className="text-sm text-muted-foreground">{rule.reason}</p>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {rule.service_names.join(", ") || "No services"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${accent}`}>
                      {Number(rule.percent)}%
                    </span>
                    <Button type="button" size="icon" variant="ghost" className="size-8" onClick={() => startEdit(rule)} aria-label={`Edit ${rule.name}`}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button type="button" size="icon" variant="ghost" className="size-8 text-muted-foreground hover:text-destructive" onClick={() => setDeleting(rule)} aria-label={`Delete ${rule.name}`}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              </QueueItem>
            ))}
          </div>
        )}
      </SectionCard>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {kind} rule</DialogTitle>
            <DialogDescription>Changes apply to payments made from now on.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <div className="grid gap-4">
              <BatchField label="Rule name">
                <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-11 rounded-xl" />
              </BatchField>
              <BatchField label={copy.reasonLabel}>
                <Input value={draft.reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value })} className="h-11 rounded-xl" />
              </BatchField>
              <BatchField label="Billable services">
                <ServiceMultiSelect
                  services={services}
                  allServices={draft.all_services}
                  selected={draft.service_ids}
                  onChange={(v) => setDraft({ ...draft, ...v })}
                />
              </BatchField>
              <BatchField label={`${copy.percentLabel} (%)`}>
                <Input type="number" min={0} max={100} step="0.01" value={draft.percent} onChange={(e) => setDraft({ ...draft, percent: e.target.value })} className="h-11 rounded-xl" />
              </BatchField>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button className={ctaButtonClass} disabled={saving} onClick={() => void saveEdit()}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Reception will no longer be able to pick it. Payments already made keep its name in the reports.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmDelete()}>Delete rule</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function PaymentRulesPage() {
  const [tab, setTab] = useState<Kind>("discount");
  const [services, setServices] = useState<ServiceChoice[]>([]);
  const [counts, setCounts] = useState({ discount: 0, refund: 0 });

  useEffect(() => {
    void (async () => {
      try {
        const { data } = await api.get("/clinic/services/?page_size=500");
        setServices(
          results<{ id: number; name: string; department: string; is_active?: boolean }>(data)
            .filter((s) => s.is_active !== false)
            .map((s) => ({ id: s.id, name: s.name, department: s.department })),
        );
        const all = results<PaymentRule>((await api.get("/clinic/payment-rules/")).data);
        setCounts({
          discount: all.filter((r) => r.kind === "discount").length,
          refund: all.filter((r) => r.kind === "refund").length,
        });
      } catch {
        toast.error("Could not load services");
      }
    })();
  }, [tab]);

  const total = useMemo(() => counts.discount + counts.refund, [counts]);

  return (
    <ClinicShell
      title="Payment rules"
      subtitle="Set the discounts reception can give and the refunds you can issue, by percentage and service."
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Discount rules" value={counts.discount} tone="green" />
        <StatTile label="Refund rules" value={counts.refund} tone="rose" />
        <StatTile label="VAT" value="15%" tone="navy" />
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as Kind)} className="mb-6">
        <TabsList className="h-11 rounded-xl">
          <TabsTrigger value="discount" className="gap-2 px-4">
            <Percent className="size-4" /> Discount rules
          </TabsTrigger>
          <TabsTrigger value="refund" className="gap-2 px-4">
            <RotateCcw className="size-4" /> Refund rules
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <RulesPanel key={tab} kind={tab} services={services} />
      <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
        <Tag className="size-3.5" /> {total} rule{total === 1 ? "" : "s"} in this branch. VAT is worked out automatically as 15% of each service price.
      </p>
    </ClinicShell>
  );
}
