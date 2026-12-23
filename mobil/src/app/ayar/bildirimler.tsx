import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking } from "react-native";
import { EN_ERKEN_DK, ayarDuyur } from "@/bilesen/esitleyici";
import { Anahtar, Bolum, Dugme, Ekran, Kart, Onay, Secenekler, Uyari, Yazi, Yukleniyor, bilgiVer, hataMesaji, titre } from "@/bilesen/ui";
import { ayarOku, ayarYaz, cihaziKapat, cihaziKaydet, izinIste, type AyarKaydi } from "@/lib/bildirim";
import { canliEsitle, canliVar } from "@/lib/canli";
import { canliDurum } from "@/lib/hesap";
import { usePanel } from "@/oturum";
import { MOBIL_RIZA } from "@/site";
import { useBenimKuaforler, useRandevular } from "@/veri/kancalar";
import type { BildirimAyari } from "@/veri/tipler";

export default function Bildirimler() {
  const { kaynak, salon, sahip, ben } = usePanel();
  const router = useRouter();
  const { liste } = useBenimKuaforler();
  const r = useRandevular();
  const [k, setK] = useState<AyarKaydi | null>(null);
  const [riza, setRiza] = useState(false);
  const [bekliyor, setBekliyor] = useState(false);
  useEffect(() => void ayarOku(ben.kullaniciId).then(setK), [ben.kullaniciId]);
  if (!k) return <Yukleniyor />;

  const uygula = async (acik: boolean, ayar: BildirimAyari, yeniRiza = false) => {
    setBekliyor(true);
    try {
      if (acik) await cihaziKaydet(kaynak, salon.id, ayar);
      else await cihaziKapat(kaynak);
      await ayarYaz(acik, ayar, ben.kullaniciId, yeniRiza);
      const y = { acik, ayar };
      setK(y);
      ayarDuyur(y);
      titre("iyi");
    } catch (e) {
      titre("hata");
      bilgiVer(acik ? "Bildirim ayarı kaydedilemedi" : "Bildirimler kapatılamadı", hataMesaji(e));
    } finally {
      setBekliyor(false);
    }
  };
  const ac = async () => {
    const s = await izinIste();
    if (s === "desteksiz") return bilgiVer("Bu cihazda desteklenmiyor", "Bildirim ve geri sayım iPhone uygulamasında çalışır.");
    if (s === "izin-yok") return bilgiVer("Bildirim izni kapalı", "Ayarlar → Kuaför Paneli → Bildirimler'den izin ver, sonra tekrar dene.");
    await uygula(true, k.ayar, true);
  };
  const degis = (p: Partial<BildirimAyari>) => void uygula(true, { ...k.ayar, ...p });
  const goster = async () => {
    const kapsam = k.ayar.kuafor ? [k.ayar.kuafor] : liste.map((x) => x.id);
    const d = canliDurum(r.data ?? [], Date.now(), salon.timezone, EN_ERKEN_DK, (id) => liste.find((x) => x.id === id)?.name ?? "", kapsam);
    if (!d) return bilgiVer("Yaklaşan randevu yok", "Önümüzdeki 8 saatte randevu olunca gösterebilirsin.");
    await canliEsitle(d, (tur, jeton, durum) => { if (!kaynak.demo) void import("@/lib/bildirim").then(async (m) => kaynak.canliBildir(await m.cihazAnahtari(), tur, jeton?.toLowerCase() ?? null, durum)).catch(() => {}); }, true);
    bilgiVer("Geri sayım başlatıldı", "Telefonu kilitleyince sayacı görürsün. Görünmüyorsa Ayarlar → Kuaför Paneli → Canlı Etkinlikler açık olmalı.");
  };

  if (!k.acik) {
    return (
      <Ekran>
        <Kart>
          <Yazi boy="alt" kalin>Sıradaki randevuya geri sayım</Yazi>
          <Yazi renk="soluk">Randevu yaklaşınca kilit ekranında ve Dynamic Island&apos;da saniye saniye sayaç çıkar. Uygulamayı açman gerekmez; randevu değişince sayaç da değişir, bitince sıradakine geçer.</Yazi>
          <Yazi renk="soluk">Yeni, iptal edilen ve saati değişen randevular anında bildirilir; randevudan önce hatırlatma gelir.</Yazi>
        </Kart>
        {kaynak.demo ? <Yazi boy="kucuk" renk="soluk">Demo modunda bildirimler yalnız bu cihazda üretilir, hiçbir şey gönderilmez.</Yazi> : <Kart><Dugme ad="Önce aydınlatma metnini oku" tur="sade" kucuk bas={() => router.push("/ayar/gizlilik")} /><Onay metin={MOBIL_RIZA} acik={riza} degis={setRiza} /></Kart>}
        <Dugme ad="Bildirimleri aç" simge="notifications" pasif={!riza && !kaynak.demo} bekliyor={bekliyor} bas={() => void ac()} />
        <Yazi boy="mini" renk="soluk" stil={{ textAlign: "center" }}>Bildirimleri açmasan da uygulamanın geri kalanı aynı çalışır.</Yazi>
      </Ekran>
    );
  }
  const a = k.ayar;
  return (
    <Ekran>
      <Bolum ad="Geri sayım" />
      <Kart bosluksuz><Anahtar son ad="Kilit ekranında geri sayım" alt="Canlı Etkinlik ve Dynamic Island" acik={a.canli} pasif={bekliyor} degis={(canli) => degis({ canli })} /></Kart>
      {a.canli ? (
        <>
          <Yazi boy="kucuk" kalin>Randevudan ne kadar önce başlasın</Yazi>
          <Secenekler secili={a.canliOnce} sec={(canliOnce) => degis({ canliOnce })} liste={([15, 30, 60, 90, 120] as const).map((d) => ({ deger: d, ad: d < 60 ? `${d} dk` : d === 90 ? "1,5 saat" : `${d / 60} saat` }))} />
          {canliVar ? <Dugme ad="Sayacı şimdi göster" tur="ikincil" simge="timer-outline" bas={() => void goster()} /> : null}
        </>
      ) : null}
      <Bolum ad="Hatırlatma" />
      <Secenekler secili={a.hatirlat} sec={(hatirlat) => degis({ hatirlat })} liste={([0, 5, 10, 15, 30, 60] as const).map((d) => ({ deger: d, ad: d ? `${d} dk önce` : "Kapalı" }))} />
      <Bolum ad="Randevu haberleri" />
      <Kart bosluksuz>
        <Anahtar ad="Yeni randevu" acik={a.yeni} pasif={bekliyor} degis={(yeni) => degis({ yeni })} />
        <Anahtar ad="İptal edilen" acik={a.iptal} pasif={bekliyor} degis={(iptal) => degis({ iptal })} />
        <Anahtar son ad="Saati değişen" acik={a.degisti} pasif={bekliyor} degis={(degisti) => degis({ degisti })} />
      </Kart>
      {sahip && liste.length > 1 ? (
        <>
          <Bolum ad="Kimin randevuları" />
          <Secenekler secili={a.kuafor ?? "hepsi"} sec={(v) => degis({ kuafor: v === "hepsi" ? null : v })} liste={[{ deger: "hepsi", ad: "Tüm salon" }, ...liste.map((x) => ({ deger: x.id, ad: x.name }))]} />
          <Yazi boy="kucuk" renk="soluk">Tek kuaför seçersen sayaç koltuktaki işin bitişini de gösterir.</Yazi>
        </>
      ) : null}
      <Uyari tur="vurgu" metin="Bildirimlerde müşteri adı ve telefonu yer almaz." />
      <Dugme ad="iPhone bildirim ayarları" tur="sade" kucuk bas={() => void Linking.openSettings()} />
      <Dugme ad="Bildirimleri kapat ve rızamı geri al" tur="tehlike" bekliyor={bekliyor} bas={() => void uygula(false, a)} />
    </Ekran>
  );
}
