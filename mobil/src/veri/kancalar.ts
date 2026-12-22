import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bilgiVer, hataMesaji, titre } from "@/bilesen/ui";
import { seritGoster } from "@/lib/serit";
import { usePanel } from "@/oturum";
import { gunAnahtari, gunBaslangici, gunEkle } from "@/site";

export function useBugun() {
  const { salon } = usePanel();
  return gunAnahtari(new Date(), salon.timezone);
}
// Yakın dönem: 8 gün geriye (işaretleme penceresi), 95 gün ileriye (en uzun randevu ufku 90).
// Bugün, Takvim, geri sayım ve widget aynı sorguyu paylaşır; açıkken 45 sn'de bir yenilenir.
export function useRandevular() {
  const { kaynak, salon } = usePanel();
  const bugun = useBugun();
  return useQuery({
    queryKey: ["randevular", salon.id, bugun],
    queryFn: () => kaynak.randevular(salon.id, gunBaslangici(gunEkle(bugun, -8), salon.timezone), gunBaslangici(gunEkle(bugun, 95), salon.timezone)),
    refetchInterval: 45_000,
    staleTime: 15_000,
  });
}
// Müşteriler ve rapor: 13 ay geriye. Yalnız o ekranlar açılınca okunur, diske yazılmaz.
export function useGecmis() {
  const { kaynak, salon } = usePanel();
  const bugun = useBugun();
  return useQuery({
    queryKey: ["randevular", "gecmis", salon.id, bugun],
    queryFn: () => kaynak.randevular(salon.id, gunBaslangici(gunEkle(bugun, -396), salon.timezone), gunBaslangici(gunEkle(bugun, 95), salon.timezone)),
    staleTime: 2 * 60_000,
  });
}
export function useKuaforler() {
  const { kaynak, salon } = usePanel();
  return useQuery({ queryKey: ["kuaforler", salon.id], queryFn: () => kaynak.kuaforler(salon.id), staleTime: 60_000 });
}
// Bu kişinin yönetebildiği aktif kuaförler: sahip hepsi, kuaför yalnız kendisi.
export function useBenimKuaforler() {
  const { ben, sahip } = usePanel();
  const s = useKuaforler();
  return { ...s, liste: (s.data ?? []).filter((k) => k.active && (sahip || k.id === ben.kuaforId)) };
}
export function useHizmetler() {
  const { kaynak, salon } = usePanel();
  return useQuery({ queryKey: ["hizmetler", salon.id], queryFn: () => kaynak.hizmetVerisi(salon.id), staleTime: 60_000 });
}
export function useSaatler() {
  const { kaynak, salon } = usePanel();
  const { liste } = useBenimKuaforler();
  const bugun = useBugun();
  const ids = liste.map((k) => k.id);
  return useQuery({ queryKey: ["saatler", salon.id, ids, bugun], queryFn: () => kaynak.saatVerisi(ids, gunEkle(bugun, -8)), staleTime: 60_000, enabled: ids.length > 0 });
}
export function useSalonBilgisi() {
  const { kaynak, salon } = usePanel();
  return useQuery({ queryKey: ["salon", salon.id], queryFn: () => kaynak.salonBilgisi(salon.id), staleTime: 60_000 });
}

// Yazma işlemleri: başarıda ilgili sorgular tazelenir, titreşim ve (mesaj varsa) altta şerit verilir; hatada Türkçe uyarı çıkar.
export function useEylem<G>(is: (g: G) => Promise<unknown>, p: { tazele: string[]; bitince?: (g: G) => void; mesaj?: string }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: is,
    onSuccess: async (_, g) => {
      titre("iyi");
      await Promise.all(p.tazele.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      p.bitince?.(g);
      if (p.mesaj) seritGoster(p.mesaj);
    },
    onError: async (e) => {
      titre("hata");
      bilgiVer("Olmadı", hataMesaji(e));
      // Çakışma gibi hatalarda ekrandaki bilgi eskimiştir.
      await Promise.all(p.tazele.map((k) => qc.invalidateQueries({ queryKey: [k] })));
    },
  });
}
