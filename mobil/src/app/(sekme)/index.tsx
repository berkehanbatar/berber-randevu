import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { DurumRozeti, RandevuSatiri, musteriAdi } from "@/bilesen/randevu";
import { KuaforGunu, Lejant } from "@/bilesen/saat-izgara";
import { Kurulum } from "@/bilesen/kurulum";
import { Bolum, Bos, Dugme, Ekran, Kart, Secenekler, Sorgu, Uyari, Yan, Yazi, sor, useSimdi } from "@/bilesen/ui";
import { etkin, isaretsizler, kalanSure, sayac, siradaki } from "@/lib/hesap";
import { hatirlatmaMetni } from "@/lib/mesaj";
import { ara, mesajYaz } from "@/lib/ulas";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { fiyatEtiketi, gunAnahtari, saatEtiketi } from "@/site";
import { useTema } from "@/tema";
import { useBenimKuaforler, useEylem, useKuaforler, useRandevular } from "@/veri/kancalar";
import type { Randevu } from "@/veri/tipler";

export default function Bugun() {
  const { salon, sahip, kaynak, ben } = usePanel();
  const router = useRouter();
  const t = useTema();
  const r = useRandevular();
  const tum = useKuaforler();
  const { liste } = useBenimKuaforler();
  const simdi = useSimdi(20_000);
  const [suz, setSuz] = useState<string>("hepsi");
  const ad = (id: string) => (liste.length > 1 ? tum.data?.find((k) => k.id === id)?.name : undefined);

  const veri = (r.data ?? []).filter((x) => suz === "hepsi" || x.barber_id === suz);
  const bugun = gunAnahtari(new Date(simdi), salon.timezone);
  const gunun = veri.filter((x) => gunAnahtari(new Date(x.starts_at), salon.timezone) === bugun);
  const { koltukta, siradaki: sira } = siradaki(veri, simdi);
  const gelen = gunun.filter((x) => x.status === "completed");
  const kalan = gunun.filter((x) => x.status === "confirmed" && Date.parse(x.starts_at) > simdi);
  const gelmeyen = gunun.filter((x) => x.status === "no_show").length;
  const toplam = gunun.filter((x) => x.status !== "cancelled").length;
  const isaretsiz = isaretsizler(veri, simdi).reverse();

  return (
    <Ekran yenile={() => r.refetch()}>
      <View>
        <Yazi boy="baslik" kalin baslik>{uzunTarih(simdi, salon.timezone)}</Yazi>
        {kaynak.demo ? <Yazi boy="kucuk" renk="vurgu">Demo modu: veriler örnek. Çıkış: Diğer → Hesabım</Yazi> : null}
      </View>
      {salon.setup ? <Kurulum /> : null}
      {ben.yoneticiErisimi ? <Uyari metin="Yönetici olarak bu salondasın. Bildirim, geri sayım ve widget bu salon için çalışmaz." /> : null}
      {sahip && liste.length > 1 ? <Secenekler kaydir secili={suz} sec={setSuz} liste={[{ deger: "hepsi", ad: "Tüm salon" }, ...liste.map((k) => ({ deger: k.id, ad: k.name }))]} /> : null}
      <Sorgu s={r}>
        <GeriSayim koltukta={koltukta} sira={sira} ad={ad} />
        <Yan>
          <Dugme ad="Randevu ekle" simge="add" stil={{ flex: 1 }} bas={() => router.push("/randevu/yeni")} pasif={salon.setup} />
          <Dugme ad="Kapıdan geldi" tur="ikincil" simge="walk-outline" stil={{ flex: 1 }} bas={() => router.push("/randevu/kapidan")} pasif={salon.setup} />
        </Yan>
        {kalan.some((x) => x.customer_phone) ? (
          <Dugme ad="Gecikiyorum, müşterilere haber ver" tur="ikincil" simge="alarm-outline" bas={() => router.push("/randevu/gecikme")} />
        ) : null}
        {salon.setup ? null : (
          <>
            <Bolum ad="Bugünün saatleri" sag={<Dugme ad="Takvim" tur="sade" kucuk bas={() => router.push("/takvim")} />} />
            <Lejant />
            {liste.filter((k) => suz === "hepsi" || k.id === suz).map((k) => <KuaforGunu key={k.id} kuafor={k} gun={bugun} simdi={simdi} />)}
          </>
        )}
        {isaretsiz.length ? (
          <>
            <Bolum ad={`Geldi mi? (${isaretsiz.length})`} />
            <Kart bosluksuz>
              {isaretsiz.slice(0, 6).map((x, i, l) => <RandevuSatiri key={x.id} r={x} simdi={simdi} kuafor={ad(x.barber_id)} isaret tarih={gunAnahtari(new Date(x.starts_at), salon.timezone) !== bugun} son={i === l.length - 1} />)}
            </Kart>
          </>
        ) : null}
        <Bolum ad={`Bugünün randevuları${toplam ? ` (${toplam})` : ""}`} />
        {gunun.some(etkin) ? (
          <Kart bosluksuz>
            {gunun.filter(etkin).map((x, i, l) => <RandevuSatiri key={x.id} r={x} simdi={simdi} kuafor={ad(x.barber_id)} son={i === l.length - 1} />)}
          </Kart>
        ) : (
          <Kart><Bos simge="cafe-outline" ad="Bugün randevu yok" alt="Boş saatlerini paylaşarak takvimi doldurabilirsin."><Dugme ad="Boş saatleri paylaş" tur="ikincil" bas={() => router.push("/ayar/paylas")} /></Bos></Kart>
        )}
        <Kart>
          <Yan stil={{ justifyContent: "space-around" }}>
            <Sayi deger={String(gelen.length)} ad="gelen" />
            <Sayi deger={String(kalan.length)} ad="kalan" />
            <Sayi deger={fiyatEtiketi(gelen.reduce((t, x) => t + (x.price ?? 0), 0))} ad="bugünkü kazanç" />
          </Yan>
          {toplam ? (
            <View style={{ gap: 6 }} accessible accessibilityLabel={`Bugünkü ${toplam} randevunun ${toplam - kalan.length} tanesi başladı ya da bitti`}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: t.pasif, overflow: "hidden" }}><View style={{ height: 6, width: `${((toplam - kalan.length) / toplam) * 100}%`, backgroundColor: t.vurgu }} /></View>
              <Yazi boy="mini" renk="soluk" stil={{ textAlign: "center" }}>{[`Bugün ${toplam} randevu`, gelmeyen ? `${gelmeyen} gelmedi` : null].filter(Boolean).join(" · ")}</Yazi>
            </View>
          ) : null}
        </Kart>
      </Sorgu>
    </Ekran>
  );
}

const uzunTarih = (an: number, tz: string) => new Intl.DateTimeFormat("tr-TR", { timeZone: tz, day: "numeric", month: "long", weekday: "long" }).format(an);

const Sayi = (p: { deger: string; ad: string }) => (
  <View style={{ alignItems: "center", flex: 1 }} accessible accessibilityLabel={`${p.deger} ${p.ad}`}>
    <Yazi boy="baslik" kalin satir={1}>{p.deger}</Yazi>
    <Yazi boy="mini" renk="soluk">{p.ad}</Yazi>
  </View>
);

function GeriSayim(p: { koltukta: Randevu[]; sira: Randevu | null; ad: (id: string) => string | undefined }) {
  const simdi = useSimdi(1000);
  const { salon, kaynak } = usePanel();
  const t = useTema();
  const router = useRouter();
  const isle = useEylem((id: string) => kaynak.gelmeIsaretle(id, false), { tazele: ["randevular"], bitince: () => seritGoster("Gelmedi olarak işaretlendi") });
  // Kesim sürerken "geldi"ye geri çevrilemez; yanlış dokunuşa karşı önce sorulur.
  const gelmedi = async (k: Randevu) => {
    if (await sor("Gelmedi olarak işaretlensin mi?", `${musteriAdi(k)} için saat boşa çıkar. ${saatEtiketi(k.ends_at, salon.timezone)} olmadan düzeltemezsin.`, "Gelmedi", true)) isle.mutate(k.id);
  };
  const s = p.sira;
  const fark = s ? Date.parse(s.starts_at) - simdi : 0;
  const yakin = fark < 6 * 3_600_000;
  return (
    <>
      {p.koltukta.map((k) => {
        const kalan = Date.parse(k.ends_at) - simdi;
        const oran = Math.min(1, Math.max(0, 1 - kalan / (Date.parse(k.ends_at) - Date.parse(k.starts_at))));
        return (
          <Kart key={k.id} renk="iyiZemin">
            <Yan stil={{ justifyContent: "space-between" }}>
              <Yazi boy="kucuk" kalin renk="iyi">{["Koltukta", p.ad(k.barber_id)].filter(Boolean).join(" · ")}</Yazi>
              <Yazi kalin renk="iyi" stil={{ fontVariant: ["tabular-nums"] }}>{`${sayac(kalan)} kaldı`}</Yazi>
            </Yan>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: t.kart, overflow: "hidden" }}><View style={{ height: 6, width: `${oran * 100}%`, backgroundColor: t.iyi }} /></View>
            <Yan stil={{ justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <Yazi kalin satir={1}>{musteriAdi(k)}</Yazi>
                <Yazi boy="kucuk" renk="soluk" satir={1}>{k.hizmetler.join(", ")}</Yazi>
              </View>
              {k.status === "confirmed" ? <Dugme ad="Gelmedi" tur="ikincil" kucuk bas={() => void gelmedi(k)} pasif={isle.isPending} /> : null}
              <Dugme ad="Detay" tur="ikincil" kucuk bas={() => router.push(`/randevu/${k.id}`)} />
            </Yan>
          </Kart>
        );
      })}
      {s ? (
        <Kart>
          <Yan stil={{ justifyContent: "space-between" }}>
            <Yazi boy="kucuk" kalin renk="vurgu">{["Sıradaki randevu", p.ad(s.barber_id)].filter(Boolean).join(" · ")}</Yazi>
            <DurumRozeti r={s} simdi={simdi} />
          </Yan>
          <View accessible accessibilityRole="timer" accessibilityLabel={`Sıradaki randevuya ${kalanSure(fark)} kaldı`}>
            <Yazi kalin boy="dev" stil={{ fontSize: 52, lineHeight: 60, fontVariant: ["tabular-nums"], letterSpacing: -1 }}>{yakin ? sayac(fark) : kalanSure(fark)}</Yazi>
          </View>
          <Yazi kalin satir={1}>{`${saatEtiketi(s.starts_at, salon.timezone)} · ${musteriAdi(s)}`}</Yazi>
          <Yazi boy="kucuk" renk="soluk">{[s.hizmetler.join(", "), s.price !== null ? fiyatEtiketi(s.price) : null].filter(Boolean).join(" · ")}</Yazi>
          <Yan>
            {s.customer_phone ? (
              <>
                <Dugme ad="Ara" tur="ikincil" kucuk simge="call-outline" stil={{ flex: 1 }} bas={() => ara(s.customer_phone!)} />
                <Dugme ad="Hatırlat" tur="ikincil" kucuk simge="logo-whatsapp" stil={{ flex: 1 }} ipucu="WhatsApp'ı hazır mesajla açar" bas={() => mesajYaz(s.customer_phone!, hatirlatmaMetni(s.customer_name, s.starts_at, salon.timezone, salon.name, Date.now()))} />
              </>
            ) : null}
            <Dugme ad="Detay" tur="ikincil" kucuk stil={{ flex: 1 }} bas={() => router.push(`/randevu/${s.id}`)} />
          </Yan>
        </Kart>
      ) : (
        <Kart><Bos simge="timer-outline" ad="Yaklaşan randevu yok" alt="Yeni randevu gelince geri sayım burada başlar." /></Kart>
      )}
    </>
  );
}
