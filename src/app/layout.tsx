import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "EuroDeck — Europees B2B Autotransport & Digitale CMR",
  description:
    "Live beschikbaarheidskaart voor autotransporteurs in Europa, 30-seconden ritplaatsing, AVG-veilige afhaalmachtigingen en digitale CMR-registratie.",
  icons: {
    icon: "/brand/eurodeck-icon.svg",
    shortcut: "/brand/eurodeck-icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B1220",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="nl" className={`${inter.variable} dark`}>
      <body className="min-h-screen bg-[#0B1220] text-[#F8FAFC] antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
