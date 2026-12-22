import { useState } from "react";
import { AralikSecici, type AralikDk } from "@/bilesen/aralik";
import { Bolum, Dugme, Ekran, Kart, Satir, Secenekler, SimgeDugme, Sorgu, Yan, Yazi, bilgiVer, sor } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { araligiCoz, dakika, gunAnahtari, gunBaslangici, gunEkle, gunEtiketi, mesaiDisindakiler, saatEtiketi, saatMetni } from "@/site";
import { useBenimKuaforler, useBugun, useEylem, useRandevular, useSaatler } from "@/veri/kancalar";
import type { Randevu, SaatVerisi } from "@/veri/tipler";

const GUN = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];

export default function Saatler() {
  const { liste, ...k } = useBenimKuaforler();
  const s = useSaatler();
  const [kisi, setKisi] = useState<string | null>(null);
  const kuafor = kisi ?? liste[0]?.id;
  if (k.data && !liste.length) return <Ekran><Yazi>Aktif kuaför yok.</Yazi></Ekran>;
  return (
    <Ekran yenile={() => s.refetch()}>
      {liste.length > 1 ? <Secenekler kaydir secili={kuafor} sec={setKisi} liste={liste.map((x) => ({ deger: x.id, ad: x.name }))} /> : null}
      <Sorgu s={s}>
        {kuafor && s.data ? (
          <>
            <Izinler kuafor={kuafor} veri={s.data} />
            <EkSaatler kuafor={kuafor} veri={s.data} />
            <Haftalik key={kuafor + JSON.stringify(s.data.haftalik)} kuafor={kuafor} veri={s.data} />
          </>
        ) : null}
      </Sorgu>
    </Ekran>
  );
}

// Değişiklik randevuları iptal etmez; etkilenenler önce listelenip onay istenir (web ile aynı kural).
function useEtkilenen() {
  const { salon } = usePanel();
  const r = useRandevular();
  return {
    gelecek: (kuaforler: string[]) => (r.data ?? []).filter((x) => x.status === "confirmed" && kuaforler.includes(x.barber_id) && Date.parse(x.starts_at) > Date.now()),
    onay: async (l: Randevu[], neden: string) => {
      if (!r.data) { bilgiVer("Randevular henüz yüklenmedi", "Birkaç saniye sonra tekrar dene."); return false; }
      if (!l.length) return true;
      const satir = l.slice(0, 8).map((x) => `${gunEtiketi(gunAnahtari(new Date(x.starts_at), salon.timezone)).tarih} ${saatEtiketi(x.starts_at, salon.timezone)} ${x.customer_name ?? ""}`);
      return sor(`${l.length} randevu etkileniyor`, `${neden} Randevular iptal olmaz, takvimde kalır:\n\n${satir.join("\n")}${l.length > 8 ? `\n… ve ${l.length - 8} randevu daha` : ""}`, "Yine de kaydet");
    },
  };
}

function Haftalik({ kuafor, veri }: { kuafor: string; veri: SaatVerisi }) {
  const { kaynak, salon } = usePanel();
  const { gelecek, onay } = useEtkilenen();
  const ilk = () => GUN.map((_, i) => veri.haftalik.filter((h) => h.barber_id === kuafor && h.weekday === i + 1).map((h): AralikDk => [dakika(h.start_time), dakika(h.end_time)]).sort((a, b) => a[0] - b[0]));
  const [gunler, setGunler] = useState<AralikDk[][]>(ilk);
  const [acik, setAcik] = useState<number | null>(null);
  const degisti = JSON.stringify(gunler) !== JSON.stringify(ilk());
  const yaz = (g: number, l: AralikDk[]) => setGunler((x) => x.map((y, i) => (i === g ? l : y)));
  // Bitişik ya da üst üste binen aralıklar tek aralığa iner.
  const birlestir = (l: AralikDk[]) => [...l].sort((a, b) => a[0] - b[0]).reduce<AralikDk[]>((t, [a, b]) => { const s = t.at(-1); if (s && a <= s[1]) s[1] = Math.max(s[1], b); else t.push([a, b]); return t; }, []);
  const kaydet = useEylem((r: { weekday: number; start: string; end: string }[]) => kaynak.haftalikKaydet(kuafor, r), { tazele: ["saatler"], mesaj: "Çalışma saatleri kaydedildi." });
  const gonder = async () => {
    const r = gunler.flatMap((l, i) => birlestir(l).map(([a, b]) => ({ weekday: i + 1, start: saatMetni(a), end: saatMetni(b) })));
    const ekler = veri.ekler.filter((e) => e.barber_id === kuafor);
    // Zaten mesai dışında olan randevular değişiklikten etkilenmez, sayılmaz.
    const once = new Set(mesaiDisindakiler(gelecek([kuafor]), salon.timezone, veri.haftalik.filter((h) => h.barber_id === kuafor), ekler).map((x) => x.id));
    const disi = mesaiDisindakiler(gelecek([kuafor]), salon.timezone, r.map((x) => ({ weekday: x.weekday, start_time: x.start, end_time: x.end })), ekler).filter((x) => !once.has(x.id));
    if (await onay(disi, "Yeni düzende bu randevular çalışma saatlerinin dışında kalıyor.")) kaydet.mutate(r);
  };
  const molaEkle = (g: number) => {
    const l = gunler[g];
    const i = l.findIndex(([a, b]) => b - a >= 90);
    if (i < 0) return;
    const [a, b] = l[i];
    const orta = a <= 720 && b >= 810 ? 750 : Math.round((a + b) / 2 / 30) * 30;
    yaz(g, [...l.slice(0, i), [a, orta], [orta + 30, b], ...l.slice(i + 1)]);
  };
  return (
    <>
      <Bolum ad="Haftalık düzen" />
      <Kart bosluksuz>
        {GUN.map((ad, g) => {
          const l = gunler[g];
          return (
            <Kart key={ad} bosluksuz stil={{ borderWidth: 0, borderRadius: 0 }}>
              <Satir ad={ad} deger={l.length ? l.map(([a, b]) => `${saatMetni(a)}–${saatMetni(b)}`).join(", ") : "Kapalı"} bas={() => setAcik(acik === g ? null : g)} son={g === 6 && acik !== g} />
              {acik === g ? (
                <Kart stil={{ borderWidth: 0, borderRadius: 0 }}>
                  {l.map((a, i) => <AralikSecici key={i} a={a} degis={(n) => yaz(g, l.map((x, j) => (j === i ? n : x)))} sil={() => yaz(g, l.filter((_, j) => j !== i))} />)}
                  <Yan sar>
                    {l.length ? <Dugme ad="Mola ekle" tur="ikincil" kucuk bas={() => molaEkle(g)} /> : <Dugme ad="Bu gün çalışılıyor" tur="ikincil" kucuk bas={() => yaz(g, [[540, 1260]])} />}
                    <Dugme ad="Tüm günlere kopyala" tur="ikincil" kucuk bas={() => setGunler((x) => x.map(() => l.map(([a, b]): AralikDk => [a, b])))} />
                  </Yan>
                </Kart>
              ) : null}
            </Kart>
          );
        })}
      </Kart>
      <Dugme ad="Haftalık düzeni kaydet" pasif={!degisti} bekliyor={kaydet.isPending} bas={() => void gonder()} />
    </>
  );
}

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
      <Bolum ad="İzin ve kapalı saatler" sag={<SimgeDugme simge={ac ? "close" : "add-circle"} ad={ac ? "Vazgeç" : "İzin ekle"} renk="vurgu" bas={() => setAc(!ac)} />} />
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
