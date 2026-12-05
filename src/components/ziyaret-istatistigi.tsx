"use client";

import { useEffect } from "react";

// Cloudflare Web Analytics: çerezsiz, kimliksiz sayfa görüntüleme sayımı. Belirteç gizli değil
// (sayfa HTML'inde görünür). Yalnız canlı alan adında ve herkese açık sayfalarda yüklenir:
// /panel (salon içi) ve /randevu/<jeton> (adres jeton içerir) asla ölçülmez.
// spa:false: betik yalnız ilk yüklemeyi sayar; sayfa içi geçişleri (ör. salon sayfasından
// randevu bağlantısına) izlemez, böylece jetonlu adres hiç gönderilmez.
const BELIRTEC = "e3331604faee4d0eb4e34ffd4962e05b";
const ALAN_ADI = "kuaforrandevun.com";

export function ZiyaretIstatistigi() {
  useEffect(() => {
    const { hostname, pathname } = window.location;
    if (hostname !== ALAN_ADI) return;
    if (/^\/(panel|randevu)(\/|$)/.test(pathname)) return;
    if (document.querySelector("script[data-cf-beacon]")) return;
    const betik = document.createElement("script");
    betik.defer = true;
    betik.src = "https://static.cloudflareinsights.com/beacon.min.js";
    betik.dataset.cfBeacon = JSON.stringify({ token: BELIRTEC, spa: false });
    document.body.appendChild(betik);
  }, []);
  return null;
}
