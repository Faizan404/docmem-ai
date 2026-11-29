import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { PwaProvider } from "@/components/pwa/install";
import { StoreProvider } from "@/store/provider";
import "./globals.css";

const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: { default: "DocMem", template: "%s | DocMem" },
  description:
    "Turns Urdu and English consultations into a clinical note and prescription you review and approve.",
  applicationName: "DocMem",
  appleWebApp: { capable: true, title: "DocMem", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#f3f5f1",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${atkinson.variable} h-full antialiased`}>
      <body className="min-h-full">
        <StoreProvider>{children}</StoreProvider>
        <PwaProvider />
      </body>
    </html>
  );
}
