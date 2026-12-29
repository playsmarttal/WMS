"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useSession } from "@/components/session-context";
import { Button, Card, Field, Page, PageHeader, TextInput } from "@/components/ui";
import { he } from "@/i18n/he";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const denied = searchParams.get("signin") === "denied";
  const { switchTo, localSignIn, googleConfigured, ready } = useSession();
  const [email, setEmail] = useState("tal@playsmart.local");
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    try {
      const ok = await switchTo(email);
      if (ok) router.push("/");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page className="max-w-xl">
      <PageHeader title={he.login.title} subtitle={he.login.googleHint} />
      <Card className="flex flex-col gap-4">
        <a className="btn btn-primary w-full" href="/api/auth/google">
          {he.login.google}
        </a>
        {denied && <p>{he.login.googleDenied}</p>}
        {ready && !googleConfigured && !localSignIn && <p>{he.login.googleMissing}</p>}
        {localSignIn && (
          <>
            <Field label={he.login.localEmail}>
              <TextInput
                dir="ltr"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            <Button disabled={busy} onClick={() => void signIn()}>
              {he.login.localSubmit}
            </Button>
          </>
        )}
      </Card>
    </Page>
  );
}
