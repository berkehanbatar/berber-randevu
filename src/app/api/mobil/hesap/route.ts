import { yetkiliIstemci } from "@/lib/supabase/sunucu";
import { govdeOku, hataYaniti, metinAl, mobilOturum, mobilSahip, yanit, yoneticiIzi } from "@/lib/mobil-api";
import { UUID } from "@/app/panel/eylem-ortak";

// Kuaför panel hesapları (web: panel/actions.ts berberHesapAc/Kapat ile aynı kural).
const EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// Sahip: salondaki kuaförlerin giriş e-postaları { kuaforId: eposta }
export async function GET(req: Request) {
  const o = await mobilSahip(req);
  if (!o) return hataYaniti("NOT_OWNER", 403);
  const admin = yetkiliIstemci();
  const { data, error } = await admin.from("barbers").select("id, user_id").eq("salon_id", o.salonId).not("user_id", "is", null);
  if (error) return hataYaniti("GENEL", 500);
  const sonuc: Record<string, string> = {};
  await Promise.all(
    data.map(async (b) => {
      const { data: k } = await admin.auth.admin.getUserById(b.user_id as string);
      if (k.user?.email) sonuc[b.id as string] = k.user.email;
    }),
  );
  return yanit(sonuc);
}

// Sahip: kuaföre geçici şifreyle hesap açar.
export async function POST(req: Request) {
  const o = await mobilSahip(req);
  if (!o) return hataYaniti("NOT_OWNER", 403);
  const g = await govdeOku(req);
  const id = metinAl(g, "kuafor", 36);
  const eposta = metinAl(g, "eposta", 255).trim().toLowerCase();
  const sifre = typeof g.sifre === "string" ? g.sifre : "";
  if (!UUID.test(id)) return hataYaniti("INVALID_INPUT");
  if (eposta.length > 254 || !EPOSTA.test(eposta)) return hataYaniti("INVALID_EMAIL");
  if (sifre.length < 8 || sifre.length > 72) return hataYaniti("WEAK_PASSWORD");
  const admin = yetkiliIstemci();
  const { data: b } = await admin.from("barbers").select("id, user_id").eq("id", id).eq("salon_id", o.salonId).eq("active", true).maybeSingle();
  if (!b) return hataYaniti("NOT_OWNER", 403);
  if (b.user_id) return hataYaniti("ACCOUNT_EXISTS");
  if (!(await yoneticiIzi(o, id, "insert"))) return hataYaniti("NOT_OWNER", 403);
  const { data: k, error } = await admin.auth.admin.createUser({
    email: eposta, password: sifre, email_confirm: true, app_metadata: { sifre_degismeli: true },
  });
  if (error || !k.user) {
    return hataYaniti(error?.code === "email_exists" ? "EMAIL_TAKEN" : error?.code === "weak_password" ? "WEAK_PASSWORD" : "GENEL");
  }
  const { data: y, error: e } = await admin
    .from("barbers").update({ user_id: k.user.id }).eq("id", id).eq("salon_id", o.salonId).is("user_id", null).select("id");
  if (e || !y?.length) {
    await admin.auth.admin.deleteUser(k.user.id);
    return hataYaniti("GENEL", 500);
  }
  return yanit({ tamam: true });
}

// ?kuafor=<id>: sahip kuaförün hesabını kapatır. Parametresiz: kuaför KENDİ hesabını siler
// (App Store 5.1.1(v): hesap uygulama içinden silinebilmeli). Randevular salon kaydı olarak kalır.
// Sahibin hesabı salonla birlikte silinir (salon_delete_request, 7 gün bekleme); buradan silinmez.
export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("kuafor");
  let silinecek: string | null = null;
  if (id !== null) {
    if (!UUID.test(id)) return hataYaniti("INVALID_INPUT");
    const o = await mobilSahip(req);
    if (!o) return hataYaniti("NOT_OWNER", 403);
    const { data, error } = await yetkiliIstemci().from("barbers").select("user_id").eq("id", id).eq("salon_id", o.salonId).maybeSingle();
    if (error) return hataYaniti("ACCOUNT_DELETE_FAILED", 500);
    silinecek = (data?.user_id as string | null) ?? null;
    if (!silinecek) return yanit({ tamam: true });
    if (!(await yoneticiIzi(o, id, "delete"))) return hataYaniti("NOT_OWNER", 403);
  } else {
    const o = await mobilOturum(req);
    if (!o) return hataYaniti("NOT_OWNER", 401);
    const admin = yetkiliIstemci();
    const [{ data: kuafor }, { data: sahip }, { data: profil }] = await Promise.all([
      admin.from("barbers").select("id").eq("user_id", o.kullanici.id).limit(1),
      admin.from("salons").select("id").eq("owner_id", o.kullanici.id).limit(1),
      admin.from("profiles").select("role").eq("id", o.kullanici.id).maybeSingle(),
    ]);
    if (!kuafor?.length || !sahip || sahip.length || profil?.role === "admin") return hataYaniti("NOT_OWNER", 403);
    silinecek = o.kullanici.id;
  }
  const { error } = await yetkiliIstemci().auth.admin.deleteUser(silinecek);
  return error ? hataYaniti("ACCOUNT_DELETE_FAILED", 500) : yanit({ tamam: true });
}
