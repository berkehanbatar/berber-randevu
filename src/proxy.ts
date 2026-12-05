import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SITE_ADRESI } from "@/lib/site";
import { KISA_OTURUM_CEREZI, oturumCerezSecenegi } from "@/lib/supabase/oturum-suresi";

// Eski workers.dev adresine gelen her istek kalıcı alan adına 301 ile gider (yol + sorgu korunur).
// Sürüm önizleme adresleri (<sürüm>-berber-randevu...) farklı host olduğu için etkilenmez.
const ESKI_HOST = "berber-randevu.berberrandevu.workers.dev";

// Adresi değişen salonlar: eski bağlantılar (paylaşılmış linkler) yenisine 301 ile gider.
const ESKI_SLUGLAR: Record<string, string> = { "salon-ahmet-kaan": "salonahmetkaan" };

// /panel: Supabase oturum çerezini yeniler, girişsiz isteği giriş sayfasına yollar.
// Bu iyimser bir kontrol; asıl yetki her sorguda RLS ve panel DAL'ında (lib/panel.ts) yapılır.
export async function proxy(request: NextRequest) {
  if (request.headers.get("host") === ESKI_HOST) {
    const hedef = new URL(request.nextUrl.pathname + request.nextUrl.search, SITE_ADRESI);
    if (hedef.host !== ESKI_HOST) return NextResponse.redirect(hedef, 301);
  }
  const yol = request.nextUrl.pathname;
  const ilk = yol.split("/")[1];
  if (ilk && Object.hasOwn(ESKI_SLUGLAR, ilk)) {
    const url = request.nextUrl.clone();
    url.pathname = "/" + ESKI_SLUGLAR[ilk] + yol.slice(ilk.length + 1);
    return NextResponse.redirect(url, 301);
  }
  if (yol !== "/panel" && !yol.startsWith("/panel/")) return NextResponse.next();

  let yanit = NextResponse.next({ request });
  const kisa = request.cookies.get(KISA_OTURUM_CEREZI)?.value === "1";
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (liste) => {
          for (const { name, value } of liste) request.cookies.set(name, value);
          yanit = NextResponse.next({ request });
          for (const { name, value, options } of liste) yanit.cookies.set(name, value, oturumCerezSecenegi(value, options, kisa));
        },
      },
    },
  );

  const { data } = await supabase.auth.getUser();
  const girisSayfasi = request.nextUrl.pathname === "/panel/giris";

  // Yönlendirmede yenilenen çerezler kaybolmasın.
  const yonlendir = (yol: string) => {
    const url = request.nextUrl.clone();
    url.pathname = yol;
    url.search = "";
    const y = NextResponse.redirect(url);
    for (const c of yanit.cookies.getAll()) y.cookies.set(c);
    return y;
  };
  if (!data.user && !girisSayfasi) return yonlendir("/panel/giris");
  // Salonu olmayan ya da pasif salonun hesabı giriş sayfasında uyarı görür (yoksa /panel ile döngü olur).
  const uyari = request.nextUrl.searchParams.get("salon");
  if (data.user && girisSayfasi && uyari !== "yok" && uyari !== "pasif" && uyari !== "pasif-berber") {
    return yonlendir("/panel");
  }
  yanit.headers.set("Cache-Control", "no-store");
  yanit.headers.set("X-Robots-Tag", "noindex");
  return yanit;
}

export const config = {
  // Tüm yollar: eski adres yönlendirmesi için. Statik dosyalar (/_next/static) worker'a hiç gelmez.
  matcher: ["/", "/:path*"],
};
