import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Anahtar, Bolum, Bos, Dugme, Ekran, Girdi, Kart, Secenekler, Sorgu, Yazi } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { cakismaHaritasi } from "@/site";
import { useEylem, useHizmetler } from "@/veri/kancalar";
import type { Hizmet, HizmetVerisi } from "@/veri/tipler";

export default function HizmetDetay() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const h = useHizmetler();
  const x = h.data?.hizmetler.find((y) => y.id === id);
  return <Ekran><Sorgu s={h}>{x && h.data ? <Duzenle key={x.id} h={x} veri={h.data} /> : <Bos simge="cut-outline" ad="Hizmet bulunamadı" />}</Sorgu></Ekran>;
}
function Duzenle({ h, veri }: { h: Hizmet; veri: HizmetVerisi }) {
  const { kaynak, salon } = usePanel();
  const [ad, setAd] = useState(h.name);
  const [kat, setKat] = useState(h.category_id);
  const [cak, setCak] = useState(() => [...(cakismaHaritasi(veri.cakismalar).get(h.id) ?? [])]);
  const kaydet = useEylem(() => kaynak.hizmetKaydet(salon.id, { id: h.id, name: ad, category_id: kat }), { tazele: ["hizmetler"], mesaj: "Kaydedildi." });
  const aktif = useEylem((v: boolean) => kaynak.hizmetAktiflik(h.id, v), { tazele: ["hizmetler"] });
  const cakKaydet = useEylem(() => kaynak.cakismaKaydet(h.id, cak), { tazele: ["hizmetler"], mesaj: "Kaydedildi." });
  const diger = veri.hizmetler.filter((x) => x.id !== h.id && x.active);
  return (
    <>
      <Kart>
        <Girdi ad="Hizmet adı" value={ad} onChangeText={setAd} maxLength={80} />
        <Secenekler secili={kat} sec={setKat} liste={veri.kategoriler.map((k) => ({ deger: k.id, ad: k.name }))} />
        <Dugme ad="Kaydet" kucuk pasif={ad.trim() === h.name && kat === h.category_id} bekliyor={kaydet.isPending} bas={() => kaydet.mutate(undefined)} />
      </Kart>
      {diger.length ? (
        <>
          <Bolum ad="Birlikte alınamayanlar" />
          <Kart>
            <Yazi boy="kucuk" renk="soluk">Müşteri bu hizmetle birlikte seçtiklerini alamaz (ör. Saç kesimi ile Saç + sakal).</Yazi>
            <Secenekler secili={cak} sec={(id) => setCak((c) => (c.includes(id) ? c.filter((y) => y !== id) : [...c, id]))} liste={diger.map((x) => ({ deger: x.id, ad: x.name }))} />
            <Dugme ad="Kaydet" kucuk bekliyor={cakKaydet.isPending} bas={() => cakKaydet.mutate(undefined)} />
          </Kart>
        </>
      ) : null}
      <Kart bosluksuz><Anahtar son ad="Hizmet açık" alt="Kapalı hizmet randevuda seçilemez; geçmiş kayıtlar kalır." acik={h.active} pasif={aktif.isPending} degis={(v) => aktif.mutate(v)} /></Kart>
    </>
  );
}
