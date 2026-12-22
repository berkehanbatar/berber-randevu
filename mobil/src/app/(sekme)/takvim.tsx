import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { RandevuSatiri, saatUyarisi } from "@/bilesen/randevu";
import { KuaforGunu, Lejant, useGunSaatleri } from "@/bilesen/saat-izgara";
import { Bolum, Dugme, Ekran, Kart, Secenekler, SimgeDugme, Sorgu, Uyari, Yan, Yazi, sor, useSimdi } from "@/bilesen/ui";
import { etkin } from "@/lib/hesap";
import { seritGoster } from "@/lib/serit";
import { tasimaAyarla, useTasima } from "@/lib/tasima";
import { usePanel } from "@/oturum";
import { gunAnahtari, gunEkle, gunEtiketi, haftaBasi, saatMetni } from "@/site";
import { useTema } from "@/tema";
import { useBenimKuaforler, useEylem, useKuaforler } from "@/veri/kancalar";

export default function Takvim() {
  const { salon, kaynak } = usePanel();
  const t = useTema();
  const router = useRouter();
  const { r, s, gunu } = useGunSaatleri();
  const tum = useKuaforler();
  const { liste, isPending } = useBenimKuaforler();
  const simdi = useSimdi(30_000);
  const tz = salon.timezone;
  const bugun = gunAnahtari(new Date(simdi), tz);
  const [gun, setGun] = useState(bugun);
  const [gorunum, setGorunum] = useState<"gun" | "hafta">("gun");
  const [kisi, setKisi] = useState("hepsi");
  const [kapat, setKapat] = useState(false);
  const tasinan = useTasima();
  const gorunen = liste.filter((k) => kisi === "hepsi" || k.id === kisi);
  const hafta = haftaBasi(gun);
  const gunler = Array.from({ length: 7 }, (_, i) => gunEkle(hafta, i));
  const adim = gorunum === "gun" ? 1 : 7;
  const randevular = (g: string) => (r.data ?? []).filter((x) => etkin(x) && gorunen.some((k) => k.id === x.barber_id) && gunAnahtari(new Date(x.starts_at), tz) === g).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const gunun = randevular(gun);

  const tasi = useEylem((h: { kuafor: string; saat: string }) => kaynak.randevuTasi(tasinan!.id, h.kuafor, gun, h.saat), { tazele: ["randevular"], bitince: () => { tasimaAyarla(null); seritGoster("Randevu taşındı"); } });
  const tasiSor = async (kuafor: string, dk: number) => {
    if (tasi.isPending) return;
    const uyari = s.data && saatUyarisi(s.data, kuafor, gun, dk, tz);
    const e = gunEtiketi(gun);
    if (await sor("Randevu taşınsın mı?", `${tasinan!.ad}: ${e.tarih} ${e.gun} ${saatMetni(dk)}.${uyari ? ` ${uyari}` : ""} Müşteriye otomatik bildirim gitmez.`, "Taşı")) tasi.mutate({ kuafor, saat: saatMetni(dk) });
  };

  return (
    <Ekran yenile={() => Promise.all([r.refetch(), s.refetch()])}>
      <View style={{ gap: 8 }}>
        <Yan stil={{ justifyContent: "space-between" }}>
          <SimgeDugme simge="chevron-back" ad={gorunum === "gun" ? "Önceki gün" : "Önceki hafta"} bas={() => setGun(gunEkle(gun, -adim))} />
          <Pressable accessibilityRole="button" accessibilityLabel="Bugüne dön" onPress={() => setGun(bugun)} style={{ minHeight: 44, justifyContent: "center" }}>
            <Yazi kalin boy="alt">{gorunum === "gun" ? `${gunEtiketi(gun).tarih} ${gunEtiketi(gun).gun}${gun === bugun ? " · Bugün" : ""}` : `${gunEtiketi(hafta).tarih} – ${gunEtiketi(gunEkle(hafta, 6)).tarih}`}</Yazi>
            {(gorunum === "gun" ? gun !== bugun : !gunler.includes(bugun)) ? <Yazi boy="mini" kalin renk="vurgu" stil={{ textAlign: "center" }}>Bugüne dön</Yazi> : null}
          </Pressable>
          <SimgeDugme simge="chevron-forward" ad={gorunum === "gun" ? "Sonraki gün" : "Sonraki hafta"} bas={() => setGun(gunEkle(gun, adim))} />
        </Yan>
        {gorunum === "gun" ? (
          <Yan ara={4}>
            {gunler.map((g) => {
              const adet = randevular(g).filter((x) => x.status === "confirmed").length;
              const on = g === gun;
              return (
                <Pressable key={g} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${gunEtiketi(g).tarih} ${gunEtiketi(g).gun}, ${adet} randevu`} onPress={() => setGun(g)}
                  style={{ flex: 1, minHeight: 58, borderRadius: 14, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: on ? t.ana : g === bugun ? t.vurguZemin : "transparent" }}>
                  <Text style={{ fontSize: 12, color: on ? t.anaYazi : t.soluk }}>{gunEtiketi(g).gun}</Text>
                  <Text style={{ fontSize: 17, fontWeight: "600", color: on ? t.anaYazi : t.yazi }}>{Number(g.slice(8))}</Text>
                  <View style={{ height: 5, width: adet ? Math.min(26, 5 + adet * 2) : 0, borderRadius: 3, backgroundColor: on ? t.anaYazi : t.hata }} />
                </Pressable>
              );
            })}
          </Yan>
        ) : null}
      </View>
      <Yan stil={{ justifyContent: "space-between" }}>
        <Secenekler secili={gorunum} sec={(v) => { setGorunum(v); setKapat(false); }} liste={[{ deger: "gun", ad: "Gün" }, { deger: "hafta", ad: "Hafta" }]} />
        <Dugme ad="Randevu ekle" simge="add" kucuk pasif={salon.setup} bas={() => router.push({ pathname: "/randevu/yeni", params: { gun: gun < bugun ? bugun : gun } })} />
      </Yan>
      {liste.length > 1 ? <Secenekler kaydir secili={kisi} sec={setKisi} liste={[{ deger: "hepsi", ad: "Tüm salon" }, ...liste.map((k) => ({ deger: k.id, ad: k.name }))]} /> : null}
      {tasinan ? <Uyari tur="vurgu" metin={`${tasinan.ad} taşınıyor. Günü seç, sonra yeşil bir saate dokun.`}><Dugme ad="Taşımaktan vazgeç" tur="ikincil" kucuk bas={() => tasimaAyarla(null)} /></Uyari> : null}
      <Lejant />
      <Sorgu s={r}>
        <Sorgu s={s.fetchStatus === "idle" && s.isPending ? { ...s, data: null } : s}>
          {!isPending && !liste.length ? <Yazi renk="soluk">Aktif kuaför yok. Diğer → Kuaförler&apos;den ekle.</Yazi> : null}
          {gorunum === "gun" ? (
            <>
              {tasinan || gun < bugun ? null : kapat ? (
                <Uyari tur="vurgu" metin="Yeşil saate dokun: kapanır. Beyaz saate dokun: açılır. Hemen kaydedilir."><Dugme ad="Bitti" kucuk bas={() => setKapat(false)} /></Uyari>
              ) : (
                <Dugme ad="Çalışmayacağım saatleri seç" tur="ikincil" simge="moon-outline" bas={() => setKapat(true)} />
              )}
              {gorunen.map((k) => <KuaforGunu key={k.id + gun} kuafor={k} gun={gun} simdi={simdi} kapat={kapat && !tasinan && gun >= bugun} bosa={tasinan ? (id, dk) => void tasiSor(id, dk) : undefined} />)}
              <Bolum ad={gunun.length ? `Randevular (${gunun.length})` : "Randevular"} />
              <Kart bosluksuz={gunun.length > 0}>
                {gunun.length ? gunun.map((x, i) => <RandevuSatiri key={x.id} r={x} simdi={simdi} kuafor={gorunen.length > 1 ? tum.data?.find((k) => k.id === x.barber_id)?.name : undefined} son={i === gunun.length - 1} />) : <Yazi renk="soluk">Bu gün için randevu yok.</Yazi>}
              </Kart>
            </>
          ) : (
            <Kart bosluksuz>
              {gunler.map((g, i) => {
                const satirlar = gorunen.map((k) => ({ k, l: gunu(k.id, g, simdi) })).filter((x) => x.l.length);
                const h = satirlar.flatMap((x) => x.l);
                const say = (d: string) => h.filter((x) => x.durum === d).length;
                const [bos, dolu, kapali] = [say("bos"), say("dolu"), say("kapali")];
                const biten = h.filter((x) => x.durum === "gecmis" && x.r && !x.devam).length;
                const e = gunEtiketi(g);
                const ozet = !h.length ? "Kapalı" : g < bugun ? `${biten} randevu` : [`${bos} boş`, `${dolu} dolu`, kapali ? `${kapali} kapalı` : null].filter(Boolean).join(" · ");
                return (
                  <Pressable key={g} accessibilityRole="button" accessibilityLabel={`${e.tarih} ${e.gun}, ${ozet}`} onPress={() => { setGun(g); setGorunum("gun"); }}
                    style={({ pressed }) => ({ padding: 14, gap: 8, minHeight: 64, backgroundColor: pressed ? t.pasif : g === bugun ? t.vurguZemin : "transparent", borderBottomWidth: i === 6 ? 0 : 1, borderBottomColor: t.cizgi })}>
                    <Yan stil={{ justifyContent: "space-between" }}>
                      <Yazi kalin>{`${e.gun}, ${e.tarih}${g === bugun ? " · Bugün" : ""}`}</Yazi>
                      <Yazi boy="kucuk" renk="soluk">{ozet}</Yazi>
                    </Yan>
                    {satirlar.map(({ k, l }) => (
                      <Yan key={k.id}>
                        {satirlar.length > 1 ? <Yazi boy="mini" renk="soluk" satir={1} stil={{ width: 64 }}>{k.name}</Yazi> : null}
                        <View style={{ flex: 1, flexDirection: "row", height: 12, gap: 1 }}>
                          {l.map((x) => <View key={x.dk} style={{ flex: 1, borderRadius: 2, borderWidth: x.durum === "kapali" ? 1 : 0, borderColor: t.girdi, backgroundColor: x.durum === "dolu" ? t.hata : x.durum === "bos" ? t.iyi : x.durum === "kapali" ? t.kart : x.r ? t.girdi : t.pasif }} />)}
                        </View>
                      </Yan>
                    ))}
                  </Pressable>
                );
              })}
            </Kart>
          )}
        </Sorgu>
      </Sorgu>
    </Ekran>
  );
}
