"use client";

import { useEffect, useId, type ReactNode } from "react";
import { FloorButton } from "@/components/floor-button";
import { useScrollLock } from "@/lib/scroll-lock";
import { he } from "@/i18n/he";

export function Overlay({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const titleId = useId();
  useScrollLock();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="card max-h-[90vh] w-full max-w-2xl overflow-auto overscroll-contain p-5 text-right"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-xl font-bold">
            {title}
          </h2>
          <FloorButton icon="close" tone="light" onClick={onClose}>
            {he.feedback.close}
          </FloorButton>
        </div>
        {children}
      </div>
    </div>
  );
}
