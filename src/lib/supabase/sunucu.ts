import "server-only";
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonAnahtar = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const secenek = { auth: { persistSession: false, autoRefreshToken: false } };

// Herkese açık okuma (RLS ve anon izinleri geçerli).
export function anonIstemci() {
  return createClient(url, anonAnahtar, secenek);
}

// Yalnız sunucuda: randevu yazan/okuyan RPC'ler bu anahtarla çağrılır (RLS'i atlar).
export function yetkiliIstemci() {
  const anahtar = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!anahtar) throw new Error("SUPABASE_SERVICE_ROLE_KEY tanımlı değil (.env.local)");
  return createClient(url, anahtar, secenek);
}
