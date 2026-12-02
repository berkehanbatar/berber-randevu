// Test betikleri için giriş. Supabase Auth'ta CAPTCHA açık olduğundan şifreyle giriş
// (/token) Turnstile jetonu ister; testler bunun yerine service role ile tek kullanımlık
// giriş bağlantısı üretir ve /verify ile oturum açar (/verify CAPTCHA istemez).
// Yalnız yerel testler: service role anahtarı .env.local'dan gelir, repoya girmez.
import { createClient } from "@supabase/supabase-js";

const yonetici = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

// Eski signInWithPassword ile aynı dönüş biçimi: { data, error }.
export async function testGirisi(istemci, eposta) {
  const { data: link, error: e1 } = await yonetici().auth.admin.generateLink({ type: "magiclink", email: eposta });
  if (e1) return { data: null, error: e1 };
  return istemci.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "magiclink" });
}
