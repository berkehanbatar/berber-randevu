import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Keyboard, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Anahtar, Bolum, Dugme, Ekran, Girdi, Kart, Rozet, Secenekler, Sorgu, Uyari, Yazi } from "@/bilesen/ui";
import { fiyatCoz, hazirHizmetler, ortakFiyat, turTahmini } from "@/lib/hizmet";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { useTema } from "@/tema";
import { useBenimKuaforler, useEylem, useHizmetler } from "@/veri/kancalar";
import type { Hizmet, HizmetVerisi, Kuafor } from "@/veri/tipler";

const HEPSI = "hepsi";
// Hizmet ekleme ve bütün fiyatlar tek sayfada. Fiyatı olmayan hizmet müşteriye görünmez.
export default function Hizmetler() {
  const { kaynak, salon } = usePanel();
  const router = useRouter();
  const t = useTema();
  const alt = useSafeAreaInsets().bottom;
  const h = useHizmetler();
  const { liste: kuaforler, data: kuaforVerisi } = useBenimKuaforler();
  const [acik, setAcik] = useState(false);
  const [kim, setKim] = useState(HEPSI);
  const [taslak, setTaslak] = useState<Record<string, string>>({});

  const secili = kim === HEPSI ? kuaforler.map((k) => k.id) : [kim];
  const ortak = (id: string) => ortakFiyat(h.data?.fiyatlar ?? [], id, secili);
  const degisen = Object.entries(taslak).filter(([id, v]) => v.trim() !== ortak(id).deger);
  const kaydet = useEylem(async () => {
    if (degisen.some(([, v]) => fiyatCoz(v) === undefined)) throw new Error("Fiyatı yalnız rakamla yaz (ör. 500).");
    for (const [id, v] of degisen) for (const k of secili) await kaynak.fiyatKaydet(salon.id, k, id, fiyatCoz(v)!);
  }, { tazele: ["hizmetler"], bitince: () => setTaslak({}), mesaj: "Fiyatlar kaydedildi" });
  const fiyatKaydet = () => { Keyboard.dismiss(); kaydet.mutate(undefined); };
  const bos = h.data !== undefined && !h.data.hizmetler.length;

  return (
    <View style={{ flex: 1 }}>
      <Ekran yenile={() => h.refetch()} altBosluk={degisen.length ? 110 : undefined}>
        <Sorgu s={h}>
          {kuaforVerisi && !kuaforler.length ? (
            <Uyari metin="Fiyat kuaföre göre girilir. Önce kuaför ekle; tek çalışıyorsan kendini ekle."><Dugme ad="Kuaför ekle" tur="ikincil" kucuk bas={() => router.push("/ayar/kuaforler")} /></Uyari>
          ) : null}
          {acik || bos ? <Ekle veri={h.data!} kuaforler={kuaforler} kapat={bos ? undefined : () => setAcik(false)} /> : <Dugme ad="Hizmet ekle" simge="add" bas={() => setAcik(true)} />}
          {bos ? null : (
            <>
              <Bolum ad="Hizmetler ve fiyatlar" />
              {kuaforler.length > 1 ? <Secenekler kaydir secili={kim} sec={(v) => { setKim(v); setTaslak({}); }} liste={[{ deger: HEPSI, ad: "Bütün kuaförler" }, ...kuaforler.map((k) => ({ deger: k.id, ad: k.name }))]} /> : null}
              {kuaforler.length ? <Yazi boy="kucuk" renk="soluk">{kim === HEPSI && kuaforler.length > 1 ? "Yazdığın fiyat bütün kuaförlere işlenir. Kişiye özel fiyat için yukarıdan kuaförü seç." : "Fiyatı boş olan hizmeti kuaför yapmıyor sayılır, müşteriye görünmez."}</Yazi> : null}
              {h.data?.kategoriler.map((k) => {
                const l = h.data!.hizmetler.filter((x) => x.category_id === k.id);
                return l.length ? (
                  <View key={k.id} style={{ gap: 6 }}>
                    <Yazi boy="kucuk" kalin renk="soluk">{k.name}</Yazi>
                    <Kart bosluksuz>
                      {l.map((x, i) => <HizmetSatiri key={x.id} h={x} son={i === l.length - 1} fiyatli={kuaforler.length > 0} {...ortak(x.id)} taslak={taslak[x.id]} yaz={(v) => setTaslak((o) => ({ ...o, [x.id]: v }))} ac={() => router.push(`/ayar/hizmet/${x.id}`)} />)}
                    </Kart>
                  </View>
                ) : null;
              })}
            </>
          )}
        </Sorgu>
      </Ekran>
      {degisen.length ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: alt + 12, backgroundColor: t.zemin, borderTopWidth: 1, borderTopColor: t.cizgi }}>
          <Dugme ad={`Fiyatları kaydet (${degisen.length})`} simge="checkmark" bekliyor={kaydet.isPending} bas={fiyatKaydet} />
        </View>
      ) : null}
    </View>
  );
}

function HizmetSatiri(p: { h: Hizmet; son: boolean; fiyatli: boolean; deger: string; ipucu: string; taslak?: string; yaz: (v: string) => void; ac: () => void }) {
  const t = useTema();
  const v = p.taslak ?? p.deger;
  const hatali = fiyatCoz(v) === undefined;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", minHeight: 58, paddingRight: 12, borderBottomWidth: p.son ? 0 : 1, borderBottomColor: t.cizgi }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${p.h.name}${p.h.active ? "" : ", kapalı"}, düzenle`} onPress={p.ac} style={({ pressed }) => ({ flex: 1, minHeight: 58, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16, paddingRight: 8, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
        <Yazi stil={{ flexShrink: 1 }}>{p.h.name}</Yazi>
        <Ionicons name="create-outline" size={17} color={t.girdi} />
        {p.h.active ? null : <Rozet ad="Kapalı" />}
      </Pressable>
      {p.fiyatli && p.h.active ? (
        <View style={{ width: 124, minHeight: 44, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 11, borderColor: hatali ? t.hata : v !== p.deger ? t.vurgu : t.girdi, backgroundColor: t.kart, paddingHorizontal: 10 }}>
          <Yazi renk="soluk">₺</Yazi>
          <TextInput accessibilityLabel={`${p.h.name} fiyatı`} value={v} onChangeText={p.yaz} placeholder={p.ipucu} placeholderTextColor={t.ipucu} keyboardType="decimal-pad" maxLength={10} selectTextOnFocus maxFontSizeMultiplier={1.3} style={{ flex: 1, minWidth: 0, minHeight: 42, color: t.yazi, fontSize: 16, textAlign: "right", padding: 0 }} />
        </View>
      ) : null}
    </View>
  );
}

function Ekle({ veri, kuaforler, kapat }: { veri: HizmetVerisi; kuaforler: Kuafor[]; kapat?: () => void }) {
  const { kaynak, salon } = usePanel();
  const [ad, setAd] = useState("");
  const [tur, setTur] = useState<number | null>(null); // kişi seçerse tahminin yerine geçer
  const [fiyat, setFiyat] = useState("");
  const [ayni, setAyni] = useState(true);
  const [ozel, setOzel] = useState<Record<string, string>>({});
  const kat = tur ?? turTahmini(ad);
  const hazir = hazirHizmetler(veri.hizmetler.map((x) => x.name));
  const tek = ayni || kuaforler.length < 2;
  const fiyatlar = kuaforler.map((k) => ({ k: k.id, f: fiyatCoz(tek ? fiyat : (ozel[k.id] ?? "")) }));
  const hatali = fiyatlar.some((x) => x.f === undefined);
  const fiyatVar = fiyatlar.some((x) => typeof x.f === "number");
  const ekle = useEylem(async (_fiyatli: boolean) => {
    const id = await kaynak.hizmetKaydet(salon.id, { name: ad, category_id: kat! });
    try {
      for (const x of fiyatlar) if (typeof x.f === "number") await kaynak.fiyatKaydet(salon.id, x.k, id, x.f);
    } catch {
      throw new Error("Hizmet eklendi ama fiyatı kaydedilemedi. Fiyatı aşağıdaki listeden yaz.");
    } finally {
      setAd(""); setTur(null); setFiyat(""); setOzel({});
    }
  }, { tazele: ["hizmetler"], bitince: (fiyatli) => seritGoster(fiyatli ? "Hizmet eklendi" : "Hizmet eklendi, fiyatı eksik") });
  return (
    <Kart>
      <Yazi boy="alt" kalin baslik>Hizmet ekle</Yazi>
      {hazir.length ? (
        <>
          <Yazi boy="kucuk" renk="soluk">Hazır listeden dokun ya da adını kendin yaz.</Yazi>
          <Secenekler kaydir secili={ad} sec={(v) => { setAd(v); setTur(null); }} liste={hazir.map((x) => ({ deger: x, ad: x }))} />
        </>
      ) : null}
      <Girdi ad="Hizmet adı" value={ad} onChangeText={setAd} maxLength={80} placeholder="Örn. Saç kesimi" />
      {kuaforler.length > 1 ? <View style={{ marginHorizontal: -16 }}><Anahtar son ad="Bütün kuaförlerde aynı fiyat" acik={ayni} degis={setAyni} /></View> : null}
      {!kuaforler.length ? null : tek ? (
        <Girdi ad="Fiyat (₺)" value={fiyat} onChangeText={setFiyat} keyboardType="decimal-pad" maxLength={10} placeholder="Örn. 500" hata={hatali ? "Yalnız rakamla yaz (ör. 500)." : undefined} />
      ) : (
        kuaforler.map((k) => <Girdi key={k.id} ad={`${k.name} (₺)`} value={ozel[k.id] ?? ""} onChangeText={(v) => setOzel((o) => ({ ...o, [k.id]: v }))} keyboardType="decimal-pad" maxLength={10} placeholder="Boş: yapmıyor" hata={fiyatCoz(ozel[k.id] ?? "") === undefined ? "Yalnız rakamla yaz (ör. 500)." : undefined} />)
      )}
      {kat !== null ? (
        <>
          <Yazi boy="kucuk" kalin>Tür</Yazi>
          <Secenekler kaydir secili={kat} sec={setTur} liste={veri.kategoriler.map((k) => ({ deger: k.id, ad: k.name }))} />
        </>
      ) : null}
      <Dugme ad="Ekle" simge="add" pasif={ad.trim().length < 2 || kat === null || hatali} bekliyor={ekle.isPending} bas={() => ekle.mutate(fiyatVar)} />
      {kapat ? <Dugme ad="Kapat" tur="sade" kucuk bas={kapat} /> : null}
    </Kart>
  );
}
