# iPhone uygulamasını yayınlama

Sıra önemli: önce sunucu, sonra uygulama. Gizli anahtarları depoya, sohbete ya da `eas.json`'a yazma.

## 0. Bir kez: Apple hesabı
1. Apple Developer Program üyeliği al (yıllık ücretlidir). Üyelik olmadan App Store'a yüklenemez ve bildirim anahtarı üretilemez.
2. developer.apple.com > Certificates, Identifiers & Profiles > Keys: "Apple Push Notifications service (APNs)" seçili bir anahtar oluştur. `.p8` dosyası yalnız bir kez iner; sakla. Key ID ve Team ID'yi not et.
3. App Store Connect > Apps > yeni uygulama: paket kimliği `com.kuaforrandevun.panel`, dil Türkçe. Metinler: `magaza/metin.md`.

## 1. Veritabanı
1. Supabase > SQL Editor: `supabase/migrations/20261223000058_mobil_bildirim.sql` çalıştır.
2. AYRI bir çalıştırmada `supabase/tests/m58_mobil_bildirim_test.sql`. Beklenen: `TEST m58 TAMAM`.

Bu adımdan sonra da bildirim gitmez; 3. adımdaki Vault kayıtları girilene kadar sistem kapalıdır.

## 2. Gönderici fonksiyon
Kök klasörde (`<ref>` = Supabase proje kimliği, `<rastgele>` = uzun rastgele bir metin):

```
npx supabase login
npx supabase functions deploy mobil-bildirim --no-verify-jwt --project-ref <ref>
```

Gizliler, Supabase > Edge Functions > Secrets ekranından girilir:

| Ad | Değer |
|---|---|
| `APNS_ANAHTAR` | `.p8` dosyasının içeriği |
| `APNS_ANAHTAR_ID` | Key ID |
| `APNS_TAKIM_ID` | Team ID |
| `MOBIL_BILDIRIM_ANAHTARI` | `<rastgele>` |

## 3. Bildirimi aç (Vault)
SQL Editor'da:

```sql
select vault.create_secret('https://<ref>.supabase.co/functions/v1/mobil-bildirim', 'mobil_bildirim_url');
select vault.create_secret('<rastgele>', 'mobil_bildirim_anahtari');
```

Durdurmak için: `delete from vault.secrets where name = 'mobil_bildirim_url';`

## 4. Web sitesi
Uygulamanın girişi, şifre ve hesap işlemleri `/api/mobil/*` adreslerini kullanır. Bu dal `main`'e birleşip site yayınlanmadan uygulamaya giriş yapılamaz. Yeni aydınlatma metni de bu yayınla çıkar.

## 5. Uygulama
`mobil/` klasöründe:

```
npx eas-cli login
npx eas-cli init
npx eas-cli env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value <herkese açık adres> --visibility plaintext
npx eas-cli env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon anahtar> --visibility plaintext
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios
```

- İki değer kök `.env.local`'daki `NEXT_PUBLIC_SUPABASE_URL` ve `NEXT_PUBLIC_SUPABASE_ANON_KEY` ile aynıdır. `service_role` anahtarını ASLA girme.
- `eas init` bir `projectId` verir; `app.config.ts` elle düzenlenir (`extra.eas.projectId`), komut ne yazılacağını söyler.
- İmza ve widget uzantısının profili sorulunca EAS'in oluşturmasına izin ver.
- `development` profiliyle derlenirse aynı iki değer `development` ortamına da girilir.

## 6. TestFlight'ta denenecekler (gerçek iPhone)
Bunlar bilgisayarda denenemez:
- [ ] Giriş (güvenlik doğrulaması dahil), şifre değiştirme, değiştirince oturumun açık kalması
- [ ] Bildirimleri aç; siteden randevu al: bildirim geliyor mu, dokununca randevu açılıyor mu
- [ ] Uygulama tamamen kapalıyken geri sayım kilit ekranında başlıyor mu
- [ ] Randevu saatini değiştir ve iptal et: sayaç değişiyor, kapanıyor mu
- [ ] Ana ekran ve kilit ekranı widget'ları
- [ ] Çıkış yapınca bildirim kesiliyor mu
- [ ] Face ID kilidi, fotoğraf yükleme, WhatsApp ve arama düğmeleri

## 7. İncelemeye gönder
- Ekran görüntüleri: GitHub > Actions > "iPhone uygulaması" > son çalışma > `mobil-ekran`.
- Gizlilik yanıtları ve inceleme notu: `magaza/metin.md`.

## Sorun giderme
- Bildirim gelmiyor: Supabase > Edge Functions > `mobil-bildirim` > Logs. `[apns] 403` anahtar bilgisi yanlış, `[apns] 400 BadDeviceToken` ortam uyuşmuyor (geliştirme derlemesi ile mağaza derlemesi).
- Bekleyen iş: `select count(*) from public.mobile_outbox;` sürekli artıyorsa fonksiyon çağrılmıyordur.
