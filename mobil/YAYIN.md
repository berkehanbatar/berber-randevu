# iPhone uygulamasını yayınlama

Sıra önemli: önce sunucu, sonra uygulama. Gizli anahtarları depoya, sohbete ya da `eas.json`'a yazma.

**Durum 2026-12-23:** m58 ve m59 canlıda, testleri TAMAM (§1). Bildirim sistemi açık: fonksiyon, Secrets ve Vault girildi, veritabanından yapılan çağrı 200 döndü (§2-3). Gerçek telefona bildirim henüz denenmedi.
App Store Connect kaydı, metinler, App Privacy, yaş derecesi, yalnız Türkiye ve 999 TL abonelik girildi (§4b). Derleme 1.0.0 (1) TestFlight'ta ve taslak sürüme bağlı.
Kalan: §6 telefon denemeleri, ekran görüntüleri, aboneliğin inceleme görseli, inceleme iletişim ve giriş bilgileri, aboneliği sürüme ekleme.

## 0. Bir kez: Apple hesabı
1. Apple Developer Program üyeliği al (yıllık ücretlidir). Üyelik olmadan App Store'a yüklenemez ve bildirim anahtarı üretilemez.
2. developer.apple.com > Certificates, Identifiers & Profiles > Keys: "Apple Push Notifications service (APNs)" seçili bir anahtar oluştur. `.p8` dosyası yalnız bir kez iner; sakla. Key ID ve Team ID'yi not et.
3. App Store Connect > Apps > yeni uygulama: paket kimliği `com.kuaforrandevun.panel`, dil Türkçe. Metinler: `magaza/metin.md`.

## 1. Veritabanı
1. Supabase > SQL Editor: `supabase/migrations/20261223000058_mobil_bildirim.sql` çalıştır.
2. AYRI bir çalıştırmada `supabase/tests/m58_mobil_bildirim_test.sql`. Beklenen: `TEST m58 TAMAM`.
3. Aynı şekilde `20261223000059_uygulama_uyelik.sql`, sonra AYRI çalıştırmada `m59_uygulama_uyelik_test.sql`. Beklenen: `TEST m59 TAMAM`. Bu uygulanmadan uygulamadan hesap açılamaz ve üyelik alınamaz.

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

## 4b. Aylık üyelik (App Store Connect)
1. Business (Sözleşmeler): "Paid Apps" sözleşmesini kabul et; banka ve vergi bilgilerini gir. Bunlar "Active" olmadan ürün uygulamada görünmez.
2. App Store Small Business Program'a başvur (komisyon %15): https://developer.apple.com/app-store/small-business-program/
3. Uygulama > Subscriptions: grup adı "Üyelik". Ürün:
   - Product ID: `com.kuaforrandevun.panel.uyelik.aylik` (birebir; sonradan değişmez)
   - Süre: 1 month. Fiyat: Türkiye 999 TL. Family Sharing kapalı, tanıtım teklifi YOK (3 günlük denemeyi yönetici onayı başlatır).
   - Türkçe ad "Aylık üyelik", açıklama "Salon sayfası, internetten randevu ve panel". İnceleme görseli: Üyelik ekranının görüntüsü.
4. Uygulama > App Information > App Store Server Notifications: Production ve Sandbox adresi `https://kuaforrandevun.com/api/apple/bildirim`, sürüm V2. Bu girilmezse yenileme ve iade siteye kendiliğinden yansımaz.
5. İlk sürümü incelemeye gönderirken aboneliği de sürüme ekle ("In-App Purchases and Subscriptions").

Uygulamadan açılan salonlar kuaforrandevun.com/panel/yonetim > "Yayın onayı bekleyenler" bölümüne düşer. Bildirim gelmez, arada bir bak.

## 5. Uygulama
`mobil/` klasöründe:

```
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios
```

- 2026-12-23'te yapıldı: Expo projesi `@berkehanbtr/kuafor-paneli`, `production` ve `development` ortamlarına herkese açık iki Supabase değeri. Expo'ya `service_role` anahtarını ASLA girme.
- Oturum kapanırsa: `npx eas-cli login`.
- İmza ve widget uzantısının profili sorulunca EAS'in oluşturmasına izin ver.

## 6. TestFlight'ta denenecekler (gerçek iPhone)
Bunlar bilgisayarda denenemez:
- [ ] Giriş (güvenlik doğrulaması dahil), şifre değiştirme, değiştirince oturumun açık kalması
- [ ] Bildirimleri aç; siteden randevu al: bildirim geliyor mu, dokununca randevu açılıyor mu
- [ ] Uygulama tamamen kapalıyken geri sayım kilit ekranında başlıyor mu
- [ ] Randevu saatini değiştir ve iptal et: sayaç değişiyor, kapanıyor mu
- [ ] Ana ekran ve kilit ekranı widget'ları
- [ ] Çıkış yapınca bildirim kesiliyor mu
- [ ] Hesap aç, salonu hazırla, yayına iste; yönetimden onayla: salon sitede görünüyor mu
- [ ] Üyelik al (TestFlight'ta para çekilmez, süre 1 ay UZAMAZ; yalnız "Üyelik etkin" görünür), geri yükle, yönet düğmesi
- [ ] App Store Connect > bildirim adresine test bildirimi gönder: yanıt 200
- [ ] Face ID kilidi, fotoğraf yükleme, WhatsApp ve arama düğmeleri

## 7. İncelemeye gönder
- Ekran görüntüleri: GitHub > Actions > "iPhone uygulaması" > son çalışma > `mobil-ekran`.
- Gizlilik yanıtları ve inceleme notu: `magaza/metin.md`.
- İnceleme için açık bir örnek salonun sahip hesabını App Review Information > Sign-in alanına gir (satın almayı denemeleri için gerekli). Şifreyi buraya yazma.

## Sorun giderme
- Bildirim gelmiyor: Supabase > Edge Functions > `mobil-bildirim` > Logs. `[apns] 403` anahtar bilgisi yanlış, `[apns] 400 BadDeviceToken` ortam uyuşmuyor (geliştirme derlemesi ile mağaza derlemesi).
- Bekleyen iş: `select count(*) from public.mobile_outbox;` sürekli artıyorsa fonksiyon çağrılmıyordur.
