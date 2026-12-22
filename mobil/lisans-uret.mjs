// Uygulamaya giren açık kaynak paketlerin lisans metinlerini toplar: src/lisanslar.json
// Paket eklenince/güncellenince: node lisans-uret.mjs   (iOS paketinin kaynak haritasından okur)
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CIKTI = "dist-lisans";
execSync(`npx expo export --platform ios --source-maps --output-dir ${CIKTI}`, { stdio: "ignore" });
const haritalar = fs.readdirSync(CIKTI, { recursive: true }).map(String).filter((f) => f.endsWith(".map"));
if (!haritalar.length) throw new Error("kaynak haritası yok");
const kokler = new Set();
for (const h of haritalar) {
  for (const s of JSON.parse(fs.readFileSync(path.join(CIKTI, h), "utf8")).sources) {
    const m = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(s.replaceAll("\\", "/"));
    if (m) kokler.add(m[1].slice(m[1].indexOf("node_modules/")));
  }
}
// Yalnız yerel kodu olan modüller JS paketinde görünmeyebilir: doğrudan bağımlılıklar da eklenir.
for (const ad of Object.keys(JSON.parse(fs.readFileSync("package.json", "utf8")).dependencies)) kokler.add(`node_modules/${ad}`);

// Pakette lisans dosyası yoksa standart MIT metni, paketin bildirdiği sahibiyle.
const MIT = (sahip) => `MIT License

Copyright (c) ${sahip}

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;

const ISC = (sahip) => `ISC License

Copyright (c) ${sahip}

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`;

const gruplar = new Map(); // lisans metni -> paket adları
for (const k of [...kokler].sort()) {
  if (!fs.existsSync(`${k}/package.json`)) continue;
  const p = JSON.parse(fs.readFileSync(`${k}/package.json`, "utf8"));
  if (!p.name || !p.version) continue;
  const dosya = fs.readdirSync(k).find((f) => /^(licen[sc]e|copying)(\.|$|-)/i.test(f));
  const tur = typeof p.license === "string" ? p.license : (p.license?.type ?? "");
  const yazar = typeof p.author === "string" ? p.author : (p.author?.name ?? "");
  const sahibi = yazar.replace(/\s*[<(].*$/, "") || `${p.name} contributors`;
  const metin = dosya ? fs.readFileSync(`${k}/${dosya}`, "utf8").replaceAll("\r\n", "\n").trim() : tur === "MIT" ? MIT(sahibi) : tur === "ISC" ? ISC(sahibi) : "";
  if (!metin) throw new Error(`lisans bulunamadı: ${p.name}`);
  gruplar.set(metin, [...new Set([...(gruplar.get(metin) ?? []), p.name])]);
}
const liste = [...gruplar].map(([metin, paketler]) => ({ paketler, metin })).sort((a, b) => a.paketler[0].localeCompare(b.paketler[0]));
fs.writeFileSync("src/lisanslar.json", JSON.stringify(liste, null, 1) + "\n");
fs.rmSync(CIKTI, { recursive: true });
const yetersiz = liste.filter((l) => l.metin.length < 200).flatMap((l) => l.paketler);
console.log(`${liste.length} metin, ${liste.reduce((t, l) => t + l.paketler.length, 0)} paket, ${Math.round(fs.statSync("src/lisanslar.json").size / 1024)} KB; dosyasız: ${yetersiz.join(", ") || "yok"}`);
