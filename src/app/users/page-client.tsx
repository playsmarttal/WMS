"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LoadError } from "@/components/load-error";
import { Overlay } from "@/components/overlay";
import { useSortedPages } from "@/components/sort-table";
import { ScreenGate } from "@/components/screen-gate";
import { useSession } from "@/components/session-context";
import { Badge, Button, Field, Ltr, Page, PageHeader, TextInput } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { TelegramConnect } from "@/components/telegram-connect";
import { UserCodeBot } from "@/components/user-code-bot";
import { UserOnboarding } from "@/components/user-onboarding";
import { UserSignIn } from "@/components/user-sign-in";
import { WaitingNotice } from "@/components/waiting-notice";
import { ASSIGNABLE_ROLES, roleLabel, roleLabels } from "@/domain/access";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { useLoaded } from "@/lib/use-loaded";

const text = he.users;

type Person = {
  id: string;
  name: string;
  username: string | null;
  email: string;
  phone: string | null;
  telegram: string | null;
  active: boolean;
  roles: string[];
};

const roleNames = (roles: string[]) => roleLabels(roles).join(", ") || "—";

async function send(body: Record<string, unknown>): Promise<{ onboarding?: "sent" | "failed" }> {
  const res = await fetch("/api/mvp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? he.common.error);
  return data ?? {};
}

export default function UsersPage() {
  return (
    <ScreenGate screen="users">
      <Users />
    </ScreenGate>
  );
}

function Users() {
  const { data, error, loading, reload } = useLoaded<{ rows: Person[] }>("/api/mvp?view=users");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Person | "new" | null>(null);
  const needle = search.trim().toLowerCase();
  const rows = (data?.rows ?? [])
    .filter((row) =>
      `${row.name} ${row.email} ${row.username ?? ""} ${row.phone ?? ""} ${roleNames(row.roles)}`
        .toLowerCase()
        .includes(needle),
    )
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "he"));
  const { pageRows, pager, th } = useSortedPages(
    rows,
    {
      name: (row) => row.name,
      email: (row) => row.email,
      phone: (row) => row.phone,
      roles: (row) => roleNames(row.roles),
      status: (row) => (row.active ? he.mvp.active : he.mvp.inactive),
    },
    { resetKey: needle },
  );

  return (
    <Page>
      <PageHeader
        title={text.title}
        subtitle={text.subtitle}
        action={
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setOpen("new")}>{text.add}</Button>
            <Link href="/users/activity" className="btn btn-secondary">
              {text.activityReport}
            </Link>
          </div>
        }
      />
      {error && <LoadError message={error} onRetry={reload} />}
      {loading && !data && <WaitingNotice />}
      {data && (
        <>
          <Field label={text.search}>
            <TextInput type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
          </Field>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  {th("name", he.mvp.name)}
                  {th("email", he.mvp.email, { width: "26%" })}
                  {th("phone", he.mvp.phone)}
                  {th("roles", text.roles)}
                  {th("status", text.status)}
                  <th>{text.actions}</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6}>{text.empty}</td>
                  </tr>
                )}
                {pageRows.map((row) => (
                  <tr key={row.id}>
                    <td className="font-bold">{row.name}</td>
                    <td><Ltr>{row.email}</Ltr></td>
                    <td><Ltr>{row.phone || "—"}</Ltr></td>
                    <td>{roleNames(row.roles)}</td>
                    <td>
                      <Badge tone={row.active ? "success" : "neutral"}>
                        {row.active ? he.mvp.active : he.mvp.inactive}
                      </Badge>
                    </td>
                    <td>
                      <Button tone="secondary" aria-label={`${text.manageUser}: ${row.name}`} onClick={() => setOpen(row)}>
                        {text.manage}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pager}
          </div>
        </>
      )}
      {open && (
        <Overlay title={open === "new" ? text.add : `${text.manageUser}: ${open.name}`} onClose={() => setOpen(null)}>
          <UserForm
            person={open === "new" ? null : open}
            onDone={() => {
              setOpen(null);
              reload();
            }}
          />
        </Overlay>
      )}
    </Page>
  );
}

function UserForm({ person, onDone }: { person: Person | null; onDone: () => void }) {
  const { user } = useSession();
  const { confirm, toast } = useFeedback();
  const [values, setValues] = useState({
    name: person?.name ?? "",
    email: person?.email ?? "",
    username: person?.username ?? "",
    phone: person?.phone ?? "",
    telegram: person?.telegram ?? "",
  });
  // "ops" is the older name of "operations", so both show as one checkbox.
  const [roles, setRoles] = useState<string[]>(() => [
    ...new Set((person?.roles ?? []).map((role) => (role === "ops" ? "operations" : role))),
  ]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSelf = person?.id === user?.id;

  async function run(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setError(null);
    try {
      const { onboarding } = await send(body);
      if (onboarding === "failed") toast(he.onboarding.addedNotSent, "error");
      else toast(done, "success");
      onDone();
    } catch (cause) {
      setError(humanError(cause instanceof Error ? cause.message : he.common.error));
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (roles.length === 0) {
      setError(text.needRole);
      return;
    }
    const keepOps = person?.roles.includes("ops") && roles.includes("operations");
    void run(
      { action: "saveUser", id: person?.id, ...values, roles: keepOps ? [...roles, "ops"] : roles },
      person ? text.saved : text.added,
    );
  }

  async function toggleActive() {
    if (!person) return;
    if (person.active) {
      const ok = await confirm({
        title: text.deactivateTitle,
        body: text.deactivateBody,
        confirmLabel: text.deactivate,
        danger: true,
      });
      if (!ok) return;
    }
    await run(
      { action: "setUserActive", id: person.id, active: !person.active },
      person.active ? text.deactivated : text.activated,
    );
  }

  const input = (key: keyof typeof values, label: string, props: { type?: string; required?: boolean; dir?: "ltr" }) => (
    <Field label={label}>
      <TextInput
        {...props}
        autoComplete="off"
        value={values[key]}
        onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
      />
    </Field>
  );

  return (
    <form className="flex flex-col gap-4" onSubmit={save}>
      {error && (
        <p role="alert" className="banner banner-danger">
          {error}
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {input("name", he.mvp.name, { required: true })}
        <div>
          {input("email", he.mvp.email, { type: "email", required: true, dir: "ltr" })}
          <p className="page-sub mt-1">{text.emailHint}</p>
        </div>
        {input("username", he.mvp.username, { dir: "ltr" })}
        {input("phone", he.mvp.phone, { type: "tel", dir: "ltr" })}
        <div className="grid gap-2 sm:col-span-2">
          {input("telegram", text.telegram, { dir: "ltr" })}
          {!values.telegram && (
            <TelegramConnect userId={person?.id} onFound={(telegram) => setValues((current) => ({ ...current, telegram }))} />
          )}
        </div>
      </div>
      <fieldset>
        <legend className="text-sm font-medium">{text.roles}</legend>
        <div className="role-options">
          {ASSIGNABLE_ROLES.map((role) => (
            <label key={role}>
              <input
                type="checkbox"
                checked={roles.includes(role)}
                onChange={(event) =>
                  setRoles((current) =>
                    event.target.checked ? [...current, role] : current.filter((item) => item !== role),
                  )
                }
              />
              {roleLabel(role)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? text.saving : person ? text.save : text.add}
        </Button>
        {person && (
          <>
            <Link href={`/users/activity?user=${person.id}`} className="btn btn-secondary">
              {text.activityOf}
            </Link>
            {!isSelf && (
              <Button tone={person.active ? "danger" : "secondary"} disabled={busy} onClick={() => void toggleActive()}>
                {person.active ? text.deactivate : text.activate}
              </Button>
            )}
          </>
        )}
      </div>
      {isSelf && <p className="page-sub">{text.self}</p>}
      {person?.active && <UserOnboarding userId={person.id} />}
      {person?.active && <UserCodeBot userId={person.id} />}
      {person && <UserSignIn userId={person.id} active={person.active} isSelf={isSelf} />}
    </form>
  );
}
