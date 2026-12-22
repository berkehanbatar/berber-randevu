import { useRouter } from "expo-router";
import { useDeferredValue, useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { BasHarf, Bos, Girdi, Rozet, Satir, Secenekler, Sorgu, Yazi } from "@/bilesen/ui";
import { musteriAra, musteriler } from "@/lib/hesap";
import { usePanel } from "@/oturum";
import { gunAnahtari, gunEtiketi } from "@/site";
import { useTema } from "@/tema";
import { useGecmis } from "@/veri/kancalar";

type Suz = "hepsi" | "uzak" | "gelmeyen";
export default function Musteriler() {
  const { salon } = usePanel();
  const t = useTema();
  const router = useRouter();
  const g = useGecmis();
  const [ara, setAra] = useState("");
  const [suz, setSuz] = useState<Suz>("hepsi");
  const q = useDeferredValue(ara);
  const hepsi = useMemo(
    () => musteriler(g.data ?? [], Date.now()).sort((a, b) => (b.randevular[0]?.starts_at ?? "").localeCompare(a.randevular[0]?.starts_at ?? "")),
    [g.data],
  );
  const uzak = hepsi.filter((m) => m.uzaklasti);
  const gelmeyen = hepsi.filter((m) => m.gelmeyen > 0).sort((a, b) => b.gelmeyen - a.gelmeyen);
  const liste = musteriAra(suz === "uzak" ? uzak : suz === "gelmeyen" ? gelmeyen : hepsi, q);
  const gun = (iso: string) => gunEtiketi(gunAnahtari(new Date(iso), salon.timezone)).tarih;
  return (
    <View style={{ flex: 1, backgroundColor: t.zemin }}>
      <View style={{ padding: 16, gap: 10 }}>
        <Girdi ad="Müşteri ara" value={ara} onChangeText={setAra} placeholder="Ad ya da telefonun son haneleri" autoCorrect={false} clearButtonMode="while-editing" returnKeyType="search" />
        <Secenekler kaydir secili={suz} sec={setSuz} liste={[{ deger: "hepsi", ad: `Hepsi (${hepsi.length})` }, { deger: "uzak", ad: `Uzaklaşan (${uzak.length})` }, { deger: "gelmeyen", ad: `Gelmeyen (${gelmeyen.length})` }]} />
        {suz === "uzak" ? <Yazi boy="kucuk" renk="soluk">Her zamanki aralığını belirgin biçimde aşan ve ileri randevusu olmayan müşteriler.</Yazi> : null}
      </View>
      <Sorgu s={g}>
        <FlatList
          data={liste}
          keyExtractor={(m) => m.telefon}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: 40 }}
          ListEmptyComponent={<Bos simge="people-outline" ad={q ? "Eşleşen müşteri yok" : "Henüz müşteri yok"} alt={q ? "Adın bir parçasını ya da son 4 haneyi dene." : "Telefonu kayıtlı randevular burada müşteri olarak görünür."} />}
          renderItem={({ item: m }) => (
            <Satir
              sol={<BasHarf ad={m.ad} />}
              rozetAdi={m.gelmeyen ? `${m.gelmeyen} kez gelmedi` : m.uzaklasti ? "Uzaklaştı" : undefined}
              ad={m.ad}
              alt={[`${m.gelen} geliş`, m.sonrakiRandevu ? `sıradaki ${gun(m.sonrakiRandevu)}` : m.sonGelis ? `son ${gun(m.sonGelis)}` : null, `…${m.telefon.slice(-4)}`].filter(Boolean).join(" · ")}
              sag={m.gelmeyen ? <Rozet ad={`${m.gelmeyen} gelmedi`} tur="hata" /> : m.uzaklasti ? <Rozet ad="Uzaklaştı" tur="uyari" /> : undefined}
              bas={() => router.push(`/musteri/${encodeURIComponent(m.telefon)}`)}
            />
          )}
        />
      </Sorgu>
    </View>
  );
}
