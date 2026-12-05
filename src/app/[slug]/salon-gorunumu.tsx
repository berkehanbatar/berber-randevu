import { Suspense } from "react";
import { MapPin, MessageCircle, Phone } from "lucide-react";
import { metin } from "@/lib/metinler";
import type { SalonVerisi } from "@/lib/veri";
import { fiyatEtiketi, telefonGoster } from "@/lib/zaman";
import { aralik } from "@/lib/fiyat";
import { MarkaDugme } from "@/components/marka/marka-dugme";
import { SalonTabelasi } from "@/components/marka/tabela";
import { FiyatListesi } from "@/components/marka/fiyat-listesi";
import { BerberKarti } from "@/components/marka/berber-karti";
import { GuvenSatiri } from "@/components/guven-satiri";
import { Randevularim } from "@/components/randevularim";
import { PaylasDugmesi } from "./paylas-dugmesi";
import { SalonLamba } from "./salon-lamba";
import { SalonPuani } from "./salon-puani";
import { SalonSaatleri } from "./salon-saatleri";
import { SalonGalerisi } from "./salon-galerisi";
import { TekrarAl } from "./tekrar-al";
import { IlkBosEtiket, IlkBosSaglayici } from "./ilk-bos-saat";
import { YapiskanCagri } from "./yapiskan-cagri";
import { whatsappAdresi, whatsappNumarasi } from "@/lib/paylasim";
import { haritaLinkiGecerli } from "@/lib/harita-linki";
import { salonFotoAdresi } from "@/lib/foto";
// Salonun herkese açık görünümü. Salon sayfası (/[slug]) ve paneldeki önizleme (/panel/onizleme)
// aynı görünümü kullanır. Önizlemede salon yayında değil: randevu düğmeleri, puan, cihazdaki
// randevular, "tekrar al" ve ilk boş saat gösterilmez.
export function SalonGorunumu({
  veri,
  onizleme,
}: {
  veri: SalonVerisi;
  onizleme?: { geriHref: string; geriEtiket: string };
}) {
  const { salon, kategoriler, hizmetler, berberler, fiyatlar, saatler, cakismalar, fotolar } = veri;
  // Yalnız bağlantı: harita gömülmez (ziyaretçi IP'si üçüncü tarafa gitmesin), tıklayan kendisi açar.
  const waNumara = whatsappNumarasi(salon.phone);
  // Sahibin girdiği Haritalar linki (veritabanı CHECK'i + haritaLinkiGecerli: yalnız https Google
  // Haritalar) varsa o, yoksa ad + adres + il araması.
  const yolTarifi =
    salon.maps_url && haritaLinkiGecerli(salon.maps_url)
      ? salon.maps_url
      : salon.address
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${salon.name}, ${salon.address}, ${salon.city}`)}`
        : null;
  const fiyatMetni = (id: string) => {
    const a = aralik(fiyatlar.filter((f) => f.service_id === id).map((f) => f.price));
    if (!a) return "";
    return a.en === a.enCok ? fiyatEtiketi(a.en) : `${fiyatEtiketi(a.en)}–${fiyatEtiketi(a.enCok)}`;
  };
  const randevuYolu = `/${salon.slug}/randevu`;
  // Randevu verebilen berberler (en az bir hizmete fiyat girmiş olan)
  const randevuVeren = new Set(fiyatlar.map((f) => f.barber_id));
  const doluKategoriler = kategoriler.filter((k) => hizmetler.some((h) => h.category_id === k.id));

  const gruplar = doluKategoriler.map((k) => ({
    id: k.id,
    ad: k.name,
    satirlar: hizmetler.filter((h) => h.category_id === k.id).map((h) => ({ id: h.id, ad: h.name, fiyat: fiyatMetni(h.id) })),
  }));

  return (
    <>
      <SalonTabelasi
        boyut="buyuk"
        ad={salon.name}
        slug={salon.slug}
        sehir={salon.city}
        adres={salon.address}
        telefon={salon.phone}
        geriHref={onizleme?.geriHref ?? "/"}
        geriEtiket={onizleme?.geriEtiket ?? metin.genel.anaSayfa}
        lamba={saatler.length > 0 ? <SalonLamba saatler={saatler} tz={salon.timezone} /> : null}
        puan={
          onizleme ? null : (
            <Suspense fallback={null}>
              <SalonPuani salonId={salon.id} sehir={salon.city} />
            </Suspense>
          )
        }
        cagri={onizleme ? null : <MarkaDugme href={randevuYolu}>{metin.salon.randevuAl}</MarkaDugme>}
        kapak={salon.cover_path ? salonFotoAdresi(salon.cover_path) : fotolar[0] ? salonFotoAdresi(fotolar[0]) : null}
      />

      <div className="mk-salon">
        <div className="flex flex-col gap-3">
          <div className="mk-cip-sira">
            <PaylasDugmesi baslik={salon.name} />
            {yolTarifi && (
              <a data-cip href={yolTarifi} target="_blank" rel="noopener noreferrer" className="mk-cip">
                <MapPin aria-hidden />
                {metin.salon.yolTarifi}
              </a>
            )}
            {waNumara && (
              <a
                data-cip
                href={whatsappAdresi(waNumara, metin.salon.whatsappMesaji)}
                target="_blank"
                rel="noopener noreferrer"
                className="mk-cip"
              >
                <MessageCircle aria-hidden />
                {metin.salon.whatsapp}
              </a>
            )}
          </div>
          <GuvenSatiri />
        </div>

        {!onizleme && (
          <>
            <Randevularim salonSlug={salon.slug} />
            <TekrarAl
              salonSlug={salon.slug}
              berberler={berberler}
              hizmetler={hizmetler}
              fiyatlar={fiyatlar}
              cakismalar={cakismalar}
            />
          </>
        )}

        {salon.notice && (
          <aside data-salon-not className="mk-not">
            <p className="mk-not-baslik">{metin.salon.salondanNot}</p>
            <p>{salon.notice}</p>
          </aside>
        )}

        {/* Berberler hizmetlerden önce: karta dokunmak en kısa yol. */}
        <section data-bolum="berberler" className="mk-bolum">
          <h2 className="mk-h2">
            {metin.salon.berberler} <span className="mk-serif">{metin.salon.berberlerSerif}</span>
          </h2>
          {berberler.length === 0 && <p className="mk-soluk">{metin.salon.berberYok}</p>}
          <IlkBosSarmal slug={salon.slug} tz={salon.timezone} kapali={!!onizleme}>
          <ul className="mk-vitrin">
            {berberler.map((b) => (
              <li key={b.id}>
                {/* Karta dokunmak o berberle randevu akışını açar (hizmet adımından başlar). */}
                <BerberKarti
                  id={b.id}
                  ad={b.name}
                  unvan={b.title}
                  yol={b.photo_path}
                  href={!onizleme && randevuVeren.has(b.id) ? `${randevuYolu}?berber=${b.id}` : undefined}
                  eylem={metin.salon.randevuAl}
                  ek={!onizleme && randevuVeren.has(b.id) ? <IlkBosEtiket id={b.id} /> : undefined}
                />
              </li>
            ))}
          </ul>
          </IlkBosSarmal>
        </section>

        <section data-bolum="hizmetler" className="mk-hizmetler">
          <h2 className="mk-h2">{metin.salon.hizmetler}</h2>
          {gruplar.length === 0 && <p className="mk-soluk">{metin.salon.hizmetYok}</p>}
          <FiyatListesi gruplar={gruplar} />
          <p className="mk-soluk mk-kucuk">{metin.salon.sureNotu}</p>
        </section>

        {fotolar.length > 0 && (
          <section data-bolum="galeri" className="mk-bolum">
            <h2 className="mk-h2">
              {metin.salon.galeri} <span className="mk-serif">{metin.salon.galeriSerif}</span>
            </h2>
            <SalonGalerisi adresler={fotolar.map(salonFotoAdresi)} salonAdi={salon.name} />
          </section>
        )}

        {salon.about && (
          <section data-bolum="hakkinda" className="mk-bolum">
            <h2 className="mk-h2">{metin.salon.hakkinda}</h2>
            <p className="mk-hakkinda">{salon.about}</p>
          </section>
        )}
        {saatler.length > 0 && <SalonSaatleri saatler={saatler} tz={salon.timezone} />}

        {(salon.address || salon.phone) && (
          <section data-bolum="iletisim" className="mk-bolum">
            <h2 className="mk-h2">{metin.salon.iletisim}</h2>
            <dl className="mk-iletisim">
              {salon.address && (
                <div className="mk-iletisim-satir">
                  <dt>{metin.salon.iletisimAdres}</dt>
                  <dd>
                    <span>
                      {salon.address}
                      {salon.city ? `, ${salon.city}` : ""}
                    </span>
                    {yolTarifi && (
                      <a href={yolTarifi} target="_blank" rel="noopener noreferrer" className="mk-iletisim-baglanti">
                        <MapPin aria-hidden />
                        {metin.salon.yolTarifi}
                      </a>
                    )}
                  </dd>
                </div>
              )}
              {salon.phone && (
                <div className="mk-iletisim-satir">
                  <dt>{metin.salon.iletisimTelefon}</dt>
                  <dd>
                    <span className="mk-iletisim-tel">{telefonGoster(salon.phone)}</span>
                    <span className="mk-iletisim-baglantilar">
                      <a href={`tel:${salon.phone.replace(/\s/g, "")}`} className="mk-iletisim-baglanti">
                        <Phone aria-hidden />
                        {metin.salon.iletisimAra}
                      </a>
                      {waNumara && (
                        <a
                          href={whatsappAdresi(waNumara, metin.salon.whatsappMesaji)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mk-iletisim-baglanti"
                        >
                          <MessageCircle aria-hidden />
                          {metin.salon.whatsapp}
                        </a>
                      )}
                    </span>
                  </dd>
                </div>
              )}
            </dl>
          </section>
        )}
      </div>

      {/* Uzun sayfanın sonunda ikinci çağrı: tabela düğmesi ekrandan çıkınca belirir; JS yoksa hep görünür. */}
      {!onizleme && (
        <YapiskanCagri>
          <MarkaDugme href={randevuYolu}>{metin.salon.randevuAl}</MarkaDugme>
        </YapiskanCagri>
      )}
    </>
  );
}

// Önizlemede ilk boş saat sorgulanmaz (yayında olmayan salonda boş saat yok).
function IlkBosSarmal({ slug, tz, kapali, children }: { slug: string; tz: string; kapali: boolean; children: React.ReactNode }) {
  if (kapali) return <>{children}</>;
  return (
    <IlkBosSaglayici slug={slug} tz={tz}>
      {children}
    </IlkBosSaglayici>
  );
}
