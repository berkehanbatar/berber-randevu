import { randevuDetayGetir } from "@/lib/veri";
import { icsMetni, takvimRandevusu } from "@/lib/paylasim";

// "Takvime ekle": .ics bir adresten text/calendar olarak gelince iPhone/Mac "Etkinlik ekle"
// ekranını doğrudan açar (blob + download ise dosya indirir). Android Chrome yine indirir;
// orada dosyayı açmak takvim uygulamasını açar, Google Takvim düğmesi de ayrıca var.
// Erişim randevu sayfasıyla aynı jetonla; içerikte jeton ve müşteri adı/telefonu yok.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const d = await randevuDetayGetir(token).catch(() => null);
  const basliklar = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
    "Referrer-Policy": "no-referrer",
  };
  if (!d || d.status !== "confirmed") return new Response(null, { status: 404, headers: basliklar });
  return new Response(icsMetni(takvimRandevusu(d)), {
    headers: {
      ...basliklar,
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="randevu.ics"',
    },
  });
}
