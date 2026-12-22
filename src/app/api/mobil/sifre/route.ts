import { yetkiliIstemci } from "@/lib/supabase/sunucu";
import { hataMetni } from "@/lib/metinler";
import { govdeOku, hataYaniti, metinAl, mobilOturum, sifreDene, yanit } from "@/lib/mobil-api";

// Oturumdaki kişi kendi şifresini değiştirir (web: panel/actions.ts sifreDegistir ile aynı kural:
// mevcut şifre sorulur, yanlış denemeler giriş kilidine sayılır, geçici şifre bayrağı kalkar).
export async function POST(req: Request) {
  const o = await mobilOturum(req);
  if (!o?.kullanici.email) return hataYaniti("NOT_OWNER", 401);
  const g = await govdeOku(req);
  const mevcut = metinAl(g, "mevcut", 200);
  const yeni = typeof g.yeni === "string" ? g.yeni : "";
  if (!mevcut) return hataYaniti("CURRENT_PASSWORD_WRONG");
  if (yeni.length < 8 || yeni.length > 72) return hataYaniti("WEAK_PASSWORD");
  if (yeni === mevcut) return hataYaniti("SAME_PASSWORD");
  const s = await sifreDene(req, o.kullanici.email, mevcut, metinAl(g, "turnstile", 2048));
  if ("hata" in s) return yanit({ hata: s.yanlis ? hataMetni("CURRENT_PASSWORD_WRONG") : s.hata }, 400);
  await s.istemci.auth.signOut({ scope: "local" }); // yalnız doğrulama için açılan oturum
  // Şifre uygulamanın KENDİ oturumuyla değişir: Supabase diğer oturumları kapatır, bu telefon açık
  // kalır (yönetici API'si bu oturumu da kapatırdı).
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
    method: "PUT",
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, Authorization: `Bearer ${o.jeton}`, "Content-Type": "application/json" },
    body: JSON.stringify({ password: yeni }),
  });
  if (!r.ok) {
    const kod = ((await r.json().catch(() => ({}))) as { error_code?: string }).error_code;
    return hataYaniti(kod === "weak_password" ? "WEAK_PASSWORD" : kod === "same_password" ? "SAME_PASSWORD" : "GENEL");
  }
  if (o.kullanici.app_metadata?.sifre_degismeli === true) {
    const { error } = await yetkiliIstemci().auth.admin.updateUserById(o.kullanici.id, { app_metadata: { sifre_degismeli: false } });
    if (error) return hataYaniti("GENEL");
  }
  return yanit({ tamam: true });
}
