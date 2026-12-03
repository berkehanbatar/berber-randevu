-- Migration 33: salon adresi (slug) için yasaklı adlar.
-- Salon sayfası siteadi/<slug> adresinde. Sitenin kendi sayfaları (panel, sss, aydinlatma ...) ve
-- ileride açılabilecek sayfalar aynı adres alanını kullanır; salon bu adlardan birini alırsa sayfası
-- açılmaz ya da siteyi gölgeler. Kısıt veritabanında: salon nereden eklenirse eklensin geçerli.
-- Listeyi genişletmek için kısıtı düşürüp yeniden ekle (mevcut slug'ları önce kontrol et).

alter table public.salons drop constraint if exists salons_slug_yasakli;
alter table public.salons add constraint salons_slug_yasakli check (slug <> all (array[
  -- bugünkü sayfalar ve dosyalar
  'panel', 'randevu', 'aydinlatma', 'sss', 'sitemap', 'robots', 'manifest', 'favicon',
  'apple-icon', 'icon', 'llms', 'not-found',
  -- teknik / ileride kullanılabilecek
  'api', 'auth', 'admin', 'yonetim', 'yonetici', 'giris', 'cikis', 'kayit', 'hesap', 'ayarlar',
  'static', 'public', 'assets', 'images', 'img', 'sw', 'service-worker', 'offline', 'bildirim',
  'bildirimler', 'takvim', 'www', 'mail', 'blog', 'ara', 'arama', 'salon', 'salonlar',
  'berber', 'berberler', 'kuafor', 'iletisim', 'hakkimizda', 'gizlilik', 'kvkk', 'cerez',
  'cerezler', 'kosullar', 'kullanim-kosullari', 'yardim', 'destek', 'basvuru', 'fiyat',
  'fiyatlar', 'uyelik', 'odeme', 'test', '404', '500'
]::text[]));
