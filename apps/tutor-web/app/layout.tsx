import type { Metadata, Viewport } from "next";
import { Geist_Mono, Kalam, Plus_Jakarta_Sans, Shantell_Sans } from "next/font/google";
import "katex/dist/katex.min.css";
import { AuthGate } from "@/features/auth/AuthGate";
import { LOGO_APPLE, LOGO_PNG, LOGO_TAB } from "@/lib/brand";
import "./globals.css";

// Friendly and easy to read at every size. Hindi and other scripts fall back to the device's own fonts.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"],
});

// The whiteboard's handwriting. It writes Hindi and Marathi as well as English.
const hand = Kalam({
  variable: "--font-hand",
  weight: ["400", "700"],
  subsets: ["latin", "latin-ext", "devanagari"],
});

// The teacher's board writes in Shantell Sans at its most informal (Kalam stands in for Hindi and Marathi).
// It is fetched only when a lesson's board needs it.
const boardHand = Shantell_Sans({
  variable: "--font-shantell",
  subsets: ["latin", "latin-ext"],
  axes: ["INFM"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Ceeq — AI Tutor",
  description: "Learn every chapter of your syllabus with Ceeq, a voice tutor that teaches until you understand.",
  // The tab of the browser and the home screen of a phone show the logo too.
  icons: {
    icon: [
      { url: LOGO_TAB, type: "image/png", sizes: "48x48" },
      { url: LOGO_PNG, type: "image/png", sizes: "192x192" },
    ],
    apple: [{ url: LOGO_APPLE, sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  // Ceeq is always light, whatever the device is set to.
  themeColor: "#f5f6fb",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${hand.variable} ${boardHand.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full">
        <AuthGate>{children}</AuthGate>
      </body>
    </html>
  );
}
