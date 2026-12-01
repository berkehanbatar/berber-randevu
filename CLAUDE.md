# Berber Randevu Platformu

Çok salonlu berber randevu sitesi. Sadece Türkçe, maliyet 0, ödeme/kapora yok, KVKK uyumlu.
Plan: `~/.claude/plans/cheeky-hugging-cray-of-*.md`

## Komutlar
- `npm run dev` / `npm run build` / `npm run lint`

## Kurallar
- Next.js sürümü yeni: kod yazmadan önce `node_modules/next/dist/docs/` içindeki ilgili rehberi oku (AGENTS.md).
- Stack: Next.js App Router, TS, Tailwind, shadcn/ui, Supabase (Frankfurt), Cloudflare (Turnstile + yayın). E-posta servisi yok.
- Çift rezervasyon veritabanında (EXCLUDE kısıtı) engellenir, uygulama koduna güvenme.
- Berber/salon silinmez, `active=false` yapılır (geçmiş randevular korunur).
- Tüm metinler Türkçe, tek dosyada toplanır (i18n katmanı yok).
- KVKK: müşteriden yalnız ad soyad ve telefon al (e-posta YOK, müşteriye e-posta gitmez; iptal aynı cihazdan localStorage bağlantısıyla ya da salonu arayarak); açık rıza kaydı tut; saklama süresi sonunda anonimleştir; analitik/izleyici çerez yok.
- Gizli anahtarlar `.env.local`'da, asla commit'leme.
- Her faz ayrı doğrulanır, ayrı commit'lenir.
