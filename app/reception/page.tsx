"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, LogIn, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import {
  EmptyState,
  QueueItem,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { PRIORITY_LABEL, type Appointment, type Encounter, money } from "@/lib/clinic";
import { asConflict } from "@/lib/duplicate";
import { apiErrorDetail } from "@/lib/parallelBatch";
import { invalidateEncounterBoardCache, useEncounterBoard } from "@/hooks/use-encounter-board";

export default function ReceptionBoardPage() {
  const router = useRouter();
  const { encounters, selectedId, setSelectedId, load } = useEncounterBoard("today");
  const [checkingIn, setCheckingIn] = useState<number | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);

  const loadAppointments = useCallback(async () => {
    const { data } = await api.get("/clinic/appointments/", {
      params: { today: 1, status: "scheduled,rescheduled", page_size: 50 },
    });
    setAppointments(results<Appointment>(data));
  }, []);

  useEffect(() => {
    loadAppointments().catch(() => toast.error("Could not load appointments", { id: "reception-appts" }));
  }, [loadAppointments]);

  // The expected patient has arrived: open their visit with the priority and rules chosen at booking.
  const checkIn = async (a: Appointment) => {
    setCheckingIn(a.id);
    try {
      await api.post("/clinic/encounters/", {
        patient_id: a.patient,
        arrival_type: a.kind === "follow_up" ? "returning" : "new",
        priority: a.priority ?? "normal",
        ...(a.discount_rule ? { discount_rule: a.discount_rule } : {}),
        ...(a.refund_rule ? { refund_rule: a.refund_rule } : {}),
      });
      await api.post(`/clinic/appointments/${a.id}/set-status/`, { status: "done" });
      toast.success(`${a.patient_name ?? "Patient"} checked in. Consultation awaiting payment.`);
      invalidateEncounterBoardCache();
      await Promise.all([load(true), loadAppointments()]);
    } catch (error: unknown) {
      toast.error(asConflict(error)?.detail ?? apiErrorDetail(error, "Could not check the patient in"));
    } finally {
      setCheckingIn(null);
    }
  };

  const openCashier = (item: Encounter) => {
    setSelectedId(item.id);
    router.push("/reception/cashier");
  };

  return (
    <ClinicShell
      title="Today board"
      subtitle="Open visits at the desk. Tap a patient to open cashier, approve payment and check out."
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Open on board" value={encounters.length} tone="navy" />
        <StatTile
          label="Awaiting payment"
          value={encounters.filter((e) => Number(e.amount_due || 0) > 0).length}
          tone="orange"
        />
        <StatTile label="Today&apos;s appointments" value={appointments.length} tone="green" />
      </div>

      {appointments.length > 0 ? (
        <SectionCard
          className="mb-6"
          kicker="Expected today"
          title="Appointments today"
          description="Patients booked for today. Check them in when they arrive to open their visit."
          action={<StatusPill tone="navy">{appointments.length} expected</StatusPill>}
        >
          <div className="space-y-3">
            {appointments.map((a) => (
              <QueueItem key={a.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <CalendarClock className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-heading font-semibold text-primary">{a.patient_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(a.scheduled_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        {" · "}
                        {a.kind === "follow_up" ? "Follow-up" : "Registry appointment"}
                        {a.priority && a.priority !== "normal" ? ` · ${PRIORITY_LABEL[a.priority]} priority` : ""}
                      </p>
                    </div>
                  </div>
                  <Button size="sm" className="gap-1.5" disabled={checkingIn === a.id} onClick={() => void checkIn(a)}>
                    <LogIn className="size-4" /> Check in
                  </Button>
                </div>
              </QueueItem>
            ))}
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        kicker="Front desk"
        title="Patient board"
        description="All open visits — including unpaid lab, radiology, and pharmacy orders waiting for cashier approval."
      >
        {encounters.length === 0 ? (
          <EmptyState
            title="No open visits"
            hint="Register a patient, or check out closed visits from earlier."
            icon={<UserPlus className="size-5" />}
          />
        ) : (
          <div className="space-y-3">
            {encounters.map((item: Encounter) => {
              const due = Number(item.amount_due || 0);
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openCashier(item)}
                  className="w-full text-left"
                >
                  <QueueItem
                    className={
                      active
                        ? "border-(--role)/45 border-l-(--role) bg-(--role)/6 shadow-md shadow-(--role)/15"
                        : undefined
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-(--role) to-(--role-2) text-[11px] font-bold text-white shadow-sm shadow-(--role)/25">
                          {(item.patient?.full_name || "?")
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((p) => p[0]?.toUpperCase() || "")
                            .join("") || "?"}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-heading text-base font-semibold text-primary">
                            {item.patient?.full_name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.number} · {item.arrival_type}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {item.priority && item.priority !== "normal" ? (
                          <span
                            className={
                              item.priority === "very_high"
                                ? "rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                                : "rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                            }
                          >
                            {PRIORITY_LABEL[item.priority]}
                          </span>
                        ) : null}
                        <StatusPill
                          tone={
                            item.status === "closed"
                              ? "muted"
                              : item.status === "active"
                                ? "green"
                                : "orange"
                          }
                        >
                          {item.status}
                        </StatusPill>
                        {due > 0 ? (
                          <span className="text-xs font-bold text-amber-600">
                            {money(due)} ETB due
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-700">Paid up</span>
                        )}
                      </div>
                    </div>
                  </QueueItem>
                </button>
              );
            })}
          </div>
        )}
      </SectionCard>
    </ClinicShell>
  );
}
