import { Noto_Sans_Devanagari } from "next/font/google";

/** Devanagari glyphs for Hindi + English mixed news; Latin text keeps the site font. */
export const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-devanagari",
  display: "swap",
  preload: false,
});

export const newsFontClass = `${devanagari.variable} [font-family:var(--font-geist-sans),var(--font-devanagari),system-ui,sans-serif]`;
