"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Check,
  ChevronsUpDown,
  Clock3,
  Package,
  Pill,
  Plus,
  Store,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import { BatchApprovalDialog } from "@/components/doctor/BatchApprovalDialog";
import { EncounterVisitSelector } from "@/components/encounter-visit-selector";
import { VisitPatientStrip } from "@/components/visit-patient-strip";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Combobox } from "@/components/ui/combobox";
import { LoadingButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import {
  ctaButtonClass,
  EmptyState,
  QueueItem,
  SectionCard,
  StatusPill,
} from "@/components/ui-chrome";
import { useDuplicateConfirm } from "@/components/duplicate-confirm";
import { DatePicker } from "@/components/date-picker";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api";
import { DuplicateDeclined, sendWithDuplicateCheck } from "@/lib/duplicate";
import {
  MEDICINE_FREQUENCY_OPTIONS,
  type Medicine,
  formatStatus,
  money,
  orderTone,
} from "@/lib/clinic";
import { fetchClinicCatalog } from "@/lib/hooks/use-clinic-catalog";
import {
  countWord,
  isSplittable,
  looseName,
  looseUnitPrice,
  packName,
  stockText,
  unitPriceFor,
  type SaleUnit,
} from "@/lib/medicine-stock";
import { useEncounterBoard } from "@/hooks/use-encounter-board";
import { cn } from "@/lib/utils";

type StockCheck = {
  stock_text: string;
  alert_level: number;
  clinic_quantity: number;
  external_quantity: number;
  low: boolean;
  message: string;
};

type RxLine = {
  id: string;
  /** The inventory medicine picked (for price and stock), or null for an outside medicine. */
  medicine: Medicine | null;
  quantity: string;
  saleUnit: SaleUnit;
  medicineId: number | null;
  medicineName: string;
  inInventory: boolean;
  dose: string;
  frequency: string;
  /** Treatment end picked on the calendar, or null while "till medicine ends" is ticked. */
  durationEnd: Date | null;
  tillEnds: boolean;
};

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Same rules as the server: not expired, and at least 5 days past the end of treatment (warn up to 10). */
function expiryNote(line: RxLine): { text: string; bad: boolean } | null {
  const expiry = line.medicine?.expiry_date;
  if (!line.inInventory || !expiry) return null;
  const exp = new Date(`${expiry.slice(0, 10)}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (exp < today) return { text: "This batch has expired and can't be ordered.", bad: true };
  if (line.tillEnds || !line.durationEnd) {
    const left = Math.round((exp.getTime() - today.getTime()) / 86400000);
    return left <= 10 ? { text: `Expires in ${left} day(s). The pharmacist will warn the patient.`, bad: false } : null;
  }
  const end = new Date(line.durationEnd);
  end.setHours(0, 0, 0, 0);
  const gap = Math.round((exp.getTime() - end.getTime()) / 86400000);
  if (gap < 5) return { text: `Expires only ${Math.max(gap, 0)} day(s) after treatment ends. It needs at least 5.`, bad: true };
  if (gap <= 10) return { text: `Expires ${gap} days after treatment ends. The patient will be warned.`, bad: false };
  return null;
}

function newLine(): RxLine {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    medicine: null,
    quantity: "1",
    saleUnit: "pack",
    medicineId: null,
    medicineName: "",
    inInventory: false,
    dose: "",
    frequency: MEDICINE_FREQUENCY_OPTIONS[0]?.value || "Morning one · Night one",
    durationEnd: null,
    tillEnds: true,
  };
}

function FieldLabel({
  htmlFor,
  children,
  hint,
}: {
  htmlFor?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <Label htmlFor={htmlFor} className="text-[11px] font-semibold tracking-[0.14em] text-primary/70 uppercase">
        {children}
      </Label>
      {hint ? <span className="text-[11px] text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

function MedicinePicker({
  medicines,
  value,
  inInventory,
  onPickInventory,
  onPickCustom,
  onClear,
}: {
  medicines: Medicine[];
  value: string;
  inInventory: boolean;
  /** Every stock entry sharing the chosen name (one when there is only one batch). */
  onPickInventory: (batches: Medicine[]) => void;
  onPickCustom: (name: string) => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);

  useEffect(() => {
    setQuery(value);
  }, [value]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q
      ? medicines.filter((m) => {
          const hay = `${m.name} ${m.description || ""} ${m.batch_number || ""} ${m.category || ""}`.toLowerCase();
          return hay.includes(q);
        })
      : medicines;
    const map = new Map<string, Medicine[]>();
    for (const m of rows) {
      const key = m.name.trim().toLowerCase();
      map.set(key, [...(map.get(key) ?? []), m]);
    }
    return [...map.values()].slice(0, 40);
  }, [medicines, query]);

  const exactMatch = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const rows = medicines.filter((m) => m.name.trim().toLowerCase() === q);
    return rows.length ? rows : null;
  }, [medicines, query]);

  const commitCustom = () => {
    const name = query.trim();
    if (!name) return;
    if (exactMatch) {
      onPickInventory(exactMatch);
    } else {
      onPickCustom(name);
    }
    setOpen(false);
  };

  if (value) {
    return (
      <div
        className={cn(
          "flex items-start gap-3 rounded-2xl border px-3.5 py-3 shadow-sm transition-colors",
          inInventory
            ? "border-emerald-200/80 bg-linear-to-br from-emerald-50/90 to-white"
            : "border-cta/25 bg-linear-to-br from-amber-50/90 to-white",
        )}
      >
        <span
          className={cn(
            "mt-0.5 inline-flex size-10 shrink-0 items-center justify-center rounded-xl ring-1",
            inInventory
              ? "bg-emerald-100/80 text-emerald-700 ring-emerald-200/70"
              : "bg-cta/15 text-amber-800 ring-cta/25",
          )}
        >
          {inInventory ? <Package className="size-4.5" /> : <Store className="size-4.5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-heading text-[15px] font-semibold tracking-tight text-primary">
            {value}
          </p>
          <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
            {inInventory
              ? "Clinic pharmacy · billed after reception payment"
              : "Outside pharmacy · printed at checkout"}
          </p>
        </div>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-8 shrink-0 rounded-lg text-muted-foreground hover:bg-white/80 hover:text-foreground"
          onClick={onClear}
          aria-label="Clear medicine"
        >
          <X className="size-4" />
        </Button>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "h-12 w-full justify-between rounded-2xl border-primary/12 bg-white px-3.5 font-normal shadow-sm",
            "hover:border-primary/25 hover:bg-primary/2",
            open && "border-cta/40 ring-2 ring-cta/15",
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5 text-muted-foreground">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/6 text-primary/70">
              <Pill className="size-3.5" />
            </span>
            <span className="truncate">Search stock or type a full medicine name…</span>
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-40" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) overflow-hidden rounded-2xl border-primary/10 p-0 shadow-xl shadow-primary/10"
        align="start"
      >
        <Command shouldFilter={false}>
          <CommandInput
            placeholder="Type to search inventory…"
            value={query}
            onValueChange={setQuery}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commitCustom();
              }
            }}
          />
          <CommandList className="max-h-72">
            <CommandEmpty>
              <div className="space-y-3 px-3 py-4 text-sm">
                <div className="rounded-xl border border-dashed border-cta/30 bg-amber-50/60 px-3 py-3">
                  <p className="font-medium text-amber-900">Not in clinic inventory</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Add as an outside-pharmacy medicine. Dose will be required.
                  </p>
                </div>
                {query.trim() ? (
                  <Button
                    type="button"
                    size="sm"
                    className="h-10 w-full rounded-xl bg-cta text-cta-foreground hover:bg-cta/90"
                    onClick={commitCustom}
                  >
                    <Store className="size-3.5" />
                    Use “{query.trim()}”
                  </Button>
                ) : null}
              </div>
            </CommandEmpty>
            <CommandGroup heading="Clinic inventory">
              {groups.map((batches) => {
                const med = batches[0];
                const many = batches.length > 1;
                const suppliers = new Set(batches.map((m) => m.supplier_name || "")).size;
                const low = batches.every(
                  (m) => m.on_hand != null && m.min_threshold != null && Number(m.on_hand) <= Number(m.min_threshold),
                );
                return (
                  <CommandItem
                    key={med.name.trim().toLowerCase()}
                    value={String(med.id)}
                    onSelect={() => {
                      onPickInventory(batches);
                      setOpen(false);
                    }}
                    className="items-start gap-2 rounded-xl px-2.5 py-2.5"
                  >
                    <Check
                      className={cn(
                        "mt-0.5 size-4 shrink-0",
                        value === med.name ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-foreground">{med.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                        {many ? (
                          <span className="font-semibold text-primary">
                            {batches.length} batches · {suppliers} supplier{suppliers === 1 ? "" : "s"}
                          </span>
                        ) : (
                          <>
                            <span>{money(med.unit_price)} ETB / {packName(med)}</span>
                            {isSplittable(med) ? (
                              <span>· {money(looseUnitPrice(med))} / {looseName(med)}</span>
                            ) : null}
                            <span className={cn(low && "font-semibold text-amber-700")}>
                              · stock {stockText(med)}
                              {low ? " · low" : ""}
                            </span>
                          </>
                        )}
                      </span>
                    </span>
                    <Package className="mt-0.5 size-3.5 shrink-0 text-emerald-600/70" />
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {query.trim() && !exactMatch ? (
              <CommandGroup heading="Outside pharmacy">
                <CommandItem
                  value={`custom-${query}`}
                  onSelect={commitCustom}
                  className="items-start gap-2 rounded-xl px-2.5 py-2.5"
                >
                  <Plus className="mt-0.5 size-4 shrink-0 text-cta" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">Add “{query.trim()}”</span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      Not in inventory · print at checkout
                    </span>
                  </span>
                  <Store className="mt-0.5 size-3.5 shrink-0 text-cta" />
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** How much to give: a count in whole packs, or in loose units (tablets...) for splittable medicines. */
function RxAmount({
  medicine,
  batchCount,
  onChangeBatch,
  quantity,
  saleUnit,
  onChange,
}: {
  medicine: Medicine;
  batchCount: number;
  onChangeBatch: () => void;
  quantity: string;
  saleUnit: SaleUnit;
  onChange: (patch: { quantity?: string; saleUnit?: SaleUnit }) => void;
}) {
  const split = isSplittable(medicine);
  const qty = Number(quantity) || 0;
  const [check, setCheck] = useState<StockCheck | null>(null);
  const unitWord = saleUnit === "loose" ? looseName(medicine) : packName(medicine);
  const lineTotal = qty * unitPriceFor(medicine, saleUnit);

  // Tell the doctor before sending when the order would pass the medicine's low-stock alert level.
  useEffect(() => {
    if (qty < 1) {
      setCheck(null);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      api
        .get("/clinic/orders/stock_check/", { params: { medicine: medicine.id, quantity: qty, sale_unit: saleUnit } })
        .then((res) => live && setCheck(res.data as StockCheck))
        .catch(() => live && setCheck(null));
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [medicine.id, qty, saleUnit]);

  return (
    <div className="space-y-2 rounded-2xl border border-(--role)/20 bg-(--role)/5 p-3 animate-in fade-in-0 slide-in-from-top-1 duration-200">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Batch <span className="font-semibold text-primary">{medicine.batch_number || "—"}</span>
          {medicine.expiry_date ? ` · expires ${medicine.expiry_date.slice(0, 10)}` : ""}
          {medicine.supplier_name ? ` · ${medicine.supplier_name}` : ""}
        </span>
        {batchCount > 1 ? (
          <Button type="button" size="sm" variant="outline" className="h-7 rounded-lg px-2.5 text-xs" onClick={onChangeBatch}>
            Change batch
          </Button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <FieldLabel htmlFor={`qty-${medicine.id}`}>How many</FieldLabel>
          <Input
            id={`qty-${medicine.id}`}
            type="number"
            min={1}
            inputMode="numeric"
            className="h-11 w-28 rounded-2xl bg-white shadow-sm"
            value={quantity}
            onChange={(e) => onChange({ quantity: e.target.value })}
          />
        </div>
        {split ? (
          <div className="space-y-1.5">
            <FieldLabel>Counted in</FieldLabel>
            <div className="inline-flex rounded-2xl border border-primary/12 bg-white p-1 shadow-sm">
              {(["pack", "loose"] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => onChange({ saleUnit: u })}
                  className={cn(
                    "rounded-xl px-3.5 py-1.5 text-sm font-medium transition",
                    saleUnit === u
                      ? "bg-(--role) text-white shadow-sm"
                      : "text-primary/70 hover:bg-(--role)/10",
                  )}
                >
                  {u === "pack" ? packName(medicine) : looseName(medicine)}s
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="pb-2.5 text-sm font-medium text-primary/80">{countWord(unitWord, qty || 1)}</p>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {qty > 0
          ? `${countWord(unitWord, qty)} × ${money(unitPriceFor(medicine, saleUnit))} = ${money(lineTotal)} ETB · in stock ${stockText(medicine)}`
          : `In stock ${stockText(medicine)}`}
      </p>
      {check?.message ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-linear-to-r from-amber-50 to-white px-3 py-2.5 text-xs leading-5 text-amber-950"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" />
          <div>
            <p className="font-semibold">Low stock · external pharmacy order</p>
            <p className="text-amber-900/85">{check.message}</p>
            <p className="mt-1 text-amber-900/70">
              The external part is not billed here and does not reach reception or the clinic pharmacist. It is printed for the patient at checkout.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function parseRxDetails(details: string) {
  const parts = details.split(" · ").map((p) => p.trim()).filter(Boolean);
  const name = parts[0] || "Prescription";
  const meta = parts.slice(1);
  return { name, meta };
}

export default function DoctorPharmacyPrescriptionPage() {
  const { encounters, current, selectedId, setSelectedId, load } = useEncounterBoard("doctor");
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [lines, setLines] = useState<RxLine[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmDuplicate, duplicateDialog] = useDuplicateConfirm({
    title: "Already prescribed in this visit",
    confirmLabel: "Send again",
  });
  const [batchDialog, setBatchDialog] = useState<{
    lineId: string;
    batches: Medicine[];
    currentId: number | null;
  } | null>(null);

  const loadMedicines = useCallback(async () => {
    const rows = await fetchClinicCatalog<Medicine>(
      "medicines",
      "/clinic/medicines/",
      { page_size: 200 },
    );
    setMedicines(rows.filter((m) => m.is_active !== false));
  }, []);

  useEffect(() => {
    loadMedicines().catch(() => toast.error("Could not load medicines"));
  }, [loadMedicines]);

  const history = useMemo(
    () => (current?.orders ?? []).filter((o) => o.order_type === "prescription"),
    [current?.orders],
  );

  const readyCount = useMemo(
    () => lines.filter((line) => line.medicineName.trim()).length,
    [lines],
  );
  const clinicCount = useMemo(
    () => lines.filter((line) => line.medicineName.trim() && line.inInventory).length,
    [lines],
  );
  const externalCount = useMemo(
    () => lines.filter((line) => line.medicineName.trim() && !line.inInventory).length,
    [lines],
  );

  const updateLine = (id: string, patch: Partial<RxLine>) => {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const batchesOf = (med: Medicine) =>
    medicines.filter((m) => m.name.trim().toLowerCase() === med.name.trim().toLowerCase());

  const applyBatch = (lineId: string, med: Medicine, keepAmount = false) =>
    updateLine(lineId, {
      medicine: med,
      medicineId: med.id,
      medicineName: med.name,
      inInventory: true,
      ...(keepAmount ? {} : { quantity: "1", saleUnit: "pack" as const }),
      dose: "",
    });

  /** One batch: use it. Several: ask which one (the earliest expiry is preselected). */
  const pickBatches = (lineId: string, batches: Medicine[]) => {
    if (batches.length === 1) applyBatch(lineId, batches[0]);
    else setBatchDialog({ lineId, batches, currentId: null });
  };

  const removeLine = (id: string) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((line) => line.id !== id)));
  };

  const submit = async () => {
    if (!current) return;
    const ready = lines.filter((line) => line.medicineName.trim());
    if (!ready.length) {
      toast.error("Add at least one medicine");
      return;
    }
    for (const line of ready) {
      if (!line.frequency) {
        toast.error(`Choose a frequency for ${line.medicineName}`);
        return;
      }
      if (line.inInventory && line.medicine) {
        const qty = Number(line.quantity);
        if (!Number.isInteger(qty) || qty < 1) {
          toast.error(`Enter how many ${line.medicineName} to give`);
          return;
        }
      }
      if (!line.inInventory && !line.dose.trim()) {
        toast.error(`Enter a dose for ${line.medicineName} (not in clinic inventory)`);
        return;
      }
    }

    setSubmitting(true);
    try {
      for (const line of ready) {
        const parts = [
          line.medicineName,
          !line.inInventory && line.dose ? `Dose: ${line.dose}` : null,
          line.inInventory && line.medicine
            ? `Qty: ${countWord(
                line.saleUnit === "loose" ? looseName(line.medicine) : packName(line.medicine),
                Number(line.quantity),
              )}`
            : null,
          `Freq: ${line.frequency}`,
          line.tillEnds || !line.durationEnd
            ? "Duration: till medicine ends"
            : `Duration: until ${isoDay(line.durationEnd)}`,
          line.inInventory ? "Fulfillment: clinic pharmacy" : "Fulfillment: external (print at checkout)",
          notes.trim() || null,
        ].filter(Boolean);

        try {
          const saved = await sendWithDuplicateCheck(
            (extra) =>
              api.post("/clinic/orders/", {
                encounter: current.id,
                order_type: "prescription",
                details: parts.join(" · "),
                medicine: line.medicineId || undefined,
                medicine_name: line.inInventory ? undefined : line.medicineName.trim(),
                quantity: line.inInventory ? Number(line.quantity) : undefined,
                sale_unit: line.inInventory ? line.saleUnit : undefined,
                till_medicine_ends: line.tillEnds || !line.durationEnd,
                duration_end: !line.tillEnds && line.durationEnd ? isoDay(line.durationEnd) : undefined,
                ...extra,
              }),
            confirmDuplicate,
          );
          if (saved.data?.expiry_warning) {
            toast.warning(`${line.medicineName}: ${saved.data.expiry_warning}`, { duration: 9000 });
          }
          const split = saved.data?.stock_split as
            | { clinic_quantity: number; external_quantity: number }
            | undefined;
          if (split) {
            toast.info(
              split.clinic_quantity > 0
                ? `${line.medicineName}: ${split.clinic_quantity} from the clinic pharmacy, ${split.external_quantity} on an external pharmacy order.`
                : `${line.medicineName}: the whole order is an external pharmacy order.`,
            );
          }
        } catch (error) {
          if (!(error instanceof DuplicateDeclined)) throw error;
        }
      }
      toast.success(
        ready.length === 1 ? "Prescription sent" : `${ready.length} medicines ordered`,
      );
      setLines([newLine()]);
      setNotes("");
      await load(true);
    } catch (error: unknown) {
      toast.error(
        String(
          (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
            "Could not send prescription",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ClinicShell
      title="Pharmacy prescription"
      subtitle="Build a clean multi-medicine Rx — clinic stock or outside pharmacy in one send."
    >
      <EncounterVisitSelector
        encounters={encounters}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
      {current ? (
        <div className="grid gap-6 xl:grid-cols-5">
          <SectionCard
            kicker="Compose Rx"
            title="Medicine order"
            description="Pick from inventory or type a full name. Batch several lines, then send once."
            className="xl:col-span-3"
            action={
              readyCount > 0 ? (
                <StatusPill tone="navy">{readyCount} ready</StatusPill>
              ) : undefined
            }
          >
            <VisitPatientStrip encounter={current} />
            <div className="mb-5 grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-primary/10 bg-linear-to-br from-white to-primary/4 px-3.5 py-3">
                <p className="text-[11px] font-medium text-muted-foreground">Lines ready</p>
                <p className="mt-1 font-heading text-2xl font-semibold text-primary">{readyCount}</p>
              </div>
              <div className="rounded-2xl border border-emerald-200/70 bg-linear-to-br from-emerald-50/80 to-white px-3.5 py-3">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-800/80">
                  <Building2 className="size-3" />
                  Clinic pharmacy
                </p>
                <p className="mt-1 font-heading text-2xl font-semibold text-emerald-800">
                  {clinicCount}
                </p>
              </div>
              <div className="rounded-2xl border border-cta/25 bg-linear-to-br from-amber-50/80 to-white px-3.5 py-3">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-amber-900/80">
                  <Store className="size-3" />
                  Outside print
                </p>
                <p className="mt-1 font-heading text-2xl font-semibold text-amber-900">
                  {externalCount}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {lines.map((line, index) => {
                const selected = Boolean(line.medicineName.trim());
                return (
                  <div
                    key={line.id}
                    className={cn(
                      "relative overflow-hidden rounded-3xl border p-4 shadow-sm transition-all duration-200 sm:p-5",
                      selected
                        ? line.inInventory
                          ? "border-emerald-200/70 bg-linear-to-br from-white via-white to-emerald-50/40"
                          : "border-cta/20 bg-linear-to-br from-white via-white to-amber-50/40"
                        : "border-primary/10 bg-linear-to-br from-slate-50/90 to-white",
                    )}
                  >
                    <div
                      className={cn(
                        "absolute inset-y-0 left-0 w-1",
                        selected
                          ? line.inInventory
                            ? "bg-emerald-500/70"
                            : "bg-cta/80"
                          : "bg-primary/15",
                      )}
                    />

                    <div className="mb-4 flex items-center justify-between gap-3 pl-1">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-[13px] font-bold text-primary-foreground shadow-sm shadow-primary/20">
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-heading text-sm font-semibold text-primary">
                            Medicine line
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {selected
                              ? line.inInventory
                                ? "Routed to clinic pharmacy"
                                : "Outside pharmacy · dose required"
                              : "Search inventory or enter a full name"}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {selected ? (
                          <StatusPill tone={line.inInventory ? "green" : "orange"}>
                            {line.inInventory ? "In stock" : "Outside"}
                          </StatusPill>
                        ) : null}
                        {lines.length > 1 ? (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="size-8 rounded-lg text-muted-foreground hover:bg-rose-50 hover:text-rose-600"
                            onClick={() => removeLine(line.id)}
                            aria-label={`Remove medicine ${index + 1}`}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <div className="space-y-3.5 pl-1">
                      <div className="space-y-1.5">
                        <FieldLabel>Medicine</FieldLabel>
                        <MedicinePicker
                          medicines={medicines}
                          value={line.medicineName}
                          inInventory={line.inInventory}
                          onPickInventory={(batches) => pickBatches(line.id, batches)}
                          onPickCustom={(name) =>
                            updateLine(line.id, {
                              medicine: null,
                              medicineId: null,
                              medicineName: name,
                              inInventory: false,
                            })
                          }
                          onClear={() =>
                            updateLine(line.id, {
                              medicine: null,
                              medicineId: null,
                              medicineName: "",
                              inInventory: false,
                              quantity: "1",
                              saleUnit: "pack",
                              dose: "",
                            })
                          }
                        />
                      </div>

                      {line.inInventory && line.medicine ? (
                        <RxAmount
                          medicine={line.medicine}
                          batchCount={batchesOf(line.medicine).length}
                          onChangeBatch={() =>
                            setBatchDialog({
                              lineId: line.id,
                              batches: batchesOf(line.medicine!),
                              currentId: line.medicine!.id,
                            })
                          }
                          quantity={line.quantity}
                          saleUnit={line.saleUnit}
                          onChange={(patch) => updateLine(line.id, patch)}
                        />
                      ) : null}

                      {!line.inInventory && line.medicineName ? (
                        <div className="space-y-1.5 animate-in fade-in-0 slide-in-from-top-1 duration-200">
                          <FieldLabel htmlFor={`dose-${line.id}`} hint="Required">
                            Dose
                          </FieldLabel>
                          <Input
                            id={`dose-${line.id}`}
                            className="h-11 rounded-2xl border-cta/20 bg-white shadow-sm focus-visible:border-cta/40 focus-visible:ring-cta/20"
                            placeholder="e.g. 500 mg · 1 tablet"
                            value={line.dose}
                            onChange={(e) => updateLine(line.id, { dose: e.target.value })}
                          />
                        </div>
                      ) : null}

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <FieldLabel>Frequency</FieldLabel>
                          <Combobox
                            value={line.frequency}
                            onValueChange={(value) => updateLine(line.id, { frequency: value })}
                            options={MEDICINE_FREQUENCY_OPTIONS}
                            placeholder="Select frequency"
                            searchable={false}
                            className="h-11 rounded-2xl border-primary/12"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <FieldLabel htmlFor={`duration-${line.id}`} hint="Calendar or till it ends">
                            Duration
                          </FieldLabel>
                          <label
                            className={`flex h-11 cursor-pointer items-center gap-3 rounded-2xl border px-3.5 text-sm font-medium transition-colors ${
                              line.tillEnds
                                ? "border-primary/40 bg-linear-to-r from-primary/10 to-cta/5 text-primary shadow-sm"
                                : "border-primary/12 bg-background text-foreground hover:border-primary/30 hover:bg-primary/5"
                            }`}
                          >
                            <Checkbox
                              checked={line.tillEnds}
                              onCheckedChange={(v) => updateLine(line.id, { tillEnds: v === true, durationEnd: v === true ? null : line.durationEnd })}
                            />
                            <span className="flex flex-1 items-center gap-2">
                              <Clock3 className="size-4 shrink-0 opacity-70" />
                              Till medicine ends
                            </span>
                          </label>
                          {!line.tillEnds ? (
                            <DatePicker
                              value={line.durationEnd}
                              onChange={(d) => updateLine(line.id, { durationEnd: d ?? null })}
                              placeholder="Treatment ends on…"
                              className="h-11 w-full justify-between rounded-2xl border-primary/12 px-3.5 font-normal"
                              fromDate={new Date()}
                            />
                          ) : null}
                          {expiryNote(line) ? (
                            <p className={expiryNote(line)!.bad ? "text-xs font-medium text-rose-700" : "text-xs font-medium text-amber-700"}>
                              {expiryNote(line)!.text}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              <Button
                type="button"
                variant="outline"
                className="h-11 w-full rounded-2xl border-dashed border-primary/20 bg-primary/2 text-primary hover:border-primary/35 hover:bg-primary/5"
                onClick={() => setLines((prev) => [...prev, newLine()])}
              >
                <Plus className="size-4" />
                Add another medicine
              </Button>

              <div className="space-y-1.5">
                <FieldLabel htmlFor="rx-notes" hint="Optional">
                  Batch notes
                </FieldLabel>
                <Textarea
                  id="rx-notes"
                  className="min-h-20 rounded-2xl border-primary/12 bg-white shadow-sm"
                  placeholder="Shared notes for this prescription batch…"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <div className="sticky bottom-3 z-10 rounded-2xl border border-primary/10 bg-white/95 p-3 shadow-lg shadow-primary/10 backdrop-blur-sm">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 px-1">
                    <p className="text-sm font-semibold text-primary">
                      {readyCount
                        ? `Send ${readyCount} medicine${readyCount === 1 ? "" : "s"}`
                        : "Add a medicine to send"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {clinicCount ? `${clinicCount} clinic` : null}
                      {clinicCount && externalCount ? " · " : null}
                      {externalCount ? `${externalCount} outside` : null}
                      {!clinicCount && !externalCount
                        ? "Clinic stock waits for payment; outside prints at checkout."
                        : ""}
                    </p>
                  </div>
                  <LoadingButton
                    type="button"
                    className={cn(ctaButtonClass, "w-full shrink-0 sm:w-auto sm:min-w-48")}
                    loading={submitting}
                    loadingLabel="Sending…"
                    disabled={!readyCount}
                    onClick={() => void submit()}
                  >
                    <Pill className="size-4" />
                    Send prescription
                  </LoadingButton>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            kicker="This visit"
            title="Prescription history"
            description="Clinic lines await payment; outside medicines print at checkout."
            className="xl:col-span-2"
            action={
              history.length ? (
                <StatusPill tone="navy">{history.length} Rx</StatusPill>
              ) : undefined
            }
          >
            {!history.length ? (
              <EmptyState
                title="No prescriptions yet"
                hint="Compose medicines on the left and send the batch."
                icon={<Pill className="size-5" />}
              />
            ) : (
              <div className="space-y-3">
                {history.map((order) => {
                  const parsed = parseRxDetails(order.details || "");
                  const isExternal = order.fulfillment === "external_print" || /external|outside/i.test(order.details || "");
                  return (
                    <QueueItem key={order.id}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span
                            className={cn(
                              "mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl ring-1",
                              isExternal
                                ? "bg-cta/12 text-amber-800 ring-cta/20"
                                : "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
                            )}
                          >
                            {isExternal ? (
                              <Store className="size-4" />
                            ) : (
                              <Package className="size-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-heading font-semibold text-primary">{parsed.name}</p>
                            {parsed.meta.length ? (
                              <ul className="mt-1.5 space-y-1">
                                {parsed.meta.map((item) => (
                                  <li
                                    key={item}
                                    className="truncate text-xs leading-5 text-muted-foreground"
                                  >
                                    {item}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                        </div>
                        {isExternal ? (
                          <div className="flex flex-col items-end gap-1 text-right">
                            <StatusPill tone="orange">External pharmacy</StatusPill>
                            <span className="max-w-44 text-[11px] leading-4 text-muted-foreground">
                              Nothing to pay here. It is printed for the patient at checkout.
                            </span>
                          </div>
                        ) : (
                          <StatusPill tone={orderTone(order.status)}>{formatStatus(order.status)}</StatusPill>
                        )}
                      </div>
                    </QueueItem>
                  );
                })}
              </div>
            )}
          </SectionCard>
        </div>
      ) : null}
      <BatchApprovalDialog
        open={batchDialog !== null}
        batches={batchDialog?.batches ?? []}
        currentId={batchDialog?.currentId}
        onCancel={() => setBatchDialog(null)}
        onConfirm={(batch) => {
          if (batchDialog) applyBatch(batchDialog.lineId, batch);
          setBatchDialog(null);
        }}
      />
      {duplicateDialog}
    </ClinicShell>
  );
}
