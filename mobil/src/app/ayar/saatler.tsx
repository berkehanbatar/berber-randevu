import Ionicons from "@expo/vector-icons/Ionicons";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Switch, View } from "react-native";
import { AralikSecici, type AralikDk } from "@/bilesen/aralik";
import { KuaforGunu, Lejant, SaatKutulari, useEtkilenen } from "@/bilesen/saat-izgara";
import { Bolum, Dugme, Ekran, Kart, Satir, Secenekler, SimgeDugme, Sorgu, Yan, Yazi, sor, useSimdi } from "@/bilesen/ui";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { araligiCoz, araliklariBaloncuga, baloncuklariAraliga, gunAnahtari, gunBaslangici, gunEkle, gunEtiketi, mesaiDisindakiler, saatEtiketi, saatMetni } from "@/site";
import { useTema } from "@/tema";
import { useBenimKuaforler, useBugun, useEylem, useSaatler } from "@/veri/kancalar";
import type { SaatVerisi } from "@/veri/tipler";

const GUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

type Kisim = "gun" | "hafta" | "izin";
export default function Saatler() {
  const p = useLocalSearchParams<{ bolum?: string }>();
  const { liste, ...k } = useBenimKuaforler();
  const s = useSaatler();
  const bugun = useBugun();
  const simdi = useSimdi(30_000);
  const [kisi, setKisi] = useState<string | null>(null);
  const [kisim, setKisim] = useState<Kisim>(p.bolum === "izin" || p.bolum === "hafta" ? p.bolum : "gun");
  const [gun, setGun] = useState(bugun);
  const kuafor = liste.find((x) => x.id === kisi) ?? liste[0];
  if (k.data && !liste.length) return <Ekran><Yazi>Aktif kuaför yok.</Yazi></Ekran>;
  // Bölüm değişince kaydedilmemiş haftalık düzen kaybolmasın diye hepsi yerinde kalır, seçili olan görünür.
  const goster = (x: Kisim) => ({ display: kisim === x ? "flex" as const : "none" as const, gap: 14 });
  return (
    <Ekran yenile={() => s.refetch()}>
      <Secenekler kaydir secili={kisim} sec={setKisim} liste={[{ deger: "gun", ad: "Saat kapat" }, { deger: "hafta", ad: "Haftalık düzen" }, { deger: "izin", ad: "İzin ve ek saat" }]} />
      {liste.length > 1 ? <Secenekler kaydir secili={kuafor?.id ?? null} sec={setKisi} liste={liste.map((x) => ({ deger: x.id, ad: x.name }))} /> : null}
      <Sorgu s={s}>
        {kuafor && s.data ? (
          <>
            <View style={goster("gun")}>
              <Yazi boy="kucuk" renk="soluk">Günü seç, çalışmayacağın saate dokun. Beyaz saat randevuya kapalıdır; yeniden dokununca açılır.</Yazi>
              <GunSec ad="Gün" gun={gun} sec={setGun} />
              <Lejant />
              <KuaforGunu key={kuafor.id + gun} kuafor={kuafor} gun={gun} simdi={simdi} kapat />
            </View>
            <View style={goster("hafta")}><Haftalik key={kuafor.id + JSON.stringify(s.data.haftalik)} kuafor={kuafor.id} veri={s.data} /></View>
            <View style={goster("izin")}>
              <Izinler kuafor={kuafor.id} veri={s.data} />
              <EkSaatler kuafor={kuafor.id} veri={s.data} />
            </View>
          </>
        ) : null}
      </Sorgu>
    </Ekran>
  );
}

// Haftalık düzen: gün aç/kapat, açılış–kapanış, mola için saate dokun. Baloncuk = yarım saat (0–47).
function Haftalik({ kuafor, veri }: { kuafor: string; veri: SaatVerisi }) {
  const { kaynak, salon } = usePanel();
  const t = useTema();
  const { gelecek, onay } = useEtkilenen();
  const ilk = GUN.map((_, i) => araliklariBaloncuga(veri.haftalik.filter((h) => h.barber_id === kuafor && h.weekday === i + 1)));
  const [gunler, setGunler] = useState<number[][]>(ilk);
  const [eski, setEski] = useState<number[][]>(ilk); // kapatılıp yeniden açılan gün eski saatleriyle gelir
  const [acik, setAcik] = useState<number | null>(null);
  const degisti = JSON.stringify(gunler) !== JSON.stringify(ilk);
  const yaz = (g: number, l: number[]) => setGunler((x) => x.map((y, i) => (i === g ? [...new Set(l)].sort((a, b) => a - b) : y)));
  const kaydet = useEylem((r: { weekday: number; start: string; end: string }[]) => kaynak.haftalikKaydet(kuafor, r), { tazele: ["saatler"], mesaj: "Çalışma saatleri kaydedildi." });
  const gonder = async () => {
    const r = gunler.flatMap((l, i) => baloncuklariAraliga(l).map((a) => ({ weekday: i + 1, ...a })));
    const ekler = veri.ekler.filter((e) => e.barber_id === kuafor);
    // Zaten mesai dışında olan randevular değişiklikten etkilenmez, sayılmaz.
    const once = new Set(mesaiDisindakiler(gelecek([kuafor]), salon.timezone, veri.haftalik.filter((h) => h.barber_id === kuafor), ekler).map((x) => x.id));
    const disi = mesaiDisindakiler(gelecek([kuafor]), salon.timezone, r.map((x) => ({ weekday: x.weekday, start_time: x.start, end_time: x.end })), ekler).filter((x) => !once.has(x.id));
    if (await onay(disi, "Yeni düzende bu randevular çalışma saatlerinin dışında kalıyor.")) kaydet.mutate(r);
  };
  const acKapat = (g: number, v: boolean) => {
    if (!v) setEski((x) => x.map((y, i) => (i === g ? gunler[g] : y)));
    yaz(g, v ? (eski[g].length ? eski[g] : gunler.find((l) => l.length) ?? dizi(18, 42)) : []);
    setAcik(v ? g : null);
  };
  return (
    <>
      <Yazi boy="kucuk" renk="soluk">Her hafta tekrar eden saatlerin. Güne dokun, açılış ve kapanışı ayarla; mola için saate dokun.</Yazi>
      <Kart bosluksuz>
        {GUN.map((ad, g) => {
          const l = gunler[g];
          const [bas, son] = [l[0], l.at(-1)!];
          const ozet = l.length ? baloncuklariAraliga(l).map((a) => `${a.start}–${a.end}`).join(", ") : "Kapalı";
          return (
            <View key={ad} style={{ borderBottomWidth: g === 6 ? 0 : 1, borderBottomColor: t.cizgi }}>
              <Yan stil={{ paddingRight: 16 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${ad}, ${ozet}`} accessibilityState={{ expanded: acik === g }} disabled={!l.length} onPress={() => setAcik(acik === g ? null : g)}
                  style={({ pressed }) => ({ flex: 1, minHeight: 60, paddingLeft: 16, paddingVertical: 9, flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.6 : 1 })}>
                  <View style={{ flex: 1 }}><Yazi kalin>{ad}</Yazi><Yazi boy="kucuk" renk="soluk">{ozet}</Yazi></View>
                  {l.length ? <Ionicons name={acik === g ? "chevron-up" : "chevron-down"} size={18} color={t.girdi} /> : null}
                </Pressable>
                <Switch accessibilityLabel={`${ad} çalışılıyor`} value={l.length > 0} onValueChange={(v) => acKapat(g, v)} trackColor={{ true: t.iyi, false: t.pasif }} />
              </Yan>
              {acik === g && l.length ? (
                <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
                  <AralikSecici a={[bas * 30, (son + 1) * 30]} degis={([a, b]) => yaz(g, [...l.filter((i) => i * 30 >= a && (i + 1) * 30 <= b), ...dizi(a / 30, bas), ...dizi(son + 1, b / 30)])} />
                  <SaatKutulari ad={ad} liste={dizi(bas, son + 1).map((i) => ({ dk: i * 30, durum: l.includes(i) ? "bos" as const : "kapali" as const, ek: l.includes(i) ? "Açık" : "Mola" }))} bas={(dk) => yaz(g, l.includes(dk / 30) ? l.filter((i) => i !== dk / 30) : [...l, dk / 30])} />
                  <Dugme ad="Bu saatleri açık günlere kopyala" tur="ikincil" kucuk bas={() => { setGunler((x) => x.map((y) => (y.length ? [...l] : y))); seritGoster("Açık günlere kopyalandı. Kaydetmeyi unutma."); }} />
                </View>
              ) : null}
            </View>
          );
        })}
      </Kart>
      <Dugme ad={degisti ? "Haftalık düzeni kaydet" : "Değişiklik yok"} pasif={!degisti} bekliyor={kaydet.isPending} bas={() => void gonder()} />
    </>
  );
}
const dizi = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

function GunSec(p: { ad: string; gun: string; sec: (g: string) => void; enAz?: string }) {
  const bugun = useBugun();
  const l = Array.from({ length: 91 }, (_, i) => gunEkle(bugun, i)).filter((g) => !p.enAz || g >= p.enAz);
  return (
    <>
      <Yazi boy="kucuk" kalin>{p.ad}</Yazi>
      <Secenekler kaydir secili={p.gun} sec={p.sec} liste={l.map((g) => ({ deger: g, ad: g === bugun ? "Bugün" : gunEtiketi(g).tarih, alt: gunEtiketi(g).gun }))} />
    </>
  );
}

function Izinler({ kuafor, veri }: { kuafor: string; veri: SaatVerisi }) {
  const { kaynak, salon } = usePanel();
  const { liste } = useBenimKuaforler();
  const { gelecek, onay } = useEtkilenen();
  const bugun = useBugun();
  const [ac, setAc] = useState(false);
  const [tam, setTam] = useState(true);
  const [bas, setBas] = useState(bugun);
  const [son, setSon] = useState(bugun);
  const [aralik, setAralik] = useState<AralikDk>([720, 780]);
  const [herkes, setHerkes] = useState(false);
  const tz = salon.timezone;
  const ekle = useEylem((p: { ids: string[]; a: string; b: string }) => kaynak.izinEkle(p.ids, p.a, p.b), { tazele: ["saatler"], bitince: () => setAc(false) });
  const sil = useEylem((id: string) => kaynak.izinSil(id), { tazele: ["saatler"] });
  const gonder = async () => {
    const an = (g: string, dk: number) => new Date(Date.parse(gunBaslangici(g, tz)) + dk * 60_000).toISOString();
    const [a, b] = tam ? [gunBaslangici(bas, tz), gunBaslangici(gunEkle(son < bas ? bas : son, 1), tz)] : [an(bas, aralik[0]), an(bas, aralik[1])];
    const ids = herkes ? liste.map((k) => k.id) : [kuafor];
    const l = gelecek(ids).filter((r) => Date.parse(r.starts_at) < Date.parse(b) && Date.parse(r.ends_at) > Date.parse(a));
    if (await onay(l, "Kapatılan zamanda bu randevular var.")) ekle.mutate({ ids, a, b });
  };
  const izinler = veri.izinler.filter((i) => i.barber_id === kuafor).map((i) => ({ id: i.id, a: araligiCoz(i.period) })).filter((i) => i.a && i.a[1] > Date.now()).sort((x, y) => x.a![0] - y.a![0]);
  const yazi = ([a, b]: [number, number]) => {
    const g1 = gunAnahtari(new Date(a), tz), g2 = gunAnahtari(new Date(b - 1), tz), e1 = gunEtiketi(g1), e2 = gunEtiketi(g2);
    const tamGun = Date.parse(gunBaslangici(g1, tz)) === a && Date.parse(gunBaslangici(gunEkle(g2, 1), tz)) === b;
    return g1 !== g2 ? `${e1.tarih} – ${e2.tarih}` : tamGun ? `${e1.tarih} ${e1.gun}, tüm gün` : `${e1.tarih} ${e1.gun} ${saatEtiketi(new Date(a).toISOString(), tz)}–${saatEtiketi(new Date(b).toISOString(), tz)}`;
  };
  return (
    <>
      <Bolum ad="İzin ve tatil" sag={<SimgeDugme simge={ac ? "close" : "add-circle"} ad={ac ? "Vazgeç" : "İzin ekle"} renk="vurgu" bas={() => setAc(!ac)} />} />
      {ac ? (
        <Kart>
          <Secenekler secili={tam ? "gun" : "saat"} sec={(v) => setTam(v === "gun")} liste={[{ deger: "gun", ad: "Tüm gün" }, { deger: "saat", ad: "Saat aralığı" }]} />
          <GunSec ad={tam ? "İlk gün" : "Gün"} gun={bas} sec={(g) => { setBas(g); if (son < g) setSon(g); }} />
          {tam ? <GunSec ad="Son gün (dahil)" gun={son} sec={setSon} enAz={bas} /> : <AralikSecici a={aralik} degis={setAralik} />}
          {liste.length > 1 ? <Secenekler secili={herkes ? "h" : "k"} sec={(v) => setHerkes(v === "h")} liste={[{ deger: "k", ad: "Yalnız bu kuaför" }, { deger: "h", ad: "Tüm salon" }]} /> : null}
          <Dugme ad="Kapat" bekliyor={ekle.isPending} bas={() => void gonder()} />
        </Kart>
      ) : null}
      <Kart bosluksuz>
        {izinler.length ? izinler.map((i, n) => <Satir key={i.id} ad={yazi(i.a!)} son={n === izinler.length - 1} sag={<SimgeDugme simge="trash-outline" ad={`${yazi(i.a!)} iznini kaldır`} renk="hata" pasif={sil.isPending} bas={() => void sor("Yeniden açılsın mı?", `${yazi(i.a!)} randevuya açılır.`, "Aç").then((e) => e && sil.mutate(i.id))} />} />) : <Satir ad="Planlanmış izin yok" renk="soluk" son />}
      </Kart>
    </>
  );
}

function EkSaatler({ kuafor, veri }: { kuafor: string; veri: SaatVerisi }) {
  const { kaynak, salon } = usePanel();
  const { gelecek, onay } = useEtkilenen();
  const bugun = useBugun();
  const [ac, setAc] = useState(false);
  const [gun, setGun] = useState(bugun);
  const [aralik, setAralik] = useState<AralikDk>([1260, 1320]);
  const ekle = useEylem(() => kaynak.ekSaatEkle(kuafor, gun, saatMetni(aralik[0]), saatMetni(aralik[1])), { tazele: ["saatler"], bitince: () => setAc(false) });
  const sil = useEylem((id: string) => kaynak.ekSaatSil(id), { tazele: ["saatler"] });
  const l = veri.ekler.filter((e) => e.barber_id === kuafor && e.day >= bugun);
  const kaldir = async (id: string) => {
    const haftalik = veri.haftalik.filter((h) => h.barber_id === kuafor);
    const ekler = veri.ekler.filter((e) => e.barber_id === kuafor);
    const once = new Set(mesaiDisindakiler(gelecek([kuafor]), salon.timezone, haftalik, ekler).map((r) => r.id));
    const yeni = mesaiDisindakiler(gelecek([kuafor]), salon.timezone, haftalik, ekler.filter((e) => e.id !== id)).filter((r) => !once.has(r.id));
    if (await onay(yeni, "Ek saat kalkınca bu randevular çalışma saatlerinin dışında kalıyor.")) sil.mutate(id);
  };
  return (
    <>
      <Bolum ad="O güne özel ek saat" sag={<SimgeDugme simge={ac ? "close" : "add-circle"} ad={ac ? "Vazgeç" : "Ek saat ekle"} renk="vurgu" bas={() => setAc(!ac)} />} />
      {ac ? (
        <Kart>
          <Yazi boy="kucuk" renk="soluk">Haftalık düzeni bozmadan tek bir güne fazladan çalışma saati açar (ör. bayram arifesi).</Yazi>
          <GunSec ad="Gün" gun={gun} sec={setGun} />
          <AralikSecici a={aralik} degis={setAralik} />
          <Dugme ad="Ek saat aç" bekliyor={ekle.isPending} bas={() => ekle.mutate(undefined)} />
        </Kart>
      ) : null}
      {l.length ? (
        <Kart bosluksuz>
          {l.map((e, i) => { const y = `${gunEtiketi(e.day).tarih} ${gunEtiketi(e.day).gun} ${e.start_time.slice(0, 5)}–${e.end_time.slice(0, 5)}`; return <Satir key={e.id} ad={y} son={i === l.length - 1} sag={<SimgeDugme simge="trash-outline" ad={`${y} ek saatini kaldır`} renk="hata" pasif={sil.isPending} bas={() => void kaldir(e.id)} />} />; })}
        </Kart>
      ) : null}
    </>
  );
}
