import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { salonDurumu, uzunGun } from "@/bilesen/yonetim";
import { Bolum, Dugme, Ekran, Girdi, Kart, Satir, Secenekler, Sorgu, Yazi, bilgiVer, sor } from "@/bilesen/ui";
import { usePanel } from "@/oturum";
import { useEylem } from "@/veri/kancalar";

// Yalnız yönetici: elden/havaleyle alınan üyelik ödemesi. Süreyi admin_record_payment hesaplar.
export default function Odeme() {
  const { kaynak, salon } = usePanel();
  const y = kaynak.yonetim!;
  const [ay, setAy] = useState(1);
  const [tutar, setTutar] = useState("");
  const [not, setNot] = useState("");
  const s = useQuery({ queryKey: ["yonetim", "salonlar"], queryFn: () => y.salonlar(), staleTime: 30_000 });
  const o = useQuery({ queryKey: ["yonetim", "odeme", salon.id], queryFn: () => y.odemeler(salon.id) });
  const bu = s.data?.find((x) => x.id === salon.id);
  const tutarUygun = !tutar.trim() || /^\d{1,7}([.,]\d{1,2})?$/.test(tutar.trim());
  const kaydet = useEylem(
    async () => bilgiVer("Üyelik uzatıldı", `Yeni bitiş: ${uzunGun(await y.odemeKaydet(salon.id, ay, tutar.trim() ? Number(tutar.trim().replace(",", ".")) : null, not.trim() || null))}`),
    { tazele: ["yonetim", "ben"], bitince: () => { setTutar(""); setNot(""); } },
  );
  return (
    <Ekran>
      <Sorgu s={s}>
        <Kart bosluksuz>
          <Satir ad="Durum" deger={bu ? salonDurumu(bu).ad : "—"} />
          <Satir ad="Üyelik bitişi" deger={bu ? uzunGun(bu.paid_until) : "—"} son />
        </Kart>
      </Sorgu>
      <Bolum ad="Ödeme kaydet" />
      <Kart>
        <Secenekler secili={ay} sec={setAy} liste={[1, 3, 6, 12].map((n) => ({ deger: n, ad: `${n} ay` }))} />
        <Girdi ad="Tutar (₺, isteğe bağlı)" value={tutar} onChangeText={setTutar} keyboardType="decimal-pad" maxLength={10} hata={tutarUygun ? undefined : "Yalnız rakamla yaz (ör. 999)."} />
        <Girdi ad="Not (isteğe bağlı)" value={not} onChangeText={setNot} maxLength={200} placeholder="Örn. havale" />
        <Dugme ad={`${ay} ay uzat`} pasif={!tutarUygun} bekliyor={kaydet.isPending} bas={() => void sor("Ödeme kaydedilsin mi?", `${salon.name} üyeliği ${ay} ay uzar. Süresi dolmuşsa yeniden yayına girer.`, "Kaydet").then((e) => e && kaydet.mutate(undefined))} />
      </Kart>
      <Bolum ad="Geçmiş ödemeler" />
      <Sorgu s={o}>
        {o.data?.length ? (
          <Kart bosluksuz>
            {o.data.map((x, i, d) => <Satir key={x.id} son={i === d.length - 1} ad={`${x.months} ay`} alt={[`${uzunGun(x.period_from)} – ${uzunGun(x.period_to)}`, x.note].filter(Boolean).join("\n")} deger={x.amount === null ? undefined : `${x.amount.toLocaleString("tr-TR")} ₺`} />)}
          </Kart>
        ) : <Yazi boy="kucuk" renk="soluk">Kayıtlı ödeme yok.</Yazi>}
      </Sorgu>
    </Ekran>
  );
}
