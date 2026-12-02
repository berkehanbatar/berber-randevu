"use client";

import { startTransition, useActionState, useState } from "react";
import { girisYap } from "../actions";
import { metin } from "@/lib/metinler";
import { girdiSinifi } from "@/lib/stiller";
import { Button } from "@/components/ui/button";
import { Turnstile } from "@/components/turnstile";

// Turnstile jetonu tek kullanımlık: her denemeden sonra widget yenilenir.
export function GirisFormu({ siteKey }: { siteKey: string }) {
  const m = metin.panel.giris;
  const [durum, gonder, bekliyor] = useActionState(girisYap, null);
  const [jeton, setJeton] = useState<string | null>(null);
  const [anahtar, setAnahtar] = useState(0);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.set("turnstile", jeton ?? "");
        setJeton(null);
        setAnahtar((k) => k + 1);
        startTransition(() => gonder(fd));
      }}
      className="flex flex-col gap-3"
    >
      <fieldset disabled={bekliyor} className="contents">
        <label className="flex flex-col gap-1 text-sm">
          {m.eposta}
          <input name="eposta" type="text" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="username" required className={girdiSinifi} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {m.sifre}
          <input name="sifre" type="password" autoComplete="current-password" required className={girdiSinifi} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input name="hatirla" type="checkbox" defaultChecked className="size-4 accent-primary" />
          <span>
            {m.hatirla}
            <span className="block text-xs text-muted-foreground">{m.hatirlaNot}</span>
          </span>
        </label>
        <Turnstile key={anahtar} siteKey={siteKey} onJeton={setJeton} />
        <Button type="submit" disabled={!jeton} bekliyor={bekliyor}>
          {m.gonder}
        </Button>
      </fieldset>
      {durum && !durum.ok && (
        <p role="alert" className="text-sm text-destructive">
          {durum.mesaj}
        </p>
      )}
    </form>
  );
}
