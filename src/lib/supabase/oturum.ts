import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

// Salon sahibinin oturum çerezini kullanan istemci: sorgular RLS ile sahibin yetkisinde çalışır.
// Server Component'te çerez yazılamaz (setAll sessizce yutulur); yenileme proxy.ts'te yapılır.
export async function oturumIstemcisi() {
  const depo = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => depo.getAll(),
        setAll: (liste) => {
          try {
            for (const { name, value, options } of liste) depo.set(name, value, options);
          } catch {
            // Server Component içinden çağrıldı: proxy oturumu yeniler.
          }
        },
      },
    },
  );
}
