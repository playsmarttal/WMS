import type { Metadata } from "next";
import { Heebo } from "next/font/google";
import { FloorLink } from "@/components/floor-button";
import { Providers } from "@/components/providers";
import { SessionSwitcher } from "@/components/session-switcher";
import { he } from "@/i18n/he";
import "./globals.css";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  variable: "--font-heebo",
});

export const metadata: Metadata = {
  title: "PlaySmart WMS",
  description: "Warehouse management PoC for PlaySmart",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-zinc-50 font-sans text-zinc-900 antialiased">
        <Providers>
          <header className="border-b border-zinc-200 bg-white px-4 py-3">
            <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
              <FloorLink href="/" icon="home" tone="dark">
                {he.home}
              </FloorLink>
              <SessionSwitcher />
            </div>
          </header>
          {children}
        </Providers>
      </body>
    </html>
  );
}
