import { useState } from "react";
import { Share, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Bolum, Dugme, Ekran, Kart, Secenekler, Sorgu, Uyari, Yazi } from "@/bilesen/ui";
import { bosSaatler } from "@/lib/hesap";
import { bosSaatMetni } from "@/lib/mesaj";
import { usePanel } from "@/oturum";
import { gunBaslangici, gunEkle, gunHucreleri } from "@/site";
import { useBenimKuaforler, useBugun, useRandevular, useSaatler } from "@/veri/kancalar";
import { SITE } from "@/veri/supabase";

const paylas = (message: string) => void Share.share({ message }).catch(() => {});
export default function Paylas() {
  const { salon, kaynak } = usePanel();
  const r = useRandevular();
  const s = useSaatler();
  const { liste } = useBenimKuaforler();
  const bugun = useBugun();
  const [gun, setGun] = useState(2);
  const [kisi, setKisi] = useState("hepsi");
  const link = `${SITE}/${salon.slug}`;
  const tz = salon.timezone;
  const simdi = Date.now();
  // Tüm salonda bir saat, en az bir kuaför boşsa boştur.
  const gunler = Array.from({ length: gun }, (_, i) => {
    const g = gunEkle(bugun, i);
    const enErken = (simdi - Date.parse(gunBaslangici(g, tz))) / 60_000;
    const dk = new Set<number>();
    for (const k of liste) {
      if ((kisi !== "hepsi" && k.id !== kisi) || !s.data) continue;
      const h = gunHucreleri({ gun: g, tz, simdi, saatler: s.data.haftalik.filter((x) => x.barber_id === k.id), ekSaatler: s.data.ekler.filter((x) => x.barber_id === k.id), izinler: s.data.izinler.filter((x) => x.barber_id === k.id), randevular: (r.data ?? []).filter((x) => x.barber_id === k.id && x.status !== "no_show") });
      for (const d of bosSaatler(h, enErken)) dk.add(d);
    }
    return { gun: g, dakikalar: [...dk].sort((a, b) => a - b) };
  });
  const metni = bosSaatMetni(salon.name, gunler, link);
  return (
    <Ekran>
      {salon.setup ? <Uyari metin="Salonun yayına alınınca bu bağlantı çalışır." /> : kaynak.demo ? <Uyari tur="vurgu" metin="Demo salonun gerçek bir sayfası yok; bağlantı örnektir." /> : null}
      <Kart>
        <View style={{ alignItems: "center", gap: 14 }}>
          <View style={{ backgroundColor: "#ffffff", padding: 16, borderRadius: 16 }} accessible accessibilityLabel="Randevu bağlantısının QR kodu"><QRCode value={link} size={200} ecl="M" color="#12161b" backgroundColor="#ffffff" /></View>
          <Yazi kalin secilebilir stil={{ textAlign: "center" }}>{link.replace("https://", "")}</Yazi>
          <Yazi boy="kucuk" renk="soluk" stil={{ textAlign: "center" }}>Müşteri okutunca doğrudan randevu sayfan açılır. Aynaya ya da kasaya koyabilirsin.</Yazi>
        </View>
        <Dugme ad="Bağlantıyı paylaş" simge="share-outline" bas={() => paylas(`${salon.name} randevu: ${link}`)} />
      </Kart>
      <Bolum ad="Boş saatleri paylaş" />
      <Sorgu s={s}>
        <Secenekler secili={gun} sec={setGun} liste={[{ deger: 1, ad: "Bugün" }, { deger: 2, ad: "2 gün" }, { deger: 3, ad: "3 gün" }, { deger: 7, ad: "7 gün" }]} />
        {liste.length > 1 ? <Secenekler kaydir secili={kisi} sec={setKisi} liste={[{ deger: "hepsi", ad: "Tüm salon" }, ...liste.map((k) => ({ deger: k.id, ad: k.name }))]} /> : null}
        <Kart><Yazi boy="kucuk" secilebilir>{metni}</Yazi><Dugme ad="Metni paylaş" tur="ikincil" simge="share-outline" pasif={!gunler.some((g) => g.dakikalar.length)} bas={() => paylas(metni)} /></Kart>
      </Sorgu>
    </Ekran>
  );
}
