"use client";

import { useEffect, useState } from "react";
import { Flame } from "lucide-react";

import { Combobox } from "@/components/ui/combobox";
import { Field, FieldLabel } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FormSection } from "@/components/ui-chrome";
import { api, results } from "@/lib/api";
import { PRIORITY_LABEL, type PaymentRule, type Priority } from "@/lib/clinic";
import { cn } from "@/lib/utils";

export type RegistrationOptions = {
  priority: Priority;
  discount_rule: string;
  refund_rule: string;
};

export const DEFAULT_OPTIONS: RegistrationOptions = { priority: "normal", discount_rule: "", refund_rule: "" };

/** What is sent with a registration: only the chosen rules, never an empty one. */
export function optionsPayload(value: RegistrationOptions) {
  return {
    priority: value.priority,
    ...(value.discount_rule ? { discount_rule: Number(value.discount_rule) } : {}),
    ...(value.refund_rule ? { refund_rule: Number(value.refund_rule) } : {}),
  };
}

const DOT: Record<Priority, string> = {
  very_high: "bg-rose-500",
  high: "bg-amber-500",
  normal: "bg-emerald-500",
};

const TONE: Record<Priority, string> = {
  very_high: "has-checked:border-rose-500 has-checked:bg-rose-50",
  high: "has-checked:border-amber-500 has-checked:bg-amber-50",
  normal: "has-checked:border-emerald-500 has-checked:bg-emerald-50",
};

/** Priority radios plus the discount and refund rule pickers, shared by all three registration forms. */
export function RegistrationOptionsFields({
  value,
  onChange,
}: {
  value: RegistrationOptions;
  onChange: (next: RegistrationOptions) => void;
}) {
  const [discounts, setDiscounts] = useState<PaymentRule[]>([]);
  const [refunds, setRefunds] = useState<PaymentRule[]>([]);

  useEffect(() => {
    void api
      .get("/clinic/payment-rules/", { params: { page_size: 200 } })
      .then(({ data }) => {
        const all = results<PaymentRule>(data);
        setDiscounts(all.filter((r) => r.kind === "discount"));
        setRefunds(all.filter((r) => r.kind === "refund"));
      })
      .catch(() => undefined);
  }, []);

  const ruleOptions = (rules: PaymentRule[]) => [
    { value: "", label: "None" },
    ...rules.map((r) => ({ value: String(r.id), label: `${r.name} · ${Number(r.percent)}%` })),
  ];

  return (
    <FormSection title="Priority and payment rules" description="How soon the patient is seen, and the discount or refund rule that applies to this visit.">
      <div className="sm:col-span-2">
        <Field>
          <FieldLabel className="flex items-center gap-1.5 text-sm font-medium">
            <Flame className="size-4 text-amber-600" /> Priority
          </FieldLabel>
          <RadioGroup
            value={value.priority}
            onValueChange={(v) => onChange({ ...value, priority: v as Priority })}
            className="flex w-full flex-wrap gap-2"
          >
            {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
              <FieldLabel
                key={p}
                htmlFor={`priority-${p}`}
                className={cn(
                  "flex min-w-[6rem] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-border bg-white px-3 py-2.5 text-center transition-colors hover:border-(--role)/40",
                  TONE[p],
                )}
              >
                <RadioGroupItem id={`priority-${p}`} value={p} />
                <span className={cn("size-2 rounded-full", DOT[p])} aria-hidden />
                <span className="text-sm text-foreground">{PRIORITY_LABEL[p]}</span>
              </FieldLabel>
            ))}
          </RadioGroup>
        </Field>
      </div>
      <Field>
        <FieldLabel className="text-sm font-medium">Discount rule</FieldLabel>
        <Combobox
          value={value.discount_rule}
          onValueChange={(v) => onChange({ ...value, discount_rule: v })}
          options={ruleOptions(discounts)}
          placeholder="None"
          className="h-11"
        />
      </Field>
      <Field>
        <FieldLabel className="text-sm font-medium">Refund rule</FieldLabel>
        <Combobox
          value={value.refund_rule}
          onValueChange={(v) => onChange({ ...value, refund_rule: v })}
          options={ruleOptions(refunds)}
          placeholder="None"
          className="h-11"
        />
      </Field>
    </FormSection>
  );
}
