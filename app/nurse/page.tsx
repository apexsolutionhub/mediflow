"use client";

import { useRouter } from "next/navigation";
import { HeartPulse } from "lucide-react";

import { ClinicShell } from "@/components/clinic-shell";
import {
  EmptyState,
  QueueItem,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { useEncounterBoard } from "@/hooks/use-encounter-board";

export default function NurseBoardPage() {
  const router = useRouter();
  const { encounters, selectedId, setSelectedId } = useEncounterBoard("nurse");

  const activeCount = encounters.filter((e) => e.status === "active").length;

  const openNotes = (encounterId: number) => {
    setSelectedId(encounterId);
    router.push("/nurse/notes");
  };

  return (
    <ClinicShell
      title="Open encounters"
      subtitle="Tap a patient card to document notes and vitals for that visit."
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Open encounters" value={encounters.length} tone="navy" />
        <StatTile label="Active care" value={activeCount} tone="green" />
        <StatTile
          label="Awaiting notes"
          value={encounters.filter((e) => !(e.nurse_notes && e.nurse_notes.length > 0)).length}
          tone="orange"
        />
      </div>

      <SectionCard
        kicker="Floor"
        title="Open encounters"
        description="Tap a patient to open Notes & vitals for that encounter."
        action={
          encounters.length > 0 ? (
            <StatusPill tone="orange">{encounters.length} on floor</StatusPill>
          ) : undefined
        }
      >
        {encounters.length === 0 ? (
          <EmptyState title="Quiet floor" hint="Open encounters will appear here." icon={<HeartPulse className="size-5" />} />
        ) : (
          <div className="space-y-3">
            {encounters.map((item) => {
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openNotes(item.id)}
                  className="w-full text-left"
                >
                  <QueueItem
                    className={
                      active
                        ? "border-(--role)/45 bg-(--role)/6 shadow-md shadow-(--role)/15"
                        : undefined
                    }
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-(--role) to-(--role-2) text-white shadow-md shadow-(--role)/25">
                          <HeartPulse className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-heading text-base font-semibold text-primary">
                            {item.patient.full_name}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">{item.number}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                        {item.priority && item.priority !== "normal" ? (
                          <StatusPill tone={item.priority === "very_high" ? "red" : "orange"}>
                            {item.priority === "very_high" ? "Very high" : "High"}
                          </StatusPill>
                        ) : null}
                        <StatusPill tone={item.status === "active" ? "green" : "orange"}>
                          {item.status}
                        </StatusPill>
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
