import Image from "next/image";

const placements = [
  "left-3 top-3",
  "right-3 top-3",
  "bottom-3 left-3",
  "bottom-3 right-3",
  "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
] as const;
const patterns = [[0, 2, 3], [1, 3, 4], [2, 0, 1], [3, 1, 4], [4, 0, 2]] as const;

function placementFor(seed: string) {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  return patterns[hash % patterns.length].map((index) => placements[index]);
}

/** Three transparent brand marks positioned differently for each product photo. */
export function WatermarkOverlay({ seed = "", compact = false, className = "" }: { seed?: string; compact?: boolean; className?: string }) {
  return <>{placementFor(seed).map((placement, index) => <span key={`${placement}-${index}`} aria-hidden="true" className={`pointer-events-none absolute z-10 flex items-center justify-center opacity-75 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] ${compact ? "w-[15%] min-w-5 max-w-8" : "w-[16%] min-w-9 max-w-20"} ${placement} ${className}`}>
    <Image src="/brand/matjark-watermark.png" alt="" width={284} height={113} className="h-auto w-full object-contain" />
  </span>)}</>;
}
