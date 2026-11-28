"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { Durum } from "./actions";
import { cn } from "@/lib/utils";

// Server Action'a bağlı form: bekleme sırasında düğmeler kilitlenir, sonuç mesajı gösterilir.
// React'in <form action> otomatik sıfırlaması kullanılmaz: hata olunca girilenler kaybolmasın.
// sifirla: yalnız başarılı gönderimden sonra form temizlenir (yeni kayıt formları).
// onayMetni verilirse gönderimden önce tarayıcı onayı istenir (iptal gibi geri dönüşsüz işler).
export function PanelForm({
  action,
  children,
  className,
  onayMetni,
  mesajGizle = false,
  sifirla = false,
}: {
  action: (onceki: Durum, fd: FormData) => Promise<Durum>;
  children: ReactNode;
  className?: string;
  onayMetni?: string;
  mesajGizle?: boolean; // başarı mesajı gösterilmez (ör. liste satırı düğmeleri)
  sifirla?: boolean;
}) {
  const [durum, gonder, bekliyor] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (durum?.ok && sifirla) form.current?.reset();
  }, [durum, sifirla]);

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        if (onayMetni && !window.confirm(onayMetni)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => gonder(fd));
      }}
      className={className}
    >
      <fieldset disabled={bekliyor} className="contents">
        {children}
      </fieldset>
      {durum && !(durum.ok && mesajGizle) && (
        <p
          role={durum.ok ? "status" : "alert"}
          className={cn("basis-full text-sm", durum.ok ? "text-green-700" : "text-destructive")}
        >
          {durum.mesaj}
        </p>
      )}
    </form>
  );
}

export const girdiSinifi =
  "h-9 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";
