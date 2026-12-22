# Berber Randevu

Çok salonlu, ücretsiz berber/kuaför randevu platformu. Canlı sürüm: [kuaforrandevun.com](https://kuaforrandevun.com)

Müşteri salonu seçer, berberi ve hizmeti seçer, boş saate randevu alır. Salon sahibi panelden takvimini, berberlerini, hizmetlerini ve çalışma saatlerini yönetir; yeni randevular panele anlık bildirim olarak düşer.

## Özellikler

- **Salon sayfaları:** her salona paylaşılabilir özel bağlantı, berber fotoğrafları, hizmet ve fiyat listesi
- **Randevu:** berber + çoklu hizmet seçimi, süreye göre boş saat hesabı, telefonla alınan randevuların panelden girilmesi
- **Çift rezervasyon koruması:** çakışmalar uygulama kodunda değil, veritabanında `EXCLUDE` kısıtıyla engellenir
- **Salon paneli:** haftalık kaydırmalı takvim, randevu yönetimi, berber/hizmet/kategori düzenleme
- **Anlık bildirim:** Web Push ile yeni randevu bildirimi (harici servis yok)
- **Bot koruması:** Cloudflare Turnstile
- **KVKK:** müşteriden yalnız ad soyad ve telefon alınır; açık rıza kaydı tutulur, saklama süresi dolunca veri anonimleştirilir; analitik/izleyici çerez yok
- **Silme yerine pasifleştirme:** berber ve salonlar `active=false` yapılır, geçmiş randevular korunur

## Teknoloji

- [Next.js](https://nextjs.org) (App Router), TypeScript, Tailwind CSS, shadcn/ui
- [Supabase](https://supabase.com) (Postgres, Auth, Storage, RLS)
- [Cloudflare Workers](https://workers.cloudflare.com) üzerinde yayın ([vinext](https://github.com/cloudflare/vinext)), Turnstile
- Vitest

## Kurulum

```bash
npm install
```

Proje kökünde `.env.local` oluşturun:

```
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
NEXT_PUBLIC_VAPID_PUBLIC_KEY=
VAPID_PRIVATE_JWK=
```

Veritabanı şemasını `supabase/migrations/` altındaki dosyalarla kurun (Supabase CLI: `supabase db push`).

```bash
npm run dev     # geliştirme sunucusu
npm test        # testler
npm run lint
npm run build
```

## Lisans

[GNU AGPL-3.0](LICENSE). Bu kodu değiştirip ağ üzerinden hizmet olarak sunarsanız, değiştirilmiş kaynak kodu da aynı lisansla kullanıcılara açmanız gerekir.

İstisna: [`mobil/`](mobil/) klasöründeki iPhone uygulaması bu lisansın dışındadır; tüm hakları saklıdır ([mobil/LICENSE](mobil/LICENSE)).
