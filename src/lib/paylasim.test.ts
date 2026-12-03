import { describe, expect, it } from "vitest";
import { googleTakvimAdresi, icsMetni, whatsappAdresi, whatsappNumarasi, type TakvimRandevusu } from "@/lib/paylasim";

const r: TakvimRandevusu = {
  kimlik: "11111111-2222-3333-4444-555555555555",
  baslik: "Berber randevusu – Demo Berber",
  aciklama: "Saç, Sakal; Berber: Mehmet",
  konum: "Moda Cad. 1, Kadıköy",
  baslangic: "2026-12-02T11:30:00.000Z",
  bitis: "2026-12-02T12:00:00.000Z",
};

describe("icsMetni", () => {
  const ics = icsMetni(r, new Date("2026-12-01T10:00:00Z"));

  it("UTC saatleri, 1 saat önce hatırlatma ve CRLF satır sonu içerir", () => {
    expect(ics).toContain("DTSTART:20261202T113000Z\r\n");
    expect(ics).toContain("DTEND:20261202T120000Z\r\n");
    expect(ics).toContain("TRIGGER:-PT1H");
    expect(ics).toContain("TRIGGER:-PT15M");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toMatch(/\n/);
  });

  it("virgül ve noktalı virgülü kaçırır", () => {
    expect(ics).toContain("DESCRIPTION:Saç\\, Sakal\\; Berber: Mehmet");
    expect(ics).toContain("LOCATION:Moda Cad. 1\\, Kadıköy");
  });

  it("uzun satırları 75 baytta katlar, Türkçe karakteri bölmez", () => {
    const uzun = icsMetni({ ...r, aciklama: "ğüşiöç".repeat(30) });
    const enc = new TextEncoder();
    for (const satir of uzun.split("\r\n")) expect(enc.encode(satir).length).toBeLessThanOrEqual(75);
    const acilmis = uzun.replace(/\r\n /g, "");
    expect(acilmis).toContain("ğüşiöç".repeat(30));
  });

  it("konum yoksa LOCATION satırı yok", () => {
    expect(icsMetni({ ...r, konum: null })).not.toContain("LOCATION");
  });
});

describe("googleTakvimAdresi", () => {
  it("tarih aralığını ve metinleri kodlar", () => {
    const u = new URL(googleTakvimAdresi(r));
    expect(u.hostname).toBe("calendar.google.com");
    expect(u.searchParams.get("dates")).toBe("20261202T113000Z/20261202T120000Z");
    expect(u.searchParams.get("location")).toBe("Moda Cad. 1, Kadıköy");
  });
});

describe("whatsappNumarasi", () => {
  it("cep numarasını wa.me biçimine çevirir", () => {
    expect(whatsappNumarasi("0532 123 45 67")).toBe("905321234567");
    expect(whatsappNumarasi("+90 532 123 4567")).toBe("905321234567");
  });
  it("sabit hat ve geçersiz numarada null", () => {
    expect(whatsappNumarasi("0216 123 45 67")).toBeNull();
    expect(whatsappNumarasi("123")).toBeNull();
    expect(whatsappNumarasi(null)).toBeNull();
  });
});

describe("whatsappAdresi", () => {
  it("mesajı kodlar; numara yoksa kişi seçtirir", () => {
    expect(whatsappAdresi("905321234567", "Merhaba & selam")).toBe("https://wa.me/905321234567?text=Merhaba%20%26%20selam");
    expect(whatsappAdresi(null, "a")).toBe("https://wa.me/?text=a");
  });
});
