import { useRouter } from "expo-router";
import { useState } from "react";
import { BasHarf, Bolum, Dugme, Ekran, Girdi, Kart, Rozet, Satir, Sorgu } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { useEylem, useHizmetler, useKuaforler } from "@/veri/kancalar";

export default function Kuaforler() {
  const { kaynak, salon } = usePanel();
  const router = useRouter();
  const k = useKuaforler();
  const h = useHizmetler();
  const [ad, setAd] = useState("");
  const ekle = useEylem(async () => { const id = await kaynak.kuaforKaydet(salon.id, { name: ad, title: null }); setAd(""); router.push(`/ayar/kuafor/${id}`); }, { tazele: ["kuaforler"] });
  const l = k.data ?? [];
  const satir = (x: (typeof l)[number], son: boolean) => {
    const n = h.data?.fiyatlar.filter((f) => f.barber_id === x.id).length ?? 0;
    return <Satir key={x.id} sol={<BasHarf ad={x.name} />} rozetAdi={x.active ? undefined : "Pasif"} ad={x.name} alt={[x.title, n ? `${n} hizmet` : "Fiyat girilmemiş"].filter(Boolean).join(" · ")} sag={x.active ? undefined : <Rozet ad="Pasif" />} son={son} bas={() => router.push(`/ayar/kuafor/${x.id}`)} />;
  };
  return (
    <Ekran yenile={() => k.refetch()}>
      <Sorgu s={k}>
        <Kart bosluksuz>{[...l].sort((a, b) => Number(b.active) - Number(a.active)).map((x, i) => satir(x, i === l.length - 1))}</Kart>
        <Bolum ad="Kuaför ekle" />
        <Kart>
          <Girdi ad="Ad" value={ad} onChangeText={setAd} maxLength={60} autoCapitalize="words" />
          <Dugme ad="Ekle ve fiyatlarını gir" pasif={ad.trim().length < 2} bekliyor={ekle.isPending} bas={() => ekle.mutate(undefined)} />
        </Kart>
      </Sorgu>
    </Ekran>
  );
}
