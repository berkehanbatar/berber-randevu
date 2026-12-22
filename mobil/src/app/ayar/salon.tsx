import { useState } from "react";
import { Bolum, Dugme, Ekran, Girdi, Kart, Secenekler, Sorgu, Uyari, Yazi } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { haritaLinkiGecerli, hataMetni, metin, telefonGoster, telefonuNormalle } from "@/site";
import { useEylem, useSalonBilgisi } from "@/veri/kancalar";
import { PanelHatasi, type SalonBilgisi } from "@/veri/tipler";

const sure = (d: number) => (d === 0 ? "Yok" : d < 60 ? `${d} dk` : d === 1440 ? "1 gün" : `${d / 60} saat`);
const secenek = (l: number[], v: number, ad: (n: number) => string) => [...new Set([...l, v])].sort((a, b) => a - b).map((n) => ({ deger: n, ad: ad(n) }));

export default function SalonEkrani() {
  const s = useSalonBilgisi();
  return <Ekran><Sorgu s={s}>{s.data ? <Form b={s.data} /> : null}</Sorgu></Ekran>;
}
function Form({ b }: { b: SalonBilgisi }) {
  const { kaynak, salon } = usePanel();
  const m = metin.panel.salonBilgi;
  const [f, setF] = useState({ ad: b.name, tel: b.phone ? telefonGoster(b.phone) : "", not: b.notice ?? "", hakkinda: b.about ?? "", ufuk: b.booking_horizon_days, on: b.min_notice_minutes, kesim: b.cancel_cutoff_minutes });
  const [k, setK] = useState({ adres: b.address ?? "", il: b.city, harita: b.maps_url ?? "" });
  const y = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const kaydet = useEylem(async () => {
    const ad = f.ad.trim().replace(/\s+/g, " ");
    const tel = f.tel.trim() ? telefonuNormalle(f.tel) : null;
    if (ad.length < 2) throw new PanelHatasi("AD", "Salon adı en az 2 karakter olmalı.");
    if (f.tel.trim() && !tel) throw new PanelHatasi("INVALID_PHONE", hataMetni("INVALID_PHONE"));
    await kaynak.salonKaydet(salon.id, { name: ad, phone: tel, notice: f.not.trim().replace(/\s+/g, " ") || null, about: f.hakkinda.trim().replace(/\n{3,}/g, "\n\n") || null, booking_horizon_days: f.ufuk, min_notice_minutes: f.on, cancel_cutoff_minutes: f.kesim });
  }, { tazele: ["salon", "ben"], mesaj: "Salon bilgileri kaydedildi." });
  const konum = useEylem(async () => {
    const il = k.il.trim().replace(/\s+/g, " "), adres = k.adres.trim().replace(/\s+/g, " "), h = metin.panel.salonKonum.hata;
    if (il.length < 2 || il.length > 60) throw new PanelHatasi("INVALID_CITY", h.INVALID_CITY);
    if (k.harita.trim() && !haritaLinkiGecerli(k.harita.trim())) throw new PanelHatasi("INVALID_MAPS_URL", h.INVALID_MAPS_URL);
    await kaynak.konumKaydet(salon.id, { address: adres || null, city: il, maps_url: k.harita.trim() || null });
  }, { tazele: ["salon"], mesaj: "Konum kaydedildi." });
  return (
    <>
      <Uyari tur="vurgu" metin={`${m.aciklama} ${m.kisisel}`} />
      <Kart>
        <Girdi ad={m.ad} value={f.ad} onChangeText={(ad) => y({ ad })} maxLength={100} />
        <Girdi ad={m.telefon} value={f.tel} onChangeText={(tel) => y({ tel })} keyboardType="phone-pad" maxLength={20} aciklama={m.telefonAciklama} />
        <Girdi ad={m.not} value={f.not} onChangeText={(not) => y({ not })} maxLength={200} placeholder={m.notIpucu} />
        <Girdi ad={m.hakkinda} value={f.hakkinda} onChangeText={(hakkinda) => y({ hakkinda })} maxLength={1000} multiline placeholder={m.hakkindaIpucu} />
      </Kart>
      <Bolum ad="Randevu kuralları" />
      <Kart>
        <Yazi boy="kucuk" kalin>{m.ufuk}</Yazi>
        <Secenekler kaydir secili={f.ufuk} sec={(ufuk) => y({ ufuk })} liste={secenek([7, 14, 21, 30, 45, 60, 90], f.ufuk, (n) => `${n} gün`)} />
        <Yazi boy="kucuk" kalin>İnternetten en az ne kadar önce alınabilir</Yazi>
        <Secenekler kaydir secili={f.on} sec={(on) => y({ on })} liste={secenek([0, 15, 30, 60, 120, 180, 1440], f.on, sure)} />
        <Yazi boy="kucuk" kalin>Müşteri ne kadar kalana dek iptal edebilir</Yazi>
        <Secenekler kaydir secili={f.kesim} sec={(kesim) => y({ kesim })} liste={secenek([0, 30, 60, 120, 180, 360, 720, 1440], f.kesim, sure)} />
      </Kart>
      <Dugme ad="Kaydet" bekliyor={kaydet.isPending} bas={() => kaydet.mutate(undefined)} />
      <Bolum ad="Konum" />
      <Kart>
        <Girdi ad="Adres" value={k.adres} onChangeText={(adres) => setK({ ...k, adres })} maxLength={300} multiline />
        <Girdi ad="İl" value={k.il} onChangeText={(il) => setK({ ...k, il })} maxLength={60} />
        <Girdi ad="Google Haritalar bağlantısı" value={k.harita} onChangeText={(harita) => setK({ ...k, harita })} maxLength={500} autoCapitalize="none" autoCorrect={false} keyboardType="url" aciklama="Haritalar'da Paylaş → Bağlantıyı kopyala." />
        <Dugme ad="Konumu kaydet" bekliyor={konum.isPending} bas={() => konum.mutate(undefined)} />
      </Kart>
    </>
  );
}
