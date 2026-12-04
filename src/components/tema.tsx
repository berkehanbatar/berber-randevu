"use client";

import { ThemeProvider, useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarPlus, LogIn, Monitor, Moon, Sun } from "lucide-react";
import { metin } from "@/lib/metinler";
import { Button, buttonVariants } from "@/components/ui/button";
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
// Ana sayfada yanında panel girişi bağlantısı (yönetici, salon sahibi, berber aynı sayfayı kullanır).
export function SabitTemaDugmesi() {
  const yol = usePathname();
  if (yol.startsWith("/panel") && yol !== "/panel/giris") return null;
  return (
    <div className="fixed top-2 right-2 z-40 flex items-center gap-1">
      {yol === "/" && (
        <a
          href="#salonlar"
          className={cn(buttonVariants({ variant: "default", size: "sm" }), "min-h-10 gap-1.5 bg-vurgu text-vurgu-foreground hover:bg-vurgu/90")}
        >
          <CalendarPlus aria-hidden className="hidden size-4 sm:block" />
          {metin.anasayfa.altBilgi.randevuAl}
        </a>
      )}
      {yol === "/" && (
        <Link
          href="/panel/giris"
          prefetch={false}
          title={metin.anasayfa.altBilgi.girisKisa}
          className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "min-h-10 min-w-10 gap-1.5 bg-background/80 backdrop-blur")}
        >
          <LogIn aria-hidden className="size-4" />
          {/* Telefonda yalnız ikon: yazı logoyla çakışıyordu (büyük yazı boyutlu iPhone) */}
          <span className="sr-only sm:hidden">{metin.anasayfa.altBilgi.girisMobil}</span>
          <span className="hidden sm:inline">{metin.anasayfa.altBilgi.girisKisa}</span>
        </Link>
      )}
      <TemaDugmesi className="bg-background/80 backdrop-blur" />
    </div>
  );
}
