import { metin } from "@/lib/metinler";
import { salonlariGetir } from "@/lib/veri";
import { mutlakAdres } from "@/lib/site";

// llms.txt (llmstxt.org): yapay zekâ asistanlarına sitenin ne olduğunu ve hangi sayfaların
// işe yaradığını düz Markdown ile anlatır. Yalnız yayındaki salonlar (salonlariGetir: active),
// yalnız işletme bilgisi; kişisel veri yok. Salon listesi önbellekten gelir (SALON_ETIKETI).
export async function GET() {
  const salonlar = await salonlariGetir();
  const t = metin.llms;
  const satirlar = [
    `# ${metin.site.ad}`,
    "",
    `> ${t.ozet}`,
    "",
    ...t.aciklama,
    "",
    `## ${t.salonlarBaslik}`,
    "",
    ...(salonlar.length
      ? salonlar.map((s) => {
          const ek = [s.city, s.address, s.phone && `${t.telefon} ${s.phone}`].filter(Boolean).join(" · ");
          return `- [${s.name}](${mutlakAdres(`/${s.slug}`)}): ${ek}. ${t.salonSayfasi}`;
        })
      : [`- ${t.salonYok}`]),
    "",
    `## ${t.nasilBaslik}`,
    "",
    ...t.nasil.map((x) => `- ${x}`),
    "",
    `## ${t.digerBaslik}`,
    "",
    `- [${metin.sss.baslik}](${mutlakAdres("/sss")}): ${metin.sss.aciklama}`,
    `- [${metin.genel.aydinlatmaLink}](${mutlakAdres("/aydinlatma")}): ${t.aydinlatma}`,
    `- [${metin.cerez.baslik}](${mutlakAdres("/aydinlatma/cerezler")}): ${t.cerez}`,
    "",
  ];
  return new Response(satirlar.join("\n"), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
