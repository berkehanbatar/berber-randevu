import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { isaretlenebilir } from "@/lib/hesap";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { EN_COK_HIZMET, berberToplami, cakismaHaritasi, dakika, fiyatEtiketi, gunAnahtari, gunBaslangici, gunEkle, gunEtiketi, gunHucreleri, isoGun, kapsaniyor, saatEtiketi, saatMetni, araligiCoz } from "@/site";
import { useTema } from "@/tema";
import { useBenimKuaforler, useEylem, useHizmetler, useRandevular, useSaatler, useSalonBilgisi } from "@/veri/kancalar";
import type { HizmetVerisi, Randevu, SaatVerisi } from "@/veri/tipler";
import { Dugme, Rozet, Secenekler, Yan, Yazi } from "./ui";

export function DurumRozeti({ r, simdi }: { r: Randevu; simdi: number }) {
  if (r.status === "completed") return <Rozet ad="Geldi" tur="iyi" />;
  if (r.status === "no_show") return <Rozet ad="Gelmedi" tur="hata" />;
  if (r.status === "cancelled") return <Rozet ad="İptal" />;
  const [a, b] = [Date.parse(r.starts_at), Date.parse(r.ends_at)];
  if (a <= simdi && b > simdi) return <Rozet ad="Koltukta" tur="iyi" />;
  if (b <= simdi) return <Rozet ad="İşaretlenmedi" tur="uyari" />;
  return r.source === "online" ? <Rozet ad="İnternet" tur="vurgu" /> : <Rozet ad="Telefon" />;
}
export const musteriAdi = (r: Randevu) => r.customer_name ?? (r.source === "walk_in" ? "Kapıdan gelen" : "Müşteri");

export function RandevuSatiri(p: { r: Randevu; simdi: number; kuafor?: string; isaret?: boolean; tarih?: boolean; son?: boolean; adsiz?: boolean }) {
  const { salon, kaynak } = usePanel();
  const t = useTema();
  const router = useRouter();
  const isle = useEylem((geldi: boolean) => kaynak.gelmeIsaretle(p.r.id, geldi), {
    tazele: ["randevular"],
    // Satır işaretlenince listeden çıkar; yanlış dokunuş buradan düzeltilir.
    bitince: (geldi) => seritGoster(`${musteriAdi(p.r)}: ${geldi ? "geldi" : "gelmedi"}`, { ad: geldi ? "Gelmedi yap" : "Geldi yap", bas: () => isle.mutate(!geldi) }),
  });
  const i = isaretlenebilir(p.r, p.simdi);
  const g = gunEtiketi(gunAnahtari(new Date(p.r.starts_at), salon.timezone));
  const saat = saatEtiketi(p.r.starts_at, salon.timezone);
  return (
    <View style={{ borderBottomWidth: p.son ? 0 : 1, borderBottomColor: t.cizgi }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${p.tarih ? `${g.tarih} ` : ""}${saat}, ${musteriAdi(p.r)}, ${p.r.hizmetler.join(", ")}`}
        onPress={() => router.push(`/randevu/${p.r.id}`)}
        style={({ pressed }) => ({ flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 60, alignItems: "center", backgroundColor: pressed ? t.pasif : "transparent", opacity: p.r.status === "cancelled" ? 0.55 : 1 })}
      >
        <View style={{ width: p.tarih ? 76 : 50 }}>
          <Yazi kalin stil={{ fontVariant: ["tabular-nums"] }}>{saat}</Yazi>
          {p.tarih ? <Yazi boy="mini" renk="soluk">{`${g.tarih} ${g.gun}`}</Yazi> : null}
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          {/* Müşterinin kendi kartında ad her satırda yinelenmez, hizmet öne çıkar. */}
          <Yazi kalin satir={p.adsiz ? 2 : 1}>{p.adsiz ? p.r.hizmetler.join(", ") || "Hizmet bilgisi yok" : musteriAdi(p.r)}</Yazi>
          <Yazi boy="kucuk" renk="soluk" satir={2}>{(p.adsiz ? [p.kuafor, p.r.price !== null ? fiyatEtiketi(p.r.price) : null] : [p.r.hizmetler.join(", "), p.kuafor]).filter(Boolean).join(" · ")}</Yazi>
        </View>
        <DurumRozeti r={p.r} simdi={p.simdi} />
      </Pressable>
      {p.isaret && (i.geldi || i.gelmedi) ? (
        <Yan stil={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          {i.geldi ? <Dugme ad="Geldi" tur="iyi" kucuk simge="checkmark" stil={{ flex: 1 }} bas={() => isle.mutate(true)} pasif={isle.isPending} /> : null}
          {i.gelmedi ? <Dugme ad="Gelmedi" tur="tehlike" kucuk simge="close" stil={{ flex: 1 }} bas={() => isle.mutate(false)} pasif={isle.isPending} /> : null}
        </Yan>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------ hizmet ve kuaför seçimi
export function HizmetSecimi(p: { veri: HizmetVerisi; kuaforIdleri: string[]; secili: string[]; degis: (v: string[]) => void }) {
  const cakisma = useMemo(() => cakismaHaritasi(p.veri.cakismalar), [p.veri.cakismalar]);
  const yapan = (idler: string[]) => p.kuaforIdleri.some((k) => berberToplami(p.veri.fiyatlar, k, idler) !== null);
  const liste = p.veri.hizmetler.filter((h) => h.active && yapan([h.id])).map((h) => ({
    deger: h.id,
    ad: h.name,
    pasif: !p.secili.includes(h.id) && (p.secili.length >= EN_COK_HIZMET || p.secili.some((s) => cakisma.get(s)?.has(h.id)) || !yapan([...p.secili, h.id])),
  }));
  if (!liste.length) return <Yazi boy="kucuk" renk="soluk">Fiyatı girilmiş hizmet yok. Diğer → Kuaförler&apos;den fiyat gir.</Yazi>;
  return <Secenekler liste={liste} secili={p.secili} sec={(id) => p.degis(p.secili.includes(id) ? p.secili.filter((x) => x !== id) : [...p.secili, id])} />;
}
export function KuaforSecimi(p: { veri: HizmetVerisi | undefined; hizmetler: string[]; secili: string | null; sec: (id: string) => void }) {
  const { liste } = useBenimKuaforler();
  return (
    <Secenekler
      secili={p.secili}
      sec={p.sec}
      liste={liste.map((k) => {
        const f = p.veri && p.hizmetler.length ? berberToplami(p.veri.fiyatlar, k.id, p.hizmetler) : undefined;
        return { deger: k.id, ad: k.name, alt: f === undefined ? undefined : f === null ? "yapmıyor" : fiyatEtiketi(f), pasif: f === null };
      })}
    />
  );
}

// ------------------------------------------------------------------ gün ve saat seçimi
export const izinCoz = (izinler: SaatVerisi["izinler"], kuafor: string) =>
  izinler.filter((i) => i.barber_id === kuafor).flatMap((i) => { const a = araligiCoz(i.period); return a ? [a] : []; });

// Seçilen saatin olağan dışı yanı ("mesai dışı", "izinli") varsa onay metni; yoksa null.
export function saatUyarisi(s: SaatVerisi, kuafor: string, gun: string, dk: number, tz: string): string | null {
  const araliklar = [...s.haftalik.filter((h) => h.barber_id === kuafor && h.weekday === isoGun(gun)), ...s.ekler.filter((e) => e.barber_id === kuafor && e.day === gun)];
  const bas = Date.parse(gunBaslangici(gun, tz)) + dk * 60_000;
  const izinli = izinCoz(s.izinler, kuafor).some(([a, b]) => a < bas + 1_800_000 && b > bas);
  if (izinli) return "Kuaför bu saatte izinli.";
  return kapsaniyor(araliklar, dk, dk + 30) ? null : "Bu saat çalışma saatlerinin dışında.";
}

export function SaatSecici(p: { kuafor: string; gun: string; saat: string | null; haric?: string; gunSec: (g: string) => void; saatSec: (s: string) => void }) {
  const { salon } = usePanel();
  const [hepsi, setHepsi] = useState(false);
  const r = useRandevular();
  const s = useSaatler();
  const b = useSalonBilgisi();
  const simdi = Date.now();
  const bugun = gunAnahtari(new Date(simdi), salon.timezone);
  const ufuk = b.data?.booking_horizon_days ?? 30;
  const gunler = Array.from({ length: Math.min(90, Math.max(ufuk, 14)) + 1 }, (_, i) => gunEkle(bugun, i));
  if (!gunler.includes(p.gun)) gunler.push(p.gun);
  const dolu = (r.data ?? []).filter((x) => x.barber_id === p.kuafor && x.id !== p.haric && (x.status === "confirmed" || x.status === "completed"));
  let saatler: { dk: number; disi: boolean }[] = [];
  if (s.data) {
    const bos = gunHucreleri({
      gun: p.gun, tz: salon.timezone, simdi, saatler: s.data.haftalik.filter((x) => x.barber_id === p.kuafor), ekSaatler: s.data.ekler.filter((x) => x.barber_id === p.kuafor),
      izinler: s.data.izinler.filter((x) => x.barber_id === p.kuafor), randevular: dolu,
    }).filter((h) => h.durum === "bos" && Date.parse(gunBaslangici(p.gun, salon.timezone)) + h.dk * 60_000 > simdi).map((h) => h.dk);
    saatler = bos.map((dk) => ({ dk, disi: false }));
    if (hepsi) {
      const gb = Date.parse(gunBaslangici(p.gun, salon.timezone));
      const adim = b.data?.slot_step_minutes ?? 30;
      for (let dk = 0; dk <= 1410; dk += adim) {
        const a = gb + dk * 60_000;
        if (a > simdi && !bos.includes(dk) && !dolu.some((x) => Date.parse(x.starts_at) < a + 1_800_000 && Date.parse(x.ends_at) > a)) saatler.push({ dk, disi: saatUyarisi(s.data, p.kuafor, p.gun, dk, salon.timezone) !== null });
      }
      saatler.sort((x, y) => x.dk - y.dk);
    }
    if (p.saat && !saatler.some((x) => saatMetni(x.dk) === p.saat)) saatler.unshift({ dk: dakika(p.saat), disi: false });
  }
  return (
    <View style={{ gap: 12 }}>
      <Yazi boy="kucuk" kalin>Gün</Yazi>
      <Secenekler kaydir secili={p.gun} sec={p.gunSec} liste={gunler.map((g, i) => ({ deger: g, ad: i === 0 ? "Bugün" : i === 1 ? "Yarın" : gunEtiketi(g).tarih, alt: gunEtiketi(g).gun }))} />
      <Yazi boy="kucuk" kalin>Saat</Yazi>
      {saatler.length ? (
        <Secenekler secili={p.saat} sec={p.saatSec} liste={saatler.map((x) => ({ deger: saatMetni(x.dk), ad: saatMetni(x.dk), alt: x.disi ? "mesai dışı" : undefined }))} />
      ) : (
        <Yazi boy="kucuk" renk="soluk">{s.isPending || r.isPending ? "Saatler yükleniyor…" : "Bu gün boş saat yok."}</Yazi>
      )}
      <Dugme ad={hepsi ? "Yalnız boş çalışma saatlerini göster" : "Mesai dışı saatleri de göster"} tur="sade" kucuk bas={() => setHepsi(!hepsi)} stil={{ alignSelf: "flex-start" }} />
    </View>
  );
}
