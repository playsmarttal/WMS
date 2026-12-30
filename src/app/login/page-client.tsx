"use client";

import { startAuthentication, type PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons";
import { PasswordInput } from "@/components/password-input";
import { useSession, type SessionUser } from "@/components/session-context";
import { FormError, SignInFrame } from "@/components/sign-in-frame";
import { Button, Field, TextInput } from "@/components/ui";
import { he } from "@/i18n/he";
import { messageOf, sendJson } from "@/lib/send-json";

const text = he.login;

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}

function Login() {
  const [forgot, setForgot] = useState(false);
  // Kept here so the name typed for signing in is also there for a new password.
  const [login, setLogin] = useState("");
  if (forgot) return <Forgot login={login} onLogin={setLogin} onBack={() => setForgot(false)} />;
  return <SignIn login={login} onLogin={setLogin} onForgot={() => setForgot(true)} />;
}

function SignIn({
  login,
  onLogin,
  onForgot,
}: {
  login: string;
  onLogin: (value: string) => void;
  onForgot: () => void;
}) {
  const router = useRouter();
  const denied = useSearchParams().get("signin") === "denied";
  const { ready, googleConfigured, passwordSignIn, passkeySignIn, localSignIn, accept } = useSession();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function enter(user: SessionUser) {
    // The page can stay in memory after leaving it, so the password must not.
    setPassword("");
    accept(user);
    router.push("/");
  }

  async function run(work: () => Promise<{ user: SessionUser } | null>) {
    setBusy(true);
    setError(null);
    try {
      const done = await work();
      if (done) enter(done.user);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(() => sendJson("/api/auth/password", { login, password }));
  }

  function withPasskey() {
    void run(async () => {
      if (!window.PublicKeyCredential) throw new Error(text.passkeyUnsupported);
      const optionsJSON = await sendJson<PublicKeyCredentialRequestOptionsJSON>("/api/auth/passkey/options");
      const response = await startAuthentication({ optionsJSON }).catch(() => {
        // Closing the dialog and having no saved device look the same to the page.
        throw new Error(text.passkeyFailed);
      });
      return sendJson("/api/auth/passkey", { response });
    });
  }

  return (
    <SignInFrame title={text.title}>
      <FormError message={error ?? (denied ? text.googleDenied : null)} />
      {passwordSignIn && (
        <form className="flex flex-col gap-4" onSubmit={submit}>
          <Field label={text.login}>
            <TextInput
              dir="ltr"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={login}
              onChange={(event) => onLogin(event.target.value)}
            />
          </Field>
          <PasswordInput
            label={text.password}
            required
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button type="button" className="signin-link" onClick={onForgot}>
            {text.forgot}
          </button>
          <Button type="submit" disabled={busy}>
            {busy ? text.submitting : text.submit}
          </Button>
        </form>
      )}
      {passwordSignIn && <div className="signin-or"><span>{text.or}</span></div>}
      <div className="flex flex-col gap-3">
        <a className="btn signin-method" href="/api/auth/google">
          <Image src="/google-g.svg" alt="" width={20} height={20} unoptimized />
          {text.google}
        </a>
        {passkeySignIn && (
          <button type="button" className="btn signin-method" disabled={busy} onClick={withPasskey}>
            <Icon name="fingerprint" size={22} />
            {text.passkey}
          </button>
        )}
      </div>
      {ready && !googleConfigured && !localSignIn && <p>{text.googleMissing}</p>}
      {!passwordSignIn && ready && <p className="page-sub">{text.googleHint}</p>}
      {localSignIn && <LocalSignIn />}
      <p className="page-sub">{text.help}</p>
    </SignInFrame>
  );
}

function Forgot({
  login,
  onLogin,
  onBack,
}: {
  login: string;
  onLogin: (value: string) => void;
  onBack: () => void;
}) {
  const [state, setState] = useState<"form" | "busy" | "sent">("form");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setState("busy");
    setError(null);
    try {
      await sendJson("/api/auth/password/forgot", { login });
      setState("sent");
    } catch (cause) {
      setError(messageOf(cause));
      setState("form");
    }
  }

  return (
    <SignInFrame title={text.forgotTitle}>
      <FormError message={error} />
      {state === "sent" ? (
        <p role="status" className="banner banner-info">{text.forgotSent}</p>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
          <p>{text.forgotBody}</p>
          <Field label={text.login}>
            <TextInput
              dir="ltr"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={login}
              onChange={(event) => onLogin(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={state === "busy"}>{text.forgotSend}</Button>
        </form>
      )}
      <Button tone="secondary" onClick={onBack}>{text.back}</Button>
    </SignInFrame>
  );
}

/** Development and tests only. The server refuses it on a hosted site. */
function LocalSignIn() {
  const router = useRouter();
  const { switchTo } = useSession();
  const [email, setEmail] = useState("tal@playsmart.local");
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    try {
      if (await switchTo(email)) router.push("/");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-4">
      <Field label={text.localEmail}>
        <TextInput dir="ltr" value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Button tone="secondary" disabled={busy} onClick={() => void signIn()}>{text.localSubmit}</Button>
    </div>
  );
}
