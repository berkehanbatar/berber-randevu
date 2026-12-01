"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type ReactNode } from "react";
import type { Durum } from "./actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Form action'sız (onSubmit + startTransition) çalıştığı için useFormStatus bekleme durumunu
// göremez; bekleme durumu bu bağlamla düğmelere iletilir.
const BeklemeBaglami = createContext(false);
export const useFormBekliyor = () => useContext(BeklemeBaglami);

// PanelForm içindeki gönder düğmesi: bekleme sırasında dönen simge gösterir ve kilitlenir.
export function GonderDugmesi(p: Omit<React.ComponentProps<typeof Button>, "type" | "bekliyor">) {
  return <Button {...p} type="submit" bekliyor={useFormBekliyor()} />;
}

// Server Action'a bağlı form: bekleme sırasında düğmeler kilitlenir, sonuç mesajı gösterilir.
// React'in <form action> otomatik sıfırlaması kullanılmaz: hata olunca girilenler kaybolmasın.
// sifirla: yalnız başarılı gönderimden sonra form temizlenir (yeni kayıt formları).
// Geri dönüşsüz işler için onay, formun içine konan <OnayPenceresi> ile istenir.
export function PanelForm({
  action,
  children,
  className,
  mesajGizle = false,
  sifirla = false,
}: {
  action: (onceki: Durum, fd: FormData) => Promise<Durum>;
  children: ReactNode;
  className?: string;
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
        const fd = new FormData(e.currentTarget);
        startTransition(() => gonder(fd));
      }}
      className={className}
    >
      <BeklemeBaglami value={bekliyor}>
        <fieldset disabled={bekliyor} className="contents">
          {children}
        </fieldset>
      </BeklemeBaglami>
      {durum && !(durum.ok && mesajGizle) && (
        <p
          role={durum.ok ? "status" : "alert"}
          className={cn(
            "basis-full rounded-lg px-3 py-2 text-sm",
            durum.ok ? "bg-success-muted text-success" : "bg-destructive/10 text-destructive",
          )}
        >
          {durum.mesaj}
        </p>
      )}
    </form>
  );
}
