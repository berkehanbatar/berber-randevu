import { hataMetni, metin } from "@/lib/metinler";
import { govdeOku, hataYaniti, metinAl, yanit } from "@/lib/mobil-api";
import { slugYap } from "@/lib/slug";
import { anonIstemci, yetkiliIstemci } from "@/lib/supabase/sunucu";
import { turnstileDogrula } from "@/lib/turnstile";

// Salon sahibi uygulamadan hesap açar. Salon hazırlık modunda başlar: müşteriler görmez, randevu
// alınmaz; yönetici onaylayınca yayına girer. Robotlara karşı Turnstile + IP başına günde 3 hesap.
const EPOSTA = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const TELEFON = /^\+?[0-9 ()-]{10,20}$/;

export async function POST(req: Request) {
  const g = await govdeOku(req);
  const al = (ad: string, enCok: number) => metinAl(g, ad, enCok + 1).trim().replace(/\s+/g, " ");
  const ad = al("ad", 100), salon = al("salon", 100), sehir = al("sehir", 60), telefon = al("telefon", 20);
  const eposta = metinAl(g, "eposta", 255).trim().toLowerCase();
  const sifre = typeof g.sifre === "string" ? g.sifre : "";
  const uzunluk = (s: string, enCok: number) => s.length >= 2 && s.length <= enCok;
  if (!uzunluk(ad, 100) || !uzunluk(salon, 100) || !uzunluk(sehir, 60) || !TELEFON.test(telefon)) return hataYaniti("INVALID_INPUT");
  if (eposta.length > 254 || !EPOSTA.test(eposta)) return hataYaniti("INVALID_EMAIL");
  if (sifre.length < 8 || sifre.length > 72) return hataYaniti("WEAK_PASSWORD");
  if (g.okudum !== true) return hataYaniti("INVALID_INPUT");
  if (!(await turnstileDogrula(metinAl(g, "turnstile", 2048), "kayit"))) return yanit({ hata: metin.panel.giris.dogrulama }, 400);

  const admin = yetkiliIstemci();
  const { data: izin, error: e1 } = await admin.rpc("kayit_basla", { p_ip: req.headers.get("cf-connecting-ip")?.slice(0, 64) ?? "" });
  if (e1) return hataYaniti("GENEL", 500);
  if (izin !== true) return hataYaniti("KAYIT_SINIRI", 429);

  // E-posta servisi yok: adres doğrulanamaz. Bu yüzden salonu yayına almadan önce yönetici telefonla arar.
  const { data: k, error: e2 } = await admin.auth.admin.createUser({ email: eposta, password: sifre, email_confirm: true });
  if (e2 || !k.user) {
    return hataYaniti(e2?.code === "email_exists" ? "EMAIL_TAKEN" : e2?.code === "weak_password" ? "WEAK_PASSWORD" : "GENEL");
  }
  const { error: e3 } = await admin.rpc("kayit_salon_ac", {
    p_user: k.user.id, p_ad: ad, p_salon: salon, p_slug: slugYap(salon), p_sehir: sehir, p_telefon: telefon,
  });
  if (e3) {
    await admin.auth.admin.deleteUser(k.user.id);
    return yanit({ hata: hataMetni(e3.code === "23514" ? "INVALID_INPUT" : "GENEL") }, e3.code === "23514" ? 400 : 500);
  }
  // Doğrulama jetonu tek kullanımlık (yukarıda harcandı): oturum, tek kullanımlık bağlantı özetiyle
  // açılır (e-posta gönderilmez). Açılamazsa hesap hazırdır, kişi giriş ekranından girer.
  const { data: b } = await admin.auth.admin.generateLink({ type: "magiclink", email: eposta });
  const ozet = b?.properties?.hashed_token;
  const { data: o } = ozet ? await anonIstemci().auth.verifyOtp({ token_hash: ozet, type: "magiclink" }) : { data: null };
  return yanit(o?.session ? { access_token: o.session.access_token, refresh_token: o.session.refresh_token } : { girisYap: true });
}
