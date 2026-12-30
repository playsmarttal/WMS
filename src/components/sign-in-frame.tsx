import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { he } from "@/i18n/he";

/** The brand panel and the card shared by the sign-in and new-password screens. */
export function SignInFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="signin">
      <aside className="signin-brand">
        <div className="signin-logo">
          <span><Icon name="box" size={26} /></span>
          <div>
            <strong>PlaySmart</strong>
            <small>{he.brandOs}</small>
          </div>
        </div>
        <Shelves />
        <p>{he.login.tagline}</p>
      </aside>
      <section className="signin-panel">
        <div className="signin-card">
          <h1>{title}</h1>
          {children}
        </div>
      </section>
    </main>
  );
}

/** Warehouse shelves with boxes. Decoration only. */
function Shelves() {
  const boxes = [
    [18, 30, 44, 40, 0], [70, 42, 34, 28, 1], [112, 22, 40, 48, 2], [176, 38, 52, 32, 1], [236, 26, 38, 44, 0],
    [24, 124, 58, 34, 2], [92, 110, 36, 48, 0], [148, 128, 40, 30, 1], [196, 114, 34, 44, 2], [238, 126, 40, 32, 0],
    [16, 206, 38, 40, 1], [62, 196, 48, 50, 0], [128, 212, 54, 34, 2], [192, 200, 38, 46, 1], [240, 210, 34, 36, 2],
  ];
  return (
    <svg viewBox="0 0 296 268" className="signin-shelves" aria-hidden="true">
      {[70, 158, 246].map((y) => (
        <rect key={y} x="4" y={y} width="288" height="6" rx="3" className="shelf" />
      ))}
      <rect x="4" y="8" width="6" height="256" rx="3" className="shelf" />
      <rect x="286" y="8" width="6" height="256" rx="3" className="shelf" />
      {boxes.map(([x, y, width, height, tone]) => (
        <g key={`${x}-${y}`} className={`box box-${tone}`}>
          <rect x={x} y={y} width={width} height={height} rx="4" />
          <path d={`M${x + width / 2} ${y}v${Math.round(height * 0.32)}`} />
        </g>
      ))}
    </svg>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="banner banner-danger">{message}</p>;
}
