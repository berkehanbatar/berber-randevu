"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type CSSProperties, type ReactNode } from "react";
import { CalendarClock, X } from "lucide-react";
import { randevuDegistir, randevuIptal } from "@/app/actions";
import { metin, hataMetni } from "@/lib/metinler";
import type { RandevuDetay } from "@/lib/veri";
import { Button } from "@/components/ui/button";
import { SaatSecici } from "@/components/saat-secici";
import { randevuKaydet, randevuUnut } from "@/lib/randevularim";
import { sonSecimKaydet } from "@/lib/son-secim";
import { GeriSayim } from "@/components/geri-sayim";
import "@/components/marka/bilet-modlar.css";
import { TakvimDugmeleri } from "./takvim-dugmeleri";
import { WhatsappDugmeleri } from "./whatsapp-dugmeleri";
import { OnayAni } from "@/components/marka/onay-ani";
import { YildizPuan } from "@/components/marka/yildiz-puan";

export function RandevuYonet({
  jeton,
  detay: d,
  simdi,
  bildirim,
  bilet,
}: {
  jeton: string;
  detay: RandevuDetay;
  simdi: number;
  bildirim: "yeni" | "degisti" | null;
  // Sunucuda çizilen bilet (marka/bilet.tsx); burada yalnız yerleştirilir.
  bilet: ReactNode;
}) {
  const router = useRouter();
  const [mod, setMod] = useState<"gor" | "iptal" | "degistir">("gor");
  const [an, setAn] = useState<string | null>(null);
  const [yenile, setYenile] = useState(0);
  const [hata, setHata] = useState<string | null>(null);
  const [bekliyor, baslat] = useTransition();

  // Yaklaşan randevu bu cihaza kaydedilir; iptal/geçmiş olan listeden düşer.
  const aktif = d.status === "confirmed" && Date.parse(d.starts_at) > simdi;
  // Puanlanabilir geçmiş randevu rate_until'a kadar cihazda kalır (koçanda "Puan ver").
  const puanSon = !aktif && d.rate_until && Date.parse(d.rate_until) > simdi ? d.rate_until : null;
  useEffect(() => {
    if (puanSon) {
      randevuKaydet({
        jeton,
        salon: d.salon_name,
        salonSlug: d.salon_slug,
        baslangic: d.starts_at,
        tz: d.salon_timezone,
        puanSon,
      });
    } else if (aktif) {
      randevuKaydet({
        jeton,
        salon: d.salon_name,
        salonSlug: d.salon_slug,
        baslangic: d.starts_at,
        tz: d.salon_timezone,
      });
      // Yalnız randevu alınınca/değişince: bağlantıyı yeniden açmak "Kaldır"ı geri almasın.
      if (bildirim) sonSecimKaydet(d.salon_slug, { berber: d.barber_id, hizmetler: d.service_ids });
    } else {
      randevuUnut(jeton);
    }
  }, [aktif, puanSon, jeton, d.salon_name, d.salon_slug, d.starts_at, d.salon_timezone, d.barber_id, d.service_ids, bildirim]);

  function iptalEt() {
    setHata(null);
    baslat(async () => {
      const s = await randevuIptal(jeton).catch(() => ({ ok: false as const, hata: "BAGLANTI" }));
      if (!s.ok) return setHata(hataMetni(s.hata));
      // Aynı oturumda iptal: bilet "İptal edildi" damgasını bir kez vurur (marka-hareket.css).
      document.querySelector("[data-bilet]")?.setAttribute("data-iptal-an", "");
      setMod("gor");
      router.replace(`/randevu/${jeton}`);
      router.refresh();
    });
  }

  function degistir(yeni: string | null = an) {
    if (!yeni) return;
    setHata(null);
    baslat(async () => {
      const s = await randevuDegistir(jeton, yeni).catch(() => ({ ok: false as const, hata: "BAGLANTI" }));
      if (s.ok) {
        // Önce yeni bağlantı cihaza yazılır, sonra eskisi silinir: yönlendirme yarıda kalsa da kaybolmaz.
        randevuKaydet({ jeton: s.jeton, salon: d.salon_name, salonSlug: d.salon_slug, baslangic: yeni, tz: d.salon_timezone });
        randevuUnut(jeton);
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

  // Eylem düğmelerinin sırası (`--i`): hareket katmanı (F3) belirme gecikmesini buradan alır.
  const degistirilebilir = d.changeable && mod === "gor";
  const takvimIlk = degistirilebilir ? 2 : 0;

  // Onay anı yalnız yaklaşan, onaylı randevuda (sunucu bileti de aynı koşulla data-onay alır).
  const onay = aktif ? bildirim : null;

  return (
    <div className="mk-randevu" data-onay-kok={onay ?? undefined}>
      {onay && <OnayAni tur={onay} />}
      <div className="mk-randevu-ust">
        {bildirim === "yeni" && !iptalMi && (
          <p role="status" className="mk-alindi">
            <span aria-hidden="true" className="mk-alindi-isaret">
              ✓
            </span>
            {metin.yonet.basarili}
          </p>
        )}
        <h1 className="mk-baslik">
          {metin.yonet.baslik}
          {aktif && (
            <>
              {" "}
              <span className="mk-serif">{metin.yonet.biletSerif}</span>
            </>
          )}
        </h1>
      </div>

      <div className="mk-randevu-izgara flex flex-col gap-5">
        <div className="flex flex-col gap-4">
          {bilet}
          {aktif && <GeriSayim baslangic={d.starts_at} className="mk-kalan" />}
          {bildirim && !iptalMi && (
            <p
              data-bilet-bilgi
              role={bildirim === "degisti" ? "status" : undefined}
              className="mk-bilgi"
            >
              {bildirim === "yeni" ? metin.yonet.cihazaKaydedildi : metin.yonet.degisti}
            </p>
          )}
        </div>

        <div className="mk-eylemler">
          {hata && (
            <p role="alert" className="text-destructive">
              {hata}
            </p>
          )}

          {!d.changeable && !iptalMi && (
            <p className="mk-soluk">{aktif ? metin.yonet.kesimGecti : metin.yonet.degistirilemez}</p>
          )}

          {/* İptal edilen randevudan aynı salona yeni randevuya tek dokunuş. */}
          {iptalMi && (
            <div className="mk-hap-sira">
              <Link href={`/${d.salon_slug}/randevu`} className="mk-hap">
                <CalendarClock aria-hidden />
                {metin.yonet.yeniRandevu}
              </Link>
            </div>
          )}

          {degistirilebilir && (
            <div className="mk-hap-sira">
              <button
                type="button"
                data-bilet-eylem
                style={{ "--i": 0 } as CSSProperties}
                className="mk-hap"
                onClick={() => setMod("degistir")}
              >
                <CalendarClock aria-hidden />
                {metin.yonet.degistir}
              </button>
              <button
                type="button"
                data-bilet-eylem
                style={{ "--i": 1 } as CSSProperties}
                className="mk-hap mk-hap--tehlike"
                onClick={() => setMod("iptal")}
              >
                <X aria-hidden />
                {metin.yonet.iptalEt}
              </button>
            </div>
          )}

          {aktif && mod === "gor" && <TakvimDugmeleri detay={d} jeton={jeton} ilk={takvimIlk} />}
          {aktif && mod === "gor" && <WhatsappDugmeleri detay={d} ilk={takvimIlk + 2} />}

          {d.changeable && mod === "iptal" && (
            <div data-iptal-panel className="mk-iptal">
              <p className="mk-iptal-metin">{metin.yonet.iptalOnay}</p>
              <div className="mk-iptal-eylem">
                <Button variant="destructive" size="lg" className="mk-iptal-evet" bekliyor={bekliyor} onClick={iptalEt}>
                  {metin.yonet.evetIptal}
                </Button>
                <button type="button" className="mk-iptal-vazgec" onClick={() => setMod("gor")}>
                  {metin.yonet.vazgec}
                </button>
              </div>
            </div>
          )}

          {d.changeable && mod === "degistir" && (
            <div data-degistir className="mk-degistir">
              {/* Değişiklik gönderilirken saatler kilitli: çift dokunma ikinci isteği başlatmasın. */}
              <fieldset disabled={bekliyor} className="contents">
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
              </fieldset>
              {bekliyor && (
                <p role="status" className="mk-soluk">
                  {metin.akis.gonderiliyor}
                </p>
              )}
              <button type="button" className="mk-hap" onClick={() => setMod("gor")}>
                {metin.yonet.vazgec}
              </button>
            </div>
          )}
        </div>
      </div>

      {d.rate_until && (
        <div className="mk-randevu-puan">
          <YildizPuan
            jeton={jeton}
            tz={d.salon_timezone}
            simdi={simdi}
            rateUntil={d.rate_until}
            myStars={d.my_stars}
            canRate={d.can_rate}
          />
        </div>
      )}
    </div>
  );
}
