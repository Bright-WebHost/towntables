import "./globals.css";
import type { Metadata } from "next";
import { Barlow_Condensed, Inter } from "next/font/google";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const barlow = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
});

export const metadata: Metadata = {
  title: "Town Tables · Attavar, Mangaluru",
  description: "Explore the Town Tables Restaurant menu in Attavar, Mangaluru.",
  icons: { icon: "/crest.png" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${barlow.variable}`}>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
