import { useState } from "react";
import { Pressable, View } from "react-native";
import { useTema } from "@/tema";
import { Yazi } from "./ui";

// Tek serili sütun grafik: tek renk, dokununca değer üstte yazılır (varsayılan: en yüksek).
export function Sutunlar(p: { veri: { ad: string; tam: string; deger: number }[]; bicim: (n: number) => string; ad: string }) {
  const t = useTema();
  const [sec, setSec] = useState<number | null>(null);
  const enCok = Math.max(...p.veri.map((v) => v.deger), 0);
  const i = sec !== null && sec < p.veri.length ? sec : p.veri.findIndex((v) => v.deger === enCok);
  const v = p.veri[i];
  if (!v || !enCok) return <Yazi boy="kucuk" renk="soluk">Bu dönemde veri yok.</Yazi>;
  const etiketAdim = Math.max(1, Math.ceil(p.veri.length / 7));
  return (
    <View accessibilityLabel={p.ad} style={{ gap: 6 }}>
      <Yazi boy="kucuk"><Yazi boy="kucuk" kalin>{p.bicim(v.deger)}</Yazi>{` · ${v.tam}${sec === null ? " (en yüksek)" : ""}`}</Yazi>
      <View style={{ flexDirection: "row", height: 132, alignItems: "flex-end", gap: 2, borderBottomWidth: 1, borderBottomColor: t.cizgi }}>
        {p.veri.map((x, n) => (
          <Pressable key={x.tam} accessibilityRole="button" accessibilityLabel={`${x.tam}: ${p.bicim(x.deger)}`} onPress={() => setSec(n)} style={{ flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center" }}>
            <View style={{ width: "100%", maxWidth: 24, height: x.deger ? Math.max(3, (x.deger / enCok) * 126) : 0, backgroundColor: t.vurgu, opacity: n === i ? 1 : 0.5, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
          </Pressable>
        ))}
      </View>
      {/* Etiket sütundan geniş olabilir: sütunun ortasına göre yerleşir, sütuna sıkışıp kesilmez. */}
      <View style={{ height: 18 }}>
        {p.veri.map((x, n) => n % etiketAdim === 0 ? <Yazi key={x.tam} boy="mini" renk="soluk" satir={1} stil={{ position: "absolute", width: 48, marginLeft: -24, left: `${((n + 0.5) / p.veri.length) * 100}%`, textAlign: "center" }}>{x.ad}</Yazi> : null)}
      </View>
    </View>
  );
}
export function Cubuklar(p: { veri: { ad: string; deger: number; yazi: string }[] }) {
  const t = useTema();
  const enCok = Math.max(...p.veri.map((v) => v.deger), 1);
  return (
    <View style={{ gap: 12 }}>
      {p.veri.map((v) => (
        <View key={v.ad} style={{ gap: 4 }} accessible accessibilityLabel={`${v.ad}: ${v.yazi}`}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}><Yazi boy="kucuk" satir={1} stil={{ flex: 1 }}>{v.ad}</Yazi><Yazi boy="kucuk" kalin>{v.yazi}</Yazi></View>
          <View style={{ height: 8, borderRadius: 4, width: `${Math.max(2, (v.deger / enCok) * 100)}%`, backgroundColor: t.vurgu }} />
        </View>
      ))}
    </View>
  );
}
