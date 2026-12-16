export const TOAST_MS = 5000;

export type ToastClock = { remaining: number; deadline: number | null };

export function freshToastClock(now: number, paused: boolean): ToastClock {
  return { remaining: TOAST_MS, deadline: paused ? null : now + TOAST_MS };
}

/** Freeze the 5s dismissal while the stack is expanded. */
export function pauseToastClock(clock: ToastClock, now: number): ToastClock {
  if (clock.deadline == null) return clock;
  return { remaining: Math.max(0, clock.deadline - now), deadline: null };
}

/** Milliseconds left once the stack is collapsed again. */
export function toastWait(clock: ToastClock, now: number): number {
  if (clock.deadline == null) return clock.remaining;
  return Math.max(0, clock.deadline - now);
}
