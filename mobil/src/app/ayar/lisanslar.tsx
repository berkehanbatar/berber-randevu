import { useState } from "react";
import { Ekran, Kart, Satir, Yazi } from "@/bilesen/ui";
import lisanslar from "@/lisanslar.json";

// Uygulamadaki açık kaynak paketlerin lisans metinleri (lisanslar.json: node lisans-uret.mjs).
export default function Lisanslar() {
  const [acik, setAcik] = useState<number | null>(null);
  return (
    <Ekran>
      <Yazi boy="kucuk" renk="soluk">Bu uygulama aşağıdaki açık kaynak yazılımları kullanır. Lisans metnini görmek için dokun.</Yazi>
      {lisanslar.map((l, i) => (
        <Kart key={l.paketler[0]} bosluksuz>
          <Satir ad={l.paketler[0]} alt={l.paketler.length > 1 ? l.paketler.slice(1).join(", ") : undefined} son bas={() => setAcik(acik === i ? null : i)} />
          {acik === i ? <Yazi boy="mini" renk="soluk" secilebilir stil={{ padding: 16, paddingTop: 0 }}>{l.metin}</Yazi> : null}
        </Kart>
      ))}
    </Ekran>
  );
}
