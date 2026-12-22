import { useRouter } from "expo-router";
import { useState } from "react";
import { Bolum, Dugme, Ekran, Girdi, Kart, Rozet, Satir, Secenekler, Sorgu } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { useEylem, useHizmetler } from "@/veri/kancalar";

export default function Hizmetler() {
  const { kaynak, salon } = usePanel();
  const router = useRouter();
  const h = useHizmetler();
  const [ad, setAd] = useState("");
  const [kat, setKat] = useState<number | null>(null);
  const ekle = useEylem(async () => { await kaynak.hizmetKaydet(salon.id, { name: ad, category_id: kat! }); setAd(""); }, { tazele: ["hizmetler"], mesaj: "Hizmet eklendi. Kuaförler sayfasından fiyatını gir." });
  return (
    <Ekran yenile={() => h.refetch()}>
      <Sorgu s={h}>
        {h.data?.kategoriler.map((k) => {
          const l = h.data!.hizmetler.filter((x) => x.category_id === k.id);
          return l.length ? (
            <Kart bosluksuz key={k.id}>
              {l.map((x, i) => {
                const n = h.data!.fiyatlar.filter((f) => f.service_id === x.id).length;
                return <Satir key={x.id} rozetAdi={x.active ? undefined : "Pasif"} ad={x.name} alt={`${k.name} · ${n ? `${n} kuaför yapıyor` : "fiyat girilmemiş"}`} sag={x.active ? undefined : <Rozet ad="Pasif" />} son={i === l.length - 1} bas={() => router.push(`/ayar/hizmet/${x.id}`)} />;
              })}
            </Kart>
          ) : null;
        })}
        <Bolum ad="Hizmet ekle" />
        <Kart>
          <Girdi ad="Hizmet adı" value={ad} onChangeText={setAd} maxLength={80} placeholder="Örn. Saç kesimi" />
          <Secenekler secili={kat} sec={setKat} liste={(h.data?.kategoriler ?? []).map((k) => ({ deger: k.id, ad: k.name }))} />
          <Dugme ad="Ekle" pasif={ad.trim().length < 2 || kat === null} bekliyor={ekle.isPending} bas={() => ekle.mutate(undefined)} />
        </Kart>
      </Sorgu>
    </Ekran>
  );
}
