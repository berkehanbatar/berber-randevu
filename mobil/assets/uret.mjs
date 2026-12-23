// Uygulama simgesi ve açılış görseli. Kökten: node mobil/assets/uret.mjs
// Kaynak: kaynak/ikon.jpg (Berke, Gemini, 2026-12-23). Site simgesi (public/ikon) ayrıdır, eski düz çizimdir.
import sharp from "sharp";
const k = "mobil/assets/", kaynak = k + "kaynak/ikon.jpg", N = 1024;
await sharp(kaynak).resize(N, N).removeAlpha().png().toFile(k + "icon.png"); // App Store: saydamlık yok
await sharp(k + "icon.png").resize(48).toFile(k + "favicon.png");

// Açılış görseli: direk zeminden kesilir. Zemin mavi, pirinç ve şerit sıcak renk: her satırda sıcak
// piksellerin en solu ve en sağı sınırdır. Cam kenarı zeminle aynı renk olduğu için gövdede sınır sabittir.
const { data } = await sharp(k + "icon.png").raw().toBuffer({ resolveWithObject: true });
const GOVDE = { ust: 320, alt: 765, sol: 403, sag: 621 };
const maske = Buffer.alloc(N * N);
for (let y = 0; y < N; y++) {
  let sol = N, sag = -1;
  for (let x = 330; x < 694; x++) {
    const i = (y * N + x) * 3;
    if (data[i] - data[i + 2] > 12) { sol = Math.min(sol, x); sag = Math.max(sag, x); }
  }
  if (y >= GOVDE.ust && y <= GOVDE.alt) { sol = Math.min(sol, GOVDE.sol); sag = Math.max(sag, GOVDE.sag); }
  if (sag - sol > 8) maske.fill(255, y * N + sol, y * N + sag + 1);
}
const alfa = await sharp(maske, { raw: { width: N, height: N, channels: 1 } }).median(5).blur(0.8).toColourspace("b-w").raw().toBuffer();
// İki adım: sharp aynı zincirde kırpmayı birleştirmeden ÖNCE uygular.
const kesik = await sharp(k + "icon.png").joinChannel(alfa, { raw: { width: N, height: N, channels: 1 } }).png().toBuffer();
await sharp(kesik).extract({ left: 82, top: 82, width: 860, height: 860 }).resize(640).png({ compressionLevel: 9 }).toFile(k + "splash-icon.png");
