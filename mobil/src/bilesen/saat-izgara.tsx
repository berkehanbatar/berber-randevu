import Ionicons from "@expo/vector-icons/Ionicons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { gunSaatleri, izindenCikar, type SaatHucresi } from "@/lib/hesap";
import { usePanel } from "@/oturum";
import { araligiCoz, gunAnahtari, gunBaslangici, gunEkle, gunEtiketi, saatEtiketi, saatMetni } from "@/site";
import { useTema } from "@/tema";
import { useEylem, useRandevular, useSaatler } from "@/veri/kancalar";
import type { Kuafor, Randevu } from "@/veri/tipler";
import { musteriAdi } from "./randevu";
import { Dugme, Kart, Yan, Yazi, bilgiVer, sor } from "./ui";

const DURUM = { bos: "Boş", dolu: "Dolu", gecmis: "Geçti", kapali: "Kapalı" };

// Saat kutusunun renkleri tek yerde: boş yeşil, dolu kırmızı, geçmiş gri, kapalı beyaz.
function useKutu() {
  const t = useTema();
  return {
    bos: { zemin: t.iyiZemin, yazi: t.iyi, cizgi: t.iyi },
    dolu: { zemin: t.hata, yazi: t.kart, cizgi: t.hata },
    gecmis: { zemin: t.pasif, yazi: t.soluk, cizgi: t.pasif },
    kapali: { zemin: t.kart, yazi: t.soluk, cizgi: t.girdi },
  };
}
export function Lejant() {
  const k = useKutu();
  return (
    <Yan sar ara={14}>
      {(Object.keys(DURUM) as (keyof typeof DURUM)[]).map((d) => (
        <Yan key={d} ara={5}>
          <View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: k[d].zemin, borderWidth: 1, borderColor: k[d].cizgi, borderStyle: d === "kapali" ? "dashed" : "solid" }} />
          <Yazi boy="kucuk" renk="soluk">{DURUM[d]}</Yazi>
        </Yan>
      ))}
    </Yan>
  );
}

export type Kutu = { dk: number; durum: keyof typeof DURUM; alt?: string; ek?: string; simge?: "checkmark" | "close" | "help"; bekliyor?: boolean; pasif?: boolean };
// Dört sütunlu saat kutuları.
export function SaatKutulari(p: { liste: Kutu[]; bas: (dk: number) => void; uzunBas?: (dk: number) => void; ad?: string }) {
  const k = useKutu();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -4 }}>
      {p.liste.map((h) => {
        const r = k[h.durum];
        return (
          <View key={h.dk} style={{ width: "25%", padding: 4 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[p.ad, saatMetni(h.dk), h.ek ?? DURUM[h.durum], h.alt].filter(Boolean).join(", ")}
              accessibilityState={{ disabled: h.pasif, busy: h.bekliyor }}
              disabled={h.pasif || h.bekliyor}
              onPress={() => p.bas(h.dk)}
              onLongPress={p.uzunBas && h.durum === "bos" ? () => p.uzunBas!(h.dk) : undefined}
              style={({ pressed }) => ({ minHeight: 52, borderRadius: 14, borderCurve: "continuous", alignItems: "center", justifyContent: "center", paddingHorizontal: 4, paddingVertical: 5, backgroundColor: r.zemin, borderWidth: 1, borderColor: r.cizgi, borderStyle: h.durum === "kapali" ? "dashed" : "solid", opacity: h.bekliyor ? 0.4 : pressed ? 0.65 : 1 })}
            >
              <Text maxFontSizeMultiplier={1.3} style={{ color: r.yazi, fontSize: 16, fontWeight: "600", fontVariant: ["tabular-nums"], textDecorationLine: h.durum === "kapali" ? "line-through" : "none" }}>{saatMetni(h.dk)}</Text>
              {h.alt ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 2, maxWidth: "100%" }}>
                  {h.simge ? <Ionicons name={h.simge} size={12} color={r.yazi} /> : null}
                  <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ color: r.yazi, fontSize: 12, flexShrink: 1 }}>{h.alt}</Text>
                </View>
              ) : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

// Verilen kuaförün bir günü (ızgara, hafta özeti ve ana sayfa aynı hesabı kullanır).
export function useGunSaatleri() {
  const { salon } = usePanel();
  const r = useRandevular();
  const s = useSaatler();
  return {
    r, s,
    gunu: (kuafor: string, gun: string, simdi: number): SaatHucresi[] =>
      !s.data || !r.data ? [] : gunSaatleri({
        gun, tz: salon.timezone, simdi,
        saatler: s.data.haftalik.filter((x) => x.barber_id === kuafor), ekler: s.data.ekler.filter((x) => x.barber_id === kuafor),
        izinler: s.data.izinler.filter((x) => x.barber_id === kuafor).flatMap((x) => { const a = araligiCoz(x.period); return a ? [a] : []; }),
        randevular: r.data.filter((x) => x.barber_id === kuafor),
      }),
  };
}

// Değişiklik randevuları iptal etmez; etkilenenler önce listelenip onay istenir (web ile aynı kural).
export function useEtkilenen() {
  const { salon } = usePanel();
  const r = useRandevular();
  return {
    gelecek: (kuaforler: string[]) => (r.data ?? []).filter((x) => x.status === "confirmed" && kuaforler.includes(x.barber_id) && Date.parse(x.starts_at) > Date.now()),
    onay: async (l: Randevu[], neden: string) => {
      if (!r.data) { bilgiVer("Randevular henüz yüklenmedi", "Birkaç saniye sonra tekrar dene."); return false; }
      if (!l.length) return true;
      const satir = l.slice(0, 8).map((x) => `${gunEtiketi(gunAnahtari(new Date(x.starts_at), salon.timezone)).tarih} ${saatEtiketi(x.starts_at, salon.timezone)} ${x.customer_name ?? ""}`);
      return sor(`${l.length} randevu etkileniyor`, `${neden} Randevular iptal olmaz, takvimde kalır:\n\n${satir.join("\n")}${l.length > 8 ? `\n… ve ${l.length - 8} randevu daha` : ""}`, "Yine de kaydet");
    },
  };
}

// Bir kuaförün günü. kapat=false: boşa dokun randevu ekle, doluya dokun ayrıntı aç.
// kapat=true: yeşile dokununca saat kapanır, beyaza dokununca açılır.
export function KuaforGunu(p: { kuafor: Kuafor; gun: string; simdi: number; kapat?: boolean; bosa?: (kuafor: string, dk: number) => void }) {
  const { kaynak, salon } = usePanel();
  const router = useRouter();
  const { gunu, s } = useGunSaatleri();
  const { gelecek, onay } = useEtkilenen();
  const [bekleyen, setBekleyen] = useState<number[]>([]);
  const eylem = useEylem((is: () => Promise<unknown>) => is(), { tazele: ["saatler"] });
  const l = gunu(p.kuafor.id, p.gun, p.simdi);
  const gb = Date.parse(gunBaslangici(p.gun, salon.timezone));
  const gs = Date.parse(gunBaslangici(gunEkle(p.gun, 1), salon.timezone));
  const iso = (n: number) => new Date(n).toISOString();
  const izinler = (s.data?.izinler ?? []).filter((x) => x.barber_id === p.kuafor.id).flatMap((x) => { const a = araligiCoz(x.period); return a && a[0] < gs && a[1] > gb ? [{ id: x.id, a }] : []; });
  const uzun = izinler.some((i) => i.a[0] < gb || i.a[1] > gs);

  const calistir = async (dkler: number[], is: () => Promise<unknown>) => {
    setBekleyen((b) => [...b, ...dkler]);
    await eylem.mutateAsync(is).catch(() => {}); // hata mesajını useEylem gösterir
    setBekleyen((b) => b.filter((x) => !dkler.includes(x)));
  };
  const saatKapat = (dk: number) => calistir([dk], () => kaynak.izinEkle([p.kuafor.id], iso(gb + dk * 60_000), iso(gb + (dk + 30) * 60_000)));
  // Birkaç güne yayılan izin tek saat için bölünmez; izinler sayfasından yönetilir.
  const izneGit = async () => {
    if (await sor("Bu gün uzun bir iznin parçası", "Birden çok günü kapsayan izin, Çalışma saatleri → İzinler bölümünden kaldırılır.", "İzinlere git")) router.push({ pathname: "/ayar/saatler", params: { bolum: "izin" } });
  };
  const saatAc = async (dk: number) => {
    const [a, b] = [gb + dk * 60_000, gb + (dk + 30) * 60_000];
    const kapsayan = izinler.filter((i) => i.a[0] < b && i.a[1] > a);
    if (kapsayan.some((i) => i.a[0] < gb || i.a[1] > gs)) return izneGit();
    await calistir([dk], async () => {
      for (const i of kapsayan) {
        // Önce kalan parçalar yazılır: arada hata olursa kapalı saat yanlışlıkla açılmaz.
        for (const [x, y] of izindenCikar(i.a, [a, b])) await kaynak.izinEkle([p.kuafor.id], iso(x), iso(y));
        await kaynak.izinSil(i.id);
      }
    });
  };
  const gunuKapat = async () => {
    const kalan = gelecek([p.kuafor.id]).filter((r) => Date.parse(r.starts_at) >= gb && Date.parse(r.starts_at) < gs);
    if (await onay(kalan, "Kapatılan günde bu randevular var.")) await calistir(l.filter((h) => h.durum === "bos").map((h) => h.dk), () => kaynak.izinEkle([p.kuafor.id], iso(gb), iso(gs)));
  };
  const gunuAc = () => (uzun ? izneGit() : calistir(l.filter((h) => h.durum === "kapali").map((h) => h.dk), async () => { for (const i of izinler) await kaynak.izinSil(i.id); }));

  const bas = async (dk: number) => {
    const h = l.find((x) => x.dk === dk)!;
    if (h.r) return router.push(`/randevu/${h.r.id}`);
    if (h.durum === "bos") return p.kapat ? saatKapat(dk) : p.bosa ? p.bosa(p.kuafor.id, dk) : router.push({ pathname: "/randevu/yeni", params: { kuafor: p.kuafor.id, gun: p.gun, saat: saatMetni(dk) } });
    if (h.durum === "kapali" && (p.kapat || (await sor(`${saatMetni(dk)} açılsın mı?`, "Bu saat yeniden randevuya açılır.", "Aç")))) return saatAc(dk);
  };
  const uzunBas = async (dk: number) => {
    if (await sor(`${saatMetni(dk)} kapatılsın mı?`, "Bu yarım saate internetten randevu alınamaz. Açmak için saate yeniden dokun.", "Kapat")) await saatKapat(dk);
  };
  const say = (d: SaatHucresi["durum"]) => l.filter((h) => h.durum === d).length;
  return (
    <Kart>
      <Yan stil={{ justifyContent: "space-between" }}>
        <Yazi kalin satir={1} stil={{ flexShrink: 1 }}>{p.kuafor.name}</Yazi>
        {l.length ? <Yazi boy="kucuk" renk="soluk">{[`${say("bos")} boş`, `${say("dolu")} dolu`, say("kapali") ? `${say("kapali")} kapalı` : null].filter(Boolean).join(" · ")}</Yazi> : null}
      </Yan>
      {l.length ? (
        <SaatKutulari
          ad={p.kuafor.name}
          bas={(dk) => void bas(dk)}
          uzunBas={p.kapat || salon.setup ? undefined : (dk) => void uzunBas(dk)}
          liste={l.map((h) => {
            const bitti = !!h.r && h.durum === "gecmis";
            const isaret = !bitti ? undefined : h.r!.status === "completed" ? "geldi" : h.r!.status === "no_show" ? "gelmedi" : "işaretlenmedi";
            return {
              dk: h.dk, durum: h.durum, bekliyor: bekleyen.includes(h.dk), ek: isaret,
              alt: h.r ? (h.devam ? "sürüyor" : musteriAdi(h.r).split(" ")[0]) : undefined,
              simge: isaret === "geldi" ? "checkmark" as const : isaret === "gelmedi" ? "close" as const : isaret ? "help" as const : undefined,
              pasif: !h.r && (h.durum === "gecmis" || (salon.setup && !p.kapat)),
            };
          })}
        />
      ) : (
        <Yazi boy="kucuk" renk="soluk">{`Haftalık düzende bu gün kapalı.`}</Yazi>
      )}
      {!l.length ? <Dugme ad="Bu güne saat aç" tur="ikincil" kucuk bas={() => router.push({ pathname: "/ayar/saatler", params: { bolum: "izin" } })} /> : null}
      {p.kapat && l.length ? (
        <Yan>
          {say("bos") ? <Dugme ad="Bütün günü kapat" tur="ikincil" kucuk stil={{ flex: 1 }} pasif={eylem.isPending} bas={() => void gunuKapat()} /> : null}
          {say("kapali") ? <Dugme ad="Kapalıları aç" tur="ikincil" kucuk stil={{ flex: 1 }} pasif={eylem.isPending} bas={() => void gunuAc()} /> : null}
        </Yan>
      ) : null}
    </Kart>
  );
}
