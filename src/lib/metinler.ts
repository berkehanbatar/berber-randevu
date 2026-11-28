// Sitedeki tüm Türkçe metinler burada toplanır (i18n katmanı yok).

// KVKK metin sürümleri: metin değişirse sürümü artır (consents kaydına bu sürümler yazılır).
// Randevu verisi sözleşmenin ifası (KVKK m.5/2-c) ile işlenir, açık rıza istenmez;
// müşterinin aydınlatma metnini okuduğunu onayladığı kutu kayıt altına alınır.
export const ONAY_SURUMU = "aydinlatma-okundu-2026-11-29";
export const AYDINLATMA_SURUMU = "aydinlatma-2026-11-29b";
export const ILETISIM_EPOSTA = "berkehanbtr@gmail.com";

export const metin = {
  site: {
    ad: "Berber Randevu",
    aciklama: "Şehrindeki berberlerden kolayca randevu al.",
  },
  genel: {
    yukleniyor: "Yükleniyor…",
    geri: "Geri",
    devam: "Devam",
    anaSayfa: "Ana sayfa",
    aydinlatmaLink: "KVKK Aydınlatma Metni",
  },
  liste: {
    baslik: "Salonlar",
    bos: "Henüz listelenen salon yok.",
    randevuAl: "Randevu al",
  },
  salon: {
    hizmetler: "Hizmetler",
    berberler: "Berberler",
    dakika: (dk: number) => `${dk} dk`,
    randevuAl: "Randevu al",
    bulunamadi: "Salon bulunamadı.",
  },
  akis: {
    baslik: "Randevu al",
    adimHizmet: "Hizmet seç",
    adimBerber: "Berber seç",
    farkEtmez: "Fark etmez",
    farkEtmezAciklama: "Uygun olan herhangi bir berber",
    adimSaat: "Gün ve saat seç",
    saatYok: "Bu gün için boş saat yok. Başka bir gün seç.",
    adimBilgi: "Bilgilerin",
    ad: "Ad soyad",
    telefon: "Cep telefonu",
    telefonIpucu: "Örn. 0532 123 45 67",
    eposta: "E-posta",
    epostaIpucu: "Onay ve iptal bağlantısı bu adrese gönderilir.",
    kisaAydinlatma:
      "Ad, telefon ve e-posta bilgin yalnız randevun için kullanılır ve sadece bu salonla paylaşılır.",
    rizaOnay: "Kişisel verilerimin işlenmesine ilişkin aydınlatma metnini okudum.",
    aydinlatmaOkudum: "Aydınlatma metnini oku",
    gonder: "Randevuyu onayla",
    gonderiliyor: "Gönderiliyor…",
    ozet: "Özet",
    berber: "Berber",
    hizmet: "Hizmet",
    zaman: "Zaman",
    dogrulamaBekleniyor: "Güvenlik doğrulaması bekleniyor…",
  },
  yonet: {
    basarili: "Randevun alındı!",
    epostaGitti: "Onay e-postası gönderildi. Bu sayfanın bağlantısını sakla; randevunu buradan iptal edebilir ya da değiştirebilirsin.",
    baslik: "Randevun",
    durum: {
      confirmed: "Onaylandı",
      cancelled: "İptal edildi",
      completed: "Tamamlandı",
      no_show: "Gelinmedi",
    },
    iptalEt: "Randevuyu iptal et",
    iptalOnay: "Randevuyu iptal etmek istediğine emin misin?",
    evetIptal: "Evet, iptal et",
    vazgec: "Vazgeç",
    iptalEdildi: "Randevun iptal edildi.",
    degistir: "Saati değiştir",
    degistirKaydet: "Yeni saati kaydet",
    degisti: "Randevun güncellendi. Yeni bağlantı e-postana gönderildi; eski bağlantı artık çalışmaz.",
    degistirilemez: "Bu randevu artık değiştirilemez.",
    bulunamadi: "Randevu bulunamadı. Bağlantı eski ya da hatalı olabilir.",
    adres: "Adres",
    salon: "Salon",
    durumEtiket: "Durum",
    telefon: "Telefon",
  },
  hata: {
    INVALID_NAME: "Ad soyad 2-100 karakter olmalı.",
    INVALID_PHONE: "Geçerli bir Türkiye telefon numarası gir.",
    INVALID_EMAIL: "Geçerli bir e-posta adresi gir.",
    CONSENT_REQUIRED: "Devam etmek için aydınlatma metnini okuduğunu onayla.",
    SERVICE_NOT_FOUND: "Hizmet bulunamadı.",
    TOO_MANY_APPOINTMENTS: "Bu numarayla bu salonda en çok 3 ileri tarihli randevu alınabilir.",
    SLOT_TAKEN: "Bu saat az önce doldu. Lütfen başka bir saat seç.",
    NOT_FOUND: "Randevu bulunamadı.",
    NOT_CHANGEABLE: "Bu randevu artık değiştirilemez.",
    DOGRULAMA: "Güvenlik doğrulaması başarısız. Sayfayı yenileyip tekrar dene.",
    GENEL: "Bir sorun oluştu. Lütfen tekrar dene.",
  },
  eposta: {
    onayKonu: (salon: string) => `Randevun onaylandı – ${salon}`,
    degisiklikKonu: (salon: string) => `Randevun güncellendi – ${salon}`,
    iptalKonu: (salon: string) => `Randevun iptal edildi – ${salon}`,
    selam: (ad: string) => `Merhaba ${ad},`,
    onayGovde: "Randevun oluşturuldu:",
    degisiklikGovde: "Randevun güncellendi. Yeni bilgiler:",
    iptalGovde: "Randevun iptal edildi:",
    yonetLink: "Randevunu görmek, iptal etmek ya da değiştirmek için:",
    imza: "Berber Randevu",
  },
  aydinlatma: {
    baslik: "KVKK Aydınlatma Metni",
    // TASLAK: yayına almadan önce hukuki gözden geçirme gerekir.
    paragraflar: [
      `Veri sorumlusu: Berber Randevu platformu. İletişim: ${ILETISIM_EPOSTA}`,
      "Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) kapsamında, randevu aldığında kişisel verilerinin nasıl işlendiğini açıklar.",
      "İşlenen veriler: ad soyad, cep telefonu ve e-posta adresi ile randevu bilgileri (salon, hizmet, berber, tarih-saat). Başka kişisel veri toplanmaz; IP adresi, konum veya tarayıcı bilgisi veritabanımıza kaydedilmez.",
      "Amaç: randevunun oluşturulması, salona iletilmesi, onay/hatırlatma/iptal bildirimlerinin e-postayla gönderilmesi ve aynı numarayla aşırı randevu alınmasının önlenmesi.",
      "Hukuki sebep: talep ettiğin randevu hizmetinin kurulması ve ifası (KVKK m.5/2-c); kötüye kullanımın önlenmesi için meşru menfaat (KVKK m.5/2-f).",
      "Aktarım: veriler yalnız randevu aldığın salonla paylaşılır. Barındırma (Supabase, Frankfurt/AB), e-posta gönderimi (Resend, ABD) ve güvenlik doğrulaması (Cloudflare Turnstile, ABD) için hizmet sağlayıcılar kullanılır; bu sağlayıcılar verileri yurt dışında işleyebilir. Yurt dışı aktarım KVKK m.9'daki şartlar çerçevesinde yapılır. Turnstile, otomatik saldırıları ayırt etmek için IP adresini ve tarayıcı bilgisini Cloudflare'e iletir.",
      "Saklama süresi: randevu bilgileri randevu tarihinden itibaren en çok 2 yıl saklanır, sonra kişisel veriler anonimleştirilir.",
      "Çerezler: site analitik veya reklam çerezi kullanmaz. Kötüye kullanımı önlemek için Cloudflare Turnstile güvenlik doğrulaması kullanılır.",
      `Hakların (KVKK m.11): verilerinin işlenip işlenmediğini öğrenme, bilgi isteme, düzeltme, silme ve itiraz dahil haklarını kullanmak için ${ILETISIM_EPOSTA} adresine yazabilirsin. Başvurun en geç 30 gün içinde sonuçlandırılır. Randevunu dilediğin zaman e-postadaki bağlantıdan iptal edebilirsin.`,
    ],
  },
} as const;

export type HataKodu = keyof typeof metin.hata;

export function hataMetni(kod: string | undefined): string {
  return kod && kod in metin.hata ? metin.hata[kod as HataKodu] : metin.hata.GENEL;
}
