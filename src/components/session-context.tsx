"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { loadPageSizes } from "@/components/pagination";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { useFeedback } from "./ui-feedback";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  /** Set while an admin looks at the system through one other role. */
  viewingAs?: string;
};

type SessionApi = {
  user: SessionUser | null;
  users: SessionUser[];
  ready: boolean;
  localSignIn: boolean;
  googleConfigured: boolean;
  passwordSignIn: boolean;
  passkeySignIn: boolean;
  /** Takes over after a sign-in that the login screen did itself. */
  accept: (user: SessionUser) => void;
  switchTo: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionApi | null>(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toast } = useFeedback();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [users, setUsers] = useState<SessionUser[]>([]);
  const [ready, setReady] = useState(false);
  const [localSignIn, setLocalSignIn] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [methods, setMethods] = useState({ password: false, passkey: false });
  // router.refresh() navigates to the current URL. Calling it before the
  // login page's router.push("/") lets that refresh commit in place of the
  // move home. Refresh only after the path has actually changed.
  const refreshAfterLeave = useRef(false);

  useEffect(() => {
    let stop = false;
    fetch("/api/session")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? he.common.error);
        if (stop) return;
        setUser(data.user ?? null);
        setUsers(data.users ?? []);
        setLocalSignIn(Boolean(data.localSignIn));
        setGoogleConfigured(Boolean(data.googleConfigured));
        setMethods({ password: Boolean(data.passwordSignIn), passkey: Boolean(data.passkeySignIn) });
      })
      .catch((err: Error) => {
        if (!stop) toast(humanError(err.message), "error");
      })
      .finally(() => {
        if (!stop) setReady(true);
      });
    return () => {
      stop = true;
    };
  }, [toast]);

  // Rows per page belong to the person, so they load with each sign-in.
  const signedInId = user?.id;
  useEffect(() => {
    if (signedInId) loadPageSizes().catch(() => undefined);
  }, [signedInId]);

  // Screens stay in memory, so moving between them does not always ask the
  // server. Check on every move, and on coming back to the tab, that the person
  // is still signed in and still has the same roles.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const stop = new AbortController();
    async function check() {
      try {
        const res = await fetch("/api/session", { signal: stop.signal });
        if (!res.ok) return;
        const data = await res.json();
        if (stop.signal.aborted) return;
        if (data.user?.id !== userId) {
          setUser(null);
          setUsers([]);
          toast(he.access.sessionEnded, "error");
          return;
        }
        setUser((current) => (JSON.stringify(current) === JSON.stringify(data.user) ? current : data.user));
      } catch {
        /* offline: the scans wait on the device, so the person stays on the screen */
      }
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname, userId, toast]);

  const signOut = useCallback(async () => {
    try {
      await fetch("/api/session", { method: "DELETE" });
    } catch {
      /* cookie is cleared below either way */
    }
    setUser(null);
    setUsers([]);
  }, []);

  const accept = useCallback((next: SessionUser) => {
    setUser(next);
    refreshAfterLeave.current = true;
  }, []);

  const switchTo = useCallback(
    async (email: string) => {
      try {
        const res = await fetch("/api/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.user) {
          toast(humanError(data.error ?? he.common.error), "error");
          return false;
        }
        setUser(data.user);
        toast(`${he.access.switched} ${data.user.name}`, "success");
        refreshAfterLeave.current = true;
        return true;
      } catch (err) {
        const message = err instanceof Error ? err.message : he.common.error;
        toast(humanError(message), "error");
        return false;
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!refreshAfterLeave.current || pathname === "/login") return;
    refreshAfterLeave.current = false;
    router.refresh();
  }, [pathname, router]);

  return (
    <SessionContext.Provider
      value={{
        user,
        users,
        ready,
        localSignIn,
        googleConfigured,
        passwordSignIn: methods.password,
        passkeySignIn: methods.passkey,
        accept,
        switchTo,
        signOut,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
