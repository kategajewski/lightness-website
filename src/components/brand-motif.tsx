type MotifProps = { className?: string };

const flowerCenters = [
  [100, 100], [130, 100], [115, 125.98], [85, 125.98],
  [70, 100], [85, 74.02], [115, 74.02], [160, 100],
  [145, 125.98], [130, 151.96], [100, 151.96], [70, 151.96],
  [55, 125.98], [40, 100], [55, 74.02], [70, 48.04],
  [100, 48.04], [130, 48.04], [145, 74.02],
];

export function FlowerOfLife({ className }: MotifProps) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="0.85" aria-hidden="true" focusable="false">
      {flowerCenters.map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="30" />)}
      <circle cx="100" cy="100" r="91" />
    </svg>
  );
}

export function BrandIcon({ kind, className }: MotifProps & { kind: "sun" | "moon" | "flower" }) {
  if (kind === "flower") return <FlowerOfLife className={className} />;
  return (
    <svg className={className} viewBox="0 0 60 60" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true" focusable="false">
      {kind === "sun" ? <>
        <circle cx="30" cy="30" r="11" />
        <path d="M30 3v10m0 34v10M3 30h10m34 0h10M11 11l7 7m24 24 7 7M11 49l7-7m24-24 7-7M19 5l4 10m14 30 4 10M5 19l10 4m30 14 10 4M5 41l10-4m30-14 10-4M19 55l4-10M37 15l4-10" />
      </> : <path d="M39 8a23 23 0 1 0 13 37A25 25 0 0 1 39 8Z" />}
    </svg>
  );
}
