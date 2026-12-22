import { useMemo, useState } from "react";
import { Share, View } from "react-native";
import { Cubuklar, Sutunlar } from "@/bilesen/grafik";
import { Bolum, Dugme, Ekran, Kart, Secenekler, Sorgu, Uyari, Yan, Yazi } from "@/bilesen/ui";
import { rapor } from "@/lib/hesap";
import { usePanel } from "@/oturum";
import { ayBasi, fiyatEtiketi, gunEkle, gunEtiketi, haftaBasi, oncekiAyBasi, saatMetni } from "@/site";
import { useBenimKuaforler, useBugun, useGecmis, useKuaforler } from "@/veri/kancalar";

type Donem = "bugun" | "hafta" | "ay" | "gecen" | "doksan";
const GUN = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
const yuzde = (n: number) => `%${Math.round(n * 100)}`;

export default function RaporEkrani() {
  const { salon } = usePanel();
  const g = useGecmis();
  const kuaforler = useKuaforler();
  const { liste } = useBenimKuaforler();
  const bugun = useBugun();
  const [donem, setDonem] = useState<Donem>("ay");
  const [kisi, setKisi] = useState("hepsi");
  // [baş, son), karşılaştırma [eskiBaş, eskiSon): süren dönem, öncekinin aynı uzunluktaki başıyla kıyaslanır.
  const [bas, son, eBas, eSon] = useMemo((): [string, string, string, string] => {
    const yarin = gunEkle(bugun, 1);
    const fark = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
    if (donem === "bugun") return [bugun, yarin, gunEkle(bugun, -7), gunEkle(bugun, -6)];
    if (donem === "hafta") { const h = haftaBasi(bugun); return [h, yarin, gunEkle(h, -7), gunEkle(yarin, -7)]; }
    if (donem === "gecen") { const b = oncekiAyBasi(bugun); return [b, ayBasi(bugun), oncekiAyBasi(b), b]; }
    if (donem === "doksan") return [gunEkle(yarin, -90), yarin, gunEkle(yarin, -180), gunEkle(yarin, -90)];
    const a = ayBasi(bugun), e = oncekiAyBasi(bugun);
    const es = gunEkle(e, fark(a, yarin));
    return [a, yarin, e, es < a ? es : a];
  }, [donem, bugun]);
  const veri = useMemo(() => (g.data ?? []).filter((r) => kisi === "hepsi" || r.barber_id === kisi), [g.data, kisi]);
  const [x, e] = useMemo(() => { const s = Date.now(); return [rapor(veri, bas, son, salon.timezone, s), rapor(veri, eBas, eSon, salon.timezone, s)]; }, [veri, bas, son, eBas, eSon, salon.timezone]);
  const degisim = e.kazanc ? (x.kazanc - e.kazanc) / e.kazanc : null;
  const ort = x.kesim ? x.kazanc / x.kesim : 0;
  const tr = (d: string) => gunEtiketi(d).tarih;
  // 90 günde sütunlar haftalık toplanır (90 ince sütuna dokunulamaz).
  const sutun = donem === "doksan"
    ? Array.from({ length: Math.ceil(x.gunler.length / 7) }, (_, i) => { const l = x.gunler.slice(i * 7, i * 7 + 7); return { ad: tr(l[0].gun), tam: `${tr(l[0].gun)} – ${tr(l.at(-1)!.gun)}`, deger: l.reduce((t, d) => t + d.kazanc, 0) }; })
    : x.gunler.map((d) => ({ ad: String(Number(d.gun.slice(8))), tam: `${tr(d.gun)} ${gunEtiketi(d.gun).gun}`, deger: d.kazanc }));

  return (
    <Ekran yenile={() => g.refetch()}>
      <Secenekler kaydir secili={donem} sec={setDonem} liste={[{ deger: "bugun", ad: "Bugün" }, { deger: "hafta", ad: "Bu hafta" }, { deger: "ay", ad: "Bu ay" }, { deger: "gecen", ad: "Geçen ay" }, { deger: "doksan", ad: "Son 90 gün" }]} />
      {liste.length > 1 ? <Secenekler kaydir secili={kisi} sec={setKisi} liste={[{ deger: "hepsi", ad: "Tüm salon" }, ...liste.map((k) => ({ deger: k.id, ad: k.name }))]} /> : null}
      <Sorgu s={g}>
        <Kart>
          <Yazi boy="kucuk" renk="soluk">{`Kazanç · ${tr(bas)} – ${tr(gunEkle(son, -1))}`}</Yazi>
          <Yazi boy="dev" kalin>{fiyatEtiketi(x.kazanc)}</Yazi>
          <Yazi boy="kucuk" renk={degisim === null ? "soluk" : degisim >= 0 ? "iyi" : "hata"}>
            {degisim === null ? "Önceki dönemde kayıt yok" : `${degisim >= 0 ? "▲" : "▼"} ${yuzde(Math.abs(degisim))} · ${tr(eBas)} – ${tr(gunEkle(eSon, -1))}: ${fiyatEtiketi(e.kazanc)}`}
          </Yazi>
          <Yazi boy="mini" renk="soluk">“Geldi” işaretli randevuların kayıtlı fiyatıdır; indirim ve bahşiş dahil değildir.</Yazi>
        </Kart>
        {x.isaretsiz ? <Uyari metin={`Son 7 günde ${x.isaretsiz} randevu işaretlenmedi; kazanca girmedi. Bugün ekranından işaretle.`} /> : null}
        <Kart>
          <Yan>{[[String(x.kesim), "gelen"], [fiyatEtiketi(Math.round(ort)), "ortalama"], [yuzde(x.gelmemeOrani), `gelmedi (${x.gelmedi})`]].map(([a, b]) => <Olcu key={b} a={a} b={b} />)}</Yan>
          <Yan>{[[String(x.iptal), "iptal"], [yuzde(x.internetOrani), "internetten"], [String(e.kesim), "önceki dönem gelen"]].map(([a, b]) => <Olcu key={b} a={a} b={b} />)}</Yan>
        </Kart>
        {donem !== "bugun" ? <><Bolum ad={donem === "doksan" ? "Haftalık kazanç" : "Günlük kazanç"} /><Kart><Sutunlar ad="Kazanç grafiği" veri={sutun} bicim={fiyatEtiketi} /></Kart></> : null}
        <Bolum ad="Yoğun saatler" />
        <Kart><Sutunlar ad="Saatlere göre gelen" veri={x.saatler.map((s) => ({ ad: saatMetni(s.saat * 60).slice(0, 2), tam: `${saatMetni(s.saat * 60)}–${saatMetni(s.saat * 60 + 60)}`, deger: s.adet }))} bicim={(n) => `${n} gelen`} /></Kart>
        {donem === "ay" || donem === "gecen" || donem === "doksan" ? <><Bolum ad="Yoğun günler" /><Kart><Sutunlar ad="Günlere göre gelen" veri={x.haftaGunu.map((n, i) => ({ ad: GUN[i], tam: GUN[i], deger: n }))} bicim={(n) => `${n} gelen`} /></Kart></> : null}
        {kisi === "hepsi" && x.kuaforler.length > 1 ? <><Bolum ad="Kuaförler" /><Kart><Cubuklar veri={x.kuaforler.map((k) => ({ ad: kuaforler.data?.find((y) => y.id === k.id)?.name ?? "Eski kuaför", deger: k.kazanc, yazi: `${fiyatEtiketi(k.kazanc)} · ${k.kesim} gelen` }))} /></Kart></> : null}
        {x.hizmetler.length ? <><Bolum ad="Hizmetler" /><Kart><Cubuklar veri={x.hizmetler.slice(0, 8).map((h) => ({ ad: h.ad, deger: h.adet, yazi: `${h.adet} kez` }))} /></Kart></> : null}
        <Dugme ad="Özeti paylaş" tur="ikincil" simge="share-outline" bas={() => void Share.share({ message: `${salon.name} · ${tr(bas)} – ${tr(gunEkle(son, -1))}\nKazanç: ${fiyatEtiketi(x.kazanc)}\nGelen: ${x.kesim}\nGelmedi: ${x.gelmedi}\nİptal: ${x.iptal}` }).catch(() => {})} />
      </Sorgu>
    </Ekran>
  );
}
const Olcu = ({ a, b }: { a: string; b: string }) => <View style={{ flex: 1 }} accessible accessibilityLabel={`${b}: ${a}`}><Yazi kalin boy="alt" satir={1}>{a}</Yazi><Yazi boy="mini" renk="soluk">{b}</Yazi></View>;
