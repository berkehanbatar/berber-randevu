"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { metin } from "@/lib/metinler";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Seçim yalnız tarayıcının localStorage'ında durur; çerez yok.
export function TemaSaglayici({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </ThemeProvider>
  );
}

const SIRA = ["system", "light", "dark"] as const;
type Tema = (typeof SIRA)[number];
const IKON = { system: Monitor, light: Sun, dark: Moon };

const bos = () => () => {};

export function TemaDugmesi({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  // Sunucuda tema bilinmez; istemciye geçene kadar nötr ikon göster (hydration uyuşmazlığı olmasın).
  const istemcide = useSyncExternalStore(bos, () => true, () => false);
  const simdiki: Tema = istemcide && SIRA.includes(theme as Tema) ? (theme as Tema) : "system";
  const sonraki = SIRA[(SIRA.indexOf(simdiki) + 1) % SIRA.length];
  const Ikon = IKON[simdiki];
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={className}
      onClick={() => setTheme(sonraki)}
      aria-label={metin.tema[simdiki]}
      title={metin.tema[simdiki]}
    >
      <Ikon aria-hidden />
    </Button>
  );
}

// Panelin kendi üst çubuğu var; orada düğme başlıkta durur.
export function SabitTemaDugmesi() {
  const yol = usePathname();
  if (yol.startsWith("/panel") && yol !== "/panel/giris") return null;
  return <TemaDugmesi className={cn("fixed top-2 right-2 z-40 bg-background/80 backdrop-blur")} />;
}
