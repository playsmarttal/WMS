"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import { Icon } from "@/components/icons";
import { he } from "@/i18n/he";

export function PasswordInput({
  label,
  hint,
  ...props
}: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="password-field">
        <input
          {...props}
          id={id}
          dir="ltr"
          type={shown ? "text" : "password"}
          className="field"
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          aria-label={shown ? he.login.hidePassword : he.login.showPassword}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          <Icon name={shown ? "eyeOff" : "eye"} size={20} />
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="page-sub">{hint}</p>}
    </div>
  );
}
