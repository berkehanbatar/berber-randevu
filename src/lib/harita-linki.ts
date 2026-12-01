// Salon konumu için Google Haritalar paylaşım linki (migration 23 salons_maps_url_chk ve
// panel_set_salon_location ile AYNI kural; asıl denetim veritabanında).
// - Yalnız https ve Google Haritalar alan adları; alan adından hemen sonra yol gelmeli
//   (google.com.evil.tr, maps.app.goo.gl.evil.com, maps.google.com@evil.com reddedilir).
// - maps.google.com yalnız kök ("/?q=..") ya da "/maps"; www.google.com(.tr) / google.com(.tr)
//   yalnız "/maps"; kısa linkler yalnız [A-Za-z0-9_-]{4,} kimliği ve ardından ? # ya da son.
// - Yolda ".." ve %2e/%2f/%5c (harf duyarsız) yasak (açık yönlendirme / yol kaçışı).
// - Boşluk, kontrol karakteri, ters bölü ve unicode boşluk/biçim karakterleri yasak.
// Bağımlılıksız tutulur: supabase/tests/m23_konum_test.mjs bu dosyayı doğrudan içe aktarır
// (Node tür ayıklama); yalnız silinebilir TS sözdizimi kullan.
const HARITA_LINKI =
  /^https:\/\/(maps\.app\.goo\.gl\/[A-Za-z0-9_-]{4,}([?#]|$)|goo\.gl\/maps\/[A-Za-z0-9_-]{4,}([?#]|$)|(www\.)?google\.com(\.tr)?\/maps([/?#]|$)|maps\.google\.com\/(maps)?([/?#]|$))/;
const YASAK_KARAKTER = /[\s\p{Cc}\\\u00A0\u1680\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\uFEFF]/u;
export function haritaLinkiGecerli(link: string): boolean {
  return (
    link.length <= 500 &&
    !YASAK_KARAKTER.test(link) &&
    !link.includes("..") &&
    !/%(2e|2f|5c)/i.test(link) &&
    HARITA_LINKI.test(link)
  );
}
