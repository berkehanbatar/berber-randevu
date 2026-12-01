// Ana sayfa ikon seti. 24 × 24, 1,5 px kontur, yuvarlak uç, currentColor.
// Dekor: ekran okuyucudan gizli. Her çizgi ayrı <path> (DrawSVG için tek parçalı yollar).

type Ozellik = { className?: string; kalinlik?: number };

function Kok({ className, kalinlik = 1.5, children }: Ozellik & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={kalinlik}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  );
}

// Makas: iki bıçak ayrı grup, pivot (12,12).
export function MakasIkonu({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <g data-makas-bicak="ust" className="as-makas-bicak">
        <circle cx="5.2" cy="17.9" r="2.4" />
        <path d="M7.2 16.2 L21 4.2" />
      </g>
      <g data-makas-bicak="alt" className="as-makas-bicak">
        <circle cx="5.2" cy="6.1" r="2.4" />
        <path d="M7.2 7.8 L21 19.8" />
      </g>
    </svg>
  );
}

export function UsturaIkonu({ className, kalinlik }: Ozellik) {
  return (
    <Kok className={className} kalinlik={kalinlik}>
      <path d="M4 6 L19 14.5 L17.5 17 L5.5 9.5 Q3.5 8.2 4 6 Z" />
      <path d="M17.5 17 L21 21" />
      <path d="M17.6 14.6 L18.6 16.4" />
    </Kok>
  );
}

export function TarakIkonu({ className, kalinlik }: Ozellik) {
  return (
    <Kok className={className} kalinlik={kalinlik}>
      <path d="M3 4.5 H21 V9.5 H3 Z" />
      <path d="M5.5 9.5 V19" />
      <path d="M9 9.5 V19" />
      <path d="M12.5 9.5 V19" />
      <path d="M16 9.5 V19" />
      <path d="M19.5 9.5 V19" />
    </Kok>
  );
}

export function TakvimIkonu({ className, kalinlik }: Ozellik) {
  return (
    <Kok className={className} kalinlik={kalinlik}>
      <path d="M4 6 H20 V20 H4 Z" />
      <path d="M4 10.5 H20" />
      <path d="M8 3.5 V8" />
      <path d="M16 3.5 V8" />
      <path d="M9 15.5 L11.2 17.7 L15.2 13.4" />
    </Kok>
  );
}

export function KoltukIkonu({ className, kalinlik }: Ozellik) {
  return (
    <Kok className={className} kalinlik={kalinlik}>
      <path d="M8.5 3 H15.5 V8 H8.5 Z" />
      <path d="M7 8 H17 V15 H7 Z" />
      <path d="M3.5 12 H7 V17 H3.5 Z" />
      <path d="M17 12 H20.5 V17 H17 Z" />
      <path d="M5 17 H19" />
      <path d="M12 17 V20.5" />
      <path d="M8 21 H16" />
    </Kok>
  );
}

export function OkIkonu({ className, kalinlik }: Ozellik) {
  return (
    <Kok className={className} kalinlik={kalinlik ?? 2}>
      <path d="M4 12 H19" />
      <path d="M13 6 L19 12 L13 18" />
    </Kok>
  );
}
