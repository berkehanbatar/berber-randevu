// Sitedeki tüm Türkçe metinler burada toplanır (i18n katmanı yok).

// KVKK metin sürümleri: metin değişirse sürümü artır (consents kaydına bu sürümler yazılır).
// Randevu verisi sözleşmenin ifası (KVKK m.5/2-c) ile işlenir, açık rıza istenmez;
// müşterinin aydınlatma metnini okuduğunu onayladığı kutu kayıt altına alınır.
export const ONAY_SURUMU = "aydinlatma-okundu-2026-11-29";
export const AYDINLATMA_SURUMU = "aydinlatma-2026-12-30"; // 12-30: onay kaydı, toplama yöntemi, sitenin Cloudflare üzerinde çalıştığı ve m.11 haklarının tam listesi yazıldı, yurt dışı aktarım cümlesi düzeltildi, çerezler ayrı sayfada; 12-23c: yönetici erişimi gerekçesiz ve süresiz, kayıt sürüyor; 12-23: panelde numaraya göre müşteri özeti, salonun kendi WhatsApp'ından randevu mesajı; 12-10: salon personeline giden anlık bildirimde müşteri adı soyadı; 12-06b: yönetici numara geçmişi sorgusu kayıt altında; 12-06: haftalık şifreli yedek, 90 gün; 12-05e: kural ihlalleri madde madde, yasakta ileri tarihli randevular iptal; 12-05d: kural ihlalinde telefon yasağı (HMAC özet, 2 yıl); 12-05c: salon silinince 7 gün sonra anonimleştirme/silme; 12-05b: yönetici erişim kaydı sahibe gösterilmez (yalnız kayıt altında); 12-05: çerezsiz ziyaret istatistiği (Cloudflare Web Analytics); b: üyeliği biten salonun salt-okunur erişimi; c: salon fotoğrafları; 12-03: yönetici destek erişimi
export const SAHIP_AYDINLATMA_SURUMU = "salon-aydinlatma-2026-12-30";
// Çerez politikası (/aydinlatma/cerezler). Yeni çerez ya da tarayıcı kaydı eklenince metinle birlikte artır.
export const CEREZ_SURUMU = "cerez-2026-12-30";
// Telefon randevusunda salonun müşteriyi sözlü bilgilendirdiğini onayladığı metnin sürümü
export const SOZLU_ONAY_SURUMU = "sozlu-bilgilendirme-2026-12-01";
export const ILETISIM_EPOSTA = "berkehanbtr@gmail.com";
// Berber fotoğrafı onay kutusu + berber aydınlatma metni sürümü (barbers.photo_consent_version)
export const FOTO_ONAY_SURUMU = "berber-foto-2026-11-29";

// Ay anahtarı ("YYYY-MM-01") → "Kasım 2026". Podyum başlığı ve rozetleri (F7).
const AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
function ayAdi(ay: string): string {
  const [y, m] = ay.split("-").map(Number);
  return `${AYLAR[(m ?? 1) - 1] ?? ""} ${y}`;
}
// Yılın okunuşuna göre tamlayan eki: 2026 (altı) → 'nın, 2030 (otuz) → 'un, 2000 (bin) → 'in.
function yilIyelik(yil: number): string {
  const birler = ["", "in", "nin", "ün", "ün", "in", "nın", "nin", "in", "un"];
  const onlar = ["", "un", "nin", "un", "ın", "nin", "ın", "in", "in", "ın"];
  const ek = yil % 10 ? birler[yil % 10] : (yil % 100) / 10 ? onlar[(yil % 100) / 10] : yil % 1000 ? "ün" : "in";
  return `'${ek}`;
}
// "Kasım 2026'nın"
function ayIyelik(ay: string): string {
  return `${ayAdi(ay)}${yilIyelik(Number(ay.slice(0, 4)))}`;
}
// 4.7 → "4,7" (sunucu ve istemcide aynı; Intl'e bağlı değil)
const puanBicim = (x: number) => x.toFixed(1).replace(".", ",");
// Ana sayfa kart fotoğrafı onayı (sahip kutusu + berberin kendi onayı). Migration 21
// _card_consent_version() ile AYNI olmalı; metin değişirse ikisi birlikte artırılır.
export const KART_FOTO_ONAY_SURUMU = "berber-kart-foto-2026-12-02";
// Salon fotoğrafları (migration 30): sahibin "görünen kişilerin onayı alındı" beyanının sürümü.
export const SALON_FOTO_ONAY_SURUMU = "salon-foto-2026-12-02";
// Panel anlık bildirim rızası (push_subscriptions.consent_version)
export const BILDIRIM_ONAY_SURUMU = "panel-bildirim-2026-12-10"; // müşteri adı bildirimde (m55); eski sürüm adsız alır, yeniden sorulur

// Kural ihlalleri: aydınlatma metinlerinde iç içe liste olarak gösterilir (dizi içinde dizi = madde listesi).
// Yasal dayanaklar okura yol göstermek içindir; hukukçu onayından geçmeli.
const MUSTERI_IHLALLERI = [
  "Sahte, başkası adına ya da otomatik araçla (bot) randevu almak; güvenlik doğrulamasını ya da randevu sınırlarını aşmaya çalışmak.",
  "Aldığın randevulara sürekli haber vermeden gitmemek ya da bir salonun takvimini doldurmak için toplu randevu almak (bir rakip salon adına yapılırsa haksız rekabettir, TTK m.54-55).",
  "Başkasının telefon numarasını ya da kimliğini izinsiz kullanmak (TCK m.135-136).",
  "Sahte değerlendirme: gitmediğin salona ya da ücret, indirim veya başka bir çıkar karşılığı puan vermek (Ticari Reklam ve Haksız Ticari Uygulamalar Yönetmeliği m.28/B).",
  "Salona, çalışanlarına ya da diğer müşterilere hakaret, tehdit, taciz ya da cinsel taciz (TCK m.125, 106, 105); dil, ırk, cinsiyet, din, engellilik gibi nedenlerle aşağılayıcı ya da nefret içeren söylem (TCK m.122, 216).",
  "Salonu ya da platformu dolandırmaya yönelik girişimler (TCK m.157-158).",
  "Siteye saldırmak, açıklarını kötüye kullanmak ya da siteden otomatik veri çekmek (TCK m.243-244).",
] as const;
const SALON_IHLALLERI = [
  "Müstehcen, çıplaklık ya da cinsellik içeren, şiddeti özendiren ya da çocukları uygunsuz biçimde gösteren fotoğraf ve içerik yayımlamak (TCK m.226).",
  "Başkasına ait fotoğrafı, logoyu, markayı ya da salon adını izinsiz kullanmak; başka bir salonu taklit etmek (5846 sayılı FSEK, 6769 sayılı SMK, TTK m.55).",
  "Yanıltıcı salon bilgisi: sahte adres, verilmeyen hizmet, çalışmayan kuaför, gerçeğe aykırı fiyat, süre ya da indirim (TTK m.55; 6502 sayılı Kanun m.61-62).",
  "Sahte değerlendirme: kendi salonuna puan verdirmek, puan karşılığı indirim ya da çıkar sağlamak, rakip salona düşük puan vermek ya da verdirmek (Ticari Reklam ve Haksız Ticari Uygulamalar Yönetmeliği m.28/B).",
  "Haksız rekabet: rakip salonu ya da kuaförü kötülemek, takvimini sahte randevuyla doldurmak, müşterisini yanıltıcı yollarla ayartmak (TTK m.54-55).",
  "Dolandırıcılık: randevu için platform adına müşteriden kapora, ön ödeme ya da kart bilgisi istemek, gerçekte olmayan bir salon açmak (TCK m.157-158). Platform üzerinden ödeme alınmaz.",
  "Sahte ya da başkası adına randevu girmek.",
  "Müşteri bilgilerini randevu dışında kullanmak: izinsiz reklam mesajı ya da araması, bilgileri başkasıyla paylaşmak, satmak ya da dışarı aktarmak (KVKK m.4-5, TCK m.136, 6563 sayılı Kanun).",
  "Müşterilere, çalışanlara ya da diğer salonlara hakaret, tehdit, taciz ya da cinsel taciz (TCK m.125, 106, 105); dil, ırk, cinsiyet, din, engellilik gibi nedenlerle hizmet vermemek ya da ayrımcılık yapmak (TCK m.122).",
  "Hesabı başkasına devretmek, satmak ya da kiralamak; panel erişimini yetkisiz kişilerle paylaşmak.",
  "Yasa dışı ürün ya da hizmet tanıtmak.",
  "Siteye saldırmak, açıklarını kötüye kullanmak ya da siteden otomatik veri çekmek (TCK m.243-244).",
] as const;
// iPhone panel uygulaması bildirim ve geri sayım rızası (mobile_devices.consent_version, migration 58).
// Metin değişirse sürüm artar; mobil/src/app/ayar/bildirimler.tsx bu metni gösterir.
export const MOBIL_RIZA_SURUMU = "mobil-bildirim-2026-12-23";
export const MOBIL_RIZA =
  "Bu iPhone'un Apple bildirim adresinin ve geri sayım (Canlı Etkinlik) anahtarlarının randevu bildirimi için saklanmasına açık rıza veriyorum. Bildirim, Apple'ın bildirim servisi (yurt dışı) üzerinden gider; yalnız randevunun saatini, hizmeti, kuaför adını ve randevunun sistem numarasını içerir. Müşterinin adı ve telefonu gönderilmez. Rızamı bu ekrandan istediğim an geri alabilirim.";
// Yönetici erişimi (migration 60): sahip ve kuaför metninde aynı.
const YONETICI_AYDINLATMA =
  "Platform yöneticisi; teknik destek ve platformun yönetimi (hataların giderilmesi, kural ihlallerinin incelenmesi) için salon paneline girip salon ve kuaför bilgileriyle (kuaförün giriş e-postası dahil) randevuları görebilir, düzenleyebilir; geçici şifre belirleyerek kuaför hesabı açabilir ve hesabı kapatabilir. Her giriş ve değişiklik kayıt altına alınır ve 2 yıl saklanır; bu kayıtları yalnız platform yöneticisi görür, salon sahibine ve kuaföre gösterilmez. Hukuki sebep: hizmetin ifası ve meşru menfaat (KVKK m.5/2-c ve m.5/2-f).";
const MOBIL_AYDINLATMA =
  "iPhone uygulaması (isteğe bağlı): uygulamada bildirimleri açarsan cihazının Apple bildirim adresi, geri sayım (Canlı Etkinlik) anahtarları, uygulamanın ürettiği rastgele cihaz numarası ve bildirim tercihlerin saklanır. Amaç: yeni, iptal edilen, saati değişen ve yaklaşan randevuyu haber vermek, kilit ekranında kalan süreyi göstermek. Hukuki sebep: açık rızan (KVKK m.5/1). Bildirimler Apple'ın servisi (yurt dışı) üzerinden gider; Apple içeriği teknik olarak görebildiği için müşterinin adı ve telefonu hiç gönderilmez, yalnız saat, hizmet, kuaför adı ve randevunun sistem numarası gider. Rızanı uygulamada bildirimleri kapatarak geri alırsın; kayıt o an silinir. Hesabın kapanınca ya da son rızandan 12 ay sonra da silinir. Oturum anahtarın yalnız telefonunun anahtar zincirinde durur; Face ID kontrolünü iPhone yapar, yüz verisi uygulamaya gelmez.";
// Salon sahibinin uygulamadan açtığı hesap ve App Store üyeliği (migration 59)
const SAHIP_KAYIT_AYDINLATMA = [
  "Hesap açma (iPhone uygulaması): adın, e-posta adresin, salonunun adı, şehri ve telefonu alınır. Amaç: hesabını kurmak ve salonu yayına almadan önce seninle iletişime geçip doğrulamak. Hukuki sebep: sözleşmenin kurulması ve ifası (KVKK m.5/2-c). Salon telefonu, salon yayına alınınca salon sayfasında herkese görünür; bu yüzden işletme numaranı yaz.",
  "Sahte hesapları önleme: hesap açarken güvenlik doğrulamasını yapan Cloudflare Turnstile (ABD) IP adresini ve tarayıcı bilgini alır. Bizde IP adresinin yalnız gizli anahtarla üretilen geri çevrilemez özeti, yaklaşık 1 gün tutulur. Hukuki sebep: meşru menfaat (KVKK m.5/2-f).",
  "Aylık üyelik (App Store): ödemeyi Apple alır; kart ve fatura bilgilerin bize gelmez. Bize yalnız Apple'ın işlem numarası, ürün, tutar, bitiş ve varsa iade tarihi gelir. Satın alırken Apple'a (yurt dışı) salonunun sistem numarası iletilir. Hukuki sebep: sözleşmenin ifası ve hukuki yükümlülük (KVKK m.5/2-c ve m.5/2-ç). Ödeme kayıtları en çok 10 yıl tutulur, sonra silinir.",
  "Silme: salonunu uygulamadan ya da panelden silebilirsin; 7 gün içinde vazgeçebilirsin. Yayına alınması 90 gün istenmeyen salon hazırlığı, beklenmeden silinir. Silince adın, e-posta adresin, salonunun adı, telefonu ve adresi silinir ya da anonimleştirilir. Geriye salonun şehri, sayfa adresi (eski bağlantılar başka salona gitmesin diye) ve sistem numarasıyla ödeme kayıtları kalır.",
];
const IHLAL_BILDIRIMI = `İhlal bildirimi: uygunsuz bir içerik ya da kural ihlali gördüğünde ${ILETISIM_EPOSTA} adresine bildirebilirsin; hukuka aykırı içerik incelenip yayından kaldırılır.`;
const SALON_IHLAL_GIRIS =
  "Kural ihlali: aşağıdaki davranışlar platform kurallarının ihlalidir. Platform yöneticisi ihlalin ağırlığına göre uyarabilir, içeriği kaldırabilir, erişimi geçici olarak askıya alabilir ya da kalıcı olarak kapatabilir; suç oluşturan durumlar yetkili makamlara bildirilir:";

export const metin = {
  site: {
    ad: "Kuaför Randevun",
    aciklama: "Kuaförünü seç, boş saati gör, randevunu dakikalar içinde al.",
  },
  genel: {
    yukleniyor: "Yükleniyor…",
    tekrarDene: "Tekrar dene",
    geri: "Geri",
    devam: "Devam",
    anaSayfa: "Ana sayfa",
    aydinlatmaLink: "KVKK Aydınlatma Metni",
  },
  // Arama motoru başlık/açıklamaları (açıklama ≤ 160 karakter)
  seo: {
    anaBaslik: "Kuaför Randevun – Online kuaför randevusu al",
    anaAciklama:
      "Kuaförünü seç, boş saati gör, randevunu dakikalar içinde al. Üyelik yok, uygulama yok, kapora yok; ücret salonda ödenir.",
    salonBaslik: (ad: string, sehir: string) => `${ad} – ${sehir} kuaför randevusu`,
    salonAciklama: (ad: string, sehir: string, adres: string | null) =>
      `${ad}${adres ? `, ${adres}` : ""} (${sehir}). Hizmetler, fiyatlar, kuaförler ve boş saatler; online randevu al, ücreti salonda öde.`,
    randevuBaslik: (ad: string) => `Randevu al – ${ad}`,
    kapakAlt: (ad: string) => `${ad} salonundan bir kare`,
    hizmetKatalogu: "Hizmetler ve başlangıç fiyatları",
    ogAlt: "Kuaför Randevun: kuaförünü seç, saatini al",
    aydinlatmaAciklama:
      "Kuaför Randevun'da randevu alırken hangi kişisel verilerin işlendiği, ne kadar saklandığı ve KVKK kapsamındaki hakların.",
  },
  // /llms.txt (yapay zekâ asistanları için site özeti, Markdown)
  // Sık sorulan sorular (/sss): görünür metin + FAQPage yapısal verisi aynı kaynaktan.
  // Yanıtlar uygulamanın gerçek kurallarıyla aynı olmalı (hata metinleri, aydınlatma metni).
  sss: {
    baslik: "Sık sorulan sorular",
    aciklama: "Kuaför Randevun ile randevu alma, iptal, ücret ve kişisel veriler hakkında kısa yanıtlar.",
    link: "Sık sorulan sorular",
    sorular: [
      {
        s: "Randevu almak ücretli mi?",
        c: "Hayır. Randevu almak ücretsizdir; kapora ya da ön ödeme alınmaz. Hizmetin ücretini hizmetten sonra salonda ödersin.",
      },
      {
        s: "Üye olmam ya da uygulama indirmem gerekiyor mu?",
        c: "Hayır. Randevu için ad soyad ve telefon numaran yeter. E-posta istenmez, uygulama indirmen gerekmez.",
      },
      {
        s: "Nasıl randevu alırım?",
        c: "Salonun sayfasında \"Randevu al\" düğmesine bas. Hizmeti seç, kuaförü seç (ya da \"fark etmez\"), boş saatlerden birini seç. Ad soyad ve telefonunu yazıp aydınlatma metnini onaylayınca randevun kesinleşir.",
      },
      {
        s: "Belirli bir kuaförü seçmek zorunda mıyım?",
        c: "Hayır. \"Fark etmez\" seçersen o saatte boş olan kuaförlerden birine randevu alınır.",
      },
      {
        s: "Randevumu nasıl iptal eder ya da değiştiririm?",
        c: "Randevu, aldığın cihaza kaydedilir. Siteyi aynı telefondan açınca randevunu görür, iptal edebilir ya da saatini değiştirebilirsin. Başka bir cihazdan iptal için salonu ara.",
      },
      {
        s: "Aynı anda kaç randevu alabilirim?",
        c: "Aynı telefon numarasıyla bir salonda en fazla 3 yaklaşan randevu olabilir.",
      },
      {
        s: "Randevumu unutmamak için ne yapabilirim?",
        c: "Randevuyu aldıktan sonra takvimine ekleyebilirsin; telefonun randevudan 1 saat ve 15 dakika önce hatırlatır. Site SMS ya da e-posta göndermez.",
      },
      {
        s: "Fiyatları nereden görürüm?",
        c: "Her salonun sayfasında hizmetler ve fiyatlar yazar. Fiyat kuaföre göre değişebilir; seçtiğin kuaförün toplam fiyatı randevu adımlarında görünür.",
      },
      {
        s: "Kişisel verilerim ne kadar saklanır?",
        c: "Randevu bilgileri randevu tarihinden itibaren en çok 2 yıl saklanır, sonra adın ve telefonun silinerek anonimleştirilir. Sitede analitik ya da izleme çerezi yoktur; yalnız çerezsiz, kimliksiz ziyaret sayımı yapılır. Ayrıntılar KVKK aydınlatma metninde.",
      },
    ],
  },
  llms: {
    ozet: "Kuaför salonlarından çevrim içi randevu alma sitesi. Salonu ve kuaförü seç, boş saati gör, ad soyad ve telefonla randevunu al.",
    aciklama: [
      "Site yalnız Türkçedir. Müşteri üye olmaz, uygulama indirmez; ödeme ya da kapora alınmaz, ücret salonda hizmetten sonra ödenir.",
      "Her salonun kendi sayfası vardır: hizmetler ve fiyatlar, kuaförler, çalışma saatleri, adres, telefon ve fotoğraflar.",
    ],
    salonlarBaslik: "Salonlar",
    telefon: "Tel.",
    salonSayfasi: "Hizmet, fiyat, kuaför ve çalışma saatleri salon sayfasında; randevu da oradan alınır.",
    salonYok: "Şu an yayında salon yok.",
    nasilBaslik: "Randevu nasıl alınır",
    nasil: [
      "Salon sayfasında \"Randevu al\" düğmesine bas.",
      "Hizmeti seç, kuaförü seç (ya da \"fark etmez\"), boş saatlerden birini seç.",
      "Ad soyad ve telefon numaranı yaz, aydınlatma metnini onayla. E-posta istenmez.",
      "Randevu o cihaza kaydedilir: siteyi aynı telefondan açınca randevunu görebilir, iptal edebilir ya da saatini değiştirebilirsin. Başka cihazdan iptal için salonu ara.",
    ],
    digerBaslik: "Diğer",
    aydinlatma: "Kişisel verilerin nasıl işlendiği (KVKK).",
    cerez: "Sitenin tarayıcıda hangi kayıtları neden tuttuğu; reklam ve izleme çerezi yok.",
  },
  hataSayfasi: {
    baslik: "Bir sorun çıktı",
    aciklama:
      "Sayfa şu an yüklenemedi. İnternet bağlantını kontrol edip tekrar dene. Sorun sürerse randevu için salonu telefonla arayabilirsin.",
    tekrar: "Tekrar dene",
    anaSayfa: "Ana sayfaya dön",
    kod: "Hata kodu",
  },
  bulunamadi: {
    baslik: "Sayfa bulunamadı",
    aciklama: "Aradığın sayfa ya da salon yok. Adres yanlış yazılmış ya da salon artık listelenmiyor olabilir.",
    salonlara: "Salonlara dön",
  },
  tema: {
    system: "Tema: sistem",
    light: "Tema: açık",
    dark: "Tema: koyu",
  },
  liste: {
    baslik: "Kuaför salonları",
    bos: "Henüz bir salon eklenmedi. Biraz sonra tekrar bak.",
    randevuAl: "Randevu al",
    sehirFiltresi: "Şehre göre süz",
    tumSehirler: "Tüm şehirler",
  },
  salon: {
    hizmetler: "Hizmetler",
    berberler: "Kuaförler",
    dakika: (dk: number) => `${dk} dk`,
    sureNotu: "Her randevu 30 dakikadır. Fiyatlar kuaföre göre değişebilir.",
    randevuAl: "Randevu al",
    bulunamadi: "Salon bulunamadı.",
    salondanNot: "Salondan not",
    galeri: "Salondan",
    galeriSerif: "kareler",
    galeriFoto: (salon: string, sira: number) => `${salon} — fotoğraf ${sira}`,
    galeriBuyut: (sira: number) => `Fotoğraf ${sira}: büyüt`,
    galeriOnceki: "Önceki fotoğraf",
    galeriSonraki: "Sonraki fotoğraf",
    galeriKapat: "Kapat",
    hakkinda: "Hakkında",
    iletisim: "İletişim",
    iletisimAdres: "Adres",
    iletisimTelefon: "Telefon",
    iletisimAra: "Ara",
    calismaSaatleri: "Çalışma saatleri",
    acik: "Şu an açık",
    kapali: "Şu an kapalı",
    bugun: "Bugün",
    kapaliGun: "Kapalı",
    gunler: ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"],
    saatNotu: "Kuaförlerin izin günleri bu listede görünmez; boş saatler randevu adımında gösterilir.",
    yolTarifi: "Yol tarifi al",
    whatsapp: "WhatsApp’tan yaz",
    whatsappMesaji: "Merhaba, randevu hakkında bilgi almak istiyorum.",
    paylas: "Paylaş",
    kopyalandi: "Bağlantı kopyalandı",
    guven: ["Ücretsiz iptal", "Ödeme salonda, hizmetten sonra"],
    hizmetYok: "Salon henüz hizmet eklemedi.",
    berberYok: "Salon henüz kuaför eklemedi.",
    berberlerSerif: "kimle olsun?",
    // Berber kartında ilk boş saat (bugün + 2 gün içinde; yoksa satır boş kalır)
    ilkBos: (gun: string, saat: string) => `İlk boş: ${gun} ${saat}`,
    ilkBosBugun: "bugün",
    ilkBosYarin: "yarın",
    // Puan özeti (F7): yalnız en az 5 tekil puan varsa (salon_cards).
    puanSayisi: (n: number) => `${n} değerlendirme · son 12 ay`,
    puanEtiket: (ort: number, n: number) =>
      `5 üzerinden ${puanBicim(ort)} puan, son 12 ayda ${n} değerlendirme`,
    // Geçen ayın podyumundaysa: "Kasım 2026 · 1."
    podyumRozet: (ay: string, sira: number) => `${ayAdi(ay)} · ${sira}.`,
    podyumRozetEtiket: (ay: string, sira: number, il: string) =>
      `${ayIyelik(ay)} en beğenilen ${il} salonları arasında ${sira}.`,
  },
  akis: {
    baslik: "Randevu al",
    adimHizmet: "Hizmet seç",
    adimBerber: "Kuaför seç",
    farkEtmez: "Fark etmez",
    farkEtmezAciklama: "Uygun olan herhangi bir kuaför",
    hizmetSecIpucu: "Bir ya da birden çok hizmet seç.",
    toplam: "Toplam",
    birlikteOlmaz: (ad: string) => `${ad} ile birlikte seçilemez`,
    kaldir: (ad: string) => `${ad} seçimini kaldır`,
    sure: (dk: number) => `${dk} dk`,
    enCokHizmet: "En fazla 5 hizmet seçebilirsin.",
    uygunBerberYok: "Bu hizmetlerin hepsini tek kuaför yapmıyor. Birini çıkar ya da ayrı randevu al.",
    fiyat: "Fiyat",
    fiyatNotu: "Kesin fiyat, sana atanan kuaföre göre randevu sayfanda görünür.",
    adimSaat: "Gün ve saat seç",
    saatYok: "Bu gün için boş saat yok. Başka bir gün seç.",
    saatOnayBaslik: "Bu saat uygun mu?",
    onayliyorum: "Evet, bu saat",
    hayir: "Başka saat",
    adimBilgi: "Bilgilerin",
    ad: "Ad soyad",
    telefon: "Cep telefonu",
    telefonIpucu: "Örn. 0532 123 45 67",
    kisaAydinlatma:
      "Ad soyad ve telefon bilgin yalnız randevun için kullanılır ve bu salonla paylaşılır. Barındırma ve güvenlik doğrulaması için hizmet sağlayıcılar kullanılır.",
    rizaOnay: "Kişisel verilerimin işlenmesine ilişkin aydınlatma metnini okudum.",
    aydinlatmaOkudum: "Aydınlatma metnini oku",
    gonder: "Randevuyu onayla",
    gonderiliyor: "Onaylanıyor…",
    // Taslak bilet gördükten sonra saat dolarsa: müşteri randevusu oluştu sanmasın.
    saatDoldu: "Randevun oluşmadı: bu saati sen onaylamadan hemen önce başkası aldı. Başka bir saat seç.",
    ozet: "Özet",
    berber: "Kuaför",
    hizmet: "Hizmet",
    zaman: "Zaman",
    dogrulamaBekleniyor: "Güvenlik doğrulaması yapılıyor…",
    dogrulamaGerekli: "Güvenlik doğrulaması bitmeden randevu gönderilemez. Birkaç saniye bekle.",
    adimlar: "Randevu adımları",
    adimSayac: (i: number, n: number) => `Adım ${i}/${n}`,
    sureEtiketi: "Süre",
    sonrakiGun: "Sonraki güne bak",
    gunDolu: "Bu günün bütün saatleri dolu. Başka bir gün seç.",
    saatDolu: (saat: string) => `${saat}, dolu`,
    secimSifirlandi: "Kuaför değişti, hizmet seçimin sıfırlandı.",
    adHata: "Adını ve soyadını yaz (en az 2 harf).",
    telefonHata: "Telefon numarasını 0532 123 45 67 biçiminde yaz.",
    adimSerif: ["kimle?", "ne yapılsın?", "ne zaman?", "son bir adım."],
    jsGerekli: "Randevu almak için tarayıcında JavaScript açık olmalı. Salonu arayarak da randevu alabilirsin:",
  },
  yonet: {
    basarili: "Randevun alındı!",
    cihazaKaydedildi:
      "Randevun bu cihaza kaydedildi. Siteyi bu telefondan açınca randevunu görebilir, iptal edebilir ya da saatini değiştirebilirsin. Başka bir cihazdan iptal için salonu ara.",
    baslik: "Randevun",
    durum: {
      confirmed: "Onaylandı",
      cancelled: "İptal edildi",
      completed: "Tamamlandı",
      no_show: "Gelinmedi",
    },
    iptalEt: "Randevuyu iptal et",
    iptalOnay: "Randevuyu iptal etmek istiyor musun?",
    evetIptal: "Evet, iptal et",
    vazgec: "Vazgeç",
    iptalEdildi: "Randevun iptal edildi.",
    degistir: "Saati değiştir",
    degisti: "Randevun güncellendi; bu cihazdaki kayıt da güncellendi.",
    degistirilemez: "Bu randevu artık değiştirilemez.",
    kesimGecti: "Randevuna az kaldığı için internetten iptal edilemez ve saati değiştirilemez. Değişiklik için salonu ara.",
    yeniRandevu: "Yeni randevu al",
    bulunamadi: "Randevu bulunamadı. Bağlantı eskimiş ya da randevu salon tarafından değiştirilmiş olabilir. Bilgi için salonu ara.",
    adres: "Adres",
    salon: "Salon",
    durumEtiket: "Durum",
    telefon: "Telefon",
    takvimeEkle: "Takvime ekle",
    googleTakvim: "Google Takvim",
    takvimIpucu: "Takvimine ekle; telefonun randevudan 1 saat ve 15 dakika önce hatırlatsın.",
    takvimBaslik: (salon: string) => `Kuaför randevusu – ${salon}`,
    takvimAciklama: (hizmet: string, berber: string) => `${hizmet}
Kuaför: ${berber}`,
    whatsappBaslik: "WhatsApp",
    salonaYaz: "Salona yaz",
    gecikiyorum: "Gecikiyorum",
    paylas: "Paylaş",
    yazMesaji: (tarih: string) => `Merhaba, ${tarih} randevum hakkında yazıyorum.`,
    gecikmeMesaji: (tarih: string, ad: string | null) =>
      `Merhaba, ${tarih} randevum var${ad ? ` (${ad})` : ""}. Yaklaşık 10 dakika gecikeceğim.`,
    paylasMesaji: (salon: string, tarih: string, berber: string, hizmet: string) =>
      `${salon}: ${tarih} randevum var. Kuaför: ${berber}, ${hizmet}.`,
    biletSerif: "görüşmek üzere.",
  },
  panel: {
    baslik: "Salon paneli",
    giris: {
      baslik: "Salon paneli girişi",
      aciklama:
        "Salon sahiplerinin hesabını yönetici, kuaförlerin hesabını salon sahibi açar. Şifreni unuttuysan hesabını açan kişiye yaz.",
      eposta: "E-posta ya da kullanıcı adı",
      sifre: "Şifre",
      hatirla: "Oturumu açık tut",
      hatirlaNot: "Bu cihazda 7 gün açık kalır, her girişinde süre yenilenir. Ortak cihazdaysan işareti kaldır.",
      gonder: "Giriş yap",
      hatali: "Giriş bilgileri ya da şifre hatalı.",
      kilitli: (dk: number) => `Çok fazla hatalı deneme. ${dk} dakika sonra tekrar dene.`,
      dogrulama: "Güvenlik doğrulaması başarısız. Sayfayı yenileyip tekrar dene.",
    },
    cikis: "Çıkış yap",
    salonYok: "Hesabına bağlı bir salon yok. Yöneticiyle iletişime geç.",
    // Pasif salonun sahibi / pasif salonun ya da pasif kaydın berberi (migration 26)
    salonPasif: "Salonun şu an pasif. Bilgi için yöneticiye yaz.",
    berberPasif: "Panel hesabın şu an kapalı: salon ya da kuaför kaydın pasif. Bilgi için salon sahibine yaz.",
    // Hazırlık modu (migration 29): salon henüz yayında değil, sahip bilgileri girer.
    hazirlik:
      "Salonun henüz yayında değil. Kuaförlerini, hizmet ve fiyatlarını, çalışma saatlerini gir; hazır olunca yöneticiye haber ver, salonunu yayına alsın. Bu sürede müşteriler salonunu göremez, randevu alınamaz.",
    onizleme: {
      baslik: "Salon sayfası önizlemesi",
      baglanti: "Salon sayfasını önizle",
      serit: "Önizleme: müşterilerin göreceği sayfa. Burada randevu alınamaz.",
      geri: "Panele dön",
    },
    // Aylık üyelik (migration 27). Fiyat panelde gösterilmez (Berke).
    uyelik: {
      bitiyor: (tarih: string, gun: number) =>
        gun === 0 ? `Üyeliğin bugün (${tarih}) bitiyor. Yenilemek için yöneticiye yaz.`
        : `Üyeliğin ${tarih} tarihinde bitiyor (${gun} gün kaldı). Yenilemek için yöneticiye yaz.`,
      ekSure: (tarih: string, gun: number) =>
        `Üyeliğin ${tarih} tarihinde bitti. ${gun} gün içinde yenilenmezse salonun kapanır: listede görünmez, yeni randevu alınamaz. Ek süre günleri yeni dönemden düşülür.`,
      kapaliBaslik: "Üyeliğin sona erdi",
      kapaliAciklama:
        "Salonun listede görünmüyor ve yeni randevu alınamıyor. Üyelik yenilenince panel ve salon sayfan aynen geri gelir. Yenilemek için yöneticiye yaz.",
      yaklasanBaslik: "Yaklaşan randevular",
      yaklasanAciklama: "Daha önce alınmış randevular geçerli. Müşterilerini karşılayabilmen için burada listelenir; bu bilgiler yalnız bu randevular için kullanılabilir.",
      yaklasanYok: "Yaklaşan randevu yok.",
    },
    // Salonu sil (migration 38): 7 gün bekler, sonra gece işi kalıcı siler.
    salonSil: {
      baslik: "Salonu sil",
      aciklama: "Salonunu kapatmak istersen buradan silebilirsin. Silme isteğinden sonra 7 gün içinde geri alabilirsin.",
      dugme: "Salonu sil",
      pencereBaslik: "Salonunu silmek üzeresin",
      uyarilar: [
        "Salonun hemen yayından kalkar: listede görünmez, yeni randevu alınamaz.",
        "Gelecekteki bütün randevular iptal edilir. Müşterinin randevu sayfasında \"iptal edildi\" yazar.",
        "7 gün sonra bütün veriler kalıcı olarak silinir: fotoğraflar, logo, kapak, kuaför hesapları ve senin giriş hesabın. Geçmiş randevulardaki müşteri bilgileri anonimleştirilir. Bu geri alınamaz.",
        "7 gün içinde panele girip silmeyi iptal edebilirsin. İptal edilen randevular geri gelmez.",
      ],
      randevuBaslik: (n: number) => `İptal edilecek randevular (${n})`,
      randevuAciklama: "Bu müşterileri arayıp randevularının iptal olduğunu haber ver. Listeyi şimdi not al: silmeden sonra panelde görünmez.",
      randevuYok: "Gelecekte randevu yok.",
      anladim: "Okudum, anladım. Salonumu silmek istiyorum.",
      onay: "Salonu sil",
      hata: "Salon silinemedi. Sayfayı yenileyip tekrar dene.",
      bekliyorBaslik: "Salonun silinecek",
      bekliyorAciklama: (tarih: string) =>
        `Salonun ${tarih} tarihinde kalıcı olarak silinecek. O zamana kadar yayında değil ve yeni randevu alınamıyor.`,
      geriAlAciklama: "Vazgeçtiysen silmeyi iptal et: salonun eski haline döner. İptal edilen randevular geri gelmez.",
      geriAl: "Silmeyi iptal et",
      geriAlHata: "Silme iptal edilemedi. Süre dolmuş olabilir.",
    },
    menu: { takvim: "Takvim", berberler: "Kuaförler", hizmetler: "Hizmetler", saatler: "Saatler", salon: "Salon" },
    // Sayfa başlıkları (menüde kısa ad görünür)
    sayfa: { saatler: "Çalışma saatleri", salon: "Salon bilgileri" },
    bildirim: {
      baslik: "Randevu bildirimleri",
      aciklama:
        "Bu cihazda yeni, iptal edilen ve saati değişen randevular için anlık bildirim al. Tarayıcı kapalıyken de gelir.",
      ac: "Bildirimleri aç",
      kapat: "Bu cihazda kapat",
      // Önceki rıza metnine onaylı cihaz (m55). Yeniden onaya kadar adsız bildirim gelmeye devam eder.
      eskiRiza:
        "Bildirim metni değişti: bildirimlerde artık müşterinin adı soyadı da görünecek. Yeniden onay verene kadar bildirimler adsız gelir; istemiyorsan bu cihazda kapatabilirsin.",
      yenidenOnayla: "Onayla",
      acik: "Bu cihazda bildirimler açık.",
      dene: "Deneme bildirimi gönder",
      denendi: "Deneme bildirimi gönderildi.",
      engelli:
        "Bildirimlere izin verilmemiş. Tarayıcı ayarlarından bu site için bildirim iznini aç, sonra yeniden dene.",
      desteklenmiyor: "Bu tarayıcı anlık bildirimi desteklemiyor.",
      hata: "Bildirim açılamadı. Biraz sonra yeniden dene.",
      iosEski: "Bu iPhone'da anlık bildirim için iOS 16.4 ya da sonrası gerekir. Ayarlar > Genel > Yazılım Güncelleme'den güncelleyebilirsin.",
      // iPhone'da ana ekrana ekleme: kaydırmalı adımlar (ana-ekran.tsx). Site bunu kendisi yapamaz (Apple kuralı).
      anaEkran: {
        giris: "iPhone'da bildirim için paneli ana ekrana eklemen gerekiyor. Kaydırarak adımları izle:",
        bolge: "Ana ekrana ekleme adımları",
        adim: (n: number, toplam: number) => `Adım ${n} / ${toplam}`,
        git: (n: number) => `${n}. adıma git`,
        onceki: "Önceki adım",
        sonraki: "Sonraki adım",
        // Çizimlerin içindeki küçük yazılar (iOS'un kendi düğme adları)
        cizim: { anaEkranaEkle: "Ana Ekrana Ekle", ekle: "Ekle", safaridaAc: "Safari'de aç" },
        uygulamaIci: {
          baslik: "Sayfayı Safari'de aç",
          metin: "Instagram, WhatsApp gibi uygulamaların içinden ana ekrana eklenemez. Sağ üstteki ••• menüsünden \"Tarayıcıda aç\" ya da \"Safari'de aç\"ı seç.",
        },
        paylasSafari: {
          baslik: "Paylaş'a dokun",
          metin: "Alttaki çubukta, kareden yukarı ok çıkan simge. Göremiyorsan önce ••• düğmesine dokun.",
        },
        paylasChrome: {
          baslik: "Paylaş'a dokun",
          metin: "Adres çubuğunun sağındaki, kareden yukarı ok çıkan simge.",
        },
        paylasDiger: {
          baslik: "Paylaş'a dokun",
          metin: "Tarayıcının menüsünden Paylaş'ı aç (kareden yukarı ok çıkan simge).",
        },
        ekleSec: {
          baslik: "\"Ana Ekrana Ekle\"yi seç",
          metin: "Açılan listede bulamazsan biraz aşağı kaydır.",
        },
        ekleOnay: {
          baslik: "\"Ekle\"ye dokun",
          metin: "Sağ üstteki Ekle'ye dokun. \"Web uygulaması olarak aç\" seçeneği çıkarsa açık kalsın.",
        },
        simgedenAc: {
          baslik: "Simgeden aç",
          metin: "Ana ekrandaki Kuaför Randevun simgesiyle aç ve panele gir. Bildirim sorusu orada çıkar.",
        },
      },
      // Android/masaüstü Chrome: tarayıcının kendi yükleme penceresi (beforeinstallprompt).
      yukle: {
        baslik: "Paneli uygulama olarak yükle",
        aciklama: "Ana ekranına simge eklenir; panel tarayıcı çubuğu olmadan, uygulama gibi açılır.",
        dugme: "Uygulamayı yükle",
      },
      riza:
        "Bu cihazın bildirim adresinin ve şifreleme anahtarlarının randevu bildirimi için saklanmasına açık rıza veriyorum. Bildirim, tarayıcının bildirim servisi (Google, Apple ya da Mozilla; yurt dışı) üzerinden şifreli gider; kilit ekranında müşterinin adı soyadı, tarih, hizmet ve kuaför adı görünür; müşteri telefonu görünmez. Telefonun kilit ekranını başkalarının görebileceğini unutma. İstediğin an Hesabım > \"Bu cihazda kapat\" ile geri alabilirsin; ayrıntı Hesabım sayfasındaki aydınlatma metninde.",
      // Panele girince bir kez sorulan pencere (bildirim-sorusu.tsx). İzin penceresi tarayıcı
      // kuralı gereği ancak düğmeye dokununca açılır.
      soru: {
        baslik: "Yeni randevuda telefonun haber versin mi?",
        aciklama:
          "Bildirimleri açarsan yeni, iptal edilen ve saati değişen randevular bu cihaza anında düşer; site kapalıyken de.",
        aydinlatma: "Aydınlatma metni (Hesabım)",
        sonra: "Şimdi değil",
        tamam: "Tamam",
        acildi: "Bildirimler açıldı. Yeni randevu gelince bu cihaz haber verecek.",
      },
      // Bildirimin kendisi (müşteri adı soyadı var, telefonu YOK)
      yeni: "Yeni randevu",
      iptal: "Randevu iptal edildi",
      degisti: "Randevu saati değişti",
      denemeBaslik: "Bildirimler çalışıyor",
      denemeGovde: "Yeni randevular bu cihaza böyle gelecek.",
      govde: (musteri: string | null, tarih: string, hizmet: string | null, berber: string) =>
        [musteri, tarih, hizmet, berber].filter(Boolean).join(" · "),
    },
    hesap: {
      menu: "Hesabım",
      baslik: "Hesabım",
      sifreBaslik: "Şifre değiştir",
      mevcutSifre: "Mevcut şifre",
      yeniSifre: "Yeni şifre",
      tekrar: "Yeni şifre (tekrar)",
      sifreIpucu: "En az 8 karakter.",
      degistir: "Şifreyi değiştir",
      sifreDegisti: "Şifren değişti.",
      geciciUyari: "Geçici şifreyle girdin. Şifreni şimdi değiştir.",
      geciciBaglanti: "Şifreyi değiştir",
      // Sahip, Berberler > Düzenle içinde
      bolum: "Panel hesabı",
      aciklama:
        "Kuaför bu hesapla panele girer ve yalnız kendi randevularını, çalışma saatlerini ve izinlerini görür. Diğer kuaförleri, hizmetleri ve salon ayarlarını göremez.",
      eposta: "Kuaförün e-postası",
      geciciSifre: "Geçici şifre",
      geciciIpucu: "En az 8 karakter. Kuaföre kendin ilet; ilk girişte değiştirmesi istenir.",
      ac: "Hesap aç",
      acildi: "Hesap açıldı. E-posta ve geçici şifreyi kuaföre ilet.",
      var: (eposta: string) => `Giriş e-postası: ${eposta}`,
      kapat: "Hesabı kapat",
      kapatOnay: "Kuaförün panel hesabı kapatılsın mı? Panele bir daha giremez; randevuları silinmez.",
      kapatildi: "Hesap kapatıldı.",
      pasifNot: "Kuaför pasife alınırsa panel hesabı da kapatılır.",
      berbereGoster: "Kuaför ilk girişte kendisi için hazırlanan aydınlatma metnini Hesabım sayfasında görür.",
      aydinlatma:
        "Kuaförün e-posta adresi yalnız panele giriş için Supabase (Frankfurt/AB) üzerinde saklanır; hesap kapatılınca ya da kuaför pasife alınınca silinir. Hesabı açmadan önce kuaförü bu konuda bilgilendir.",
      // Berberin kendi Hesabım sayfasında görünür (kendi verisi için aydınlatma).
      berberAydinlatmaBaslik: "Kuaför hesabı aydınlatma metni",
      berberAydinlatma: [
        `Veri sorumlusu: Kuaför Randevun platformu. İletişim: ${ILETISIM_EPOSTA}`,
        "İşlenen veri: adın, e-posta adresin ve giriş kayıtların. Amaç: panele güvenli giriş ve kendi randevularını yönetmen. Hukuki sebep: hizmetin ifası ve meşru menfaat (KVKK m.5/2-c ve m.5/2-f). Giriş denemeleri, kaba kuvvet saldırılarını durdurmak için e-posta adresinin ve IP adresinin gizli anahtarla üretilen geri çevrilemez özetiyle en çok 1 gün tutulur; başarılı girişte silinir.",
        "Toplama yöntemi: adını ve e-posta adresini salon sahibi panelden girer. Giriş kayıtların sen giriş yaparken elektronik ortamda kendiliğinden oluşur.",
        "Veritabanı Supabase (Frankfurt/AB) üzerindedir. Site Cloudflare (ABD) ağında yayınlanır; panelde yazdıkların ve IP adresin bu ağdan geçer. Girişte otomatik saldırıları ayırt etmek için Cloudflare Turnstile IP adresini ve tarayıcı bilgini alır. Şifreli haftalık yedekler GitHub'da (ABD) durur ve 90 gün sonra silinir. Bu sağlayıcılara aktarım yurt dışına aktarımdır ve KVKK m.9'a tabidir. Saklama: salon sahibi hesabını kapatınca ya da seni pasife alınca e-posta adresin silinir. Salon platformdan silinirse giriş hesabın ve fotoğrafın 7 gün sonra kalıcı olarak silinir.",
        YONETICI_AYDINLATMA,
        "Gelme işareti: bir randevuyu “geldi” ya da “gelmedi” olarak işaretlediğinde, işareti senin hesabının koyduğu denetim izi olarak kaydedilir. Amaç: müşterinin puan verebilmesi, salonların aylık sıralamasında işaretleme oranının ölçülmesi ve kötüye kullanımın önlenmesi. Hukuki sebep: meşru menfaat (KVKK m.5/2-f). Bu kayıt müşteriye ya da herkese açık sayfalara gösterilmez; randevu 2 yıl sonra anonimleştirilince silinir. Puanlar salon düzeyinde tutulur; kuaför bazında puan yoktur.",
        "Fotoğrafının ana sayfadaki salon kartında görünmesi için hem salon sahibinin seni seçmesi hem de bu sayfadan senin ayrıca onay vermen gerekir. Ayrıntılar aşağıdaki kart fotoğrafı aydınlatma metnindedir.",
        "Anlık bildirim (isteğe bağlı): bildirimleri açtığın cihazın tarayıcısının verdiği bildirim adresi ve şifreleme anahtarları saklanır. Amaç: yeni, iptal edilen ya da saati değişen randevuyu sana haber vermek. Hukuki sebep: açık rızan (KVKK m.5/1). Rızanı panelde “Bu cihazda kapat” ile istediğin an geri alabilirsin; kayıt o an silinir. Hesabın kapanınca ya da son rızandan 12 ay sonra da silinir. Bildirim tarayıcının bildirim servisi (Google, Apple ya da Mozilla; yurt dışı) üzerinden uçtan uca şifreli gider (servis içeriği okuyamaz; yalnız cihaz adresini, gönderim zamanını ve boyutunu görür); müşterinin adı soyadını içerir ve kilit ekranında görünür, telefonunu içermez. Panel bildirim sorusunu ertelersen bu cihazda yalnız ertelediğin an tutulur (kişisel veri değil, 7 gün sonra soru yeniden çıkar).",
        MOBIL_AYDINLATMA,
        SALON_IHLAL_GIRIS,
        SALON_IHLALLERI,
        "Kalıcı kapatmada kuaförün panel hesabı kapatılır; giriş e-posta adresin yukarıdaki gibi silinir, işlediğin randevular salon kaydı olarak kalır. Karara itiraz için yukarıdaki adrese yazabilirsin.",
        IHLAL_BILDIRIMI,
        "Çerezler: panelde yalnız giriş için zorunlu çerezler kullanılır. Ayrıntısı Çerez Politikası sayfasındadır (kuaforrandevun.com/aydinlatma/cerezler).",
        "KVKK m.11 kapsamındaki hakların için yukarıdaki adrese yazabilirsin (en geç 30 gün içinde yanıtlanır).",
      ],
      // Salon sahibinin kendi Hesabım sayfasında görünür (kendi verisi için aydınlatma).
      sahipAydinlatmaBaslik: "Salon sahibi hesabı aydınlatma metni",
      sahipAydinlatma: [
        `Veri sorumlusu: Kuaför Randevun platformu. İletişim: ${ILETISIM_EPOSTA}`,
        "İşlenen veri: adın, e-posta adresin, şifren (yalnız geri çevrilemez özeti), giriş kayıtların, salonunun adı, şehri ve telefonu, üyelik ve ödeme kayıtların. Amaç: panele güvenli giriş ve salonunu yönetmen. Hukuki sebep: hizmetin ifası ve meşru menfaat (KVKK m.5/2-c ve m.5/2-f). Giriş denemeleri, kaba kuvvet saldırılarını durdurmak için e-posta adresinin ve IP adresinin gizli anahtarla üretilen geri çevrilemez özetiyle en çok 1 gün tutulur; başarılı girişte silinir.",
        "Toplama yöntemi: bilgilerini hesap açarken ve paneli kullanırken elektronik ortamda senden alırız. Hesabını platform yöneticisi açtıysa senin ona verdiğin bilgiler girilir. Giriş kayıtların kendiliğinden oluşur.",
        "Veritabanı Supabase (Frankfurt/AB) üzerindedir. Site Cloudflare (ABD) ağında yayınlanır; panelde yazdıkların ve IP adresin bu ağdan geçer. Girişte otomatik saldırıları ayırt etmek için Cloudflare Turnstile IP adresini ve tarayıcı bilgini alır. Şifreli haftalık yedekler GitHub'da (ABD) durur ve 90 gün sonra silinir. Bu sağlayıcılara aktarım yurt dışına aktarımdır ve KVKK m.9'a tabidir. Saklama: panel hesabın kapatılınca e-posta adresin silinir.",
        YONETICI_AYDINLATMA,
        "Gelme işareti: bir randevuyu “geldi” ya da “gelmedi” olarak işaretlediğinde, işareti senin hesabının koyduğu denetim izi olarak kaydedilir. Amaç: müşterinin puan verebilmesi, salonların aylık sıralamasında işaretleme oranının ölçülmesi ve kötüye kullanımın önlenmesi. Hukuki sebep: meşru menfaat (KVKK m.5/2-f). Bu kayıt müşteriye ya da herkese açık sayfalara gösterilmez; randevu 2 yıl sonra anonimleştirilince silinir.",
        "Kart fotoğrafı seçimi: ana sayfa kartı için kuaför seçtiğinde ya da seçimi kaldırdığında, işlemi senin hesabının yaptığı (an ve metin sürümüyle) denetim izi olarak kaydedilir. Bu kayıtlar yalnız gerektiği kadar saklanır: geri alınan ya da yenisiyle değişen kayıtlar 6 ay sonra silinir; hiçbir kayıt 2 yıldan uzun tutulmaz.",
        "Anlık bildirim (isteğe bağlı): bildirimleri açtığın cihazın tarayıcısının verdiği bildirim adresi ve şifreleme anahtarları saklanır. Amaç: yeni, iptal edilen ya da saati değişen randevuyu sana haber vermek. Hukuki sebep: açık rızan (KVKK m.5/1). Rızanı panelde “Bu cihazda kapat” ile istediğin an geri alabilirsin; kayıt o an silinir. Hesabın kapanınca ya da son rızandan 12 ay sonra da silinir. Bildirim tarayıcının bildirim servisi (Google, Apple ya da Mozilla; yurt dışı) üzerinden uçtan uca şifreli gider (servis içeriği okuyamaz; yalnız cihaz adresini, gönderim zamanını ve boyutunu görür); müşterinin adı soyadını içerir ve kilit ekranında görünür, telefonunu içermez. Panel bildirim sorusunu ertelersen bu cihazda yalnız ertelediğin an tutulur (kişisel veri değil, 7 gün sonra soru yeniden çıkar).",
        MOBIL_AYDINLATMA,
        ...SAHIP_KAYIT_AYDINLATMA,
        SALON_IHLAL_GIRIS,
        SALON_IHLALLERI,
        "Kalıcı kapatmada salonun ve sahibinin erişimi kapatılır; üyelik, ödenmiş ücret iade edilmeden sona erdirilir ve platformla ilişki kesilir. Karara itiraz için yukarıdaki adrese yazabilirsin.",
        IHLAL_BILDIRIMI,
        "Çerezler: panelde yalnız giriş için zorunlu çerezler kullanılır. Ayrıntısı Çerez Politikası sayfasındadır (kuaforrandevun.com/aydinlatma/cerezler).",
        "KVKK m.11 kapsamındaki hakların için yukarıdaki adrese yazabilirsin (en geç 30 gün içinde yanıtlanır).",
      ],
    },
    salonBilgi: {
      aciklama: "Bu bilgiler salon sayfanda herkese görünür. Boş bırakılan alan gösterilmez.",
      not: "Salondan not",
      notIpucu: "Örn. Randevundan 10 dakika önce gel.",
      hakkinda: "Hakkında",
      hakkindaIpucu: "Salonunu birkaç cümleyle anlat.",
      kisisel: "Müşterilerin ya da çalışanların kişisel bilgilerini buraya yazma.",
      ad: "Salon adı",
      telefon: "Salon telefonu",
      telefonIpucu: "Örn. 0532 123 45 67",
      telefonAciklama: "Salon sayfasında “Ara” düğmesinde görünür. Cep numarasıysa “WhatsApp” düğmesi de bu numarayı kullanır.",
      ufuk: "Kaç gün ileriye randevu alınabilir",
      ufukGun: (g: number) => `${g} gün`,
      ufukAciklama: "Müşteriler bugünden en çok bu kadar gün sonrası için randevu alabilir.",
      // Migration 44: salon başına randevu kuralları. 0 = kural yok.
      sure: (dk: number) =>
        dk === 0 ? "Kural yok" : dk < 60 ? `${dk} dakika` : dk % 1440 === 0 ? `${dk / 1440} gün` : `${dk / 60} saat`,
      onSure: "En az ne kadar önceden randevu alınabilir",
      onSureAciklama: "Müşteriler internetten bundan daha yakın bir saati seçemez. Panelden eklediğin randevular bu kurala bağlı değil.",
      iptalKesim: "İptal ve saat değişikliği en geç ne zamana kadar",
      iptalKesimAciklama: "Randevuya bundan az kaldığında müşteri internetten iptal edemez ve saat değiştiremez; salonu arar.",
      hata: {
        ad: "Salon adı 2 ile 100 karakter arasında olmalı.",
        telefon: "Telefon numarasını 0532 123 45 67 ya da 0216 123 45 67 biçiminde yaz.",
      },
    },
    salonKonum: {
      baslik: "Konum",
      aciklama: "Salon sayfandaki adres ve “Yol tarifi” bağlantısı buradan gelir. Salonun işletme adresini yaz.",
      adres: "Adres",
      adresIpucu: "Örn. Moda Cad. No: 12, Kadıköy",
      il: "İl",
      ilIpucu: "Örn. İstanbul",
      harita: "Google Haritalar bağlantısı (isteğe bağlı)",
      haritaIpucu: "https://maps.app.goo.gl/...",
      haritaYardim:
        "Google Haritalar'da salonunu aç → Paylaş → Bağlantıyı kopyala, buraya yapıştır. Boş bırakırsan yol tarifi adres ve ile göre aranır.",
      hata: {
        NOT_OWNER: "Bu işlemi yapma yetkin yok.",
        INVALID_CITY: "İl 2 ile 60 karakter arasında olmalı.",
        INVALID_ADDRESS: "Adres en çok 300 karakter olabilir.",
        INVALID_MAPS_URL: "Bu bir Google Haritalar bağlantısı değil. Haritalar'da Paylaş → Bağlantıyı kopyala ile aldığın bağlantıyı yapıştır.",
      },
    },
    kaydet: "Kaydet",
    ekle: "Ekle",
    sil: "Sil",
    onayBaslik: "Emin misin?",
    vazgec: "Vazgeç",
    kaydedildi: "Kaydedildi.",
    aktif: "Aktif",
    pasif: "Pasif",
    pasifeAl: "Pasife al",
    aktifEt: "Aktif et",
    hepsi: "Tüm kuaförler",
    takvim: {
      ara: "Müşteri ara",
      araIpucu: "Ad ya da telefonun son 4 hanesi",
      araDugme: "Ara",
      araKisa: "En az 2 harf ya da 3 rakam yaz.",
      araYok: "Bu aramayla yaklaşan randevu bulunamadı.",
      araSonuc: (n: number) => (n >= 20 ? "İlk 20 yaklaşan randevu" : `${n} yaklaşan randevu`),
      araTemizle: "Aramayı kapat",
      gun: "Gün",
      hafta: "Hafta",
      bugun: "Bugün",
      onceki: "Önceki gün",
      sonraki: "Sonraki gün",
      oncekiHafta: "Önceki hafta",
      sonrakiHafta: "Sonraki hafta",
      tarihSec: "Tarih seç",
      gunSeridi: "Haftanın günleri",
      berberSec: "Kuaför",
      bos: "Bu gün için randevu yok.",
      randevular: "Randevular",
      renkBos: "Boş",
      renkDolu: "Dolu",
      bosHucre: "Boş",
      doluHucre: "Dolu",
      izgaraIpucu: "Boş saate dokun, randevu ekle.",
      calisanYok: "Bu gün çalışan kuaför yok; izin ya da kapalı gün olabilir.",
      kesimBaslik: "Kesim sayısı",
      kesimAciklama: "Yalnız \"geldi\" işaretli randevular sayılır.",
      kesimHafta: "Bu hafta",
      kesimAy: "Bu ay",
      kesimGecenHafta: (n: number) => `geçen hafta ${n}`,
      kesimGecenAy: (n: number) => `geçen ay ${n}`,
      haftaBerberSec: "Haftanın saat tablosunu görmek için bir kuaför seç.",
      iptalEt: "İptal et",
      iptalOnay: "Randevu iptal edilsin mi? Müşteriye otomatik bildirim gitmez; gerekirse telefonla haber ver.",
      degistir: "Saati değiştir",
      kaynakTelefon: "Telefon",
      kaynakOnline: "Online",
      kaynakKapidan: "Kapıdan",
      kapidanAd: "Kapıdan gelen",
      // Dolu saate dokununca açılan pencere (randevu-balonu.tsx)
      pencereTelefon: "Telefon",
      pencereHizmet: "Hizmet ve kuaför",
      kartaGit: "Karta git",
      kapat: "Kapat",
      kapidanBaslik: "Kapıdan gelen müşteriyi kaydet",
      kapidanAciklama:
        "Randevusuz gelen müşteri seçtiğin saatten (seçmezsen şimdiden) başlayarak \"geldi\" olarak yazılır ve kesim sayacına girer. Ad ve telefon alınmaz. Gelmeyen bir müşterinin yerine geldiyse önce o randevuyu \"Gelmedi\" işaretle.",
      kapidanSaat: "Geldiği saat (boş bırakırsan şimdi)",
      kapidanDugme: "Kapıdan geldi",
      kapidanEklendi: "Kapıdan gelen müşteri kaydedildi.",
      yeniBaslik: "Telefonla gelen randevuyu ekle",
      hizmetIpucu: "En fazla 5 hizmet. Kuaförün fiyat girmediği hizmet seçilemez.",
      tarih: "Tarih",
      saat: "Saat",
      // Sahip bu metni telefonda müşteriye okur; metin değişirse SOZLU_ONAY_SURUMU artırılır.
      sozluMetinBaslik: "Müşteriye okuyacağın kısa bilgilendirme:",
      sozluMetin:
        "Randevun için adın ve verirsen telefon numaran Kuaför Randevun platformuna kaydedilir; salonumuz ve randevunu alacak kuaför bunları randevu panelinde görür. Veri Supabase (AB) üzerinde saklanır ve randevudan 2 yıl sonra anonimleştirilir. Ayrıntılar ve haklarına ilişkin başvuru yolu sitemizdeki aydınlatma metnindedir.",
      sozluOnay: "Yukarıdaki bilgilendirmeyi müşteriye okudum.",
      eklendi: "Randevu eklendi.",
      iptalEdildi: "Randevu iptal edildi.",
      degisti: "Randevu güncellendi.",
      geldi: "Geldi",
      gelmedi: "Gelmedi",
      geldiDuzelt: "Geldi olarak düzelt",
      gelmediDuzelt: "Gelmedi olarak düzelt",
      isaretlendiGeldi: "Geldi olarak işaretlendi.",
      isaretlendiGelmedi: "Gelmedi olarak işaretlendi.",
      isaretsizBaslik: (n: number) => `${n} geçmiş randevu işaretlenmemiş`,
      isaretsizMetin:
        "Müşteri geldi mi, gelmedi mi? Randevudan sonra 7 gün içinde işaretleyebilirsin. Geçen ay randevularının yarısından fazlasını işaretlemeyen salonlar ana sayfadaki podyuma giremez.",
      isaretsizGit: "İşaretlemeye git",
    },
    berber: {
      ad: "Kuaför adı",
      unvan: "Unvan (isteğe bağlı)",
      unvanIpucu: "Örn. Usta, Kalfa, Çırak",
      yeni: "Yeni kuaför",
      kendiniEkleBaslik: "Salonda sen de tıraş yapıyor musun?",
      kendiniEkleAciklama: "Kendini kuaför olarak ekle; müşteriler seni de seçebilsin. Fotoğraf, unvan ve fiyatları sonra eklersin.",
      kendiniEkle: (ad: string) => `${ad} olarak ekle`,
      duzenle: "Düzenle",
      kapat: "Kapat",
      fiyatlar: "Hizmetler ve fiyatlar",
      fiyatAciklama: "Kuaförün yaptığı hizmetlere fiyat gir. Boş bırakılan hizmeti bu kuaför yapmaz. Kutudan çıkınca otomatik kaydedilir.",
      yapmiyor: "Yapmıyor",
      hizmetYok: "Önce Hizmetler sayfasından hizmet ekle.",
      foto: "Fotoğraf",
      fotoSec: "Fotoğraf seç",
      fotoDegistir: "Değiştir",
      fotoYukle: "Yükle",
      fotoVazgec: "Vazgeç",
      fotoKaldir: "Fotoğrafı kaldır",
      fotoKaldirOnay: "Fotoğraf kaldırılsın mı?",
      fotoOnay:
        "Kuaförü yukarıdaki metinle bilgilendirdim; fotoğrafının salon sayfasında herkese açık yayınlanmasına onay verdi. Onayını geri alırsa fotoğrafı kaldıracağım.",
      fotoAydinlatmaBaslik: "Kuaför için aydınlatma metni",
      fotoAydinlatma: [
        `Veri sorumlusu: Kuaför Randevun platformu. İletişim: ${ILETISIM_EPOSTA}`,
        "İşlenen veri: kuaförün adı ve fotoğrafı. Amaç: salon sayfasında ve randevu ekranında kuaförü müşterilere tanıtmak. Hukuki sebep: açık rıza (KVKK m.5/1).",
        "Fotoğraf internette herkese açık yayınlanır. Barındırma Supabase (Frankfurt/AB) üzerindedir. Fotoğraf küçültülür; konum gibi ek bilgiler silinir.",
        "Saklama: fotoğraf kaldırılınca ya da kuaför pasife alınınca silinir. Onay her zaman geri alınabilir; salon sahibi panelden hemen kaldırabilir ya da yukarıdaki adrese yazılabilir (en geç 30 gün).",
      ],
      fotoAciklama:
        "İsteğe bağlı. Fotoğraf salon sayfasında herkese görünür. Kare kırpılır, küçültülür; konum gibi ek bilgiler silinir. Kuaförün onayının yazılı bir kopyasını saklaman iyi olur.",
      fotoHazirlaniyor: "Fotoğraf hazırlanıyor…",
    },
    hizmet: {
      ad: "Hizmet adı",
      kategori: "Kategori",
      yeni: "Yeni hizmet",
      sureNotu: "Her randevu 30 dakikadır. Fiyatları her kuaför kendisi girer (Kuaförler sayfası).",
      oneriBaslik: "Hazır önerilerden ekle",
      fiyatsiz: "Hiçbir kuaför fiyat girmedi; müşteriye görünmez.",
      cakisma: "Birlikte seçilemez",
      cakismaYok: "yok",
      cakismaAciklama:
        "Müşteri bu hizmeti seçince işaretlediklerin kilitlenir (ör. Saç + sakal seçen ayrıca Saç kesimi seçemez). Kural iki yönlüdür.",
      // Kategori id -> önerilen hizmetler
      oneriler: {
        6: ["Saç + sakal", "Saç + yıkama", "Saç + sakal + yıkama"],
        1: ["Saç kesimi", "Çocuk saç kesimi", "Saç yıkama", "Fön", "Saç boyama", "Perma", "Keratin bakımı"],
        2: ["Sakal tıraşı", "Sakal şekillendirme", "Ustura tıraş", "Sakal boyama"],
        3: ["Buhar bakımı", "Cilt bakımı", "Yüz maskesi", "Siyah nokta bakımı", "Kaş alımı"],
        4: ["Yüz ağda", "Burun ağda", "Kulak ağda", "Ense ağda"],
        5: ["Baş ve omuz masajı"],
      } as Record<number, string[]>,
    },
    // İzin/saat değişikliği var olan randevuyu iptal etmez; etkilenen randevular listelenir (lib/mesai.ts).
    uyari: {
      fazla: (n: number) => `… ve ${n} randevu daha`,
      izinCakisma: (n: number) =>
        `Bu günlerde ${n} randevu var. İzin eklenirse bu randevular iptal olmaz; müşteriyi arayıp randevuyu başka saate ya da kuaföre taşıman gerekir.`,
      ekSaatCakisma: (n: number) =>
        `Bu ek saatte ${n} randevu var. Ek saat silinirse bu randevular iptal olmaz; müşteriyi arayıp randevuyu başka saate taşıman gerekir.`,
      mesaiDisi: (n: number) =>
        `Kaydedildi. ${n} randevu artık çalışma saatleri dışında kalıyor; bu randevular iptal olmadı. Gerekirse müşteriyi arayıp saatini değiştir.`,
      yineDeEkle: "Yine de izin ekle",
      yineDeSil: "Yine de sil",
      saatSorunu: "Bu saat kuaförün normal düzenine uymuyor; online randevuda bu saat açık değil. Yine de kaydedebilirsin.",
      sorunMesai: "Kuaförün çalışma saatleri dışında.",
      sorunIzin: "Kuaför bu saatte izinli.",
      sorunIzgara: (dk: number) => `Salonun ${dk} dakikalık saat düzenine uymuyor.`,
      yineDeRandevu: "Yine de randevu ekle",
      yineDeTasi: "Yine de taşı",
    },
    saatler: {
      haftalik: "Haftalık düzen",
      aciklama:
        "Randevu alınabilecek yarım saatleri işaretle. Müşteriler yalnız açık saatlerden randevu alır; her randevu 30 dakikadır.",
      herGunAyni: "Her gün aynı",
      ozellestir: "Günleri özelleştir",
      calisilanGunler: "Çalışılan günler",
      saatlerBaslik: "Randevu saatleri",
      kisayolMesai: "08:00–20:00",
      kisayolTumu: "Tümü",
      kisayolTemizle: "Temizle",
      kopyala: "Bu günün saatlerini açık günlere kopyala",
      gunKapali: "Bu gün kapalı",
      kaydetUyari: "Değişiklik ileri tarihli randevuları iptal etmez.",
      kaydediliyor: "Kaydediliyor…",
      otomatikKayit: "Değişiklikler otomatik kaydedilir.",
      ozelBaslik: "Güne özel düzenleme",
      ozelAciklama:
        "Seçtiğin gün için tek tek saat kapatabilirsin (o güne özel). Kapalı saate tekrar dokununca açılır.",
      tarih: "Tarih",
      goster: "Göster",
      sablondaKapali: "Bu gün haftalık düzende kapalı.",
      ekSaat: "Bu güne ek saat aç",
      ekSaatAciklama: "Haftalık düzeni değiştirmeden yalnız bu gün için fazladan çalışma saati ekler (ör. bayram öncesi, geç kapanış).",
      ekBas: "Başlangıç",
      ekSon: "Bitiş",
      ekSaatler: "Bu güne eklenen saatler",
      gunuKapat: "Bütün günü kapat",
      gunIzinli: "Bu gün izinli. Açmak için aşağıdaki izinler listesinden kaldır.",
      durum: { acik: "Açık", kapali: "Kapalı", dolu: "Randevu var", izin: "İzin", gecmis: "Geçti" },
      lejant: "Açık · Kapalı · Randevu var · İzin · Geçti",
      izinler: "Çok günlük izinler",
      izinAciklama: "İzin günlerinde müşteriler bu kuaförden randevu alamaz.",
      izinBas: "İlk gün",
      izinSon: "Son gün",
      salonKapali: "Salon kapalı: bu günleri bütün kuaförlere izin olarak ekle (tatil, bayram).",
      izinYok: "Planlanmış izin yok.",
      kapali: "Kapalı",
      berberYok: "Önce bir kuaför ekle.",
    },
    gunler: ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"],
  },
  // Yalnız yönetici (Berke): salon üyelikleri, elle ödeme kaydı (migration 27).
  yonetim: {
    menu: "Yönetim",
    baslik: "Salon üyelikleri",
    aciklama:
      "Ödemeyi aldığında burada kaydet. Süre bitiş tarihinden uzar; kapanmış salonda bugünden başlar ve salon yeniden açılır. Bitişten sonra 3 gün ek süre var, sonra salon gece 00:05'te kapanır.",
    salonYok: "Henüz salon yok.",
    // Yönetici 2 adımlı doğrulama (migration 63); iPhone uygulaması da bu metinleri kullanır.
    ikiAdim: {
      baslik: "2 adımlı doğrulama",
      acik: "Açık. Girişte şifreden sonra telefonundaki kod uygulamasının kodu istenir.",
      kapali: "Kapalı. Açarsan şifreni bilen biri bile telefonun olmadan yönetime giremez.",
      uygulamaUyari: "iPhone uygulamasında kod ekranı olan sürüm yüklü değilse, açınca uygulamadaki Yönetim ekranı çalışmaz.",
      kur: "Kur",
      okut: "Kod uygulamanla (Apple Parolalar, Google Authenticator vb.) kareyi okut, sonra gösterdiği 6 haneli kodu yaz.",
      qrAlt: "Kod uygulaması için kare kod",
      elle: "Okutamıyorsan bu anahtarı elle gir:",
      ac: "Doğrula ve aç",
      kod: "6 haneli kod",
      kodHatali: "Kod hatalı ya da süresi doldu. Uygulamadaki yeni kodu yaz.",
      cokDeneme: "Çok fazla deneme. Biraz bekleyip tekrar dene.",
      acildi: "2 adımlı doğrulama açıldı.",
      kapat: "Kapat",
      kapatAciklama: "Telefon değiştirirken: güncel kodu yazıp kapat, yeni telefonda yeniden kur.",
      kapandi: "2 adımlı doğrulama kapandı.",
      girisBaslik: "Doğrulama kodu",
      girisAciklama: "Kod uygulamandaki 6 haneli kodu yaz.",
      dogrula: "Doğrula",
    },
    bitis: "Bitiş",
    sonOdeme: "Son ödeme",
    durum: { acik: "Açık", ekSure: "Ek sürede", kapandi: "Üyelik doldu, kapalı", pasif: "Elle pasif" },
    ay: "Süre",
    ayEtiketi: (n: number) => `${n} ay`,
    tutar: "Tutar (₺, isteğe bağlı)",
    not: "Not (isteğe bağlı; ör. EFT referansı. Kişi adı, telefon yazma)",
    kaydet: "Ödemeyi kaydet",
    onay: (salon: string) => `${salon} için ödeme kaydedilsin mi? Seçtiğin süre üyeliğe eklenir.`,
    kaydedildi: (tarih: string) => `Kaydedildi. Yeni bitiş: ${tarih}.`,
    gecmis: "Ödeme geçmişi",
    gecmisYok: "Kayıt yok.",
    // Salona giriş (migration 32, 60)
    erisim: {
      ac: "Salon paneline gir",
      serit: (salon: string) => `Yönetici olarak bu salondasın: ${salon}`,
      bitir: "Yönetime dön",
      yonetim: "Yönetime dön",
    },
    // Uygulamadan açılan salonların yayın onayı (migration 59)
    yayin: {
      baslik: "Yayın onayı bekleyenler",
      aciklama:
        "Bu salonlar uygulamadan açıldı ve hazır. Onaylamadan önce salonu telefonla arayıp gerçek olduğunu doğrula. Onaylayınca salon müşterilere açılır ve 3 günlük ücretsiz deneme başlar.",
      yok: "Bekleyen salon yok.",
      onayla: "Yayına al",
      onayMetni: (salon: string) => `${salon} yayına alınsın mı? Müşteriler salonu görür ve randevu alabilir.`,
      geri: "Geri çevir",
      geriMetni: (salon: string) => `${salon} geri çevrilsin mi? Hazırlıkta kalır; sahibi eksiklerini tamamlayıp yeniden isteyebilir.`,
      onaylandi: (tarih: string) => `Yayına alındı. Ücretsiz deneme bitişi: ${tarih}.`,
      cevrildi: "Geri çevrildi, salon hazırlıkta kaldı.",
    },
    // Şüpheli puan uyarısı (migration 48)
    puanUyari: {
      baslik: "Puan uyarıları",
      aciklama:
        "Son 30 günde en az 5 puan alan, puanların en az %80'i 5 yıldız ve puanlanan randevuların en az yarısı 24 saatten kısa süre önce alınmış salonlar. Sahte randevuyla puan şişirme belirtisi olabilir; otomatik işlem yapılmaz, incele.",
      yok: "Uyarı yok.",
      satir: (n: number, ort: string, bes: number, kisa: number) =>
        `${n} puan · ortalama ${ort} · ${bes} tane 5 yıldız · ${kisa} tanesi 24 saatten kısa sürede alınmış`,
    },
    // Kural ihlali yapan müşterinin numarası (migration 41)
    yasak: {
      baslik: "Yasaklı numaralar",
      aciklama:
        "Yasaklanan numarayla internetten yeni randevu alınamaz ve o numaranın ileri tarihli tüm randevuları (salonun telefonla girdikleri dahil) iptal edilir; salona iptal bildirimi gider. Numaranın kendisi saklanmaz; gizli anahtarlı tek yönlü özeti (kişisel veri sayılır) ve son 2 hanesi saklanır. Yasak 2 yıl sonra kendiliğinden kalkar.",
      telefon: "Telefon",
      gerekce: "Gerekçe (en az 10 karakter; kişi adı, telefon, sağlık ya da suç bilgisi gibi kişisel veri yazma)",
      gerekceIpucu: "ör. 3 kez sahte randevu alıp gelmedi",
      ekle: "Numarayı yasakla",
      onay: "Bu numara 2 yıl boyunca internetten randevu alamayacak ve ileri tarihli tüm randevuları iptal edilecek. Yasaklansın mı?",
      eklendi: (iptal: number) => (iptal ? `Numara yasaklandı; ${iptal} ileri tarihli randevu iptal edildi.` : "Numara yasaklandı."),
      kaldir: "Yasağı kaldır",
      kaldirOnay: (son2: string) => `Sonu ${son2} olan numaranın yasağı kaldırılsın mı?`,
      kaldirildi: "Yasak kaldırıldı.",
      yok: "Yasaklı numara yok.",
      satir: (son2: string, bitis: string) => `•• ${son2} · ${bitis} tarihine kadar`,
      // Yasaklamadan önce numaranın son randevuları (migration 49, denetim D21)
      gecmis: "Önce numaranın son randevularını gör",
      gecmisAciklama:
        "Telefonla ya da panelden girilen randevularda numara doğrulanmaz. Numaranın yalnız elle girilmiş randevuları varsa salon yanlış yazmış olabilir; yasaklamadan önce kontrol et.",
      gecmisYok: "Bu numarayla randevu yok.",
      gecmisBaslik: (n: number) => `Son ${n} randevu:`,
      gecmisSatir: (salon: string, zaman: string, kaynak: string, durum: string) => `${salon} · ${zaman} · ${kaynak} · ${durum}`,
      kaynak: { online: "internetten", phone: "telefonla (elle)", walk_in: "kapıdan" } as Record<string, string>,
    },
  },
  hata: {
    NOT_OWNER: "Bu işlemi yapma yetkin yok.",
    BARBER_NOT_FOUND: "Kuaför bulunamadı ya da pasif.",
    PAST_TIME: "Geçmiş bir saate randevu eklenemez. Başka bir saat seç.",
    INVALID_INPUT: "Girdiğin bilgileri kontrol et.",
    OVERLAP: "Bu saat aralığı aynı gündeki başka bir aralıkla çakışıyor. Aralıkları düzeltip tekrar dene.",
    SERVICE_EXISTS: "Bu adla bir hizmet zaten var.",
    SERVICE_REQUIRED: "En az bir hizmet seç.",
    BARBER_NOT_OFFERING: "Bu kuaför seçilen hizmetlerin hepsini yapmıyor. Kuaförler sayfasında bu hizmetlere fiyat girilmeli.",
    SLOT_BUSY: "Bu saatte randevu var. Önce randevuyu iptal et ya da saatini değiştir.",
    BARBER_HAS_APPOINTMENTS:
      "Bu kuaförün ileri tarihli randevuları var; pasife alınamaz. Önce müşteriyi arayıp bu randevuları takvimden başka kuaföre taşı ya da iptal et.",
    INVALID_NAME: "Ad soyadı 2 ile 100 karakter arasında yaz.",
    INVALID_PHONE: "Geçerli bir Türkiye telefon numarası gir.",
    INVALID_EMAIL: "Geçerli bir e-posta adresi gir.",
    CONSENT_REQUIRED: "Devam etmek için aydınlatma metnini okuduğunu onayla.",
    SERVICE_NOT_FOUND: "Hizmet bulunamadı.",
    SALON_SETUP: "Salonun henüz yayında değil; yayına alınana kadar takvime randevu eklenemez.",
    PHOTO_INVALID: "Fotoğraf okunamadı. JPG, PNG ya da WEBP bir resim seç.",
    PHOTO_CONSENT: "Fotoğrafı yüklemek için kuaförün onayını aldığını işaretle.",
    PHOTO_LIMIT: "En çok 8 salon fotoğrafı eklenebilir. Yenisi için önce birini kaldır.",
    SALON_PHOTO_CONSENT: "Yüklemek için fotoğrafta kimse olup olmadığını seç.",
    WEAK_PASSWORD: "Şifre en az 8 karakter olmalı.",
    PASSWORD_MISMATCH: "Şifreler aynı değil.",
    SAME_PASSWORD: "Yeni şifre eskisiyle aynı olamaz.",
    CURRENT_PASSWORD_WRONG: "Mevcut şifre yanlış.",
    ACCOUNT_EXISTS: "Bu kuaförün zaten bir hesabı var.",
    ACCOUNT_DELETE_FAILED: "Hesap kapatılamadı. Biraz sonra “Hesabı kapat” düğmesiyle yeniden dene.",
    EMAIL_TAKEN: "Bu e-posta adresiyle açılmış bir hesap var. Başka bir adres dene.",
    SERVICE_CONFLICT: "Seçilen hizmetlerden bazıları birlikte alınamaz (ör. Saç kesimi ile Saç + sakal).",
    PHONE_BLOCKED: `Bu numarayla internetten randevu alınamaz. Yanlışlık olduğunu düşünüyorsan ${ILETISIM_EPOSTA} adresine yaz.`,
    TOO_MANY_APPOINTMENTS: "Bu numarayla bu salonda en fazla 3 yaklaşan randevu olabilir. Birini iptal edip yeniden dene.",
    SLOT_TAKEN: "Bu saati az önce başkası aldı. Başka bir saat seç.",
    SLOW_DOWN: "Bu salona şu an çok fazla randevu isteği geliyor. Birkaç dakika sonra tekrar dene ya da salonu ara.",
    TOO_FAR: "Bu kadar ileri bir tarihe randevu eklenemez.",
    TOO_SOON: "Bu saat çok yakın; salon randevuların biraz önceden alınmasını istiyor. Daha ileri bir saat seç.",
    CANCEL_CUTOFF: "Randevuna az kaldığı için internetten iptal edilemez ve saati değiştirilemez. Salonu ara.",
    NOT_FOUND: "Randevu bulunamadı.",
    NOT_CHANGEABLE: "Bu randevu artık değiştirilemez.",
    RATED_LOCKED: "Bu randevunun durumu artık değiştirilemez.",
    NOT_STARTED: "Hizmet henüz bitmedi; bittikten sonra işaretleyebilirsin.",
    WALK_IN_TIME: "Son 12 saat içinde bir saat seç. İleri saat için randevu ekle.",
    WALK_IN_BUSY:
      "Berberin şu an süren ya da birazdan başlayan bir randevusu var. Müşteri gelmediyse önce o randevuyu \"Gelmedi\" işaretle.",
    ATTENDANCE_CONFLICT: "Bu saate sonradan başka bir kayıt (kapıdan gelen) yazılmış. Önce onu \"Gelmedi\" işaretle.",
    TOO_OLD: "Randevunun üzerinden 7 günden fazla geçti; artık işaretlenemez.",
    // Uygulamadan hesap açma ve üyelik (migration 59)
    KAYIT_SINIRI: `Bugün için hesap açma sınırına ulaşıldı. Yarın tekrar dene ya da ${ILETISIM_EPOSTA} adresine yaz.`,
    NOT_READY: "Yayına almak için en az bir kuaförün hizmet fiyatı ve çalışma saati girilmiş olmalı.",
    APPLE_BASKA_SALON: "Bu Apple hesabındaki üyelik başka bir salona ait. O salonun hesabıyla giriş yap ya da başka bir Apple hesabı kullan.",
    MAKBUZ_GECERSIZ: "Satın alma doğrulanamadı. Ücret alındıysa “Satın almayı geri yükle”ye dokun; olmazsa bize yaz.",
    DOGRULAMA: "Güvenlik doğrulaması başarısız. Sayfayı yenileyip tekrar dene.",
    GENEL: "Bir şeyler ters gitti. Birkaç saniye sonra tekrar dene; olmazsa salonu ara.",
    BAGLANTI:
      "Bağlantı koptu, işlemin sonucunu alamadık. İnternetini kontrol edip tekrar dene. Saat dolu görünürse işlem tamamlanmış olabilir; salonu arayıp sorabilirsin.",
  },
  tekrarAl: {
    baslik: "Geçen seferki seçimin",
    dugme: "Aynısını tekrar al",
    kaldir: "Kaldır",
  },
  randevularim: {
    tekil: "Yaklaşan randevun",
    cogul: "Yaklaşan randevuların",
    yonet: "Randevumu yönet",
    kaldir: "Bu cihazdan kaldır",
  },
  geriSayim: {
    gun: (g: number, s: number) => (s ? `${g} gün ${s} saat kaldı` : `${g} gün kaldı`),
    saat: (s: number, d: number) => (d ? `${s} saat ${d} dk kaldı` : `${s} saat kaldı`),
    dakika: (d: number) => `${d} dk kaldı`,
    birazdan: "Birazdan başlıyor",
  },
  aydinlatma: {
    baslik: "KVKK Aydınlatma Metni",
    // TASLAK: yayına almadan önce hukuki gözden geçirme gerekir.
    paragraflar: [
      `Veri sorumlusu: Kuaför Randevun platformu. İletişim: ${ILETISIM_EPOSTA}`,
      "Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında, randevu aldığında kişisel verilerinin nasıl işlendiğini açıklar.",
      "İşlenen veriler: ad soyad ve cep telefonu ile randevu bilgileri (salon, hizmet, kuaför, tarih-saat, randevuya gelip gelmediğin ve verirsen salon puanın); kural ihlali nedeniyle yasaklanırsan numaranın özeti, son 2 hanesi ve yasak gerekçesi (aşağıdaki “Kural ihlali ve yasaklama” bölümü). Ayrıca bu metni okuduğunu onayladığın an ve metnin sürümü kaydedilir. IP adresi, konum veya tarayıcı bilgisi veritabanımıza kaydedilmez.",
      "Toplama yöntemi: bilgilerini sitedeki randevu formundan, elektronik ortamda senden alırız. Telefonla randevu verirsen salon yetkilisi panele girer. Gelme işaretini salon koyar.",
      "Amaç: randevunun oluşturulması, salona iletilmesi, görüntülenip iptal edilebilmesi ya da değiştirilebilmesi ve aynı numarayla aşırı randevu alınmasının ya da kural ihlali yapan numarayla yeniden randevu alınmasının önlenmesi.",
      "Hukuki sebep: talep ettiğin randevu hizmetinin kurulması ve ifası (KVKK m.5/2-c); kötüye kullanımın önlenmesi ve bu metnin sana gösterildiğinin ispatı için meşru menfaat (KVKK m.5/2-f).",
      "Salonun erişimi: randevu aldığın salonun yetkilisi ve randevunun atandığı kuaför, randevuyu yönetebilmek için ad soyad ve telefon bilgini salon panelinde görür. Salondaki diğer kuaförler yalnız kendi randevularını görür. Telefonla randevu verirsen bu bilgileri salon yetkilisi senin adına sisteme girer ve seni bu metin hakkında sözlü bilgilendirir. Salon, randevu bilgilerini kendi hizmet ilişkisi kapsamında ayrıca işler; salonla ilgili taleplerin için salona da başvurabilirsin. Salonun platform üyeliği sona ererse salon yetkilisi, önceden alınmış yaklaşan randevuları karşılayabilmek için bu bilgileri yalnız görüntüleyebilir; geçmiş ve iptal edilmiş randevular bu ekranda görünmez.",
      "Gelme işareti: randevu saati geçtikten sonra salon yetkilisi ya da kuaför, randevuna gelip gelmediğini (geldi/gelmedi) panelde işaretler. Bu işaret, salonu puanlayabilmen ve salonların aylık sıralamasında işaretleme oranının ölçülmesi için kullanılır. Hukuki sebep: meşru menfaat (KVKK m.5/2-f). İşareti hangi salon çalışanının koyduğu denetim izi olarak kaydedilir ve dışarıya açılmaz. Randevunun yanlış işaretlendiğini düşünüyorsan bize yaz; salona danışılarak düzeltilir (KVKK m.11).",
      `Randevu puanı: salon randevunu “geldi” olarak işaretlerse, işaretten sonraki 14 gün içinde salonu 1–5 yıldızla puanlayabilirsin. Puan yalnız internetten alınan randevular için verilebilir; telefonla alınan randevuda puan yoktur. Puan isteğe bağlıdır; yorum yazılmaz, yalnız yıldız sayısı kaydedilir ve puan kuaföre değil salona verilir. Puanı, randevu sayfandan ya da randevuyu aldığın cihazdaki “Yaklaşan randevun” kutusundan verirsin. Puan bir kez verilir ve sonradan değiştirilemez; sitede silme seçeneği yoktur. Amaç: salonların hizmet kalitesini ölçmek ve sıralamak. Hukuki sebep: meşru menfaat (KVKK m.5/2-f); bu işlemeye itiraz etme hakkın vardır. Puanının silinmesini istersen ya da işlemeye itiraz edersen randevu bilgini (ad, telefon, tarih) ${ILETISIM_EPOSTA} adresine yaz; doğrulanırsa puan silinir. Anonimleştirilmiş puan kimseye bağlanamadığı için silinemez.`,
      "Puanların yayımlanması: tek tek puanlar ve puanı kimin verdiği hiçbir yerde yayımlanmaz. Puanlar yalnız toplu olarak kullanılır: ana sayfadaki salon kartında salonun ortalaması ve değerlendirme sayısı ile aylık sıralama (ikisinde de en az 5 değerlendirmeden sonra). Kart ortalaması son 12 ayın puanlarından hesaplanır ve günde bir güncellenir. Aynı telefon numarasından aynı salona verilen puanlardan yalnız sonuncusu sayılır; salonun kendi numarasından alınan randevuların puanı sayılmaz (amaç: puan şişirmeyi önlemek). Tek tek puanlar salona gösterilmez; salon yalnız randevunun puanlandığını görebilir. Ortalamalar toplu yayımlandığı için çok az değerlendirmesi olan salonlarda tek bir puan dolaylı olarak anlaşılabilir.",
      "Müşteri özeti: salon yetkilisi ve kuaför, panelde görebildikleri randevulardan telefon numarana göre bir özet görür (geliş, gelmeme ve iptal sayısı, toplam tutar, geliş sıklığı, uzun süredir gelmediğin bilgisi). Amaç: randevu hizmetinin yürütülmesi ve planlanması. Özet son 13 ayın randevularından o an hesaplanır, ayrıca saklanmaz. Hukuki sebep: meşru menfaat (KVKK m.5/2-f); itiraz edebilirsin.",
      "Salonun sana yazması: salon ya da kuaför; randevunun onayı, hatırlatması, gecikmesi, saat değişikliği veya iptali için kendi telefonundaki WhatsApp ya da SMS ile sana mesaj gönderebilir. WhatsApp kullanılırsa numaran ve mesaj içeriği WhatsApp'a (yurt dışı) gider. Hukuki sebep: randevu hizmetinin ifası (KVKK m.5/2-c). Bu mesajlar reklam içermez.",
      "Aktarım: veriler salonlar arasında yalnız randevu aldığın salonla paylaşılır. Platform yöneticisi; teknik destek, salonun talebi ve platformun yönetimi (hataların giderilmesi, kural ihlallerinin incelenmesi) için salon paneline girip randevu bilgilerini (ad, telefon dahil) görebilir ve düzenleyebilir. Yöneticinin her girişi ve yaptığı değişiklik kayıt altına alınır (zaman, salon, işlemi yapan yönetici, işlemin ve değişen kaydın türü, kaydın sistem numarası; randevu içeriği kopyalanmaz) ve bu kayıtlar 2 yıl saklanır. Yöneticinin bu erişiminin hukuki sebebi hizmetin ifası ve platformun yönetiminde meşru menfaattir (KVKK m.5/2-c ve m.5/2-f). Veritabanı (Supabase, Frankfurt/AB), sitenin yayını (Cloudflare, ABD; formda yazdıkların ve IP adresin bu ağdan geçer), güvenlik doğrulaması (Cloudflare Turnstile, ABD) ve şifreli haftalık yedeklerin saklanması (GitHub, ABD; şifre çözme anahtarı GitHub'da tutulmaz) için hizmet sağlayıcılar kullanılır; bu sağlayıcılar verileri yurt dışında işleyebilir. Salon sahibi ya da kuaför panel bildirimlerini açtıysa yeni, iptal edilen ya da saati değişen randevun onların cihazına anlık bildirim olarak gider; bildirimde adın soyadın, randevu tarihi-saati, hizmet ve kuaför görünür, telefonun yer almaz. Bildirim, cihazın tarayıcısına göre Google, Apple ya da Mozilla'nın bildirim servisi (yurt dışı) üzerinden uçtan uca şifreli iletilir; bu servisler içeriği okuyamaz, yalnız cihaz adresini ve gönderim zamanını görür. Hukuki sebep: randevu sözleşmesinin kurulması ve ifası (KVKK m.5/2-c). Bu metinden önce alınmış randevularda bildirime adın eklenmez. Bu sağlayıcılara aktarım yurt dışına aktarımdır ve KVKK m.9'a tabidir. Turnstile, otomatik saldırıları ayırt etmek için IP adresini ve tarayıcı bilgisini Cloudflare'e iletir. Ziyaret istatistiği (Cloudflare Web Analytics, ABD; veriler yurt dışına aktarılır) herkese açık sayfalarda açılan sayfayı, geldiğin siteyi (yönlendiren adres), sayfanın açılma hızını, tarayıcı/cihaz türünü ve yaklaşık ülkeyi toplu sayar. Yalnız sayfanın ilk açılışı sayılır. Cihazına çerez ya da başka bir kayıt yazmaz; IP adresin seni tanımak ya da sayfalar arasında izlemek için kullanılmaz. Salon paneli ve randevu sayfan (randevu bağlantın) bu sayıma hiç dahil edilmez. Hukuki sebep: siteyi iyileştirmede meşru menfaat (KVKK m.5/2-f). İstersen randevunu Google Takvim'e ekleyebilir ya da WhatsApp ile salona yazabilir veya paylaşabilirsin; bu durumda salon, tarih-saat, kuaför ve hizmet bilgisi (gecikme mesajında adın da) senin tercihinle Google'a ya da WhatsApp'a gider ve bu hizmetlerin kendi gizlilik politikaları geçerlidir. Mesajı göndermeden önce görüp değiştirebilirsin. Salon sayfasındaki “Yol tarifi al” bir bağlantıdır; sitede gömülü harita yoktur. Tıkladığında Google Haritalar açılır; bağlantı salonun adına ve adresine ya da salon sahibinin eklediği Haritalar bağlantısına gider; senin hakkında bilgi gönderilmez. Google'ın kendi gizlilik politikası geçerlidir.",
      `Salon fotoğrafları: salon sahibi, salon sayfasındaki galeriye dükkânın içinden, dışından ya da logosundan en çok 8 fotoğraf ekleyebilir. Müşteri yüzü görünen fotoğraf eklenmez. Fotoğrafta yüzü tanınabilen bir salon çalışanı varsa sahip, o kişiyi bilgilendirip açık rızasını aldığını panelde beyan eder; hukuki sebep açık rızadır (KVKK m.5/1). Fotoğraflar küçültülür, konum gibi ek bilgiler silinir; Supabase (Frankfurt/AB) üzerinde saklanır ve Cloudflare ağı üzerinden yayınlanır. Salon pasife alınınca galeri herkese kapanır; salon kalıcı olarak kapanınca fotoğraflar silinir. Fotoğrafta sen varsan ve kaldırılmasını istiyorsan salona ya da ${ILETISIM_EPOSTA} adresine yaz. Kaldırılan fotoğrafın beyan kaydı (fotoğrafın kendisi değil; kimin, ne zaman, hangi metin sürümüyle beyan verdiği) hesap verebilirlik için 2 yıl saklanır, sonra silinir.`,
      "Saklama süresi: randevu bilgileri randevu tarihinden itibaren en çok 2 yıl saklanır, sonra kişisel veriler anonimleştirilir. Anonimleştirmeden sonra puanın, adın ve telefonun kaldırılmış olarak, yalnız istatistik için kalır; gelme işaretini koyan çalışanın kaydı da silinir. Metni okuduğunu gösteren kayıt kalır, ama artık sana bağlanamaz. Salon platformdan silinirse o salondaki randevularında adın ve telefonun 7 gün sonra, 2 yıl beklenmeden anonimleştirilir. Veri kaybına karşı haftada bir şifreli yedek alınır; yedekler 90 gün sonra kendiliğinden silinir, bu yüzden anonimleştirilen ya da silinen bir bilgi yedeklerde en çok 90 gün daha kalabilir. Yedekler yalnız veri kaybında geri yükleme için kullanılır.",
      "Çerezler: site reklam ya da izleme çerezi kullanmaz; ziyaret istatistiği çerezsizdir. Randevu alırken cihazına çerez yazmayız. Randevunun bağlantısı ve son seçimlerin yalnız kendi tarayıcında durur. Hangi kaydın neden ve ne kadar tutulduğu Çerez Politikası sayfasında yazar.",
      "Kural ihlali ve yasaklama: aşağıdaki davranışlar platform kurallarının ihlalidir. Platform yöneticisi ihlalin ağırlığına göre uyarabilir ya da telefon numaranı yasaklayabilir; suç oluşturan durumlar yetkili makamlara bildirilir:",
      MUSTERI_IHLALLERI,
      `Yasağın sonuçları: yasaklanan numarayla internetten yeni randevu alınamaz ve yasak anında o numaranın ileri tarihli tüm randevuları (salonun telefonla girdikleri dahil) iptal edilir. Karar otomatik değildir, platform yöneticisi gerekçe yazarak verir. Yönetici karar vermeden önce numaranın son 10 randevusunu (salon, tarih, kaynak, durum; ad olmadan) görebilir; her sorgu, kimin yaptığı ve numaranın özetiyle kayıt altına alınır ve 2 yıl saklanır. İptal salona yasak gerekçesi belirtilmeden bildirilir; sana ayrıca mesaj gitmez, randevu bağlantında "iptal edildi" görünür. Yasak kaldırılsa da iptal edilen randevular geri gelmez. Numaran açık hâliyle değil, gizli anahtarla üretilen tek yönlü bir özet (hash) olarak saklanır; bu özet de kişisel veri sayılır ve yalnız yasak listesiyle eşleştirmek için kullanılır. Ayrıca numaranın son 2 hanesi ve yasak gerekçesi saklanır. Hukuki sebep: kötüye kullanımın önlenmesi için meşru menfaat (KVKK m.5/2-f). Yasak 2 yıl sürer, yeniden ihlalde süre baştan başlar; süre dolunca kayıt kendiliğinden silinir. Numaranın yasaklı olup olmadığını ve gerekçesini öğrenmek ya da itiraz etmek için ${ILETISIM_EPOSTA} adresine numaranı yazarak başvurabilirsin.`,
      IHLAL_BILDIRIMI,
      `Hakların (KVKK m.11): verilerinin işlenip işlenmediğini öğrenebilir, bununla ilgili bilgi isteyebilir, işlenme amacını ve amacına uygun kullanılıp kullanılmadığını sorabilir, yurt içinde ya da yurt dışında kime aktarıldığını öğrenebilirsin. Eksik ya da yanlış bilginin düzeltilmesini, verilerinin silinmesini ve bunun aktarılan kişilere bildirilmesini isteyebilirsin. Yalnız otomatik sistemlerle yapılan bir analizin aleyhine sonuç vermesine itiraz edebilir, kanuna aykırı işleme yüzünden zarara uğradıysan zararının giderilmesini isteyebilirsin. Bunlar için ${ILETISIM_EPOSTA} adresine yazman yeterli. Başvurun en geç 30 gün içinde sonuçlandırılır. Randevunu, aldığın cihazdan sitedeki “Yaklaşan randevun” kutusundan ya da salonu arayarak iptal edebilirsin.`,
    ],
  },
  // Çerez politikası: kodda gerçekten yazılan kayıtlar. Kaynaklar: proxy.ts, panel/actions.ts, lib/supabase/oturum-suresi.ts,
  // lib/randevularim.ts, lib/son-secim.ts, components/tema.tsx, bildirim-sorusu.tsx, anasayfa/acilis.tsx.
  cerez: {
    baslik: "Çerez Politikası",
    baglanti: "Çerez politikası",
    aciklama: "Kuaför Randevun'un tarayıcında hangi kayıtları neden ve ne kadar süre tuttuğu, bunları nasıl silebileceğin.",
    paragraflar: [
      "Kısaca: reklam ya da izleme çerezi kullanmıyoruz. Randevu alırken cihazına çerez yazılmaz. Çerez yalnız salon paneline giriş yapanlarda kullanılır. Yalnız zorunlu çerez olduğu için onay penceresi göstermiyoruz.",
      `Veri sorumlusu: Kuaför Randevun platformu. İletişim: ${ILETISIM_EPOSTA}`,
      "Panel çerezleri: yalnız salon sahibi, kuaför ya da yönetici giriş yaparsa yazılır. İkisi de bize aittir ve sayfadaki betikler tarafından okunamaz.",
      [
        "sb-…-auth-token (uzun olursa birkaç parçaya bölünür): girişini açık tutar, oturum anahtarını ve hesap bilgini taşır. “Oturumu açık tut” işaretliyse paneli son kullandığından 7 gün sonra, değilse tarayıcı kapanınca silinir. Çıkış yapınca hemen silinir.",
        "oturum_kisa: “Oturumu açık tut” işaretini koymadığını hatırlar. Tarayıcı kapanınca ya da çıkış yapınca silinir.",
      ],
      "Tarayıcındaki kayıtlar: bunlar çerez değildir, tarayıcının kendi deposunda durur.",
      [
        "randevularim: randevunun bağlantısı, salonu ve saati; en çok 5 randevu. Aynı cihazdan randevunu görebilmen içindir. Güncel saati göstermek için sayfa açılırken bağlantı sunucumuza gönderilir. Randevu ve puanlama süresi geçince gösterilmez; “Bu cihazdan kaldır” ile hemen silebilirsin.",
        "son-secimler: salon başına son seçtiğin kuaför ve hizmetler; en çok 10 salon. 180 günden sonra kullanılmaz. Adın ve telefonun yazılmaz, sunucuya gönderilmez.",
        "theme: açık ya da koyu tema seçimin. Yalnız temayı değiştirirsen yazılır, sen silene kadar kalır.",
        "as-acilis: ana sayfadaki açılış animasyonu tekrar oynamasın diye konan işaret. Sekme kapanınca silinir.",
        "panel-bildirim-sorusu: panelde bildirim sorusunu ertelediğin an. 7 gün sonra soru yeniden çıkar.",
      ],
      "Panel bildirimleri: panelde bildirimleri açarsan tarayıcın bir bildirim kaydı oluşturur. “Bu cihazda kapat” dediğinde silinir.",
      "Cloudflare Turnstile: randevu alırken, puan verirken, panele girerken ve panel şifreni değiştirirken bot denetimi yapar. IP adresini ve tarayıcı bilgini Cloudflare'e (ABD) iletir. Sitemize çerez yazmaz.",
      "Ziyaret istatistiği: Cloudflare Web Analytics (ABD) herkese açık sayfalarda kaç kez açıldığını sayar. Cihazına çerez ya da başka bir kayıt yazmaz. Panelde ve randevu sayfanda çalışmaz.",
      "Hukuki sebep: panel çerezleri ve randevu kaydın, istediğin hizmeti verebilmek içindir (KVKK m.5/2-c). Son seçimler, tema, animasyon işareti ve bildirim sorusu siteyi kolay kullanman için, Turnstile kötüye kullanımı önlemek için, istatistik siteyi iyileştirmek için meşru menfaate dayanır (KVKK m.5/2-f).",
      "Nasıl silersin: tarayıcının ayarlarından bu sitenin çerezlerini ve site verilerini silebilirsin. Silersen panelden çıkmış olursun ve randevuların bu cihazda görünmez. Randevun iptal olmaz; salonu arayarak öğrenebilirsin.",
      "Değişiklik: yeni bir çerez ya da kayıt eklersek önce bu sayfayı güncelleriz. Zorunlu olmayan bir çerez kullanacak olursak senden önceden izin isteriz.",
      `Hakların: KVKK m.11 kapsamındaki haklarını KVKK Aydınlatma Metni'nde bulabilirsin. Soruların için ${ILETISIM_EPOSTA} adresine yaz.`,
    ],
  },
  anasayfa: {
    giris: {
      baslik1: "Kuaförünü",
      baslik2: "seç",
      baslikSerif: "saatini",
      baslik3: "al",
      alt: "Üyelik yok, uygulama yok.",
      rozetHalka: "Randevu al • saatini seç • ", // CSS büyütür; kaynak küçük harf: İ→i̇ etiket uyumsuzluğu olmasın (WCAG 2.5.3)
      rozetEtiket: "Randevu al, saatini seç: salonlara git", // görünen halka yazısıyla başlar (WCAG 2.5.3)
      h1Tam: "Kuaförünü seç, saatini al",
    },
    serit: {
      ogeler: ["Saç", "Sakal", "Bakım", "Üyelik yok", "Uygulama yok", "Randevu"],
      ogelerB: ["Kesim", "Tıraş", "Fön", "Boş saat", "Kendi kuaförün"],
    },
    salonlar: {
      baslik: "Bir salon seç",
      bos: "Henüz salon yok. Biraz sonra tekrar bak.",
      randevuAl: "Randevu al",
      rozetHalka: "RANDEVU AL • RANDEVU AL • ",
      berberSayisi: (n: number) => `${n} kuaför`,
      dahaFazla: "+{n}",
      sayac: (n: number) => `${n} salon`,
      sehirSerif: (sehir: string) => sehir,
      // Podyum ve kart ızgarası (F7)
      podyumBaslik: (ay: string) => ayIyelik(ay),
      podyumBaslikSerif: "en beğenilenleri",
      podyumNot: "En az 5 değerlendirme ile",
      podyumGenel: "Türkiye geneli",
      podyumSira: (n: number) => `${n}.`,
      podyumSiraEtiket: (n: number) => `${n}. sıra`,
      podyumRozetHalka: (ay: string) => `AYIN BİRİNCİSİ • ${ayAdi(ay).toLocaleUpperCase("tr")} • `,
      podyumRozetEtiket: (ay: string) => `${ayIyelik(ay)} birincisi`,
      digerBaslik: "Diğer salonlar",
      yeni: "Yeni",
      puan: (ort: number) => puanBicim(ort),
      puanSayisi: (n: number) => `(${n} değerlendirme)`,
      puanEtiket: (ort: number, n: number) => `5 üzerinden ${puanBicim(ort)} puan, ${n} değerlendirme`,
      yeniEtiket: "Yeni salon, henüz yeterli değerlendirme yok",
    },
    nasil: {
      baslik: "Üç adım.",
      baslikSerif: "Bu kadar.",
      adimlar: [
        { baslik: "Kuaförünü seç", aciklama: "Salonu aç, kuaförünü ve hizmetini seç." },
        { baslik: "Saatini seç", aciklama: "Boş saatlerden sana uyanı işaretle." },
        { baslik: "Gel", aciklama: "Randevun hazır. Takvime ekle, WhatsApp’tan paylaş; gerekirse aynı cihazdan iptal et." },
      ],
    },
    sahiplere: {
      baslik1: "Salonun.",
      baslik2: "Senin sayfan.",
      sayacEtiket: "₺ komisyon",
      giris: "Salonuna ait bir randevu sayfası. Müşterin yalnız seni görür.",
      ozellikler: [
        { baslik: "Komisyon yok", aciklama: "Randevu başına kesinti yok." },
        { baslik: "Salonuna ait sayfa", aciklama: "siteadi/salon-adi. QR’a da Instagram’a da tek bağlantı." },
        { baslik: "Rakip yok", aciklama: "Sayfanda başka salon görünmez." },
        { baslik: "Panelde takvim", aciklama: "Telefonla gelen randevuyu da sen eklersin." },
        { baslik: "Kuaför hesapları", aciklama: "Herkes kendi takvimini görür." },
      ],
    },
    altBilgi: {
      dev: "Randevu",
      serif: "zamanında.",
      not: "Kuaförünü seç, saatini al.",
      telif: "© 2026 Kuaför Randevun",
      basaDon: "Başa dön",
      // Yönetici, salon sahibi ve berber aynı giriş sayfasını kullanır.
      giris: "Salon ve kuaför girişi",
      girisKisa: "Salon girişi", // ana sayfa sağ üst (geniş ekran)
      girisMobil: "Giriş", // ana sayfa sağ üst (dar ekran)
      randevuAl: "Randevu al", // ana sayfa sağ üst, salon listesine kaydırır
      aydinlatma: "KVKK aydınlatma metni",
    },
    imlec: { randevu: "Randevu al" },
  },
  // Randevu puanı (migration 20; m25: puan bir kez verilir, değiştirilemez. actions.ts puanVer).
  puan: {
    hata: {
      INVALID_INPUT: "1 ile 5 arasında bir yıldız seç.",
      NOT_FOUND: "Randevu bulunamadı ya da bu randevu puanlanamaz.",
      NOT_ATTENDED: "Salon gelişini işaretleyince puan verebilirsin.",
      WINDOW_CLOSED: "Puan verme süresi doldu. Puan, salon gelişini işaretledikten sonra 14 gün içinde verilebilir.",
      ALREADY_RATED: "Bu randevuyu zaten puanladın. Puan bir kez verilir, sonradan değiştirilemez.",
      DOGRULAMA: "Güvenlik doğrulaması başarısız. Sayfayı yenileyip tekrar dene.",
      GENEL: "Puan kaydedilemedi. Birkaç saniye sonra tekrar dene.",
    },
    // Yıldız bileşeni (F4).
    baslik: "Salonu değerlendir",
    yildizEtiket: (n: number) => `${n} yıldız`,
    grupEtiket: "Salon puanı, 1 ile 5 yıldız",
    gonder: "Puanı gönder",
    gonderiliyor: "Gönderiliyor…",
    dogrulaniyor: "Güvenlik doğrulaması bekleniyor…",
    tekSefer: "Puan bir kez verilir, sonradan değiştirilemez.",
    kaydedildi: (n: number) => `Puanın kaydedildi: ${n} yıldız`,
    sonTarih: (tarih: string) => `Son gün ${tarih}`,
    kocanLink: "Puan ver",
    kocanBaslik: "Puan verebileceğin randevun",
  },
  // Salon fotoğrafları (migration 30). Panel > Salon sayfası; salon sayfasında galeri.
  salonFoto: {
    baslik: "Salon fotoğrafları",
    aciklama:
      "Dükkânının içinden, dışından ya da logondan en çok 8 fotoğraf ekle; salon sayfasında galeri olarak görünür. Ayrı kapak fotoğrafı eklemediysen ilk fotoğraf salon sayfasının üst kısmında kapak olur. Sırayı oklarla değiştirebilirsin. Fotoğraf küçültülür, konum gibi ek bilgiler silinir.",
    kapak: "Kapak",
    kapakYap: "Kapak yap",
    sayac: (n: number) => `${n}/8`,
    ekle: "Fotoğraf ekle",
    hazirlaniyor: "Fotoğraf hazırlanıyor…",
    yukle: "Yükle",
    vazgec: "Vazgeç",
    kisiSoru: "Fotoğrafta yüzü tanınabilen biri var mı?",
    kisiYok: "Yok — yalnız dükkân, ürün ya da logo.",
    kisiVar:
      "Var — kişiyi (kuaför) bilgilendirdim, fotoğrafının salon sayfasında herkese açık yayınlanmasına onay verdi; onayını geri alırsa fotoğrafı kaldıracağım.",
    musteriUyari: "Müşteri yüzü görünen fotoğraf koyma. Onayın yazılı bir kopyasını saklaman iyi olur.",
    kaldir: "Kaldır",
    kaldirOnay: "Bu fotoğraf kaldırılsın mı?",
    sola: "Öne al",
    saga: "Geri al",
    bos: "Henüz fotoğraf yok.",
    eklendi: "Fotoğraf eklendi.",
    kaldirildi: "Fotoğraf kaldırıldı.",
  },
  // Salon kapak fotoğrafı (migration 37): yalnız salon sayfasının üstü (ana sayfa kartı fotoğrafsız).
  salonKapak: {
    baslik: "Kapak fotoğrafı",
    aciklama:
      "Salon sayfasının üst kısmında görünür. Dükkânın içini ya da dışını gösteren yatay bir fotoğraf en iyi görünür. Kapak yoksa salon sayfasında galerinin ilk fotoğrafı kullanılır.",
    sec: "Kapak fotoğrafı seç",
    degistir: "Kapağı değiştir",
    hazirlaniyor: "Fotoğraf hazırlanıyor…",
    yukle: "Kaydet",
    vazgec: "Vazgeç",
    kaldir: "Kapağı kaldır",
    kaldirOnay: "Kapak fotoğrafı kaldırılsın mı?",
    yok: "Henüz kapak fotoğrafı yok.",
    kaydedildi: "Kapak fotoğrafı kaydedildi.",
    kaldirildi: "Kapak fotoğrafı kaldırıldı.",
  },
  // Salon logosu (migration 37): ana sayfa kartındaki yuvarlak alanda görünür.
  salonLogo: {
    baslik: "Salon logosu",
    aciklama:
      "Logon ana sayfadaki salon kartında yuvarlak alanda görünür. Seçtiğin resmi yuvarlak alana sığacak şekilde kırparsın. Logo yoksa orada seçtiğin kuaförün fotoğrafı ya da salonun baş harfleri çıkar.",
    sec: "Logo seç",
    degistir: "Logoyu değiştir",
    hazirlaniyor: "Logo hazırlanıyor…",
    yukle: "Kaydet",
    vazgec: "Vazgeç",
    kaldir: "Logoyu kaldır",
    kaldirOnay: "Logo kaldırılsın mı?",
    yok: "Henüz logo yok.",
    kaydedildi: "Logo kaydedildi.",
    kaldirildi: "Logo kaldırıldı.",
    kirpBaslik: "Logoyu yerleştir",
    kirpAciklama: "Daire içinde kalan kısım kartta görünür. Sürükleyerek kaydır, kaydırıcıyla yakınlaştır.",
    kirpAlan: "Kırpma alanı: sürükleyerek ya da ok tuşlarıyla kaydır",
    yakinlastir: "Yakınlaştır",
    kirpTamam: "Kırp",
  },
  // Ana sayfa kart fotoğrafı (F5, migration 21). Sahip: Salon sayfası; berber: Hesabım.
  // Onay ve aydınlatma metinleri TASLAKTIR; aydınlatma güncellemesiyle (F8) birlikte hukukçuya gösterilir.
  kartFoto: {
    baslik: "Ana sayfa kart fotoğrafı",
    aciklama:
      "Ana sayfadaki salon kartında bir kuaförünün fotoğrafı görünebilir. Seçmezsen kartta salon adının baş harfi görünür.",
    kosul:
      "Fotoğraf kartta yalnız kuaför kendi panel hesabından (Hesabım) onay verirse görünür. Panel hesabı olmayan kuaförün fotoğrafı kartta görünmez.",
    fotografliYok: "Fotoğraflı kuaförün yok. Önce Kuaförler sayfasından bir fotoğraf yükle.",
    secimYok: "Fotoğraf gösterme (baş harf)",
    // Sahip nedenini görmez (berbere baskı olmasın): yalnız görünüyor / görünmüyor.
    durumGorunuyor: "Kartta fotoğraf görünüyor",
    durumGorunmuyor: "Kartta şu an baş harf görünüyor",
    sahipOnay:
      "Seçtiğim kuaförü aşağıdaki metinle bilgilendirdim; fotoğrafının ana sayfadaki salon kartında herkese açık görünmesine onay verdi. Onayını geri alırsa seçimi kaldıracağım.",
    secildi: "Kaydedildi. Fotoğraf, kuaförün kendi onayı da varsa kartta görünür.",
    kaldirildi: "Kaydedildi. Kartta salon adının baş harfi görünecek.",
    // Sahip ve berber ekranında aynı metin
    aydinlatmaBaslik: "Ana sayfa kartı aydınlatma metni",
    aydinlatma: [
      `Veri sorumlusu: Kuaför Randevun platformu. İletişim: ${ILETISIM_EPOSTA}`,
      "İşlenen veri: yalnız kuaförün fotoğrafı. Amaç: herkese açık ana sayfadaki salon kartında salonu tanıtmak. Kartta kuaförün adı gösterilmez.",
      "Hukuki sebep: açık rıza (KVKK m.5/1). Salon sahibinin işareti ve kuaförün kendi panel hesabından verdiği onay ayrı ayrı gerekir.",
      "Fotoğraf Supabase (Frankfurt/AB) üzerinde saklanır ve Cloudflare ağı üzerinden yayınlanır; bu yurt dışına aktarım demektir.",
      "Saklama: onay geri alınana, fotoğraf değişene, kuaför pasife alınana ya da panel hesabı kapanana kadar. Onayın verildiği ve geri alındığı an (kim, hangi metin sürümü) kayıt altında tutulur. Bu onay kayıtları yalnız gerektiği kadar saklanır: geri alınan ya da yenisiyle değişen kayıtlar 6 ay sonra silinir; hiçbir kayıt 2 yıldan uzun tutulmaz.",
      "Onay her zaman Hesabım sayfasından geri alınabilir; fotoğraf karttan en çok 5 dakika içinde kalkar. Salon sayfasındaki fotoğraf ayrı bir onaya bağlıdır ve bundan etkilenmez.",
      "Onay vermemek ya da onayı geri almak senin için hiçbir sonuç doğurmaz.",
      "Herkese açık yayında fotoğraf başkalarınca kopyalanabilir ya da arama motorlarının önbelleğinde bir süre kalabilir; bunlar bizim denetimimizde değildir.",
      "KVKK m.11 kapsamındaki hakların için yukarıdaki adrese yazabilirsin (en geç 30 gün içinde yanıtlanır). Panel hesabın kapandıysa onayını geri almak için de bu adrese e-posta gönder.",
    ],
    // Berberin Hesabım sayfası
    berberBaslik: "Ana sayfa kartında fotoğrafım",
    berberAciklama:
      "Salonun, fotoğrafını ana sayfadaki salon kartında göstermek isteyebilir. Bu isteğe bağlıdır; onay vermezsen fotoğrafın yalnız salon sayfasında görünür.",
    etkilemez: "Onay vermemen çalışma ilişkini etkilemez. Salon sahibi yalnız kartta fotoğraf görünüp görünmediğini görür; nedenini görmez.",
    berberSecildi: "Salonun seni kart fotoğrafı olarak seçti.",
    simdilikVerme: "Şimdilik onay verme",
    berberOnay:
      "Fotoğrafımın ana sayfadaki salon kartında herkese açık görünmesine onay veriyorum. Bu onayı istediğim zaman geri alabilirim.",
    onayGeriAl: "Onayımı geri al",
    berberOnayVar: "Onay verdin. Salonun seni seçerse fotoğrafın ana sayfa kartında görünür.",
    onayVerildi: "Onayın kaydedildi.",
    onayYok: "Kaydedildi. Fotoğrafın ana sayfa kartında görünmez (verilmiş onay varsa birkaç dakika içinde kalkar).",
    hata: {
      CARD_CONSENT: "Kart fotoğrafı için onay kutusunu işaretle.",
      PHOTO_REQUIRED: "Bu kuaförün fotoğrafı yok. Önce Kuaförler sayfasından fotoğraf yükle.",
      BARBER_NOT_FOUND: "Kuaför bulunamadı ya da pasif.",
      NOT_OWNER: "Bu işlemi yapma yetkin yok.",
    },
  },
} as const;

export type HataKodu = keyof typeof metin.hata;

export function hataMetni(kod: string | undefined): string {
  return kod && kod in metin.hata ? metin.hata[kod as HataKodu] : metin.hata.GENEL;
}
