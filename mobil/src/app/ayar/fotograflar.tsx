import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { Bolum, Dugme, Ekran, Kart, Secenekler, SimgeDugme, Sorgu, Yan, Yazi, sor } from "@/bilesen/ui";
import { fotoSec } from "@/lib/foto";
import { usePanel } from "@/oturum";
import { metin } from "@/site";
import { useTema } from "@/tema";
import { useEylem, useSalonBilgisi } from "@/veri/kancalar";

export default function Fotograflar() {
  const { kaynak, salon } = usePanel();
  const t = useTema();
  const m = metin.salonFoto;
  const b = useSalonBilgisi();
  const f = useQuery({ queryKey: ["fotolar", salon.id], queryFn: () => kaynak.salonFotolari(salon.id) });
  const [kisi, setKisi] = useState<"yok" | "var" | null>(null);
  const gorsel = useEylem(async (p: { tur: "logo" | "kapak"; kaldir?: boolean }) => {
    const d = p.kaldir ? null : await fotoSec({ kare: p.tur === "logo", enCok: p.tur === "logo" ? 512 : 1280, bayt: 500 * 1024 });
    if (d || p.kaldir) await kaynak.salonGorsel(salon.id, p.tur, d);
  }, { tazele: ["salon"] });
  const ekle = useEylem(async () => { const d = await fotoSec({ kare: false, enCok: 1280, bayt: 500 * 1024 }); if (d) { await kaynak.salonFotoEkle(salon.id, d, kisi === "var"); setKisi(null); } }, { tazele: ["fotolar"] });
  const sil = useEylem((x: { id: string; path: string }) => kaynak.salonFotoSil(salon.id, x), { tazele: ["fotolar"] });
  const sirala = useEylem((l: string[]) => kaynak.salonFotoSirala(salon.id, l), { tazele: ["fotolar"] });
  const l = f.data ?? [];
  const tasi = (i: number, y: number) => { const s = l.map((x) => x.id); [s[i], s[i + y]] = [s[i + y], s[i]]; sirala.mutate(s); };
  const tek = (tur: "logo" | "kapak", yol: string | null) => {
    const u = kaynak.fotoAdresi("salon-photos", yol);
    return (
      <Kart>
        {u ? <Image source={{ uri: u }} contentFit="cover" style={tur === "logo" ? { width: 88, height: 88, borderRadius: 18 } : { width: "100%", aspectRatio: 16 / 9, borderRadius: 12 }} accessibilityLabel={tur === "logo" ? "Salon logosu" : "Kapak fotoğrafı"} /> : <Yazi boy="kucuk" renk="soluk">{tur === "logo" ? "Logo yok; salon adının baş harfi görünür." : "Kapak yok; galerideki ilk fotoğraf kullanılır."}</Yazi>}
        <Yazi boy="mini" renk="soluk">Yalnız dükkân, ürün ya da logo; yüz görünen fotoğraf kullanma.</Yazi>
        <Yan>
          <Dugme ad={u ? "Değiştir" : "Seç"} tur="ikincil" kucuk stil={{ flex: 1 }} bekliyor={gorsel.isPending} bas={() => gorsel.mutate({ tur })} />
          {u ? <Dugme ad="Kaldır" tur="tehlike" kucuk stil={{ flex: 1 }} pasif={gorsel.isPending} bas={() => gorsel.mutate({ tur, kaldir: true })} /> : null}
        </Yan>
      </Kart>
    );
  };
  return (
    <Ekran>
      <Sorgu s={b}>
        <Bolum ad="Logo" />{tek("logo", b.data?.logo_path ?? null)}
        <Bolum ad="Kapak" />{tek("kapak", b.data?.cover_path ?? null)}
      </Sorgu>
      <Bolum ad={`Galeri (${l.length}/8)`} />
      <Sorgu s={f}>
        {l.map((x, i) => (
          <Kart key={x.id}>
            <Image source={{ uri: kaynak.fotoAdresi("salon-photos", x.path) ?? undefined }} contentFit="cover" style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: t.pasif }} accessibilityLabel={`Salon fotoğrafı ${i + 1}`} />
            <Yan stil={{ justifyContent: "space-between" }}>
              <View style={{ flexDirection: "row" }}>
                <SimgeDugme simge="arrow-up" ad={m.sola} pasif={!i || sirala.isPending} bas={() => tasi(i, -1)} />
                <SimgeDugme simge="arrow-down" ad={m.saga} pasif={i === l.length - 1 || sirala.isPending} bas={() => tasi(i, 1)} />
              </View>
              <SimgeDugme simge="trash-outline" ad={m.kaldir} renk="hata" pasif={sil.isPending} bas={() => void sor(m.kaldirOnay, "Salon sayfasından silinir.", m.kaldir, true).then((e) => e && sil.mutate(x))} />
            </Yan>
          </Kart>
        ))}
        {l.length < 8 ? (
          <Kart>
            <Yazi kalin>{m.kisiSoru}</Yazi>
            <Secenekler secili={kisi} sec={setKisi} liste={[{ deger: "yok", ad: "Yok" }, { deger: "var", ad: "Var" }]} />
            <Yazi boy="kucuk" renk="soluk">{kisi === "var" ? m.kisiVar : kisi === "yok" ? m.kisiYok : m.musteriUyari}</Yazi>
            <Dugme ad={m.ekle} pasif={!kisi} bekliyor={ekle.isPending} bas={() => ekle.mutate(undefined)} />
          </Kart>
        ) : null}
      </Sorgu>
    </Ekran>
  );
}
