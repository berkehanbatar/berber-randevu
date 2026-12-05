"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { metin, hataMetni } from "@/lib/metinler";
import { SALON_FOTO_EN_COK_BAYT } from "@/lib/foto";
import { salonLogoKaydet, salonLogoSil, type Durum } from "../../actions";
import { Button } from "@/components/ui/button";
import { OnayPenceresi } from "../../onay-penceresi";
import { cn } from "@/lib/utils";

const LOGO_KENAR = 512;

// Logo oranı korunarak uzun kenarı 512 px'e küçültülür ve yeniden kodlanır (EXIF gider).
// webp şeffaflığı korur; webp desteklenmezse beyaz zemin üstüne jpeg.
async function hazirla(dosya: File): Promise<Blob | null> {
  try {
    const resim = await createImageBitmap(dosya, { imageOrientation: "from-image" });
    const oran = Math.min(1, LOGO_KENAR / Math.max(resim.width, resim.height));
    const tuval = document.createElement("canvas");
    tuval.width = Math.max(1, Math.round(resim.width * oran));
    tuval.height = Math.max(1, Math.round(resim.height * oran));
    const c = tuval.getContext("2d");
    if (!c) return null;
    c.drawImage(resim, 0, 0, tuval.width, tuval.height);
    const kodla = (tur: string, kalite: number) => new Promise<Blob | null>((r) => tuval.toBlob(r, tur, kalite));
    for (const kalite of [0.9, 0.8, 0.65]) {
      const blob = await kodla("image/webp", kalite);
      if (blob && blob.type === "image/webp" && blob.size <= SALON_FOTO_EN_COK_BAYT) return resim.close(), blob;
    }
    // webp yok: şeffaf alanlar jpeg'de siyah olmasın diye beyaz zemin
    c.globalCompositeOperation = "destination-over";
    c.fillStyle = "#ffffff";
    c.fillRect(0, 0, tuval.width, tuval.height);
    resim.close();
    const jpeg = await kodla("image/jpeg", 0.85);
    return jpeg && jpeg.size <= SALON_FOTO_EN_COK_BAYT ? jpeg : null;
  } catch {
    return null;
  }
}

function Mesaj({ durum }: { durum: Durum | null }) {
  if (!durum) return null;
  return (
    <p
      role={durum.ok ? "status" : "alert"}
      className={cn(
        "rounded-lg px-3 py-2 text-sm",
        durum.ok ? "bg-success-muted text-success" : "bg-destructive/10 text-destructive",
      )}
    >
      {durum.mesaj}
    </p>
  );
}

function Onizleme({ adres }: { adres: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- yerel blob ya da Supabase genel adresi
    <img src={adres} alt="" className="size-28 rounded-full border bg-[#fbfaf6] object-contain p-3" />
  );
}

export function SalonLogoIstemci({ adres }: { adres: string | null }) {
  const m = metin.salonLogo;
  const [blob, setBlob] = useState<Blob | null>(null);
  const [onizleme, setOnizleme] = useState<string | null>(null);
  const [hazirlaniyor, setHazirlaniyor] = useState(false);
  const [yerelHata, setYerelHata] = useState<string | null>(null);
  const girdi = useRef<HTMLInputElement>(null);
  const temizle = () => {
    setBlob(null);
    setOnizleme(null);
  };
  const [durum, kaydet, kaydediliyor] = useActionState(async (o: Durum, fd: FormData) => {
    const r = await salonLogoKaydet(o, fd);
    if (r?.ok) temizle();
    return r;
  }, null);
  const [silDurum, sil, siliniyor] = useActionState(salonLogoSil, null);
  const bekliyor = kaydediliyor || siliniyor || hazirlaniyor;

  useEffect(() => () => void (onizleme && URL.revokeObjectURL(onizleme)), [onizleme]);

  async function sec(dosya: File | undefined) {
    setYerelHata(null);
    if (!dosya) return;
    setHazirlaniyor(true);
    const b = await hazirla(dosya);
    setHazirlaniyor(false);
    if (girdi.current) girdi.current.value = "";
    if (!b) return setYerelHata(hataMetni("PHOTO_INVALID"));
    setBlob(b);
    setOnizleme(URL.createObjectURL(b));
  }

  function gonder() {
    if (!blob) return;
    const fd = new FormData();
    fd.set("logo", blob, blob.type === "image/webp" ? "logo.webp" : "logo.jpg");
    startTransition(() => kaydet(fd));
  }

  const mesaj = yerelHata ? { ok: false, mesaj: yerelHata } : blob ? null : (silDurum ?? durum);

  return (
    <div className="flex flex-col gap-3 text-sm">
      <input
        ref={girdi}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => sec(e.target.files?.[0])}
      />
      {blob && onizleme ? (
        <>
          <Onizleme adres={onizleme} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={bekliyor} bekliyor={kaydediliyor} onClick={gonder}>
              {m.yukle}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={bekliyor} onClick={temizle}>
              {m.vazgec}
            </Button>
          </div>
        </>
      ) : (
        <>
          {adres ? (
            <Onizleme adres={adres} />
          ) : (
            <p className="rounded-xl border bg-card px-4 py-3 text-muted-foreground">{m.yok}</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={bekliyor} onClick={() => girdi.current?.click()}>
              {hazirlaniyor ? m.hazirlaniyor : adres ? m.degistir : m.sec}
            </Button>
            {adres && (
              <OnayPenceresi
                etiket={m.kaldir}
                metni={m.kaldirOnay}
                onayEtiketi={m.kaldir}
                disabled={bekliyor}
                bekliyor={siliniyor}
                onOnay={() => startTransition(() => sil())}
              />
            )}
          </div>
        </>
      )}
      <Mesaj durum={mesaj} />
    </div>
  );
}
