"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { metin, hataMetni } from "@/lib/metinler";
import { SALON_FOTO_EN_COK_BAYT, SALON_FOTO_KENAR } from "@/lib/foto";
import { salonFotoEkle, salonFotoSil, salonFotoTasi, type Durum } from "../../foto-actions";
import { Button } from "@/components/ui/button";
import { OnayPenceresi } from "../../onay-penceresi";
import { cn } from "@/lib/utils";

// Resim oranı korunarak uzun kenarı SALON_FOTO_KENAR px'e küçültülür ve yeniden kodlanır
// (EXIF/konum silinir). Önce webp; sınırı aşarsa kalite düşürülür; desteklenmezse jpeg.
async function hazirla(dosya: File): Promise<Blob | null> {
  try {
    const resim = await createImageBitmap(dosya, { imageOrientation: "from-image" });
    const oran = Math.min(1, SALON_FOTO_KENAR / Math.max(resim.width, resim.height));
    const tuval = document.createElement("canvas");
    tuval.width = Math.round(resim.width * oran);
    tuval.height = Math.round(resim.height * oran);
    const c = tuval.getContext("2d");
    if (!c) return null;
    c.drawImage(resim, 0, 0, tuval.width, tuval.height);
    resim.close();
    const kodla = (tur: string, kalite: number) => new Promise<Blob | null>((r) => tuval.toBlob(r, tur, kalite));
    for (const kalite of [0.82, 0.7, 0.55]) {
      let blob = await kodla("image/webp", kalite);
      if (!blob || blob.type !== "image/webp") blob = await kodla("image/jpeg", kalite + 0.03);
      if (blob && blob.size <= SALON_FOTO_EN_COK_BAYT) return blob;
    }
    return null;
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

export function SalonFotoYukle() {
  const m = metin.salonFoto;
  const [blob, setBlob] = useState<Blob | null>(null);
  const [onizleme, setOnizleme] = useState<string | null>(null);
  const [kisi, setKisi] = useState<"yok" | "var" | null>(null);
  const [hazirlaniyor, setHazirlaniyor] = useState(false);
  const [yerelHata, setYerelHata] = useState<string | null>(null);
  const girdi = useRef<HTMLInputElement>(null);
  const temizle = () => {
    setBlob(null);
    setOnizleme(null);
    setKisi(null);
  };
  const [durum, yukle, yukleniyor] = useActionState(async (o: Durum, fd: FormData) => {
    const r = await salonFotoEkle(o, fd);
    if (r?.ok) temizle();
    return r;
  }, null);
  const bekliyor = yukleniyor || hazirlaniyor;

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
    if (!blob || !kisi) return;
    const fd = new FormData();
    fd.set("kisi", kisi);
    fd.set("foto", blob, blob.type === "image/webp" ? "foto.webp" : "foto.jpg");
    startTransition(() => yukle(fd));
  }

  return (
    <div className="flex flex-col gap-2 text-sm">
      <input
        ref={girdi}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => sec(e.target.files?.[0])}
      />
      {blob && onizleme ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- yerel blob önizlemesi */}
          <img src={onizleme} alt="" className="max-h-64 w-full rounded-xl border object-contain" />
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-medium">{m.kisiSoru}</legend>
            {(["yok", "var"] as const).map((d) => (
              <label key={d} className="flex items-start gap-2">
                <input
                  type="radio"
                  name="kisi"
                  value={d}
                  checked={kisi === d}
                  onChange={() => setKisi(d)}
                  className="mt-0.5 size-5 shrink-0 accent-[var(--vurgu)]"
                />
                <span>{d === "yok" ? m.kisiYok : m.kisiVar}</span>
              </label>
            ))}
            <p className="text-muted-foreground">{m.musteriUyari}</p>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={!kisi || bekliyor} bekliyor={yukleniyor} onClick={gonder}>
              {m.yukle}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={bekliyor} onClick={temizle}>
              {m.vazgec}
            </Button>
          </div>
        </>
      ) : (
        <div>
          <Button type="button" size="sm" variant="outline" disabled={bekliyor} onClick={() => girdi.current?.click()}>
            {hazirlaniyor ? m.hazirlaniyor : m.ekle}
          </Button>
        </div>
      )}
      <Mesaj durum={yerelHata ? { ok: false, mesaj: yerelHata } : blob ? null : durum} />
    </div>
  );
}

export function SalonFotoSatiri({
  id,
  adres,
  sira,
  ilk,
  kapakVar,
  son,
}: {
  id: string;
  adres: string;
  sira: number;
  ilk: boolean;
  kapakVar: boolean;
  son: boolean;
}) {
  const m = metin.salonFoto;
  const [silDurum, sil, siliniyor] = useActionState(salonFotoSil, null);
  const [tasiDurum, tasi, tasiniyor] = useActionState(salonFotoTasi, null);
  const bekliyor = siliniyor || tasiniyor;
  const gonder = (eylem: (fd: FormData) => void, yon?: string) => {
    const fd = new FormData();
    fd.set("foto", id);
    if (yon) fd.set("yon", yon);
    startTransition(() => eylem(fd));
  };
  const hata = [silDurum, tasiDurum].find((d) => d && !d.ok) ?? null;

  return (
    <div className={cn("flex flex-col gap-2 rounded-xl border bg-card p-2", bekliyor && "opacity-60")}>
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element -- Supabase genel adresi, panelde küçük önizleme */}
        <img src={adres} alt={`${m.baslik} ${sira}`} loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />
        {kapakVar ? null : ilk ? (
          <span className="absolute left-1.5 top-1.5 rounded-md bg-background/90 px-1.5 py-0.5 text-xs font-semibold">
            {m.kapak}
          </span>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={bekliyor}
            onClick={() => gonder(tasi, "kapak")}
            className="absolute left-1.5 top-1.5 h-7 bg-background/90 px-2 text-xs"
          >
            {m.kapakYap}
          </Button>
        )}
      </div>
      <div className="flex items-center justify-between gap-1">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={m.sola}
          disabled={ilk || bekliyor}
          onClick={() => gonder(tasi, "once")}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <OnayPenceresi
          etiket={m.kaldir}
          metni={m.kaldirOnay}
          onayEtiketi={m.kaldir}
          disabled={bekliyor}
          bekliyor={siliniyor}
          onOnay={() => gonder(sil)}
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          aria-label={m.saga}
          disabled={son || bekliyor}
          onClick={() => gonder(tasi, "sonra")}
        >
          <ChevronRight aria-hidden />
        </Button>
      </div>
      <Mesaj durum={hata} />
    </div>
  );
}
