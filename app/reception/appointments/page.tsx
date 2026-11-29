"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Ban,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  GitMerge,
  Printer,
  UserX,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { useOverlapChoice } from "@/components/appointments/OverlapDialog";
import { ClinicShell } from "@/components/clinic-shell";
import { DateTimePicker } from "@/components/date-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ctaButtonClass,
  EmptyState,
  QueueItem,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import { sendWithOverlapCheck } from "@/lib/appointments";
import {
  APPOINTMENT_STATUS_LABEL,
  PRIORITY_LABEL,
  type Appointment,
  type AppointmentStatus,
} from "@/lib/clinic";
import { asConflict } from "@/lib/duplicate";
import { apiErrorDetail } from "@/lib/parallelBatch";
import { printClinic } from "@/lib/print-clinic";
import { printAppointmentSlip } from "@/lib/print-documents";
import { cn } from "@/lib/utils";

type Kind = "registry" | "follow_up";
type Range = "today" | "upcoming" | "history";

const RANGES: { id: Range; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "history", label: "History" },
];

const STATUS_TONE: Record<AppointmentStatus, "navy" | "orange" | "green" | "muted" | "red"> = {
  scheduled: "navy",
  rescheduled: "orange",
  done: "green",
  no_show: "red",
  cancelled: "muted",
};

/** A patient can only be marked a no-show on the day of the appointment. */
const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

const isActive = (a: Appointment) => a.status === "scheduled" || a.status === "rescheduled" || !a.status;

export default function ReceptionAppointmentsPage() {
  const [kind, setKind] = useState<Kind>("registry");
  const [range, setRange] = useState<Range>("upcoming");
  const [rows, setRows] = useState<Appointment[]>([]);
  const [counts, setCounts] = useState({ registry: 0, follow_up: 0 });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<number | null>(null);
  const [moving, setMoving] = useState<Appointment | null>(null);
  const [newTime, setNewTime] = useState<Date | null>(null);
  const [chooseOverlap, overlapDialog] = useOverlapChoice();

  const load = useCallback(async () => {
    const [list, reg, fol] = await Promise.all([
      api.get("/clinic/appointments/", { params: { kind, range, page_size: 100 } }),
      api.get("/clinic/appointments/", { params: { kind: "registry", range: "upcoming", page_size: 1 } }),
      api.get("/clinic/appointments/", { params: { kind: "follow_up", range: "upcoming", page_size: 1 } }),
    ]);
    setRows(results<Appointment>(list.data));
    const total = (d: unknown) => (d && typeof d === "object" && "count" in d ? Number((d as { count: number }).count) : results(d).length);
    setCounts({ registry: total(reg.data), follow_up: total(fol.data) });
  }, [kind, range]);
  usePageRefresh(() => load());

  useEffect(() => {
    setLoading(true);
    load()
      .catch(() => toast.error("Could not load appointments"))
      .finally(() => setLoading(false));
  }, [load]);

  const setStatus = async (a: Appointment, status: "done" | "no_show" | "cancelled") => {
    setBusy(a.id);
    try {
      await api.post(`/clinic/appointments/${a.id}/set-status/`, { status });
      toast.success(`Marked ${APPOINTMENT_STATUS_LABEL[status].toLowerCase()}`);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not update the appointment"));
    } finally {
      setBusy(null);
    }
  };

  const reschedule = async () => {
    if (!moving || !newTime) return toast.error("Pick the new date and time");
    setBusy(moving.id);
    try {
      const saved = await sendWithOverlapCheck(
        (extra) => api.post(`/clinic/appointments/${moving.id}/reschedule/`, { scheduled_at: newTime.toISOString(), ...extra }),
        chooseOverlap,
      );
      if (!saved) return toast.message("Pick another day or time, then save again");
      toast.success("Appointment rescheduled");
      setMoving(null);
      setNewTime(null);
      await load();
    } catch (error: unknown) {
      toast.error(asConflict(error)?.detail ?? apiErrorDetail(error, "Could not reschedule"));
    } finally {
      setBusy(null);
    }
  };

  const stats = useMemo(() => {
    const active = rows.filter(isActive).length;
    return { total: rows.length, active, finished: rows.length - active };
  }, [rows]);

  return (
    <ClinicShell title="Appointments" subtitle="Registry appointments made at the desk and follow-ups booked by doctors.">
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Registry upcoming" value={counts.registry} tone="navy" />
        <StatTile label="Follow-ups upcoming" value={counts.follow_up} tone="orange" />
        <StatTile label="Shown in this list" value={stats.total} tone="green" />
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={kind} onValueChange={(v) => setKind(v as Kind)}>
          <TabsList className="h-11 rounded-xl">
            <TabsTrigger value="registry" className="gap-2 px-4">
              <CalendarPlus className="size-4" /> Registry appointments
            </TabsTrigger>
            <TabsTrigger value="follow_up" className="gap-2 px-4">
              <CalendarCheck2 className="size-4" /> Follow-up
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex gap-1.5">
          {RANGES.map((r) => (
            <Button
              key={r.id}
              type="button"
              size="sm"
              variant={range === r.id ? "default" : "outline"}
              className="rounded-full"
              onClick={() => setRange(r.id)}
            >
              {r.label}
            </Button>
          ))}
        </div>
      </div>

      <SectionCard
        kicker={kind === "registry" ? "Reception" : "Doctors"}
        title={kind === "registry" ? "Registry appointments" : "Follow-up appointments"}
        description={
          kind === "registry"
            ? "Patients registered for a future date. They appear on the board of their day."
            : "Follow-ups doctors scheduled during a visit."
        }
        action={
          kind === "registry" ? (
            <Button asChild className={ctaButtonClass} size="sm">
              <Link href="/reception/register/appointment">
                <CalendarPlus className="size-4" /> New appointment
              </Link>
            </Button>
          ) : undefined
        }
      >
        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <EmptyState
            title={`No ${range === "history" ? "past" : range} ${kind === "registry" ? "registry appointments" : "follow-ups"}`}
            hint={kind === "registry" ? "Use New appointment to register one." : "Doctors schedule follow-ups from the doctor portal."}
            icon={<CalendarDays className="size-5" />}
          />
        ) : (
          <div className="space-y-3">
            {rows.map((a) => {
              const status = (a.status ?? "scheduled") as AppointmentStatus;
              const when = new Date(a.scheduled_at);
              return (
                <QueueItem key={a.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-(--role) to-(--role-2) text-white shadow-md shadow-(--role)/25">
                        <CalendarDays className="size-4.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-heading font-semibold text-primary">{a.patient_name || `Patient #${a.patient}`}</p>
                        <p className="text-xs text-muted-foreground">
                          {a.patient_mrn}
                          {a.patient_phone ? ` · ${a.patient_phone}` : ""}
                        </p>
                        {a.reason ? <p className="mt-1 text-sm text-muted-foreground">{a.reason}</p> : null}
                        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                          {a.priority && a.priority !== "normal" ? (
                            <span className={cn("rounded-full px-2 py-0.5 font-semibold", a.priority === "very_high" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-800")}>
                              {PRIORITY_LABEL[a.priority]} priority
                            </span>
                          ) : null}
                          {a.discount_rule_name ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-700">Discount: {a.discount_rule_name}</span> : null}
                          {a.refund_rule_name ? <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">Refund: {a.refund_rule_name}</span> : null}
                          {a.merged_with_name ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                              <GitMerge className="size-3" /> Merged with {a.merged_with_name}
                            </span>
                          ) : null}
                          {a.rescheduled_count ? <span className="rounded-full bg-orange-50 px-2 py-0.5 text-orange-700">Rescheduled {a.rescheduled_count}×</span> : null}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                        <Clock className="size-4 text-cta" />
                        {when.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                      </div>
                      <StatusPill tone={STATUS_TONE[status]}>{APPOINTMENT_STATUS_LABEL[status]}</StatusPill>
                    </div>
                  </div>
                  {isActive(a) ? (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-primary/8 pt-3">
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { if (!printAppointmentSlip(a, printClinic())) toast.message("Allow pop-ups to print the slip"); }}>
                        <Printer className="size-4 text-primary" /> Print slip
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1.5" disabled={busy === a.id} onClick={() => void setStatus(a, "done")}>
                        <Check className="size-4 text-emerald-600" /> Done
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1.5" disabled={busy === a.id} onClick={() => { setMoving(a); setNewTime(null); }}>
                        <CalendarClock className="size-4 text-amber-600" /> Reschedule
                      </Button>
                      {(a.is_today ?? isToday(a.scheduled_at)) ? (
                        <Button size="sm" variant="outline" className="gap-1.5" disabled={busy === a.id} onClick={() => void setStatus(a, "no_show")}>
                          <UserX className="size-4 text-rose-600" /> No-show
                        </Button>
                      ) : null}
                      <Button size="sm" variant="outline" className="gap-1.5" disabled={busy === a.id} onClick={() => void setStatus(a, "cancelled")}>
                        <Ban className="size-4 text-slate-500" /> Cancel
                      </Button>
                    </div>
                  ) : null}
                </QueueItem>
              );
            })}
          </div>
        )}
      </SectionCard>

      <Dialog open={Boolean(moving)} onOpenChange={(o) => !o && setMoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule appointment</DialogTitle>
            <DialogDescription>
              {moving?.patient_name} is booked for {moving ? new Date(moving.scheduled_at).toLocaleString() : ""}. Pick the new date and time.
            </DialogDescription>
          </DialogHeader>
          <DateTimePicker
            value={newTime}
            onChange={(d) => setNewTime(d ?? null)}
            placeholder="Pick date and time"
            className="h-11 w-full justify-between rounded-xl px-3.5 font-normal"
            fromDate={new Date()}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setMoving(null)}>Keep as is</Button>
            <Button className={ctaButtonClass} disabled={!newTime || busy === moving?.id} onClick={() => void reschedule()}>
              Reschedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {overlapDialog}
    </ClinicShell>
  );
}
