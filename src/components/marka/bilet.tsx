import type { CSSProperties } from "react";
import { metin } from "@/lib/metinler";
import { BerberDiregi } from "./berber-diregi";
import { MakasIkonu } from "./ikonlar";
import { Madalyon } from "./madalyon";
import { telefonGoster } from "@/lib/zaman";

export type BiletDurumu = "taslak" | "onayli" | "iptal" | "gecmis";

// Bilet: sitenin imza nesnesi (plan §3.4). Kâğıt her iki temada açık kalır; ekran görüntüsü
// paylaşılabilir olduğundan bilette ASLA yönetim jetonu, QR, müşteri adı/telefonu yok.
// Sunucu bileşeni; hareket yok (onay anı marka-hareket.css'te, data-* kancalarıyla).
export function Bilet({
  durum,
  madalyon,
  salonAdi,
  gun,
  tarih,
  saat,
  berber,
  hizmet,
  sure,
  fiyat,
  fiyatNotu,
  adres,
  telefon,
  onay,
}: {
  durum: BiletDurumu;
  // Madalyon yazısı (mevcut `yonet.durum` metinleri); taslakta yok.
  madalyon?: string;
  salonAdi: string;
  gun: string; // "Cumartesi"
  tarih: string; // "6 Aralık"
  saat: string; // "14:30"
  berber: string;
  hizmet: string;
  sure: string; // "30 dk"
  fiyat?: string | null;
  fiyatNotu?: string | null;
  adres?: string | null;
  telefon?: string | null;
  onay?: "yeni" | "degisti" | null;
}) {
  const halka = madalyon ? Array(3).fill(madalyon.toLocaleUpperCase("tr-TR")).join(" • ") + " • " : "";
  return (
    <article
      data-bilet
      data-durum={durum}
      data-onay={onay ?? undefined}
      aria-label={`${salonAdi}, ${gun} ${tarih} ${saat}`}
      className="mk-bilet"
    >
      <header data-tabela className="mk-bilet-bant">
        <p data-tabela-ad className="mk-bilet-salon">
          {salonAdi}
        </p>
        <BerberDiregi boyut="mini" isik={durum !== "iptal"} className="mk-bilet-direk" />
      </header>

      <div className="mk-bilet-govde">
        <p data-bilet-gun className="mk-bilet-gun">
          {gun}
        </p>
        <p className="mk-bilet-tarih">{tarih}</p>
        <div className="mk-bilet-saat-satir">
          <p className="mk-bilet-saat">
            <span className="sr-only">{saat}</span>
            <span aria-hidden="true" className="mk-bilet-haneler">
              {Array.from(saat).map((h, i) => (
                <span
                  key={i}
                  data-bilet-hane
                  style={{ "--i": i } as CSSProperties}
                  className={h === ":" ? "mk-bilet-hane mk-bilet-hane--iki" : "mk-bilet-hane"}
                >
                  {h}
                </span>
              ))}
            </span>
          </p>
          {madalyon && (
            <span data-bilet-madalyon className="mk-bilet-madalyon">
              <Madalyon as="span" boyut="kucuk" halka={halka} etiket={madalyon} />
            </span>
          )}
        </div>
        <dl className="mk-bilet-dl">
          <div>
            <dt>{metin.akis.berber}</dt>
            <dd>{berber}</dd>
          </div>
          <div>
            <dt>{metin.akis.hizmet}</dt>
            <dd>{hizmet}</dd>
          </div>
          <div className="mk-bilet-dl-cift">
            <div>
              <dt>{metin.akis.sureEtiketi}</dt>
              <dd>{sure}</dd>
            </div>
            {fiyat && (
              <div>
                <dt>{metin.akis.fiyat}</dt>
                <dd>{fiyat}</dd>
              </div>
            )}
          </div>
        </dl>
        {fiyatNotu && <p className="mk-bilet-not">{fiyatNotu}</p>}
      </div>

      <div data-bilet-kesik aria-hidden="true" className="mk-bilet-kesik">
        <span className="mk-bilet-kesik-cizgi" />
        <span data-bilet-makas className="mk-bilet-makas">
          <MakasIkonu />
        </span>
      </div>

      <div data-bilet-kocan className="mk-bilet-kocan">
        {adres || telefon ? (
          <dl className="mk-bilet-kocan-dl">
            {adres && (
              <div>
                <dt>{metin.yonet.adres}</dt>
                <dd>{adres}</dd>
              </div>
            )}
            {telefon && (
              <div>
                <dt>{metin.yonet.telefon}</dt>
                <dd>
                  <a href={`tel:${telefon.replace(/\s/g, "")}`} className="mk-bilet-tel">
                    {telefonGoster(telefon)}
                  </a>
                </dd>
              </div>
            )}
          </dl>
        ) : null}
      </div>
    </article>
  );
}
