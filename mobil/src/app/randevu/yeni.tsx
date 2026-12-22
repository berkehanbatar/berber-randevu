import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { HizmetSecimi, KuaforSecimi, SaatSecici, saatUyarisi } from "@/bilesen/randevu";
import { Bolum, Dugme, Ekran, Girdi, Kart, Onay, Satir, Sorgu, Uyari, Yazi, hataMesaji, sor, titre } from "@/bilesen/ui";
import { musteriAra, musteriler } from "@/lib/hesap";
import { onayMetni } from "@/lib/mesaj";
import { seritGoster } from "@/lib/serit";
import { mesajYaz } from "@/lib/ulas";
import { usePanel } from "@/oturum";
import { berberToplami, dakika, fiyatEtiketi, gunAnahtari, gunBaslangici, gunEtiketi, hataMetni, metin, telefonGoster, telefonuNormalle } from "@/site";
import { useBenimKuaforler, useGecmis, useHizmetler, useSaatler } from "@/veri/kancalar";
import { useQueryClient } from "@tanstack/react-query";

export default function YeniRandevu() {
  const { kaynak, salon } = usePanel();
  const router = useRouter();
  const qc = useQueryClient();
  const p = useLocalSearchParams<{ kuafor?: string; gun?: string; saat?: string; ad?: string; tel?: string }>();
  const { liste } = useBenimKuaforler();
  const h = useHizmetler();
  const s = useSaatler();
  const g = useGecmis();
  const [hizmetler, setHizmetler] = useState<string[]>([]);
  const [kuaforSec, setKuafor] = useState<string | null>(p.kuafor ?? null);
  const [gun, setGun] = useState(p.gun ?? gunAnahtari(new Date(), salon.timezone));
  const [saat, setSaat] = useState<string | null>(p.saat ?? null);
  const [ad, setAd] = useState(p.ad ?? "");
  const [tel, setTel] = useState(p.tel ? telefonGoster(p.tel) : "");
  const [oneri, setOneri] = useState(false);
  const [okudum, setOkudum] = useState(false);
  const [hata, setHata] = useState("");
  const [bekliyor, setBekliyor] = useState(false);

  const kuafor = kuaforSec ?? (liste.length === 1 ? liste[0].id : null);
  const kisiler = useMemo(() => (g.data ? musteriler(g.data, Date.now()) : []), [g.data]);
  const oneriler = oneri && (ad.trim().length >= 2 || tel.replace(/\D/g, "").length >= 3) ? musteriAra(kisiler, ad.trim().length >= 2 ? ad : tel).slice(0, 4) : [];
  const numara = telefonuNormalle(tel);
  const bilinen = numara ? kisiler.find((k) => k.telefon === numara) : undefined;
  const toplam = kuafor && h.data && hizmetler.length ? berberToplami(h.data.fiyatlar, kuafor, hizmetler) : null;
  const t = metin.panel.takvim;

  const kaydet = async () => {
    const kod = !hizmetler.length ? "SERVICE_REQUIRED" : !kuafor ? "BARBER_NOT_FOUND" : toplam === null ? "BARBER_NOT_OFFERING" : !saat ? "" : ad.trim().length < 2 ? "INVALID_NAME" : tel.trim() && !numara ? "INVALID_PHONE" : "tamam";
    if (kod !== "tamam") {
      titre("hata");
      return setHata(!kod ? "Bir saat seç." : kod === "BARBER_NOT_FOUND" ? "Kuaför seç." : hataMetni(kod));
    }
    if (!okudum) return setHata("Bilgilendirmeyi müşteriye okuduğunu işaretle.");
    setHata("");
    const uyari = s.data && saatUyarisi(s.data, kuafor!, gun, dakika(saat!), salon.timezone);
    if (uyari && !(await sor("Yine de eklensin mi?", uyari, "Yine de ekle"))) return;
    setBekliyor(true);
    try {
      await kaynak.randevuEkle({ hizmetler, kuafor: kuafor!, gun, saat: saat!, ad, telefon: tel });
      titre("iyi");
      await qc.invalidateQueries({ queryKey: ["randevular"] });
      const iso = new Date(Date.parse(gunBaslangici(gun, salon.timezone)) + dakika(saat!) * 60_000).toISOString();
      const e = gunEtiketi(gun);
      // Soru pencere kapanmadan sorulur: iOS kapanan pencerenin üstünde uyarı göstermeyebilir.
      const yazilsin = numara && (await sor("Randevu eklendi", `${ad.trim()}, ${e.tarih} ${e.gun} ${saat}. Müşteriye hazır mesajla haber vermek ister misin?`, "Mesajı aç"));
      router.back();
      if (!numara) seritGoster(`Randevu eklendi: ${e.tarih} ${e.gun} ${saat}`);
      if (yazilsin) mesajYaz(numara, onayMetni(ad, iso, salon.timezone, salon.name, Date.now()));
    } catch (e) {
      titre("hata");
      setHata(hataMesaji(e));
      void qc.invalidateQueries({ queryKey: ["randevular"] });
    } finally {
      setBekliyor(false);
    }
  };

  return (
    <Ekran>
      <Sorgu s={h}>
        <Bolum ad="Müşteri" />
        <Kart>
          <Girdi ad="Ad soyad" value={ad} onChangeText={(v) => { setAd(v); setOneri(true); }} textContentType="none" autoComplete="off" autoCapitalize="words" maxLength={100} returnKeyType="next" />
          <Girdi ad="Telefon (isteğe bağlı)" value={tel} onChangeText={(v) => { setTel(v); setOneri(true); }} keyboardType="phone-pad" textContentType="none" autoComplete="off" maxLength={20} placeholder="0532 123 45 67" />
          {oneriler.length ? (
            <Kart bosluksuz>
              {oneriler.map((k, i) => (
                <Satir key={k.telefon} ad={k.ad} alt={`${telefonGoster(k.telefon)} · ${k.gelen} geliş`} son={i === oneriler.length - 1} bas={() => { setAd(k.ad === "—" ? "" : k.ad); setTel(telefonGoster(k.telefon)); setOneri(false); }} />
              ))}
            </Kart>
          ) : null}
          {bilinen && bilinen.gelmeyen > 0 ? <Uyari metin={`Bu numara son 13 ayda ${bilinen.gelmeyen} randevuya gelmedi (${bilinen.gelen} geliş).`} /> : null}
        </Kart>
        <Bolum ad="Hizmet" />
        {h.data ? <HizmetSecimi veri={h.data} kuaforIdleri={liste.map((k) => k.id)} secili={hizmetler} degis={setHizmetler} /> : null}
        {liste.length > 1 ? (
          <>
            <Bolum ad="Kuaför" />
            <KuaforSecimi veri={h.data} hizmetler={hizmetler} secili={kuafor} sec={(k) => { setKuafor(k); if (!p.saat) setSaat(null); }} />
          </>
        ) : null}
        <Bolum ad="Zaman" />
        {kuafor ? <SaatSecici kuafor={kuafor} gun={gun} saat={saat} gunSec={(v) => { setGun(v); setSaat(null); }} saatSec={setSaat} /> : <Yazi renk="soluk" boy="kucuk">Önce kuaför seç.</Yazi>}
        <Kart>
          <Yazi boy="kucuk" kalin>{t.sozluMetinBaslik}</Yazi>
          <Yazi boy="kucuk" renk="soluk">{t.sozluMetin}</Yazi>
          <Onay metin={t.sozluOnay} acik={okudum} degis={setOkudum} />
        </Kart>
        {hata ? <Uyari tur="hata" metin={hata} /> : null}
        <Dugme ad={toplam !== null ? `Randevuyu ekle · ${fiyatEtiketi(toplam)}` : "Randevuyu ekle"} bas={() => void kaydet()} bekliyor={bekliyor} />
      </Sorgu>
    </Ekran>
  );
}
