"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { randevuDegistir, randevuIptal } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";
import { tamTarih, fiyatEtiketi } from "@/lib/zaman";
import { Button } from "@/components/ui/button";
import { SaatSecici } from "@/components/saat-secici";
import { randevuKaydet, randevuUnut } from "@/lib/randevularim";

export function RandevuYonet({
  jeton,
  detay: d,
  simdi,
  bildirim,
}: {
  jeton: string;
  detay: RandevuDetay;
  simdi: number;
  bildirim: "yeni" | "degisti" | null;
}) {
  const router = useRouter();
  const [mod, setMod] = useState<"gor" | "iptal" | "degistir">("gor");
  const [an, setAn] = useState<string | null>(null);
  const [yenile, setYenile] = useState(0);
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, baslat] = useTransition();

  // Yaklaşan randevu bu cihaza kaydedilir; iptal/geçmiş olan listeden düşer.
  const aktif = d.status === "confirmed" && Date.parse(d.starts_at) > simdi;
  useEffect(() => {
    if (aktif) {
      randevuKaydet({ jeton, salon: d.salon_name, salonSlug: d.salon_slug, baslangic: d.starts_at, tz: d.salon_timezone });
    } else {
      randevuUnut(jeton);
    }
  }, [aktif, jeton, d.salon_name, d.salon_slug, d.starts_at, d.salon_timezone]);

  function iptalEt() {
    setHata(null);
    baslat(async () => {
      const s = await randevuIptal(jeton);
      if (!s.ok) return setHata(hataMetni(s.hata));
      setMod("gor");
      router.replace(`/randevu/${jeton}`);
      router.refresh();
    });
  }

  function degistir(yeni: string | null = an) {
    if (!yeni) return;
    setHata(null);
    baslat(async () => {
      const s = await randevuDegistir(jeton, yeni);
      if (s.ok) {
        randevuUnut(jeton); // eski bağlantı geçersiz; yeni sayfa yenisini kaydeder
        return router.replace(`/randevu/${s.jeton}?degisti=1`);
      }
      setHata(hataMetni(s.hata));
      if (s.hata === "SLOT_TAKEN") {
        setAn(null);
        setYenile((k) => k + 1);
      }
    });
  }

  const iptalMi = d.status === "cancelled";

  return (
    <div className="flex flex-col gap-5">
      {bildirim && !iptalMi && (
        <div role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-4">
          {bildirim === "yeni" && <p className="font-medium">{metin.yonet.basarili}</p>}
          <p className="text-sm">{bildirim === "yeni" ? metin.yonet.cihazaKaydedildi : metin.yonet.degisti}</p>
        </div>
      )}

      <h1 className="text-2xl font-semibold">{metin.yonet.baslik}</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl border p-4 text-sm">
        <dt className="text-muted-foreground">{metin.akis.zaman}</dt>
        <dd className="font-medium">{tamTarih(d.starts_at, d.salon_timezone)}</dd>
        <dt className="text-muted-foreground">{metin.akis.hizmet}</dt>
        <dd>{d.service_name}</dd>
        <dt className="text-muted-foreground">{metin.akis.berber}</dt>
        <dd>{d.barber_name}</dd>
        {d.price !== null && (
          <>
            <dt className="text-muted-foreground">{metin.akis.fiyat}</dt>
            <dd>{fiyatEtiketi(Number(d.price))}</dd>
          </>
        )}
        <dt className="text-muted-foreground">{metin.yonet.salon}</dt>
        <dd>{d.salon_name}</dd>
        {d.salon_address && (
          <>
            <dt className="text-muted-foreground">{metin.yonet.adres}</dt>
            <dd>{d.salon_address}</dd>
          </>
        )}
        {d.salon_phone && (
          <>
            <dt className="text-muted-foreground">{metin.yonet.telefon}</dt>
            <dd>
              <a href={`tel:${d.salon_phone.replace(/\s/g, "")}`} className="underline">
                {d.salon_phone}
              </a>
            </dd>
          </>
        )}
        <dt className="text-muted-foreground">{metin.yonet.durumEtiket}</dt>
        <dd className={iptalMi ? "text-destructive" : undefined}>{metin.yonet.durum[d.status]}</dd>
      </dl>

      {hata && (
        <p role="alert" className="text-destructive">
          {hata}
        </p>
      )}

      {!d.changeable && !iptalMi && <p className="text-muted-foreground">{metin.yonet.degistirilemez}</p>}

      {d.changeable && mod === "gor" && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setMod("degistir")}>{metin.yonet.degistir}</Button>
          <Button variant="outline" onClick={() => setMod("iptal")}>
            {metin.yonet.iptalEt}
          </Button>
        </div>
      )}

      {d.changeable && mod === "iptal" && (
        <div className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-4">
          <p>{metin.yonet.iptalOnay}</p>
          <div className="flex gap-2">
            <Button variant="destructive" disabled={bekliyor} onClick={iptalEt}>
              {metin.yonet.evetIptal}
            </Button>
            <Button variant="ghost" onClick={() => setMod("gor")}>
              {metin.yonet.vazgec}
            </Button>
          </div>
        </div>
      )}

      {d.changeable && mod === "degistir" && (
        <div className="flex flex-col gap-4">
          <SaatSecici
            hizmetIdleri={d.service_ids}
            berberId={d.barber_id}
            tz={d.salon_timezone}
            ufukGun={30}
            simdi={simdi}
            secili={an}
            onSec={setAn}
            yenile={yenile}
            onOnay={(yeni) => degistir(yeni)}
          />
          {bekliyor && <p className="text-muted-foreground">{metin.akis.gonderiliyor}</p>}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setMod("gor")}>
              {metin.yonet.vazgec}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
