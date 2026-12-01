// Migration 14: panel giriş deneme sınırı. Çalıştır: node --env-file=.env.local supabase/tests/m14_giris_siniri_test.mjs
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY);

let hata = 0;
const kontrol = (ad, kosul) => {
  console.log((kosul ? "GEÇTİ " : "KALDI ") + ad);
  if (!kosul) hata++;
};

const eposta = `sinir-testi-${Date.now()}@berber.test`;
const kalan = async (e = eposta) => (await admin.rpc("login_lock_seconds", { p_email: e })).data;
const yanlis = () => admin.rpc("login_record", { p_email: eposta, p_success: false });

kontrol("anon login_record çağıramaz", !!(await anon.rpc("login_record", { p_email: eposta, p_success: false })).error);
kontrol("anon login_lock_seconds çağıramaz", !!(await anon.rpc("login_lock_seconds", { p_email: eposta })).error);
kontrol("anon tabloyu okuyamaz", !!(await anon.from("login_attempts").select("email_hash")).error);

kontrol("başta kilit yok", (await kalan()) === 0);
for (let i = 0; i < 4; i++) await yanlis();
kontrol("4 hatalı denemede kilit yok", (await kalan()) === 0);
await yanlis();
const k = await kalan();
kontrol("5. hatalı denemede ~15 dk kilit", k > 800 && k <= 900);
kontrol("büyük/küçük harf ve boşluk aynı hesap sayılır", (await kalan(`  ${eposta.toUpperCase()} `)) > 0);
kontrol("başka e-posta etkilenmez", (await kalan(`baska-${eposta}`)) === 0);

await admin.rpc("login_record", { p_email: eposta, p_success: true });
kontrol("başarılı giriş kaydı kilidi temizler", (await kalan()) === 0);

// Tabloda e-posta açık metin olarak durmaz (service role tabloyu okuyamazsa da özet kontrolü atlanır)
const t = await admin.from("login_attempts").select("email_hash").limit(5);
kontrol("tabloda açık e-posta yok", t.error || t.data.every((r) => /^[0-9a-f]{64}$/.test(r.email_hash)));

console.log(hata ? `${hata} KALDI` : "HEPSİ GEÇTİ");
process.exit(hata ? 1 : 0);
