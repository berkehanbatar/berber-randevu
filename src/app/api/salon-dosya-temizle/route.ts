import { yetkiliIstemci } from "@/lib/supabase/sunucu";

// Silinmiş salonların (migration 38) depolamada kalan dosyalarını Storage API ile siler.
// Gece cron'u (pg_net) çağırır. Hangi dosyaların silineceğine yalnız veritabanı karar verir
// (deleted_salon_files: deleted_at dolu salonların klasörü). Çağrı Vault'taki anahtarla gelir
// (x-temizlik-anahtari); anahtarı veritabanı doğrular (cleanup_token_ok, migration 39).
export async function POST(req: Request) {
  const anahtar = req.headers.get("x-temizlik-anahtari");
  // Biçimi tutmayan istek veritabanına hiç gitmez (anahtar 32 bayt hex = 64 karakter).
  if (!anahtar || !/^[0-9a-f]{64}$/.test(anahtar)) return Response.json({ hata: "yetki" }, { status: 401 });
  const db = yetkiliIstemci();
  const { data: dogru, error: hataA } = await db.rpc("cleanup_token_ok", { p_token: anahtar });
  if (hataA) return Response.json({ hata: "anahtar" }, { status: 500 });
  if (dogru !== true) return Response.json({ hata: "yetki" }, { status: 401 });

  const { data, error } = await db.rpc("deleted_salon_files");
  if (error) return Response.json({ hata: "liste" }, { status: 500 });
  const kovalar = new Map<string, string[]>();
  for (const d of (data ?? []) as { bucket_id: string; name: string }[]) {
    kovalar.set(d.bucket_id, [...(kovalar.get(d.bucket_id) ?? []), d.name]);
  }
  // Bir kova hata verse de diğerleri silinir; kalanlar ertesi gece yeniden denenir.
  let silinen = 0;
  let hatali = 0;
  for (const [kova, adlar] of kovalar) {
    const r = await db.storage.from(kova).remove(adlar);
    if (r.error) hatali += adlar.length;
    else silinen += r.data?.length ?? 0;
  }
  return Response.json({ silinen, hatali }, { status: hatali ? 500 : 200, headers: { "Cache-Control": "no-store" } });
}
