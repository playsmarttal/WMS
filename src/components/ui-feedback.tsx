"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { FloorButton } from "@/components/floor-button";
import { Icon } from "@/components/icons";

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

export function useFeedback(): FeedbackApi {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useFeedback must be used within FeedbackProvider");
  return ctx;
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);
  const [promptState, setPromptState] = useState<{
    options: PromptOptions;
    resolve: (value: string | null) => void;
  } | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const promptInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  const toast = useCallback((message: string, tone: ToastTone = "info") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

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
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 sm:bottom-auto sm:top-24"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex w-full max-w-xl items-center gap-3 rounded-2xl px-4 py-4 text-right text-lg font-bold shadow-lg ${
              t.tone === "error"
                ? "bg-red-700 text-white"
                : t.tone === "success"
                  ? "bg-emerald-700 text-white"
                  : "bg-slate-800 text-white"
            }`}
          >
            <Icon
              name={t.tone === "error" ? "alert" : t.tone === "success" ? "check" : "select"}
              size={28}
            />
            <span className="min-w-0 flex-1">{t.message}</span>
            <button
              type="button"
              className="rounded-lg px-2 text-2xl leading-none"
              aria-label="סגור"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
            >
              ×
            </button>
          </div>
        ))}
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
            className="w-full max-w-md rounded-2xl bg-white p-5 text-right shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id={titleId} className="text-lg font-semibold text-zinc-900">
              {confirmState.options.title}
            </h2>
            {confirmState.options.body && (
              <p className="mt-2 text-sm text-zinc-600">
                {confirmState.options.body}
              </p>
            )}
            <div className="mt-5 flex flex-col gap-3">
              <FloorButton
                icon="check"
                tone={confirmState.options.danger ? "danger" : "green"}
                className="w-full"
                onClick={() => closeConfirm(true)}
              >
                {confirmState.options.confirmLabel ?? "אישור"}
              </FloorButton>
              <FloorButton
                icon="cancel"
                tone="slate"
                className="w-full"
                onClick={() => closeConfirm(false)}
              >
                {confirmState.options.cancelLabel ?? "ביטול"}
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
            className="w-full max-w-md rounded-2xl bg-white p-5 text-right shadow-xl"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const v = promptValue.trim();
              if (!v) return;
              closePrompt(v);
            }}
          >
            <h2 id={titleId} className="text-lg font-semibold text-zinc-900">
              {promptState.options.title}
            </h2>
            {promptState.options.body && (
              <p className="mt-2 text-sm text-zinc-600">
                {promptState.options.body}
              </p>
            )}
            <label className="mt-4 block text-sm text-zinc-600">
              {promptState.options.label ?? "ערך"}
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
                {promptState.options.confirmLabel ?? "המשך"}
              </FloorButton>
              <FloorButton
                icon="cancel"
                tone="slate"
                className="w-full"
                onClick={() => closePrompt(null)}
              >
                {promptState.options.cancelLabel ?? "ביטול"}
              </FloorButton>
            </div>
          </form>
        </div>
      )}
    </FeedbackContext.Provider>
  );
}
