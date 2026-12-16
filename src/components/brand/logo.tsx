import Image from "next/image";
export function BrandLogo({ compact = false, src, alt = "متجرك Matjark" }: { compact?: boolean; src?: string; alt?: string }) {
  const localOrHttps = src?.startsWith("/") || src?.startsWith("https://");
  const logoSrc = localOrHttps && src ? src : "/brand/logo-full.png";
  return <Image src={logoSrc} alt={alt} width={compact ? 150 : 200} height={compact ? 60 : 80} loading="eager" className={compact ? "h-12 w-auto object-contain" : "h-16 w-auto object-contain"} />;
}
