"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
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
// Sunucu onay isterse (Durum.onay: ör. izin aralığında randevu var) liste ve "Yine de" düğmesi
// gösterilir; düğme denetlenen veriyi yineDe=1 ile yeniden gönderir. Form sonradan değişirse onay
// kutusu kapanır, yeni gönderim yeniden denetlenir.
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
  const sonVeri = useRef<FormData | null>(null);
  const [degisti, setDegisti] = useState(false);

  useEffect(() => {
    if (durum?.ok && sifirla) form.current?.reset();
  }, [durum, sifirla]);

  const yolla = (fd: FormData) => {
    sonVeri.current = fd;
    setDegisti(false);
    startTransition(() => gonder(fd));
  };

  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        yolla(new FormData(e.currentTarget));
      }}
      onChange={() => {
        if (durum?.onay) setDegisti(true);
      }}
      className={className}
    >
      <BeklemeBaglami value={bekliyor}>
        <fieldset disabled={bekliyor} className="contents">
          {children}
        </fieldset>
      </BeklemeBaglami>
      {durum && !(durum.ok && mesajGizle) && !(durum.onay && degisti) && (
        durum.liste?.length || durum.onay ? (
          <div
            role={durum.ok ? "status" : "alert"}
            className={cn(
              "flex basis-full flex-col gap-2 rounded-lg px-3 py-2 text-sm",
              durum.onay || durum.uyari
                ? "border border-warning/40 bg-warning-muted text-foreground"
                : durum.ok
                  ? "bg-success-muted text-success"
                  : "bg-destructive/10 text-destructive",
            )}
          >
            <p>{durum.mesaj}</p>
            {!!durum.liste?.length && (
              <ul className="list-disc pl-5 tabular-nums">
                {durum.liste.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            )}
            {durum.onay && (
              <Button
                type="button"
                variant="destructive-outline"
                size="sm"
                className="self-start"
                bekliyor={bekliyor}
                onClick={() => {
                  const fd = new FormData();
                  for (const [k, v] of sonVeri.current ?? []) fd.append(k, v);
                  fd.set("yineDe", "1");
                  yolla(fd);
                }}
              >
                {durum.onay}
              </Button>
            )}
          </div>
        ) : (
          <p
            role={durum.ok ? "status" : "alert"}
            className={cn(
              "basis-full rounded-lg px-3 py-2 text-sm",
              durum.ok ? "bg-success-muted text-success" : "bg-destructive/10 text-destructive",
            )}
          >
            {durum.mesaj}
          </p>
        )
      )}
    </form>
  );
}
