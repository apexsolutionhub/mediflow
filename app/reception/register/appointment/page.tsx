"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { CalendarPlus, TriangleAlert } from "lucide-react";
import { toast } from "sonner";

import { useOverlapChoice } from "@/components/appointments/OverlapDialog";
import { ClinicShell } from "@/components/clinic-shell";
import CustomFormField, { formFieldTypes } from "@/components/customFormField";
import {
  DEFAULT_OPTIONS,
  optionsPayload,
  RegistrationOptionsFields,
  type RegistrationOptions,
} from "@/components/reception/RegistrationOptions";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { SubmitButton } from "@/components/ui/submit-button";
import { ctaButtonClass, FormSection, SectionCard } from "@/components/ui-chrome";
import { api } from "@/lib/api";
import { sendWithOverlapCheck } from "@/lib/appointments";
import { asConflict } from "@/lib/duplicate";
import { apiErrorDetail } from "@/lib/parallelBatch";
import { printClinic } from "@/lib/print-clinic";
import { printAppointmentSlip } from "@/lib/print-documents";
import { cn } from "@/lib/utils";

type FormValues = {
  full_name: string;
  age: number;
  gender: string;
  phone: string;
  address: string;
  scheduled_at: Date | null;
  reason: string;
};

export default function ReceptionAppointmentRegistrationPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [options, setOptions] = useState<RegistrationOptions>(DEFAULT_OPTIONS);
  const [exists, setExists] = useState<{ message: string; patientId: number | null } | null>(null);
  const [chooseOverlap, overlapDialog] = useOverlapChoice();
  const form = useForm<FormValues>({
    defaultValues: { full_name: "", age: 30, gender: "Female", phone: "", address: "", scheduled_at: null, reason: "" },
  });

  const submit = async (values: FormValues) => {
    if (!values.scheduled_at) return toast.error("Pick the appointment date and time");
    if (!values.full_name.trim()) return toast.error("Enter the patient's full name");
    setSaving(true);
    setExists(null);
    try {
      const saved = await sendWithOverlapCheck(
        (extra) =>
          api.post("/clinic/appointments/register/", {
            full_name: values.full_name,
            age: Number(values.age) || 0,
            gender: values.gender,
            phone: values.phone,
            address: values.address || "",
            scheduled_at: values.scheduled_at!.toISOString(),
            reason: values.reason,
            ...optionsPayload(options),
            ...extra,
          }),
        chooseOverlap,
      );
      if (!saved) {
        toast.message("Pick another day or time, then save again");
        return;
      }
      const appointment = saved.data;
      toast.success("Appointment registered", {
        description: "The patient will show on the board of their appointment day.",
        action: { label: "Print slip", onClick: () => printAppointmentSlip(appointment, printClinic()) },
        duration: 12000,
      });
      router.push("/reception/appointments");
    } catch (error: unknown) {
      const conflict = asConflict(error);
      if (conflict?.code === "patient_exists") {
        setExists({ message: conflict.detail, patientId: Number(conflict.patient_id) || null });
      } else {
        toast.error(conflict?.detail ?? apiErrorDetail(error, "Could not register the appointment"));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <ClinicShell title="Appointment registration" subtitle="Register a new patient for a future date and time.">
      <SectionCard
        className="mx-auto w-full max-w-2xl"
        kicker="Register · Appointment"
        title="Appointment registration"
        description="Everything New patient registration asks for, plus when the patient will come. No visit opens until they arrive."
      >
        <form onSubmit={form.handleSubmit(submit)}>
          <FieldGroup>
            <FormSection title="Identity">
              <div className="sm:col-span-2">
                <CustomFormField control={form.control} name="full_name" fieldType={formFieldTypes.INPUT} label="Full name" placeholder="Patient full name" />
              </div>
              <CustomFormField control={form.control} name="age" fieldType={formFieldTypes.INPUT} type="number" label="Age" />
              <CustomFormField
                control={form.control}
                name="gender"
                fieldType={formFieldTypes.RADIO_BUTTON}
                label="Gender"
                className="grid-cols-3"
                options={[
                  { label: "Female", value: "Female" },
                  { label: "Male", value: "Male" },
                  { label: "Other", value: "Other" },
                ]}
              />
            </FormSection>

            <FormSection title="Contact">
              <div className="sm:col-span-2">
                <CustomFormField control={form.control} name="phone" fieldType={formFieldTypes.PHONE_INPUT} label="Phone" placeholder="Mobile number" />
              </div>
              <div className="sm:col-span-2">
                <CustomFormField control={form.control} name="address" fieldType={formFieldTypes.INPUT} label="Address" placeholder="Neighborhood, city, or kebele" />
              </div>
            </FormSection>

            <FormSection title="Appointment" description="Pick the day and time in one go.">
              <div className="sm:col-span-2">
                <CustomFormField
                  control={form.control}
                  name="scheduled_at"
                  fieldType={formFieldTypes.DATETIME}
                  label="When"
                  placeholder="Pick date and time"
                  className="h-11 w-full justify-between rounded-xl px-3.5 font-normal"
                />
              </div>
              <div className="sm:col-span-2">
                <CustomFormField control={form.control} name="reason" fieldType={formFieldTypes.INPUT} label="Reason" placeholder="Why the patient is coming" />
              </div>
            </FormSection>

            <RegistrationOptionsFields value={options} onChange={setOptions} />

            {exists ? (
              <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-amber-300/70 bg-linear-to-r from-amber-50 to-white p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                    <TriangleAlert className="size-5" />
                  </span>
                  <div>
                    <p className="font-heading text-sm font-semibold text-amber-950">Already registered</p>
                    <p className="mt-1 text-sm leading-6 text-amber-900/80">{exists.message}</p>
                  </div>
                </div>
                <Button type="button" variant="outline" className="h-10 shrink-0 rounded-xl border-amber-300 bg-white" onClick={() => router.push("/reception/appointments")}>
                  Open appointments
                </Button>
              </div>
            ) : null}

            <Separator className="bg-primary/8" />
            <SubmitButton size="lg" className={cn("h-11 w-full rounded-xl font-semibold sm:w-auto", ctaButtonClass)} loading={saving} loadingLabel="Saving…">
              <CalendarPlus className="size-4" />
              Register appointment
            </SubmitButton>
          </FieldGroup>
        </form>
      </SectionCard>
      {overlapDialog}
    </ClinicShell>
  );
}
