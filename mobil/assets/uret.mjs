// Uygulama simgesi ve açılış görseli (public/ikon/ikon-512.png ile aynı çizim). Kökten: node mobil/assets/uret.mjs
import sharp from "sharp";
const serit = [-1, 0, 1, 2, 3, 4].map((i) => `<path d="M206 ${145 + i * 64} L306 ${112.5 + i * 64} v32 L206 ${177 + i * 64}z" fill="#b3261e"/>`).join("");
const direk = `<circle cx="256" cy="80" r="18" fill="#d4a24c"/><clipPath id="c"><rect x="206" y="128" width="100" height="256" rx="8"/></clipPath><g clip-path="url(#c)"><rect x="206" y="128" width="100" height="256" fill="#f6f6f3"/>${serit}</g><rect x="188" y="96" width="136" height="36" rx="11" fill="#d4a24c"/><rect x="188" y="380" width="136" height="36" rx="11" fill="#d4a24c"/>`;
const svg = (g, kutu) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${kutu}">${g}</svg>`);
const k = "mobil/assets/";
await sharp(svg(`<rect width="512" height="512" fill="#1c2733"/><g transform="translate(-39 -23) scale(1.15)">${direk}</g>`, "0 0 512 512")).flatten({ background: "#1c2733" }).png().toFile(k + "icon.png"); // App Store: saydamlık yok
await sharp(svg(direk, "56 48 400 400")).png().toFile(k + "splash-icon.png");
await sharp(k + "icon.png").resize(48).toFile(k + "favicon.png");
