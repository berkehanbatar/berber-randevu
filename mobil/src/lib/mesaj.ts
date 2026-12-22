// WhatsApp / SMS metinleri. Mesajı uygulama göndermez: kişinin kendi WhatsApp'ı metinle açılır.
import { gunAnahtari, gunBaslangici, gunEtiketi, saatEtiketi, saatMetni, telefonuNormalle } from "../site";

const zaman = (iso: string, tz: string, simdi: number) => {
  const g = gunAnahtari(new Date(iso), tz);
  const bugun = gunAnahtari(new Date(simdi), tz);
  const yarin = gunAnahtari(new Date(Date.parse(gunBaslangici(bugun, tz)) + 36 * 3_600_000), tz);
  const gun = g === bugun ? "bugün" : g === yarin ? "yarın" : `${gunEtiketi(g).tarih} ${gunEtiketi(g).gun}`;
  return `${gun} saat ${saatEtiketi(iso, tz)}`;
};
const selam = (ad: string | null) => `Merhaba${ad ? ` ${ad.trim().split(/\s+/)[0]}` : ""}`;

export const hatirlatmaMetni = (ad: string | null, iso: string, tz: string, salon: string, simdi: number) =>
  `${selam(ad)}, ${salon} randevunu hatırlatmak istedik: ${zaman(iso, tz, simdi)}. Gelemeyeceksen haber verirsen seviniriz.`;
export const gecikmeMetni = (ad: string | null, iso: string, tz: string, salon: string, dk: number) =>
  `${selam(ad)}, ${salon}: bugünkü ${saatEtiketi(iso, tz)} randevun yaklaşık ${dk} dakika gecikecek. Kusura bakma, anlayışın için teşekkürler.`;
export const onayMetni = (ad: string | null, iso: string, tz: string, salon: string, simdi: number) =>
  `${selam(ad)}, ${salon} randevun oluşturuldu: ${zaman(iso, tz, simdi)}. Görüşmek üzere.`;
export const degisimMetni = (ad: string | null, iso: string, tz: string, salon: string, simdi: number) =>
  `${selam(ad)}, ${salon} randevunun yeni saati: ${zaman(iso, tz, simdi)}. Sana uymuyorsa haber ver.`;
export const iptalMetni = (ad: string | null, iso: string, tz: string, salon: string, simdi: number) =>
  `${selam(ad)}, ${salon} randevunu (${zaman(iso, tz, simdi)}) iptal etmek zorunda kaldık. Kusura bakma; uygun olduğun başka bir saat ayarlayalım.`;
export const bosSaatMetni = (salon: string, gunler: { gun: string; dakikalar: number[] }[], link: string) =>
  [
    `${salon} boş saatler`,
    ...gunler.filter((g) => g.dakikalar.length).map((g) => `${gunEtiketi(g.gun).tarih} ${gunEtiketi(g.gun).gun}: ${g.dakikalar.map(saatMetni).join(", ")}`),
    `Randevu: ${link}`,
  ].join("\n");

// WhatsApp yalnız cep numarasında; sabit hatta null.
export function whatsappAdresi(tel: string | null, mesaj: string): string | null {
  const n = tel ? telefonuNormalle(tel) : null;
  return n?.startsWith("+905") ? `https://wa.me/${n.slice(1)}?text=${encodeURIComponent(mesaj)}` : null;
}
