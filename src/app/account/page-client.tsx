"use client";

import {
  startRegistration,
  WebAuthnError,
  type PublicKeyCredentialCreationOptionsJSON,
} from "@simplewebauthn/browser";
import { useState, type FormEvent } from "react";
import { LoadError } from "@/components/load-error";
import { savePageSizes, usePageSizes } from "@/components/pagination";
import { PasswordInput } from "@/components/password-input";
import { useSession } from "@/components/session-context";
import { FormError } from "@/components/sign-in-frame";
import { Banner, Button, Card, Field, Ltr, Page, PageHeader, Select, TextInput } from "@/components/ui";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import type { PageSizes } from "@/lib/page-sizes";
import { PAGE_SIZES } from "@/lib/pagination";
import { NAV_ITEMS } from "@/lib/nav";
import { messageOf, sendJson } from "@/lib/send-json";
import { useLoaded } from "@/lib/use-loaded";

const text = he.account;
const SCREEN_NAMES: Record<string, string> = {
  ...Object.fromEntries(NAV_ITEMS.map((item) => [item.href, item.label])),
  "/users/activity": he.activity.title,
};

type Device = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
type AccountState = {
  methods: { password: boolean; passkey: boolean };
  passwordSince: string | null;
  devices: Device[];
};

const dayOf = (value: string) =>
  new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short" }).format(new Date(value));

export default function AccountPage() {
  const { data, error, loading, reload } = useLoaded<AccountState>("/api/account");
  return (
    <Page className="max-w-3xl">
      <PageHeader title={text.title} subtitle={text.subtitle} />
      {error && <LoadError message={error} onRetry={reload} />}
      {loading && !data && <WaitingNotice />}
      <TableSizes />
      <h2 className="text-xl font-bold">{text.signInTitle}</h2>
      <p className="page-sub">{text.signInSubtitle}</p>
      {data && !data.methods.password && !data.methods.passkey && <Banner tone="info">{text.allOff}</Banner>}
      {data?.methods.password && <Password since={data.passwordSince} onDone={reload} />}
      {data?.methods.passkey && <Devices devices={data.devices} onDone={reload} />}
    </Page>
  );
}

/** Rows per page: a default, and the screens where the person chose another number. */
function TableSizes() {
  const { toast } = useFeedback();
  const sizes = usePageSizes();
  const screens = Object.entries(sizes.pageRows);

  async function save(next: PageSizes) {
    try {
      await savePageSizes(next);
      toast(text.tablesSaved, "success");
    } catch (cause) {
      toast(messageOf(cause), "error");
    }
  }

  const select = (label: string, value: number, onChoose: (size: number) => void) => (
    <Field label={label}>
      <Select value={value} onChange={(event) => onChoose(Number(event.target.value))}>
        {PAGE_SIZES.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </Select>
    </Field>
  );

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-lg font-bold">{text.tablesTitle}</h2>
        <p className="page-sub">{text.tablesHint}</p>
      </div>
      <div className="max-w-xs">
        {select(text.tablesDefault, sizes.rowsPerPage, (rowsPerPage) => void save({ ...sizes, rowsPerPage }))}
      </div>
      {screens.length > 0 && (
        <>
          <h3 className="font-bold">{text.tablesOwn}</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {screens.map(([path, size]) => (
              <div key={path}>
                {select(SCREEN_NAMES[path] ?? path, size, (chosen) =>
                  void save({ ...sizes, pageRows: { ...sizes.pageRows, [path]: chosen } }),
                )}
              </div>
            ))}
          </div>
          <Button tone="secondary" onClick={() => void save({ ...sizes, pageRows: {} })}>
            {text.tablesReset}
          </Button>
        </>
      )}
    </Card>
  );
}

function Password({ since, onDone }: { since: string | null; onDone: () => void }) {
  const { user } = useSession();
  const { toast } = useFeedback();
  const empty = { current: "", next: "", again: "" };
  const [values, setValues] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof empty) => (event: { target: { value: string } }) =>
    setValues((old) => ({ ...old, [key]: event.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (values.next !== values.again) return setError(he.login.mismatch);
    setBusy(true);
    setError(null);
    try {
      await sendJson("/api/account/password", { current: values.current || undefined, next: values.next });
      setValues(empty);
      toast(text.changed, "success");
      onDone();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form className="flex max-w-md flex-col gap-4" onSubmit={(event) => void submit(event)}>
        <div>
          <h2 className="text-lg font-bold">{text.passwordTitle}</h2>
          <p className="page-sub">
            {since ? <>{text.passwordSet}<Ltr>{dayOf(since)}</Ltr></> : text.passwordNone}
          </p>
        </div>
        <FormError message={error} />
        {/* Lets a password manager save the new password under the right name. */}
        <input type="text" name="username" autoComplete="username" value={user?.email ?? ""} readOnly hidden />
        {since && (
          <PasswordInput
            label={text.current}
            required
            autoComplete="current-password"
            value={values.current}
            onChange={set("current")}
          />
        )}
        <PasswordInput
          label={he.login.newPassword}
          hint={he.login.passwordHint}
          required
          autoComplete="new-password"
          value={values.next}
          onChange={set("next")}
        />
        <PasswordInput
          label={he.login.repeatPassword}
          required
          autoComplete="new-password"
          value={values.again}
          onChange={set("again")}
        />
        <Button type="submit" className="self-start" disabled={busy}>{since ? text.change : text.create}</Button>
      </form>
    </Card>
  );
}

function Devices({ devices, onDone }: { devices: Device[]; onDone: () => void }) {
  const { confirm, toast } = useFeedback();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!window.PublicKeyCredential) throw new Error(he.login.passkeyUnsupported);
      const optionsJSON = await sendJson<PublicKeyCredentialCreationOptionsJSON>("/api/account/passkeys/options");
      const response = await startRegistration({ optionsJSON }).catch((cause: unknown) => {
        const known =
          cause instanceof WebAuthnError && cause.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED";
        throw new Error(known ? text.alreadyAdded : text.addFailed);
      });
      await sendJson("/api/account/passkeys", { response, name });
      setName("");
      toast(text.added, "success");
      onDone();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function remove(device: Device) {
    const ok = await confirm({
      title: text.removeTitle,
      body: text.removeBody,
      confirmLabel: text.remove,
      danger: true,
    });
    if (!ok) return;
    try {
      await sendJson("/api/account/passkeys", { id: device.id }, "DELETE");
      toast(text.removed, "success");
      onDone();
    } catch (cause) {
      setError(messageOf(cause));
    }
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-bold">{text.devicesTitle}</h2>
        <p className="page-sub">{text.devicesHint}</p>
      </div>
      <FormError message={error} />
      {devices.length === 0 ? (
        <p>{text.devicesNone}</p>
      ) : (
        <ul className="insight-list">
          {devices.map((device) => (
            <li key={device.id} className="device-row">
              <div>
                <div className="font-bold">{device.name}</div>
                <p className="page-sub">
                  {device.lastUsedAt ? <>{text.lastUsed}<Ltr>{dayOf(device.lastUsedAt)}</Ltr></> : text.neverUsed}
                </p>
              </div>
              <Button tone="danger" aria-label={`${text.remove}: ${device.name}`} onClick={() => void remove(device)}>
                {text.remove}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form className="flex max-w-md flex-col gap-3" onSubmit={(event) => void add(event)}>
        <Field label={text.deviceName}>
          <TextInput
            required
            maxLength={60}
            placeholder={text.deviceNameHint}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Button type="submit" icon="fingerprint" className="self-start" disabled={busy}>
          {busy ? text.adding : text.addDevice}
        </Button>
      </form>
    </Card>
  );
}
