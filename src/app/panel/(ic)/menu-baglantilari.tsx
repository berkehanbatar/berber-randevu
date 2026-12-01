"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

// Etkin sayfa aria-current ile işaretlenir; mobilde yana kayan menüde etkin öğe görünür alana getirilir.
export function MenuBaglantilari({ baglantilar }: { baglantilar: { href: string; ad: string }[] }) {
  const yol = usePathname();
  const etkin = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    etkin.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [yol]);
  return baglantilar.map((b) => {
    const aktif = b.href === "/panel" ? yol === "/panel" : yol === b.href || yol.startsWith(`${b.href}/`);
    return (
      <Link
        key={b.href}
        ref={aktif ? etkin : undefined}
        href={b.href}
        aria-current={aktif ? "page" : undefined}
        className={cn(
          "flex min-h-11 shrink-0 items-center border-b-2 px-3 hover:text-foreground",
          aktif ? "border-vurgu font-medium text-foreground" : "border-transparent text-muted-foreground",
        )}
      >
        {b.ad}
      </Link>
    );
  });
}
