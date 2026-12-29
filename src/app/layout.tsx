import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { AppShell } from "@/components/app-shell";
import { Providers } from "@/components/providers";
import "./globals.css";

// Heebo is stored here, so a build never downloads it from Google.
// The Hebrew file has no fallback of its own, or that fallback would be used for Latin text.
const heeboHebrew = localFont({
  src: "./fonts/heebo-hebrew.woff2",
  weight: "100 900",
  variable: "--font-heebo-hebrew",
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+307-308, U+5B0-5BC, U+5BE-5BF, U+5C1-5C2, U+5C7, U+5D0-5EA, U+5F0-5F4, U+200C-200F, U+20AA, U+FB1D, U+FB1F-FB36, U+FB38-FB3C, U+FB3E, U+FB40-FB41, U+FB43-FB44, U+FB46-FB4F",
    },
  ],
});

const heeboLatin = localFont({
  src: "./fonts/heebo-latin.woff2",
  weight: "100 900",
  variable: "--font-heebo-latin",
});

export const metadata: Metadata = {
  title: "PlaySmart WMS",
  description: "ניהול מחסן של PlaySmart",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${heeboHebrew.variable} ${heeboLatin.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-[var(--page-bg)] font-sans text-[var(--text)] antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
