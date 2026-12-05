import { yetkiliIstemci } from "@/lib/supabase/sunucu";

// Silinmiş salonların (migration 38) depolamada kalan dosyalarını Storage API ile siler.
// Gece cron'u (pg_net) çağırır. Anahtar istemez: hangi dosyaların silineceğine yalnız veritabanı
// karar verir (deleted_salon_files: deleted_at dolu salonların klasörü), yani dışarıdan
// çağrılması zaten silinecek olanı silmekten başka bir şey yapmaz.
export async function POST() {
  const db = yetkiliIstemci();
  const { data, error } = await db.rpc("deleted_salon_files");
  if (error) return Response.json({ hata: "liste" }, { status: 500 });
  const kovalar = new Map<string, string[]>();
  for (const d of (data ?? []) as { bucket_id: string; name: string }[]) {
    kovalar.set(d.bucket_id, [...(kovalar.get(d.bucket_id) ?? []), d.name]);
  }
  let silinen = 0;
  for (const [kova, adlar] of kovalar) {
    const r = await db.storage.from(kova).remove(adlar);
    if (r.error) return Response.json({ hata: "silme", silinen }, { status: 500 });
    silinen += r.data?.length ?? 0;
  }
  return Response.json({ silinen }, { headers: { "Cache-Control": "no-store" } });
}
