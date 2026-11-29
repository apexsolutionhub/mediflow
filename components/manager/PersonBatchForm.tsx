"use client";

import { useCallback, useMemo, useState } from "react";
import { UsersRound } from "lucide-react";
import { toast } from "sonner";

import {
  BatchAddLineButton,
  BatchField,
  BatchLineCard,
  BatchLinesRegion,
} from "@/components/manager/batch-ops";
import { Combobox, type ComboboxOption } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { api } from "@/lib/api";
import {
  apiErrorDetail,
  formatPoolFailures,
  newBatchLineKey,
  runWithConcurrency,
} from "@/lib/parallelBatch";

type PersonLine = {
  key: string;
  full_name: string;
  role: string;
  password: string;
  confirm_password: string;
};

const MIN_PASSWORD = 6;

function emptyLine(role = ""): PersonLine {
  return { key: newBatchLineKey(), full_name: "", role, password: "", confirm_password: "" };
}

const nameKey = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** Problems that can be found before anything is sent, keyed by line. */
function checkLines(lines: PersonLine[]): Map<string, string> {
  const problems = new Map<string, string>();
  const seenName = new Map<string, string>();
  const seenPassword = new Map<string, string>();
  for (const line of lines) {
    if (!line.full_name.trim() && !line.password && !line.confirm_password) continue;
    if (!line.full_name.trim()) problems.set(line.key, "Enter the person's full name.");
    else if (!line.role) problems.set(line.key, "Choose a role.");
    else if (line.password.length < MIN_PASSWORD)
      problems.set(line.key, `Password needs at least ${MIN_PASSWORD} characters.`);
    else if (line.password !== line.confirm_password)
      problems.set(line.key, "Password and confirmation do not match.");
    else {
      const nameId = `${line.role}|${nameKey(line.full_name)}`;
      const passId = `${line.role}|${line.password}`;
      if (seenName.has(nameId)) problems.set(line.key, "This person is already on another line.");
      else if (seenPassword.has(passId))
        problems.set(line.key, "Another line in this role uses the same password.");
      seenName.set(nameId, line.key);
      seenPassword.set(passId, line.key);
    }
  }
  return problems;
}

export function PersonBatchForm({
  roles,
  onSaved,
}: {
  /** Roles that already have a login; people are added under one of these. */
  roles: ComboboxOption[];
  onSaved: () => Promise<void>;
}) {
  const [lines, setLines] = useState<PersonLine[]>([emptyLine(roles[0]?.value ?? "")]);
  const [saving, setSaving] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const problems = useMemo(() => checkLines(lines), [lines]);
  const filled = lines.filter((l) => l.full_name.trim() || l.password).length;

  const patchLine = useCallback((key: string, patch: Partial<PersonLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }, []);
  const addLine = useCallback(() => {
    setLines((prev) => [...prev, emptyLine(prev[prev.length - 1]?.role || roles[0]?.value || "")]);
  }, [roles]);
  const removeLine = useCallback((key: string) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.key !== key)));
  }, []);

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const valid = lines.filter((l) => l.full_name.trim() || l.password || l.confirm_password);
    if (valid.length === 0) {
      toast.error("Fill in at least one person");
      return;
    }
    setShowProblems(true);
    if (problems.size > 0) {
      toast.error("Fix the highlighted lines first");
      return;
    }
    setSaving(true);
    try {
      // One at a time: each person is checked against the ones saved just before.
      const { ok, failed } = await runWithConcurrency(
        valid,
        async (line) => {
          try {
            await api.post("/user/persons/", {
              full_name: line.full_name,
              role: line.role,
              password: line.password,
              confirm_password: line.confirm_password,
            });
            return line.key;
          } catch (error: unknown) {
            throw new Error(apiErrorDetail(error, `Could not add ${line.full_name}`));
          }
        },
        1,
      );
      if (ok.length > 0) {
        toast.success(`Added ${ok.length} ${ok.length === 1 ? "person" : "people"}`);
        const failedLines = valid.filter((l) => !ok.includes(l.key));
        setLines(failedLines.length ? failedLines : [emptyLine(valid[valid.length - 1].role)]);
        setShowProblems(false);
        await onSaved();
      }
      if (failed.length) toast.error(formatPoolFailures(failed) ?? "Some people were not added");
    } finally {
      setSaving(false);
    }
  };

  if (roles.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-primary/20 bg-slate-50/70 px-4 py-6 text-center text-sm text-muted-foreground">
        Create a role login above first. People are then added under that role.
      </p>
    );
  }

  return (
    <form className="grid gap-5" onSubmit={(e) => void onSubmit(e)} noValidate>
      <div className="flex items-start gap-3 rounded-2xl border border-primary/10 bg-linear-to-r from-primary/5 via-transparent to-cta/5 px-4 py-4">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-(--role) to-(--role-2) text-white shadow-md shadow-(--role)/25">
          <UsersRound className="size-5" />
        </span>
        <div>
          <p className="font-heading text-sm font-semibold text-primary">Add people (batch)</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Everyone in a role signs in with the role&apos;s username. Each person gets their own password, and
            that password is how the system knows who did what. Add several people, even for different roles,
            in one go.
          </p>
        </div>
      </div>

      <BatchLinesRegion lineCount={lines.length}>
        {lines.map((line, index) => {
          const problem = showProblems ? problems.get(line.key) : undefined;
          return (
            <BatchLineCard
              key={line.key}
              index={index}
              canRemove={lines.length > 1}
              onRemove={() => removeLine(line.key)}
              className={problem ? "border-rose-300 ring-rose-200/60" : undefined}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <BatchField label="Full name" htmlFor={`person-name-${line.key}`}>
                  <Input
                    id={`person-name-${line.key}`}
                    value={line.full_name}
                    onChange={(e) => patchLine(line.key, { full_name: e.target.value })}
                    placeholder="e.g. Selam Tadesse"
                    autoComplete="off"
                    className="h-11 rounded-xl"
                  />
                </BatchField>
                <BatchField label="Role">
                  <Combobox
                    value={line.role}
                    onValueChange={(v) => patchLine(line.key, { role: v })}
                    options={roles}
                    placeholder="Choose a role"
                    className="h-11"
                  />
                </BatchField>
                <BatchField label="Password" htmlFor={`person-pw-${line.key}`}>
                  <Input
                    id={`person-pw-${line.key}`}
                    type="password"
                    value={line.password}
                    onChange={(e) => patchLine(line.key, { password: e.target.value })}
                    placeholder={`At least ${MIN_PASSWORD} characters`}
                    autoComplete="new-password"
                    className="h-11 rounded-xl"
                  />
                </BatchField>
                <BatchField label="Confirm password" htmlFor={`person-pw2-${line.key}`}>
                  <Input
                    id={`person-pw2-${line.key}`}
                    type="password"
                    value={line.confirm_password}
                    onChange={(e) => patchLine(line.key, { confirm_password: e.target.value })}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="h-11 rounded-xl"
                  />
                </BatchField>
              </div>
              {problem ? <p className="text-sm font-medium text-rose-700">{problem}</p> : null}
            </BatchLineCard>
          );
        })}
      </BatchLinesRegion>
      <BatchAddLineButton onClick={addLine} label="Add another person" disabled={saving} />

      <SubmitButton
        variant="outline"
        className="h-11 w-full rounded-xl sm:w-auto"
        loading={saving}
        loadingLabel="Adding…"
      >
        <UsersRound className="size-4" />
        Add {filled || ""} {filled === 1 ? "person" : "people"}
      </SubmitButton>
    </form>
  );
}
