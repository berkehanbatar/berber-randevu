"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { sifreDegistir } from "../../actions";
import { metin } from "@/lib/metinler";
import { girdiSinifi } from "@/lib/stiller";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Turnstile } from "@/components/turnstile";

// Şifre değiştirme (denetim D8): mevcut şifre + Turnstile. Jeton tek kullanımlık, her
// gönderimden sonra widget yenilenir; başarıda alanlar temizlenir.
export function SifreFormu({ siteKey }: { siteKey: string }) {
  const m = metin.panel.hesap;
  const [durum, gonder, bekliyor] = useActionState(sifreDegistir, null);
  const [jeton, setJeton] = useState<string | null>(null);
  const [anahtar, setAnahtar] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (durum?.ok) form.current?.reset();
  }, [durum]);

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("turnstile", jeton ?? "");
        setJeton(null);
        setAnahtar((k) => k + 1);
        startTransition(async () => {
          await gonder(fd);
        });
      }}
      className="flex max-w-xl flex-col gap-4"
    >
      <h2>{m.sifreBaslik}</h2>
      <fieldset disabled={bekliyor} className="contents">
        <label className="flex flex-col gap-1 text-sm">
          {m.mevcutSifre}
          <input type="password" name="mevcut" required maxLength={200} autoComplete="current-password" className={girdiSinifi} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {m.yeniSifre}
          <input type="password" name="sifre" required minLength={8} maxLength={72} autoComplete="new-password" className={girdiSinifi} />
          <span className="text-xs text-muted-foreground">{m.sifreIpucu}</span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {m.tekrar}
          <input type="password" name="tekrar" required minLength={8} maxLength={72} autoComplete="new-password" className={girdiSinifi} />
        </label>
        <Turnstile key={anahtar} siteKey={siteKey} onJeton={setJeton} />
        <Button type="submit" className="self-start" disabled={!jeton} bekliyor={bekliyor}>
          {m.degistir}
        </Button>
      </fieldset>
      {durum && (
        <p
          role={durum.ok ? "status" : "alert"}
          className={cn(
            "rounded-lg px-3 py-2 text-sm",
            durum.ok ? "bg-success-muted text-success" : "bg-destructive/10 text-destructive",
          )}
        >
          {durum.mesaj}
        </p>
      )}
    </form>
  );
}
