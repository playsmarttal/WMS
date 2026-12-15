import type { Metadata } from "next";
import { Heebo } from "next/font/google";
import { Providers } from "@/components/providers";
import { SessionSwitcher } from "@/components/session-switcher";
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
          <header className="border-b border-zinc-200 bg-white/80 px-6 py-2">
            <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3">
              <span className="text-sm font-medium text-zinc-800">
                PlaySmart WMS
              </span>
              <SessionSwitcher />
            </div>
          </header>
          {children}
        </Providers>
      </body>
    </html>
  );
}
