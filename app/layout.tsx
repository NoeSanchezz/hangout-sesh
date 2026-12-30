import type { Metadata, Viewport } from "next";
import { Gabarito } from "next/font/google";
import "./globals.css";

const gabarito = Gabarito({ subsets: ["latin"], variable: "--font-gabarito" });

export const metadata: Metadata = {
  title: "Hangout Sesh",
  description: "Find a time everyone's free, and make the plan.",
  appleWebApp: { capable: true, title: "Hangout Sesh" },
};
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#24112a",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={gabarito.variable}>
      <body>{children}</body>
    </html>
  );
}
