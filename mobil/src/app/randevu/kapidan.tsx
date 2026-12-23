import { useRouter } from "expo-router";
import { useState } from "react";
import { HizmetSecimi, KuaforSecimi } from "@/bilesen/randevu";
import { Bolum, Dugme, Ekran, Secenekler, Sorgu, Yazi, useSimdi } from "@/bilesen/ui";
import { gecmisSaatler } from "@/lib/hizmet";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { berberToplami, fiyatEtiketi, metin, saatEtiketi } from "@/site";
import { useBenimKuaforler, useEylem, useHizmetler, useRandevular } from "@/veri/kancalar";

const SIMDI = "simdi";
export default function Kapidan() {
  const { kaynak, salon } = usePanel();
  const router = useRouter();
  const { liste } = useBenimKuaforler();
  const h = useHizmetler();
  const r = useRandevular();
  const simdi = useSimdi(30_000);
  const [hizmetler, setHizmetler] = useState<string[]>([]);
  const [sec, setSec] = useState<string | null>(null);
  const [saat, setSaat] = useState<string>(SIMDI);
  const kuafor = sec ?? (liste.length === 1 ? liste[0].id : null);
  const toplam = h.data && kuafor && hizmetler.length ? berberToplami(h.data.fiyatlar, kuafor, hizmetler) : null;
  const saatler = gecmisSaatler(simdi, (iso) => saatEtiketi(iso, salon.timezone), r.data ?? [], kuafor);
  const saatDolu = saatler.some((s) => s.saat === saat && s.dolu);
  const ekle = useEylem(() => kaynak.kapidanGeldi(hizmetler, kuafor!, saat === SIMDI ? null : saat), { tazele: ["randevular"], bitince: () => { router.back(); seritGoster("Kapıdan gelen müşteri kaydedildi"); } });
  const eksik = !hizmetler.length ? "Önce hizmet seç" : toplam === null ? "Kuaför seç" : saatDolu ? "Bu saat dolu, başka saat seç" : null;
  return (
    <Ekran>
      <Sorgu s={h}>
        <Bolum ad="Hizmet" />
        {h.data ? <HizmetSecimi veri={h.data} kuaforIdleri={liste.map((k) => k.id)} secili={hizmetler} degis={setHizmetler} /> : null}
        {liste.length > 1 ? (<><Bolum ad="Kuaför" /><KuaforSecimi veri={h.data} hizmetler={hizmetler} secili={kuafor} sec={setSec} /></>) : null}
        <Bolum ad="Geldiği saat" />
        <Secenekler
          kaydir secili={saat} sec={setSaat}
          liste={[{ deger: SIMDI, ad: `Şimdi ${saatEtiketi(new Date(simdi).toISOString(), salon.timezone)}` }, ...saatler.map((s) => ({ deger: s.saat, ad: s.saat, alt: s.dolu ? "dolu" : undefined, pasif: s.dolu }))]}
        />
        <Dugme ad={eksik ?? `Kaydet · ${fiyatEtiketi(toplam!)}`} pasif={!!eksik} bas={() => ekle.mutate(undefined)} bekliyor={ekle.isPending} />
        <Yazi boy="kucuk" renk="soluk">{metin.panel.takvim.kapidanAciklama}</Yazi>
      </Sorgu>
    </Ekran>
  );
}
