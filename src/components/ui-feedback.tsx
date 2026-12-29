"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { FloorButton } from "@/components/floor-button";
import { Icon } from "@/components/icons";
import { he } from "@/i18n/he";
import { useScrollLock } from "@/lib/scroll-lock";
import {
  freshToastClock,
  pauseToastClock,
  toastWait,
} from "@/lib/toast-clock";

type ToastTone = "info" | "success" | "error";

type Toast = {
  id: string;
  message: string;
  tone: ToastTone;
};

type ConfirmOptions = {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

type PromptOptions = {
  title: string;
  body?: string;
  label?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
};

type FeedbackApi = {
  toast: (message: string, tone?: ToastTone) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  prompt: (options: PromptOptions) => Promise<string | null>;
};

const FeedbackContext = createContext<FeedbackApi | null>(null);

const PEEK_PX = 14;

const toastPileCss = `
.toast-pile { padding-top: var(--toast-pad); }
.toast-peek {
  transform: translateY(calc(var(--toast-peek) * -1)) scale(var(--toast-scale));
  transform-origin: top center;
}
@media (min-width: 640px) {
  .toast-pile { padding-top: 0; padding-bottom: var(--toast-pad); }
  .toast-peek {
    transform: translateY(var(--toast-peek)) scale(var(--toast-scale));
    transform-origin: bottom center;
  }
}
`;

function toneClass(tone: ToastTone): string {
  if (tone === "error") return "bg-[var(--danger)] text-white";
  if (tone === "success") return "bg-[var(--success)] text-white";
  return "bg-[var(--nav-bg)] text-white";
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      className={`flex w-full items-center gap-3 rounded-2xl px-4 py-4 text-right text-lg font-bold shadow-lg ${toneClass(toast.tone)}`}
    >
      <Icon
        name={toast.tone === "error" ? "alert" : toast.tone === "success" ? "check" : "info"}
        size={28}
      />
      <span className="min-w-0 flex-1">{toast.message}</span>
      <button
        type="button"
        className="rounded-lg px-2 text-2xl leading-none"
        aria-label={he.feedback.close}
        onClick={(event) => {
          event.stopPropagation();
          onDismiss();
        }}
      >
        ×
      </button>
    </div>
  );
}

function ToastStack({
  toasts,
  expanded,
  onToggle,
  onCollapse,
  onDismiss,
}: {
  toasts: Toast[];
  expanded: boolean;
  onToggle: () => void;
  onCollapse: () => void;
  onDismiss: (id: string) => void;
}) {
  const count = toasts.length;
  if (count === 0) return null;

  const piled = !expanded && count > 1;
  const front = toasts[count - 1];
  const behind = toasts.slice(0, -1).slice(-2);

  function onStackClick(event: MouseEvent<HTMLDivElement>) {
    if (count < 2) return;
    if ((event.target as HTMLElement).closest("button")) return;
    onToggle();
  }

  function onStackKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (count < 2) return;
    if (event.target !== event.currentTarget) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onToggle();
  }

  return (
    <div
      className={`pointer-events-auto relative w-full max-w-xl ${count > 1 ? "cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500" : ""}`}
      role="group"
      aria-label={he.feedback.notices}
      aria-expanded={count > 1 ? expanded : undefined}
      tabIndex={count > 1 ? 0 : undefined}
      onClick={onStackClick}
      onKeyDown={onStackKeyDown}
    >
      <style>{toastPileCss}</style>
      {count > 1 && (
        <button
          type="button"
          dir="ltr"
          className={`absolute left-1/2 z-30 flex h-7 min-w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--warning-soft)] px-2 text-sm font-black leading-none text-[var(--warning)] shadow-md ring-2 ring-white ${piled ? "top-[var(--toast-pad)] sm:top-0" : "top-0"}`}
          style={piled ? ({ "--toast-pad": `${behind.length * PEEK_PX}px` } as CSSProperties) : undefined}
          aria-label={`${count} ${he.feedback.notices}`}
          onClick={(event) => {
            event.stopPropagation();
            onCollapse();
          }}
        >
          {count}
        </button>
      )}
      {piled ? (
        <div
          className="toast-pile grid"
          style={{ "--toast-pad": `${behind.length * PEEK_PX}px` } as CSSProperties}
        >
          {behind.map((item, index) => {
            const depth = behind.length - index;
            return (
              <div
                key={item.id}
                aria-hidden
                className={`toast-peek col-start-1 row-start-1 rounded-2xl shadow-lg ring-1 ring-inset ring-white/30 ${toneClass(item.tone)}`}
                style={{
                  "--toast-peek": `${depth * PEEK_PX}px`,
                  "--toast-scale": `${1 - depth * 0.05}`,
                  zIndex: index,
                } as CSSProperties}
              />
            );
          })}
          <div className="z-10 col-start-1 row-start-1">
            <ToastCard toast={front} onDismiss={() => onDismiss(front.id)} />
          </div>
        </div>
      ) : (
        <div className="relative z-10 flex flex-col gap-2">
          {[...toasts].reverse().map((item) => (
            <ToastCard key={item.id} toast={item} onDismiss={() => onDismiss(item.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

export function useFeedback(): FeedbackApi {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useFeedback must be used within FeedbackProvider");
  return ctx;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [hadToasts, setHadToasts] = useState(false);
  if ((toasts.length > 0) !== hadToasts) {
    setHadToasts(toasts.length > 0);
    if (toasts.length === 0) setExpanded(false);
  }
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);
  const [promptState, setPromptState] = useState<{
    options: PromptOptions;
    resolve: (value: string | null) => void;
  } | null>(null);
  useScrollLock(confirmState !== null || promptState !== null);
  const [promptValue, setPromptValue] = useState("");
  const promptInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const expandedRef = useRef(false);
  const timersRef = useRef(new Map<string, number>());
  const clocksRef = useRef(
    new Map<string, { remaining: number; deadline: number | null }>(),
  );

  const clearTimer = useCallback((id: string) => {
    const handle = timersRef.current.get(id);
    if (handle !== undefined) window.clearTimeout(handle);
    timersRef.current.delete(id);
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      clocksRef.current.delete(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimer],
  );

  const armTimer = useCallback(
    (id: string) => {
      const clock = clocksRef.current.get(id);
      if (!clock || expandedRef.current) return;
      clearTimer(id);
      const now = Date.now();
      const wait = toastWait(clock, now);
      clocksRef.current.set(id, {
        ...clock,
        remaining: wait,
        deadline: now + wait,
      });
      const handle = window.setTimeout(() => dismissToast(id), wait);
      timersRef.current.set(id, handle);
    },
    [clearTimer, dismissToast],
  );

  const pauseTimers = useCallback(() => {
    const now = Date.now();
    for (const [id, clock] of clocksRef.current) {
      const paused = pauseToastClock(clock, now);
      clocksRef.current.set(id, {
        ...clock,
        remaining: paused.remaining,
        deadline: paused.deadline,
      });
      clearTimer(id);
    }
  }, [clearTimer]);

  const resumeTimers = useCallback(() => {
    for (const id of clocksRef.current.keys()) armTimer(id);
  }, [armTimer]);

  useEffect(() => {
    expandedRef.current = expanded;
    if (expanded) pauseTimers();
    else resumeTimers();
  }, [expanded, pauseTimers, resumeTimers]);

  useEffect(() => {
    const timers = timersRef.current;
    const clocks = clocksRef.current;
    return () => {
      for (const handle of timers.values()) window.clearTimeout(handle);
      timers.clear();
      clocks.clear();
    };
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const paused = expandedRef.current;
      clocksRef.current.set(id, freshToastClock(Date.now(), paused));
      setToasts((prev) => [...prev, { id, message, tone }]);
      if (!paused) armTimer(id);
    },
    [armTimer],
  );

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const prompt = useCallback((options: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      setPromptValue(options.defaultValue ?? "");
      setPromptState({ options, resolve });
    });
  }, []);

  useEffect(() => {
    if (promptState) promptInputRef.current?.focus();
  }, [promptState]);

  function closeConfirm(value: boolean) {
    confirmState?.resolve(value);
    setConfirmState(null);
  }

  function closePrompt(value: string | null) {
    promptState?.resolve(value);
    setPromptState(null);
  }

  const api: FeedbackApi = { toast, confirm, prompt };

  return (
    <FeedbackContext.Provider value={api}>
      {children}

      <div
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center px-4 sm:bottom-auto sm:top-24"
        aria-live="polite"
      >
        <ToastStack
          toasts={toasts}
          expanded={expanded}
          onToggle={() => setExpanded((open) => !open)}
          onCollapse={() => setExpanded(false)}
          onDismiss={dismissToast}
        />
      </div>

      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onClick={() => closeConfirm(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="card w-full max-w-md p-5 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id={titleId} className="text-lg font-bold text-[var(--text)]">
              {confirmState.options.title}
            </h2>
            {confirmState.options.body && (
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                {confirmState.options.body}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-3">
              <FloorButton
                icon={confirmState.options.danger ? "cancel" : "check"}
                tone={confirmState.options.danger ? "danger" : "green"}
                className="w-full"
                onClick={() => closeConfirm(true)}
              >
                {confirmState.options.confirmLabel ?? he.feedback.confirm}
              </FloorButton>
              <FloorButton
                icon="close"
                tone="slate"
                className="w-full"
                onClick={() => closeConfirm(false)}
              >
                {confirmState.options.cancelLabel ?? he.feedback.cancel}
              </FloorButton>
            </div>
          </div>
        </div>
      )}

      {promptState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onClick={() => closePrompt(null)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="card w-full max-w-md p-5 text-right"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const v = promptValue.trim();
              if (!v) return;
              closePrompt(v);
            }}
          >
            <h2 id={titleId} className="text-lg font-bold text-[var(--text)]">
              {promptState.options.title}
            </h2>
            {promptState.options.body && (
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                {promptState.options.body}
              </p>
            )}
            <label className="mt-4 block text-sm text-[var(--text-muted)]">
              {promptState.options.label ?? he.feedback.value}
              <input
                ref={promptInputRef}
                value={promptValue}
                onChange={(e) => setPromptValue(e.target.value)}
                className="floor-input mt-1 w-full"
              />
            </label>
            <div className="mt-5 flex flex-col gap-3">
              <FloorButton
                type="submit"
                icon="check"
                disabled={!promptValue.trim()}
                className="w-full"
              >
                {promptState.options.confirmLabel ?? he.feedback.continue}
              </FloorButton>
              <FloorButton
                icon="close"
                tone="slate"
                className="w-full"
                onClick={() => closePrompt(null)}
              >
                {promptState.options.cancelLabel ?? he.feedback.cancel}
              </FloorButton>
            </div>
          </form>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}
