import { useState } from "react";
import { Bos, Dugme, Ekran, Kart, Secenekler, Sorgu, Yan, Yazi, useSimdi } from "@/bilesen/ui";
import { musteriAdi } from "@/bilesen/randevu";
import { gecikmeMetni } from "@/lib/mesaj";
import { mesajYaz } from "@/lib/ulas";
import { usePanel } from "@/oturum";
import { gunAnahtari, saatEtiketi } from "@/site";
import { useBenimKuaforler, useRandevular } from "@/veri/kancalar";
import { View } from "react-native";

// Gün kayınca: bugün bekleyen müşterilere tek tek hazır gecikme mesajı.
export default function Gecikme() {
  const { salon } = usePanel();
  const r = useRandevular();
  const { liste } = useBenimKuaforler();
  const simdi = useSimdi(30_000);
  const [dk, setDk] = useState(15);
  const [kisi, setKisi] = useState("hepsi");
  const [yazilan, setYazilan] = useState<string[]>([]);
  const bugun = gunAnahtari(new Date(simdi), salon.timezone);
  const l = (r.data ?? []).filter((x) => x.status === "confirmed" && x.customer_phone && Date.parse(x.starts_at) > simdi && gunAnahtari(new Date(x.starts_at), salon.timezone) === bugun && (kisi === "hepsi" || x.barber_id === kisi));
  return (
    <Ekran>
      <Yazi renk="soluk">Kaç dakika gecikeceğini seç, sonra müşterilere sırayla yaz. Mesajı sen gönderirsin; randevu saatleri değişmez.</Yazi>
      <Secenekler secili={dk} sec={setDk} liste={[5, 10, 15, 20, 30, 45, 60].map((d) => ({ deger: d, ad: `${d} dk` }))} />
      {liste.length > 1 ? <Secenekler kaydir secili={kisi} sec={setKisi} liste={[{ deger: "hepsi", ad: "Tüm salon" }, ...liste.map((k) => ({ deger: k.id, ad: k.name }))]} /> : null}
      <Sorgu s={r}>
        {l.length ? l.map((x) => (
          <Kart key={x.id}>
            <Yan stil={{ justifyContent: "space-between" }}>
              <View style={{ flex: 1 }}>
                <Yazi kalin satir={1}>{`${saatEtiketi(x.starts_at, salon.timezone)} · ${musteriAdi(x)}`}</Yazi>
                <Yazi boy="kucuk" renk="soluk" satir={1}>{x.hizmetler.join(", ")}</Yazi>
              </View>
              <Dugme ad={yazilan.includes(x.id) ? "Yazıldı" : "Yaz"} tur={yazilan.includes(x.id) ? "iyi" : "ana"} simge={yazilan.includes(x.id) ? "checkmark" : "logo-whatsapp"} kucuk
                bas={() => { mesajYaz(x.customer_phone!, gecikmeMetni(x.customer_name, x.starts_at, salon.timezone, salon.name, dk)); setYazilan((y) => [...y, x.id]); }} />
            </Yan>
          </Kart>
        )) : <Bos simge="checkmark-circle-outline" ad="Bugün haber verilecek kimse yok" alt="Bekleyen ve telefonu kayıtlı randevu kalmadı." />}
      </Sorgu>
    </Ekran>
  );
}
