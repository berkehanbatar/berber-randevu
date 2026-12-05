"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { metin, hataMetni } from "@/lib/metinler";
import { FOTO_BOYUT, FOTO_EN_COK_BAYT } from "@/lib/foto";
import { berberFotoKaydet, berberFotoSil, type Durum } from "../../foto-actions";
import { BerberAvatar } from "@/components/berber-avatar";
import { Button } from "@/components/ui/button";
import { OnayPenceresi } from "../../onay-penceresi";
import { cn } from "@/lib/utils";

// Seçilen resim tarayıcıda ortadan kare kırpılıp FOTO_BOYUT px'e küçültülür ve yeniden kodlanır:
// EXIF (konum, cihaz) bilgisi böylece silinir. Önce webp, tarayıcı desteklemezse jpeg.
async function hazirla(dosya: File): Promise<Blob | null> {
  try {
    const resim = await createImageBitmap(dosya, { imageOrientation: "from-image" });
    const kenar = Math.min(resim.width, resim.height);
    const tuval = document.createElement("canvas");
    tuval.width = tuval.height = FOTO_BOYUT;
    const c = tuval.getContext("2d");
    if (!c) return null;
    c.drawImage(resim, (resim.width - kenar) / 2, (resim.height - kenar) / 2, kenar, kenar, 0, 0, FOTO_BOYUT, FOTO_BOYUT);
    resim.close();
    const kodla = (tur: string, kalite: number) =>
      new Promise<Blob | null>((r) => tuval.toBlob(r, tur, kalite));
    let blob = await kodla("image/webp", 0.82);
    if (!blob || blob.type !== "image/webp") blob = await kodla("image/jpeg", 0.85);
    return blob && blob.size <= FOTO_EN_COK_BAYT ? blob : null;
  } catch {
    return null;
  }
}

export function BerberFoto({ berberId, ad, yol }: { berberId: string; ad: string; yol: string | null }) {
  const m = metin.panel.berber;
  const [blob, setBlob] = useState<Blob | null>(null);
  const [onizleme, setOnizleme] = useState<string | null>(null);
  const [onay, setOnay] = useState(false);
  const [hazirlaniyor, setHazirlaniyor] = useState(false);
  const [yerelHata, setYerelHata] = useState<string | null>(null);
  const girdi = useRef<HTMLInputElement>(null);
  const temizle = () => {
    setBlob(null);
    setOnizleme(null);
    setOnay(false);
  };
  // Başarılı yüklemeden sonra seçim temizlenir; sayfa yeni fotoğrafla yenilenir.
  const [durum, yukle, yukleniyor] = useActionState(async (o: Durum, fd: FormData) => {
    const r = await berberFotoKaydet(o, fd);
    if (r?.ok) temizle();
    return r;
  }, null);
  const [silDurum, sil, siliniyor] = useActionState(berberFotoSil, null);
  const bekliyor = yukleniyor || siliniyor || hazirlaniyor;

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
    fd.set("berber", berberId);
    fd.set("onay", onay ? "1" : "0");
    fd.set("foto", blob, blob.type === "image/webp" ? "foto.webp" : "foto.jpg");
    startTransition(() => yukle(fd));
  }

  function kaldir() {
    const fd = new FormData();
    fd.set("berber", berberId);
    startTransition(() => sil(fd));
  }

  const mesaj = yerelHata
    ? { ok: false, mesaj: yerelHata }
    : (blob ? null : durum) ?? (silDurum && !silDurum.ok ? silDurum : null);

  return (
    <div className="flex flex-wrap items-start gap-3">
      {onizleme ? (
        // eslint-disable-next-line @next/next/no-img-element -- yerel blob önizlemesi
        <img src={onizleme} alt={ad} width={64} height={64} className="size-16 shrink-0 rounded-full object-cover" />
      ) : (
        <BerberAvatar ad={ad} yol={yol} boyut={64} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
        <p className="text-muted-foreground">{m.fotoAciklama}</p>
        <input
          ref={girdi}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => sec(e.target.files?.[0])}
        />
        {blob ? (
          <>
            <div className="rounded-lg border bg-card p-3">
              <p className="font-medium">{m.fotoAydinlatmaBaslik}</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
                {m.fotoAydinlatma.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={onay}
                onChange={(e) => setOnay(e.target.checked)}
                className="mt-0.5 size-5 shrink-0 accent-[var(--vurgu)]"
              />
              <span>{m.fotoOnay}</span>
            </label>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" disabled={!onay || bekliyor} bekliyor={yukleniyor} onClick={gonder}>
                {m.fotoYukle}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={bekliyor}
                onClick={temizle}
              >
                {m.fotoVazgec}
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={bekliyor} onClick={() => girdi.current?.click()}>
              {hazirlaniyor ? m.fotoHazirlaniyor : yol ? m.fotoDegistir : m.fotoSec}
            </Button>
            {yol && (
              <OnayPenceresi
                etiket={m.fotoKaldir}
                metni={m.fotoKaldirOnay}
                onayEtiketi={m.fotoKaldir}
                disabled={bekliyor}
                bekliyor={siliniyor}
                onOnay={kaldir}
              />
            )}
          </div>
        )}
        {mesaj && (
          <p role={mesaj.ok ? "status" : "alert"} className={cn("rounded-lg px-3 py-2", mesaj.ok ? "bg-success-muted text-success" : "bg-destructive/10 text-destructive")}>
            {mesaj.mesaj}
          </p>
        )}
      </div>
    </div>
  );
}
