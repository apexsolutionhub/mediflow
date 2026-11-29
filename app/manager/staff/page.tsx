"use client";

import { usePageRefresh } from "@/lib/page-refresh";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import {
  CheckCircle2,
  FlaskConical,
  HeartPulse,
  KeyRound,
  Pencil,
  Pill,
  ScanLine,
  Shield,
  Stethoscope,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";

import { ClinicShell } from "@/components/clinic-shell";
import CustomFormField, { formFieldTypes } from "@/components/customFormField";
import { PersonBatchForm } from "@/components/manager/PersonBatchForm";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ctaButtonClass,
  EmptyState,
  QueueItem,
  ScrollableCatalog,
  SectionCard,
  StatTile,
  StatusPill,
} from "@/components/ui-chrome";
import { cn } from "@/lib/utils";
import { api, results } from "@/lib/api";
import { apiErrorDetail } from "@/lib/parallelBatch";

type StaffRow = { id: number; username: string; role: string; is_active?: boolean };

type PersonRow = {
  id: number;
  full_name: string;
  role: string;
  username: string;
  is_default: boolean;
};

type StaffFormValues = {
  username: string;
  person_name: string;
  role: string;
  password: string;
  confirm_password: string;
};

const ALL_STAFF_ROLES = [
  { label: "Reception", value: "reception", icon: UserRound, tone: "navy" as const },
  { label: "Doctor", value: "doctor", icon: Stethoscope, tone: "orange" as const },
  { label: "Nurse", value: "nurse", icon: HeartPulse, tone: "green" as const },
  { label: "Lab", value: "lab", icon: FlaskConical, tone: "navy" as const },
  { label: "Radiology", value: "radiology", icon: ScanLine, tone: "navy" as const },
  { label: "Pharmacist", value: "pharmacist", icon: Pill, tone: "orange" as const },
] as const;

function initials(name: string) {
  return (
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

function roleMeta(role: string) {
  const key = role.toLowerCase();
  return (
    ALL_STAFF_ROLES.find((r) => r.value === key) ?? {
      label: role,
      value: key,
      icon: Shield,
      tone: "muted" as const,
    }
  );
}

function roleTone(role: string): "navy" | "orange" | "green" | "muted" {
  const key = role.toLowerCase();
  if (key === "manager") return "navy";
  if (key === "doctor" || key === "pharmacist") return "orange";
  if (key === "nurse") return "green";
  return "navy";
}

export default function ManagerStaffPage() {
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StaffRow | null>(null);
  const [pendingPersonDelete, setPendingPersonDelete] = useState<PersonRow | null>(null);
  const [promoteTo, setPromoteTo] = useState("");
  const [deletingPerson, setDeletingPerson] = useState(false);
  const [editing, setEditing] = useState<PersonRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editConfirm, setEditConfirm] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const staffForm = useForm<StaffFormValues>({
    defaultValues: {
      username: "",
      person_name: "",
      role: "reception",
      password: "",
      confirm_password: "",
    },
  });

  const load = useCallback(async () => {
    const [users, persons] = await Promise.all([
      api.get("/user/", { params: { page_size: 100 } }),
      api.get("/user/persons/"),
    ]);
    setStaff(results<StaffRow>(users.data));
    setPeople(results<PersonRow>(persons.data));
  }, []);
  usePageRefresh(() => load());

  useEffect(() => {
    load().catch(() => toast.error("Could not load staff", { id: "staff-load" }));
  }, [load]);

  const staffByRole = useMemo(() => {
    const map = new Map<string, StaffRow>();
    for (const person of staff) {
      const role = (person.role || "").toLowerCase();
      if (role && person.is_active !== false) map.set(role, person);
    }
    return map;
  }, [staff]);

  const peopleByRole = useMemo(() => {
    const map = new Map<string, PersonRow[]>();
    for (const person of people) {
      const key = person.role.toLowerCase();
      map.set(key, [...(map.get(key) ?? []), person]);
    }
    return map;
  }, [people]);

  const clinicalLogins = useMemo(
    () =>
      staff.filter(
        (p) => (p.role || "").toLowerCase() !== "manager" && p.is_active !== false,
      ),
    [staff],
  );

  const managers = useMemo(
    () => staff.filter((p) => (p.role || "").toLowerCase() === "manager"),
    [staff],
  );

  const takenRoles = useMemo(() => new Set(staffByRole.keys()), [staffByRole]);

  const availableRoles = useMemo(
    () => ALL_STAFF_ROLES.filter((role) => !takenRoles.has(role.value)),
    [takenRoles],
  );

  const roleOptionsWithLogin = useMemo(
    () =>
      ALL_STAFF_ROLES.filter((role) => takenRoles.has(role.value)).map((role) => ({
        label: role.label,
        value: role.value,
      })),
    [takenRoles],
  );

  const openSlots = availableRoles.length;

  useEffect(() => {
    const current = staffForm.getValues("role");
    if (availableRoles.length === 0) return;
    if (!availableRoles.some((role) => role.value === current)) {
      staffForm.setValue("role", availableRoles[0].value);
    }
  }, [availableRoles, staffForm]);

  const createStaff = async (values: StaffFormValues) => {
    if (values.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (values.password !== values.confirm_password) {
      toast.error("Password and confirmation do not match");
      return;
    }
    try {
      setCreating(true);
      await api.post("/user/", {
        username: values.username,
        password: values.password,
        role: values.role,
        person_name: values.person_name,
      });
      toast.success("Role login created");
      staffForm.reset({
        username: "",
        person_name: "",
        password: "",
        confirm_password: "",
        role:
          availableRoles.find((r) => r.value !== values.role)?.value ||
          availableRoles[0]?.value ||
          "",
      });
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not create the role login"));
    } finally {
      setCreating(false);
    }
  };

  const confirmDelete = async () => {
    const login = pendingDelete;
    if (!login) return;
    if ((login.role || "").toLowerCase() === "manager") {
      toast.error("Manager accounts cannot be deleted here");
      setPendingDelete(null);
      return;
    }
    setDeletingId(login.id);
    try {
      await api.delete(`/user/${login.id}/`);
      toast.success("Role login removed");
      setPendingDelete(null);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not remove the role login"));
    } finally {
      setDeletingId(null);
    }
  };

  const openEdit = (person: PersonRow) => {
    setEditing(person);
    setEditName(person.full_name);
    setEditPassword("");
    setEditConfirm("");
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    if (!editName.trim()) {
      toast.error("Enter the person's full name");
      return;
    }
    if (editPassword && editPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (editPassword && editPassword !== editConfirm) {
      toast.error("Password and confirmation do not match");
      return;
    }
    setSavingEdit(true);
    try {
      await api.patch(`/user/persons/${editing.id}/`, {
        full_name: editName,
        ...(editPassword ? { password: editPassword, confirm_password: editConfirm } : {}),
      });
      toast.success("Person updated");
      setEditing(null);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not update this person"));
    } finally {
      setSavingEdit(false);
    }
  };

  const othersInRole = (person: PersonRow | null) =>
    person ? (peopleByRole.get(person.role.toLowerCase()) ?? []).filter((p) => p.id !== person.id) : [];

  const askDeletePerson = (person: PersonRow) => {
    const others = othersInRole(person);
    setPromoteTo(person.is_default && others.length ? String(others[0].id) : "");
    setPendingPersonDelete(person);
  };

  const confirmDeletePerson = async () => {
    const person = pendingPersonDelete;
    if (!person) return;
    setDeletingPerson(true);
    try {
      await api.delete(`/user/persons/${person.id}/`, {
        params: person.is_default && promoteTo ? { promote_to: promoteTo } : undefined,
      });
      toast.success(`${person.full_name} removed`);
      setPendingPersonDelete(null);
      await load();
    } catch (error: unknown) {
      toast.error(apiErrorDetail(error, "Could not remove this person"));
    } finally {
      setDeletingPerson(false);
    }
  };

  const focusRole = (roleValue: string) => {
    if (!availableRoles.some((r) => r.value === roleValue)) return;
    staffForm.setValue("role", roleValue);
    document.getElementById("staff-create-form")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const deleteOthers = othersInRole(pendingPersonDelete);

  return (
    <ClinicShell
      title="Staff & credentials"
      subtitle="One login per role, shared by everyone in it. Each person signs in with their own password."
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 [&>:last-child:nth-child(odd)]:col-span-2 sm:[&>:last-child:nth-child(odd)]:col-span-1">
        <StatTile label="Role logins" value={`${ALL_STAFF_ROLES.length - openSlots}/${ALL_STAFF_ROLES.length}`} tone="green" />
        <StatTile label="People" value={people.length} tone="navy" />
        <StatTile label="Open roles" value={openSlots} tone={openSlots ? "orange" : "green"} />
      </div>

      <SectionCard
        kicker="Coverage"
        title="Role roster"
        description="Each clinical desk has one login. Open roles can be created from the form below."
        action={
          openSlots > 0 ? (
            <StatusPill tone="orange">{openSlots} open</StatusPill>
          ) : (
            <StatusPill tone="green">All roles have a login</StatusPill>
          )
        }
        className="mb-6"
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {ALL_STAFF_ROLES.map((role) => {
            const login = staffByRole.get(role.value);
            const count = peopleByRole.get(role.value)?.length ?? 0;
            const Icon = role.icon;
            const filled = Boolean(login);
            return (
              <button
                key={role.value}
                type="button"
                disabled={filled}
                onClick={() => focusRole(role.value)}
                className={cn(
                  "group relative overflow-hidden rounded-3xl border px-4 py-4 text-left transition-all duration-200",
                  filled
                    ? "cursor-default border-primary/10 bg-linear-to-br from-white to-primary/4 shadow-sm"
                    : "cursor-pointer border-dashed border-cta/35 bg-linear-to-br from-amber-50/80 to-white hover:-translate-y-0.5 hover:border-cta/60 hover:shadow-lg hover:shadow-amber-100/60",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex size-10 items-center justify-center rounded-2xl ring-1",
                      filled
                        ? "bg-primary/10 text-primary ring-primary/15"
                        : "bg-cta/12 text-amber-800 ring-cta/25",
                    )}
                  >
                    <Icon className="size-4.5" />
                  </span>
                  {filled ? (
                    <CheckCircle2 className="size-4 text-emerald-600" />
                  ) : (
                    <UserPlus className="size-4 text-cta/80 opacity-0 transition group-hover:opacity-100" />
                  )}
                </div>
                <p className="mt-3 font-heading text-sm font-semibold text-primary">{role.label}</p>
                {filled ? (
                  <>
                    <p className="mt-1 truncate text-xs font-medium text-muted-foreground" title={login?.username}>
                      {login?.username}
                    </p>
                    <p className="mt-1.5 inline-flex rounded-full bg-primary/8 px-2 py-0.5 text-[11px] font-semibold text-primary">
                      {count} {count === 1 ? "person" : "people"}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-xs font-medium text-amber-800/80">No login yet</p>
                )}
              </button>
            );
          })}
        </div>
      </SectionCard>

      <div className="flex w-full flex-col gap-6">
        <SectionCard
          kicker="Role login"
          title="Create a role login"
          description="The username every person in this role signs in with. The password set here belongs to the role's first person."
        >
          <div id="staff-create-form">
            {availableRoles.length === 0 ? (
              <EmptyState
                title="Every role has a login"
                hint="Add people to a role in the next section. Each gets their own password."
              />
            ) : (
              <form className="grid gap-5" onSubmit={staffForm.handleSubmit(createStaff)}>
                <div className="flex items-start gap-3 rounded-2xl border border-primary/10 bg-linear-to-r from-primary/5 via-transparent to-cta/5 px-4 py-4">
                  <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-linear-to-br from-(--role) to-(--role-2) text-white shadow-md shadow-(--role)/25">
                    <KeyRound className="size-5" />
                  </span>
                  <div>
                    <p className="font-heading text-sm font-semibold text-primary">New role login</p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Staff sign in at the clinic login page and can change their own password under
                      Account.
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <CustomFormField
                    control={staffForm.control}
                    name="username"
                    fieldType={formFieldTypes.INPUT}
                    label="Username"
                    placeholder="e.g. frontdesk"
                    description="Shared by everyone in this role."
                  />

                  <CustomFormField
                    control={staffForm.control}
                    name="role"
                    fieldType={formFieldTypes.SELECT}
                    label="Role"
                    description="One login per role."
                    options={availableRoles.map((role) => ({
                      label: role.label,
                      value: role.value,
                    }))}
                  />

                  <CustomFormField
                    control={staffForm.control}
                    name="person_name"
                    fieldType={formFieldTypes.INPUT}
                    label="First person's name (optional)"
                    placeholder="e.g. Selam Tadesse"
                    description="Shown on their work. Leave empty to name them later."
                  />
                </div>

                <div className="rounded-2xl border border-primary/10 bg-slate-50/60 p-4">
                  <p className="mb-4 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Default password
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <CustomFormField
                      control={staffForm.control}
                      name="password"
                      fieldType={formFieldTypes.INPUT}
                      type="password"
                      label="Password"
                      placeholder="At least 6 characters"
                    />
                    <CustomFormField
                      control={staffForm.control}
                      name="confirm_password"
                      fieldType={formFieldTypes.INPUT}
                      type="password"
                      label="Confirm password"
                      placeholder="Re-enter password"
                    />
                  </div>
                </div>

                <SubmitButton
                  size="lg"
                  className={cn("w-full sm:w-auto", ctaButtonClass)}
                  loading={creating}
                  loadingLabel="Creating…"
                >
                  <KeyRound className="size-4" />
                  Create role login
                </SubmitButton>
              </form>
            )}
          </div>
        </SectionCard>

        <SectionCard
          kicker="People"
          title="Add people to a role"
          description="Several people can work under one role. Same username, different passwords."
        >
          <PersonBatchForm roles={roleOptionsWithLogin} onSaved={load} />
        </SectionCard>

        <SectionCard
          kicker="Directory"
          title="Role logins and people"
          description="Edit a person's name or password, or remove them. Their past work stays under their name."
          action={<StatusPill tone="navy">{people.length} people</StatusPill>}
        >
          {staff.length === 0 ? (
            <EmptyState
              title="No logins yet"
              hint="Create the first role login above to open a clinical portal."
            />
          ) : (
            <ScrollableCatalog itemCount={staff.length + people.length}>
              <div className="space-y-3 pr-1">
                {managers.map((login) => {
                  const role = (login.role || "").toLowerCase();
                  const meta = roleMeta(role);
                  const Icon = meta.icon;
                  return (
                    <QueueItem
                      key={login.id}
                      className="border-primary/15 bg-linear-to-r from-primary/3 to-white"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <Avatar size="lg" className="ring-2 ring-primary/10">
                            <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">
                              {initials(login.username)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate font-heading text-base font-semibold text-primary">
                                {login.username}
                              </p>
                              <StatusPill tone="navy">Protected</StatusPill>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Icon className="size-3.5 shrink-0" />
                              <span className="capitalize">{role}</span>
                              <span aria-hidden>·</span>
                              <span>Cannot be removed here</span>
                            </div>
                          </div>
                        </div>
                        <StatusPill tone={roleTone(role)}>{login.role}</StatusPill>
                      </div>
                    </QueueItem>
                  );
                })}

                {clinicalLogins.map((login) => {
                  const role = (login.role || "").toLowerCase();
                  const meta = roleMeta(role);
                  const Icon = meta.icon;
                  const members = peopleByRole.get(role) ?? [];
                  return (
                    <QueueItem key={login.id}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
                            <Icon className="size-4.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-heading text-base font-semibold text-primary">
                              {meta.label}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              Username <span className="font-medium text-foreground">{login.username}</span>
                              <span aria-hidden> · </span>
                              {members.length} {members.length === 1 ? "person" : "people"}
                            </p>
                          </div>
                        </div>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="outline"
                              className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                              onClick={() => setPendingDelete(login)}
                            >
                              <Trash2 className="size-4" />
                              <span className="sr-only">Remove the {meta.label} login</span>
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Remove the whole role login</TooltipContent>
                        </Tooltip>
                      </div>

                      {members.length > 0 ? (
                        <ul className="mt-3 grid gap-2 border-t border-primary/10 pt-3">
                          {members.map((person) => (
                            <li
                              key={person.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50/70 px-3 py-2"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <Avatar className="ring-1 ring-primary/10">
                                  <AvatarFallback className="bg-linear-to-br from-primary/15 to-cta/10 text-xs font-semibold text-primary">
                                    {initials(person.full_name)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-semibold text-foreground">
                                    {person.full_name}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {person.is_default ? "Uses the role's default password" : "Own password"}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                {person.is_default ? <StatusPill tone="green">Default</StatusPill> : null}
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="outline"
                                  className="rounded-xl"
                                  onClick={() => openEdit(person)}
                                >
                                  <Pencil className="size-4" />
                                  <span className="sr-only">Edit {person.full_name}</span>
                                </Button>
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="outline"
                                  className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                                  onClick={() => askDeletePerson(person)}
                                >
                                  <Trash2 className="size-4" />
                                  <span className="sr-only">Remove {person.full_name}</span>
                                </Button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 flex items-center gap-2 rounded-2xl bg-amber-50/80 px-3 py-2 text-xs text-amber-900">
                          <UsersRound className="size-4 shrink-0" />
                          Nobody can sign in here yet. Add a person above and they become the default.
                        </p>
                      )}
                    </QueueItem>
                  );
                })}
              </div>
            </ScrollableCatalog>
          )}

          {staff.length > 0 ? (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-primary/10 bg-slate-50/80 px-4 py-3 text-xs text-muted-foreground">
              <Users className="size-4 shrink-0 text-primary/70" />
              Staff sign in with the role username and their own password, and land in their role portal only.
            </div>
          ) : null}
        </SectionCard>
      </div>

      <Dialog open={editing != null} onOpenChange={(open) => (!open && !savingEdit ? setEditing(null) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={(e) => void saveEdit(e)} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Edit {editing?.full_name}</DialogTitle>
              <DialogDescription>
                Change the name, or set a new password. Leave the password empty to keep the current one.
                {editing?.is_default ? " This also changes the role's default password." : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <label htmlFor="edit-person-name" className="text-sm font-medium">
                Full name
              </label>
              <Input
                id="edit-person-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-11 rounded-xl"
                autoComplete="off"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="edit-person-pw" className="text-sm font-medium">
                  New password
                </label>
                <Input
                  id="edit-person-pw"
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  autoComplete="new-password"
                  className="h-11 rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="edit-person-pw2" className="text-sm font-medium">
                  Confirm password
                </label>
                <Input
                  id="edit-person-pw2"
                  type="password"
                  value={editConfirm}
                  onChange={(e) => setEditConfirm(e.target.value)}
                  autoComplete="new-password"
                  className="h-11 rounded-xl"
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={savingEdit} onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <SubmitButton loading={savingEdit} loadingLabel="Saving…" className={ctaButtonClass}>
                Save changes
              </SubmitButton>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={pendingPersonDelete != null}
        onOpenChange={(open) => {
          if (!open && !deletingPerson) setPendingPersonDelete(null);
        }}
      >
        <AlertDialogContent size="default" className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-rose-50 text-rose-700">
              <Trash2 />
            </AlertDialogMedia>
            <AlertDialogTitle>Remove {pendingPersonDelete?.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They can no longer sign in. Their past work stays under their name, and the{" "}
              <span className="capitalize">{pendingPersonDelete?.role}</span> username stays.
              {pendingPersonDelete?.is_default
                ? deleteOthers.length
                  ? " They hold the role's default password, so choose who takes it over. That person's own password becomes the role's default."
                  : " They are the only person in this role, so the role login will be locked until you add someone."
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {pendingPersonDelete?.is_default && deleteOthers.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Takes over as default</p>
              <Combobox
                value={promoteTo}
                onValueChange={setPromoteTo}
                options={deleteOthers.map((p) => ({ value: String(p.id), label: p.full_name }))}
                className="h-11"
              />
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingPerson}>Keep person</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletingPerson}
              onClick={(event) => {
                event.preventDefault();
                void confirmDeletePerson();
              }}
            >
              {deletingPerson ? "Removing…" : "Remove person"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={pendingDelete != null}
        onOpenChange={(open) => {
          if (!open && deletingId == null) setPendingDelete(null);
        }}
      >
        <AlertDialogContent size="default" className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-rose-50 text-rose-700">
              <Trash2 />
            </AlertDialogMedia>
            <AlertDialogTitle>Remove this role login?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the{" "}
              <span className="font-medium text-foreground">{pendingDelete?.username}</span> login and
              every person under the <span className="capitalize">{pendingDelete?.role}</span> role. The
              role opens for a new login immediately. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingId != null}>Keep login</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletingId != null}
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
            >
              {deletingId != null ? "Removing…" : "Remove login"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ClinicShell>
  );
}
