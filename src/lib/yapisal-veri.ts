// Yapısal veri (schema.org JSON-LD): arama motorları ve yapay zekâ yanıt motorları (AEO) salonun
// adını, adresini, telefonunu, açık saatlerini ve fiyat aralığını sayfayı yorumlamadan okur.
// Puan (aggregateRating) bilerek yok: Google, işletmenin kendi sitesinde toplanan puanı yerel
// işletme için kabul etmez. Berber kişileri (ad, fotoğraf) da yok: kişisel veri gereğinden fazla yayılmasın.
import { metin } from "@/lib/metinler";
import { mutlakAdres, SITE_ADRESI } from "@/lib/site";
import { salonFotoAdresi } from "@/lib/foto";
import type { SalonVerisi } from "@/lib/veri";

const GUNLER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// "0545 854 08 11" → "+90 545 854 08 11" (uluslararası biçim; başka biçimde dokunma)
function uluslararasiTelefon(tel: string): string {
  const t = tel.trim();
  return /^0\d/.test(t) ? `+90 ${t.slice(1)}` : t;
}

const saat = (s: string) => s.slice(0, 5);

// Aynı açılış/kapanış saatine sahip günleri tek kayıtta topla.
function acikSaatler(saatler: SalonVerisi["saatler"]) {
  const gruplar = new Map<string, string[]>();
  for (const s of [...saatler].sort((a, b) => a.weekday - b.weekday)) {
    const k = `${saat(s.opens)}-${saat(s.closes)}`;
    const gun = GUNLER[s.weekday - 1];
    if (!gun) continue;
    gruplar.set(k, [...(gruplar.get(k) ?? []), gun]);
  }
  return [...gruplar].map(([k, gunler]) => {
    const [opens, closes] = k.split("-");
    return { "@type": "OpeningHoursSpecification", dayOfWeek: gunler, opens, closes };
  });
}

export function salonYapisalVerisi(veri: SalonVerisi) {
  const { salon, hizmetler, fiyatlar, saatler, fotolar } = veri;
  const url = mutlakAdres(`/${salon.slug}`);
  // Hizmet başına en düşük fiyat (berbere göre değişir: "başlayan fiyat")
  const enDusuk = new Map<string, number>();
  for (const f of fiyatlar) {
    const v = enDusuk.get(f.service_id);
    if (v === undefined || f.price < v) enDusuk.set(f.service_id, f.price);
  }
  const tumFiyatlar = [...fiyatlar.map((f) => f.price)];
  const teklifler = hizmetler
    .filter((h) => enDusuk.has(h.id))
    .map((h) => ({
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: h.name },
      priceSpecification: {
        "@type": "PriceSpecification",
        minPrice: enDusuk.get(h.id),
        priceCurrency: "TRY",
      },
    }));
  return {
    "@context": "https://schema.org",
    "@type": "HairSalon",
    "@id": `${url}#salon`,
    name: salon.name,
    url,
    description: salon.about || metin.seo.salonAciklama(salon.name, salon.city, salon.address),
    telephone: salon.phone ? uluslararasiTelefon(salon.phone) : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: salon.address || undefined,
      addressLocality: salon.city,
      addressCountry: "TR",
    },
    hasMap: salon.maps_url || undefined,
    image: fotolar.length ? fotolar.slice(0, 3).map(salonFotoAdresi) : undefined,
    openingHoursSpecification: saatler.length ? acikSaatler(saatler) : undefined,
    priceRange: tumFiyatlar.length
      ? `₺${Math.min(...tumFiyatlar)}–₺${Math.max(...tumFiyatlar)}`
      : undefined,
    currenciesAccepted: "TRY",
    hasOfferCatalog: teklifler.length
      ? { "@type": "OfferCatalog", name: metin.seo.hizmetKatalogu, itemListElement: teklifler }
      : undefined,
    potentialAction: {
      "@type": "ReserveAction",
      target: { "@type": "EntryPoint", urlTemplate: mutlakAdres(`/${salon.slug}/randevu`) },
      result: { "@type": "Reservation", name: metin.seo.randevuBaslik(salon.name) },
    },
    isPartOf: { "@id": `${SITE_ADRESI}/#website` },
  };
}

export function siteYapisalVerisi() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_ADRESI}/#website`,
        name: metin.site.ad,
        url: `${SITE_ADRESI}/`,
        description: metin.seo.anaAciklama,
        inLanguage: "tr-TR",
        publisher: { "@id": `${SITE_ADRESI}/#kurulus` },
      },
      {
        "@type": "Organization",
        "@id": `${SITE_ADRESI}/#kurulus`,
        name: metin.site.ad,
        url: `${SITE_ADRESI}/`,
      },
    ],
  };
}

export function sssYapisalVerisi() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: "tr-TR",
    mainEntity: metin.sss.sorular.map(({ s, c }) => ({
      "@type": "Question",
      name: s,
      acceptedAnswer: { "@type": "Answer", text: c },
    })),
  };
}

// <script type="application/ld+json"> içeriği: "<" kaçırılır (Next json-ld rehberi; XSS'e karşı).
export const jsonLdMetni = (veri: object) => JSON.stringify(veri).replace(/</g, "\\u003c");
