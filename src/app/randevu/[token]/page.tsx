import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import { metin } from "@/lib/metinler";
import { randevuDetayGetir, type RandevuDetay } from "@/lib/veri";
import { fiyatEtiketi, saatEtiketi, simdiMs } from "@/lib/zaman";
import "@/components/marka/bilet-modlar.css";
import { MarkaKok } from "@/components/marka/marka-kok";
import { Bilet, type BiletDurumu } from "@/components/marka/bilet";
import { RandevuYonet } from "./randevu-yonet";
import { RandevuUnut } from "./randevu-unut";
import { IskeletBilet } from "./iskelet-bilet";

export const metadata = { title: metin.yonet.baslik, robots: { index: false, follow: false } };

// Bilet metinleri salon saat diliminde: "Cumartesi", "6 Aralık", "14:30".
function biletTarihi(iso: string, tz: string) {
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("tr-TR", { timeZone: tz, ...o }).format(new Date(iso));
  return { gun: f({ weekday: "long" }), tarih: f({ day: "numeric", month: "long" }), saat: saatEtiketi(iso, tz) };
}

function biletDurumu(d: RandevuDetay, simdi: number): BiletDurumu {
  if (d.status === "cancelled") return "iptal";
  if (d.status === "confirmed" && Date.parse(d.starts_at) > simdi) return "onayli";
  return "gecmis";
}

async function Icerik({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const d = await randevuDetayGetir(token);
  if (!d) {
    return (
      <>
        <RandevuUnut jeton={token} />
        <div data-bilet-bos className="mk-bulunamadi">
          <p>{metin.yonet.bulunamadi}</p>
        </div>
      </>
    );
  }
  const simdi = simdiMs();
  const bildirim = sp.yeni ? "yeni" : sp.degisti ? "degisti" : null;
  const durum = biletDurumu(d, simdi);
  const t = biletTarihi(d.starts_at, d.salon_timezone);
  const dk = Math.round((Date.parse(d.ends_at) - Date.parse(d.starts_at)) / 60_000);
  return (
    <RandevuYonet
      jeton={token}
      detay={d}
      simdi={simdi}
      bildirim={bildirim}
      bilet={
        // `bilet` VT adı: akış taslağı → iskelet → gerçek bilet tek nesne gibi morf eder (plan §3.3).
        <ViewTransition name="bilet" share="bilet-morf" default="none">
          <Bilet
            durum={durum}
            madalyon={metin.yonet.durum[d.status]}
            salonAdi={d.salon_name}
            gun={t.gun}
            tarih={t.tarih}
            saat={t.saat}
            berber={d.barber_name}
            hizmet={d.service_name}
            sure={metin.salon.dakika(dk)}
            fiyat={d.price !== null ? fiyatEtiketi(Number(d.price)) : null}
            adres={d.salon_address}
            telefon={d.salon_phone}
            onay={durum === "onayli" ? bildirim : null}
          />
        </ViewTransition>
      }
    />
  );
}

export default function RandevuYonetSayfasi({ params, searchParams }: PageProps<"/randevu/[token]">) {
  return (
    <MarkaKok sayfa="bilet" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-5 pb-10 pt-3 lg:px-8">
      <Link href="/" className="mk-geri self-start">
        ← {metin.genel.anaSayfa}
      </Link>
      <Suspense fallback={<IskeletBilet />}>
        <Icerik params={params} searchParams={searchParams} />
      </Suspense>
    </MarkaKok>
  );
}
