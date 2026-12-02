import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { KISA_OTURUM_CEREZI, oturumCerezSecenegi } from "./oturum-suresi";

// Salon sahibinin oturum çerezini kullanan istemci: sorgular RLS ile sahibin yetkisinde çalışır.
// Server Component'te çerez yazılamaz (setAll sessizce yutulur); yenileme proxy.ts'te yapılır.
// kisa: "Oturumu açık tut" işaretsiz (giriş anında verilir; sonra çerezden okunur).
export async function oturumIstemcisi(kisa?: boolean) {
  const depo = await cookies();
  const kisaOturum = kisa ?? depo.get(KISA_OTURUM_CEREZI)?.value === "1";
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => depo.getAll(),
        setAll: (liste) => {
          try {
            for (const { name, value, options } of liste) depo.set(name, value, oturumCerezSecenegi(value, options, kisaOturum));
          } catch {
            // Server Component içinden çağrıldı: proxy oturumu yeniler.
          }
        },
      },
    },
  );
}
