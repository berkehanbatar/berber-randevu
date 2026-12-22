import { View } from "react-native";
import { saatMetni } from "@/site";
import { SimgeDugme, Yan, Yazi } from "./ui";

// Başlangıç–bitiş: 30 dakikalık adımlarla (dakika cinsinden, bitiş en çok 1440 = 24:00).
export type AralikDk = [number, number];
export function AralikSecici(p: { a: AralikDk; degis: (a: AralikDk) => void; sil?: () => void }) {
  const [b, s] = p.a;
  const adim = (ad: string, d: number, enAz: number, enCok: number, yaz: (n: number) => AralikDk) => (
    <Yan ara={0}>
      <SimgeDugme simge="remove-circle-outline" ad={`${ad} yarım saat erkene`} pasif={d - 30 < enAz} bas={() => p.degis(yaz(d - 30))} />
      <View style={{ minWidth: 52, alignItems: "center" }} accessible accessibilityLabel={`${ad} ${saatMetni(d)}`}><Yazi kalin stil={{ fontVariant: ["tabular-nums"] }}>{saatMetni(d)}</Yazi></View>
      <SimgeDugme simge="add-circle-outline" ad={`${ad} yarım saat geçe`} pasif={d + 30 > enCok} bas={() => p.degis(yaz(d + 30))} />
    </Yan>
  );
  return (
    <Yan ara={2} sar>
      {adim("Başlangıç", b, 0, s - 30, (n) => [n, s])}
      <Yazi renk="soluk">–</Yazi>
      {adim("Bitiş", s, b + 30, 1440, (n) => [b, n])}
      {p.sil ? <SimgeDugme simge="trash-outline" ad="Aralığı sil" renk="hata" bas={p.sil} /> : null}
    </Yan>
  );
}
