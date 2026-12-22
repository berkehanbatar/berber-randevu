import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { musteriAdi, saatUyarisi } from "@/bilesen/randevu";
import { Dugme, Secenekler, SimgeDugme, Sorgu, Uyari, Yan, Yazi, bilgiVer, sor, titre, useSimdi } from "@/bilesen/ui";
import { tasimaAyarla, useTasima } from "@/lib/tasima";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { gunAnahtari, gunBaslangici, gunEkle, gunEtiketi, gunHucreleri, haftaBasi, saatMetni } from "@/site";
import { useTema } from "@/tema";
import { useBenimKuaforler, useEylem, useRandevular, useSaatler } from "@/veri/kancalar";
import type { Randevu } from "@/veri/tipler";

const Y = 56; // 30 dakikanın yüksekliği
const SOL = 48;

export default function Takvim() {
  const { salon, kaynak } = usePanel();
  const t = useTema();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const r = useRandevular();
  const s = useSaatler();
  const { liste } = useBenimKuaforler();
  const simdi = useSimdi(30_000);
  const tz = salon.timezone;
  const bugun = gunAnahtari(new Date(simdi), tz);
  const [gun, setGun] = useState(bugun);
  const [gorunum, setGorunum] = useState<"gun" | "hafta">("gun");
  const [kisi, setKisi] = useState<string | null>(null);
  const tasinan = useTasima();
  const kaydir = useRef<ComponentRef<typeof ScrollView>>(null);
  const baslik = useRef<ComponentRef<typeof ScrollView>>(null);

  const secili = liste.find((k) => k.id === kisi) ?? liste[0];
  const hafta = haftaBasi(gun);
  const sutunlar =
    gorunum === "gun"
      ? liste.map((k) => ({ kuafor: k.id, gun, ad: k.name, alt: "" }))
      : secili ? Array.from({ length: 7 }, (_, i) => { const g = gunEkle(hafta, i); return { kuafor: secili.id, gun: g, ad: gunEtiketi(g).gun, alt: gunEtiketi(g).tarih }; }) : [];

  const yerlesim = useMemo(() => {
    const satir = sutunlar.map((c) => {
      const gb = Date.parse(gunBaslangici(c.gun, tz));
      const rnd = (r.data ?? []).filter((x) => x.barber_id === c.kuafor && x.status !== "cancelled" && gunAnahtari(new Date(x.starts_at), tz) === c.gun);
      const dolu = rnd.filter((x) => x.status !== "no_show");
      const bos = s.data
        ? gunHucreleri({ gun: c.gun, tz, simdi, saatler: s.data.haftalik.filter((x) => x.barber_id === c.kuafor), ekSaatler: s.data.ekler.filter((x) => x.barber_id === c.kuafor), izinler: s.data.izinler.filter((x) => x.barber_id === c.kuafor), randevular: dolu })
        : [];
      return { ...c, gb, bos: bos.filter((h) => h.durum === "bos").map((h) => ({ dk: h.dk, gecmis: gb + h.dk * 60_000 <= simdi })), acik: bos.map((h) => h.dk), rnd: rnd.map((x) => ({ r: x, dk: (Date.parse(x.starts_at) - gb) / 60_000 })) };
    });
    const dkler = satir.flatMap((x) => [...x.acik, ...x.rnd.map((y) => y.dk)]);
    // Takvim gece yarısından değil, günün ilk işinden başlar.
    const bas = dkler.length ? Math.floor(Math.min(...dkler) / 60) * 60 : 540;
    const son = dkler.length ? Math.min(1440, Math.ceil((Math.max(...dkler) + 30) / 60) * 60) : 1260;
    return { satir, bas, son };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.data, s.data, gun, gorunum, secili?.id, liste.length, tz, simdi]);

  const simdiDk = (simdi - Date.parse(gunBaslangici(bugun, tz))) / 60_000;
  const { bas, son } = yerlesim;
  const hazir = r.data !== undefined && s.data !== undefined;
  useEffect(() => {
    if (!hazir) return;
    const hedef = gun === bugun ? Math.max(0, ((simdiDk - bas) / 30) * Y - 120) : 0;
    const z = setTimeout(() => kaydir.current?.scrollTo({ y: hedef, animated: false }), 50);
    return () => clearTimeout(z);
    // Yalnız gün ya da görünüm değişince kaydır; dakika ilerledikçe ekran oynamasın.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hazir, gun, gorunum]);

  const tasi = useEylem((h: { kuafor: string; gun: string; saat: string }) => kaynak.randevuTasi(tasinan!.id, h.kuafor, h.gun, h.saat), { tazele: ["randevular"], bitince: () => { tasimaAyarla(null); seritGoster("Randevu taşındı"); } });
  const kapat = useEylem((h: { kuafor: string; bas: number }) => kaynak.izinEkle([h.kuafor], new Date(h.bas).toISOString(), new Date(h.bas + 1_800_000).toISOString()), { tazele: ["saatler"], mesaj: "Yarım saat kapatıldı" });

  const bosaDokun = async (kuafor: string, g: string, dk: number) => {
    const saat = saatMetni(dk);
    if (!tasinan) return router.push({ pathname: "/randevu/yeni", params: { kuafor, gun: g, saat } });
    const uyari = s.data && saatUyarisi(s.data, kuafor, g, dk, tz);
    const e = gunEtiketi(g);
    if (await sor("Randevu taşınsın mı?", `${tasinan.ad}: ${e.tarih} ${e.gun} ${saat}.${uyari ? ` ${uyari}` : ""} Müşteriye otomatik bildirim gitmez.`, "Taşı")) tasi.mutate({ kuafor, gun: g, saat });
  };
  const uzunBas = async (kuafor: string, gb: number, dk: number) => {
    titre("secim");
    if (await sor(`${saatMetni(dk)} kapatılsın mı?`, "Bu yarım saat internetten randevuya kapanır. Diğer → Çalışma saatleri'nden geri açabilirsin.", "Kapat")) kapat.mutate({ kuafor, bas: gb + dk * 60_000 });
  };

  const n = Math.max(1, sutunlar.length);
  const gen = Math.max(gorunum === "hafta" ? 74 : 116, (Math.min(width, 1400) - SOL - 8) / n);
  const adim = gorunum === "gun" ? 1 : 7;
  const gunler = Array.from({ length: 7 }, (_, i) => gunEkle(hafta, i));

  return (
    <View style={{ flex: 1, backgroundColor: t.zemin }}>
      <View style={{ paddingHorizontal: 12, gap: 8, paddingBottom: 8 }}>
        <Yan stil={{ justifyContent: "space-between" }}>
          <SimgeDugme simge="chevron-back" ad="Önceki" bas={() => setGun(gunEkle(gun, -adim))} />
          <Pressable accessibilityRole="button" accessibilityLabel="Bugüne dön" onPress={() => setGun(bugun)} style={{ minHeight: 44, justifyContent: "center" }}>
            <Yazi kalin boy="alt">{gorunum === "gun" ? `${gunEtiketi(gun).tarih} ${gunEtiketi(gun).gun}${gun === bugun ? " · Bugün" : ""}` : `${gunEtiketi(hafta).tarih} – ${gunEtiketi(gunEkle(hafta, 6)).tarih}`}</Yazi>
            {gun !== bugun ? <Yazi boy="mini" kalin renk="vurgu" stil={{ textAlign: "center" }}>Bugüne dön</Yazi> : null}
          </Pressable>
          <SimgeDugme simge="chevron-forward" ad="Sonraki" bas={() => setGun(gunEkle(gun, adim))} />
        </Yan>
        {gorunum === "gun" ? (
          <Yan ara={4}>
            {gunler.map((g) => {
              const adet = (r.data ?? []).filter((x) => x.status === "confirmed" && gunAnahtari(new Date(x.starts_at), tz) === g).length;
              const on = g === gun;
              return (
                <Pressable key={g} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${gunEtiketi(g).tarih} ${gunEtiketi(g).gun}, ${adet} randevu`} onPress={() => setGun(g)}
                  style={{ flex: 1, minHeight: 54, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? t.ana : g === bugun ? t.vurguZemin : "transparent" }}>
                  <Text style={{ fontSize: 12, color: on ? t.anaYazi : t.soluk }}>{gunEtiketi(g).gun}</Text>
                  <Text style={{ fontSize: 17, fontWeight: "600", color: on ? t.anaYazi : t.yazi }}>{Number(g.slice(8))}</Text>
                  <View style={{ height: 5, width: adet ? Math.min(26, 5 + adet * 2) : 0, borderRadius: 3, backgroundColor: on ? t.anaYazi : t.vurgu }} />
                </Pressable>
              );
            })}
          </Yan>
        ) : null}
        <Yan stil={{ justifyContent: "space-between" }}>
          <Secenekler secili={gorunum} sec={setGorunum} liste={[{ deger: "gun", ad: "Gün" }, { deger: "hafta", ad: "Hafta" }]} />
          <Dugme ad="Randevu ekle" simge="add" kucuk pasif={salon.setup} bas={() => router.push({ pathname: "/randevu/yeni", params: { gun: gun < bugun ? bugun : gun } })} />
        </Yan>
        {gorunum === "hafta" && liste.length > 1 ? <Secenekler kaydir secili={secili?.id ?? null} sec={setKisi} liste={liste.map((k) => ({ deger: k.id, ad: k.name }))} /> : null}
        {tasinan ? <Uyari tur="vurgu" metin={`${tasinan.ad} taşınıyor. Yeni saat için boş bir yere dokun.`}><Dugme ad="Taşımaktan vazgeç" tur="ikincil" kucuk bas={() => tasimaAyarla(null)} /></Uyari> : null}
      </View>
      <Sorgu s={r}>
        {/* Sütun başlıkları dikey kaydırmada yerinde kalır, yatayda sütunlarla birlikte kayar. */}
        <ScrollView ref={baslik} horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginLeft: SOL, borderBottomWidth: 1, borderBottomColor: t.cizgi }}>
          {sutunlar.map((c) => (
            <View key={c.kuafor + c.gun} style={{ width: gen, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: c.gun === bugun && gorunum === "hafta" ? t.vurguZemin : "transparent" }}>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontWeight: "600", fontSize: 14, color: t.yazi }}>{c.ad}</Text>
              {c.alt ? <Text maxFontSizeMultiplier={1.2} style={{ fontSize: 11, color: t.soluk }}>{c.alt}</Text> : null}
            </View>
          ))}
        </ScrollView>
        <ScrollView ref={kaydir} contentContainerStyle={{ paddingBottom: 40 }} style={{ flex: 1 }}>
          <View style={{ flexDirection: "row" }}>
            <View style={{ width: SOL, paddingTop: 8 }}>
              {/* Şimdiki saat kenarda yazar; çizgi randevuların altından geçer, adların üstünü çizmez. */}
              {sutunlar.some((c) => c.gun === bugun) && simdiDk >= bas && simdiDk <= son ? (
                <View style={{ position: "absolute", zIndex: 1, right: 2, top: 8 + ((simdiDk - bas) / 30) * Y - 9, height: 18, borderRadius: 9, paddingHorizontal: 5, justifyContent: "center", backgroundColor: t.hata }}><Text allowFontScaling={false} style={{ fontSize: 11, fontWeight: "700", color: t.zemin, fontVariant: ["tabular-nums"] }}>{saatMetni(Math.floor(simdiDk))}</Text></View>
              ) : null}
              {Array.from({ length: (son - bas) / 60 }, (_, i) => (
                <View key={i} style={{ height: Y * 2 }}><Text maxFontSizeMultiplier={1.2} style={{ fontSize: 12, color: t.soluk, textAlign: "right", paddingRight: 6, marginTop: -7, fontVariant: ["tabular-nums"] }}>{saatMetni(bas + i * 60)}</Text></View>
              ))}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} scrollEventThrottle={16} onScroll={(e) => baslik.current?.scrollTo({ x: e.nativeEvent.contentOffset.x, animated: false })}>
              {yerlesim.satir.map((c) => (
                <View key={c.kuafor + c.gun} style={{ width: gen, borderLeftWidth: 1, borderLeftColor: t.cizgi }}>
                  <View style={{ marginTop: 8, height: ((son - bas) / 30) * Y, backgroundColor: t.pasif }}>
                    {c.bos.map((h) => (
                      <Pressable
                        key={h.dk}
                        disabled={h.gecmis || salon.setup}
                        accessibilityRole="button"
                        accessibilityLabel={`${c.ad} ${c.alt} ${saatMetni(h.dk)} boş`}
                        accessibilityHint="Randevu eklemek için dokun, kapatmak için basılı tut"
                        onPress={() => void bosaDokun(c.kuafor, c.gun, h.dk)}
                        onLongPress={() => void uzunBas(c.kuafor, c.gb, h.dk)}
                        style={({ pressed }) => ({ position: "absolute", left: 0, right: 0, top: ((h.dk - bas) / 30) * Y, height: Y, backgroundColor: pressed ? t.vurguZemin : t.kart, borderTopWidth: 1, borderTopColor: t.cizgi, alignItems: "center", justifyContent: "center", opacity: h.gecmis ? 0.55 : 1 })}
                      >
                        {h.gecmis ? null : <Ionicons name={tasinan ? "arrow-down-circle-outline" : "add"} size={16} color={tasinan ? t.vurgu : t.cizgi} />}
                      </Pressable>
                    ))}
                    {c.gun === bugun && simdiDk >= bas && simdiDk <= son ? (
                      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: ((simdiDk - bas) / 30) * Y, height: 2, backgroundColor: t.hata }} />
                    ) : null}
                    {c.rnd.map(({ r: x, dk }) => <Blok key={x.id} r={x} ust={((dk - bas) / 30) * Y} simdi={simdi} dar={gen < 100} secili={tasinan?.id === x.id} saat={saatMetni(Math.round(dk))} ac={() => (tasi.isPending ? bilgiVer("Taşınıyor…") : router.push(`/randevu/${x.id}`))} />)}
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
          {!sutunlar.length ? <Yazi renk="soluk" stil={{ textAlign: "center", padding: 24 }}>Aktif kuaför yok. Diğer → Kuaförler&apos;den ekle.</Yazi> : null}
          <Yazi boy="mini" renk="soluk" stil={{ textAlign: "center", padding: 12 }}>Boş saate dokun: randevu ekle. Basılı tut: o yarım saati kapat.</Yazi>
        </ScrollView>
      </Sorgu>
    </View>
  );
}

function Blok(p: { r: Randevu; ust: number; simdi: number; dar: boolean; secili: boolean; saat: string; ac: () => void }) {
  const t = useTema();
  const { r } = p;
  const kapandi = Date.parse(r.ends_at) <= p.simdi;
  const [z, y] =
    r.status === "completed" ? [t.iyiZemin, t.iyi] : r.status === "no_show" ? [t.hataZemin, t.hata] : kapandi ? [t.uyariZemin, t.uyari] : [t.vurguZemin, t.vurgu];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${p.saat}, ${musteriAdi(r)}, ${r.hizmetler.join(", ")}`}
      onPress={p.ac}
      style={({ pressed }) => ({ position: "absolute", left: 2, right: r.status === "no_show" ? "50%" : 2, top: p.ust + 1, height: Y - 2, backgroundColor: z, borderRadius: 8, borderLeftWidth: 3, borderLeftColor: y, borderWidth: p.secili ? 2 : 0, borderColor: t.vurgu, paddingHorizontal: 6, paddingVertical: 4, overflow: "hidden", opacity: pressed ? 0.7 : 1 })}
    >
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: t.yazi, fontWeight: "600", fontSize: p.dar ? 12 : 14 }}>{p.dar ? musteriAdi(r).split(" ")[0] : musteriAdi(r)}</Text>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.15} style={{ color: t.soluk, fontSize: 12 }}>{p.dar ? p.saat : `${p.saat} · ${r.hizmetler.join(", ")}`}</Text>
    </Pressable>
  );
}
