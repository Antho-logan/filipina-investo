import type { Metadata, Viewport } from "next";
import { Bagel_Fat_One, Figtree } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const display = Bagel_Fat_One({ variable: "--font-display", subsets: ["latin", "latin-ext"], weight: "400" });
const body = Figtree({ variable: "--font-body", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { default: "Filipina Investo", template: "%s | Filipina Investo" },
  description: "Drop in your investment papers and get them explained like you are 15.",
};

export const viewport: Viewport = { themeColor: "#ffb8d2" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
