import Image from "next/image";
export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return <Image src="/brand/logo-full.png" alt="متجرك Matjark" width={compact ? 150 : 200} height={compact ? 60 : 80} loading="eager" className={compact ? "h-12 w-auto object-contain" : "h-16 w-auto object-contain"} />;
}
