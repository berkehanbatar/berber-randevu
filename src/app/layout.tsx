import type { Metadata, Viewport } from "next";
import { Archivo, Geist } from "next/font/google";
import "./globals.css";
import { Suspense } from "react";
import { metin } from "@/lib/metinler";
import { OG_TEMEL, SITE_ADRESI } from "@/lib/site";
import { SabitTemaDugmesi, TemaSaglayici } from "@/components/tema";
import { ZiyaretIstatistigi } from "@/components/ziyaret-istatistigi";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

// Başlık yazı tipi: dar genişlikte kullanılır (globals.css h1-h3). Derlemede indirilir,
// sitede Google'a istek gitmez.
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ADRESI),
  title: { default: metin.site.ad, template: `%s – ${metin.site.ad}` },
  description: metin.site.aciklama,
  applicationName: metin.site.ad,
  openGraph: OG_TEMEL,
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f3" },
    { media: "(prefers-color-scheme: dark)", color: "#12161b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${archivo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <TemaSaglayici>
          <Suspense>
            <SabitTemaDugmesi />
          </Suspense>
          {children}
        </TemaSaglayici>
        <ZiyaretIstatistigi />
      </body>
    </html>
  );
}
