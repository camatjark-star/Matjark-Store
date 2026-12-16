type SocialPlatform = "TikTok" | "Facebook" | "Instagram";

export function SocialLinks({
  variant = "icons",
  links: configuredLinks,
}: {
  variant?: "icons" | "cards";
  links?: { facebook: string; instagram: string; tiktok: string };
}) {
  const links: { name: SocialPlatform; href: string }[] = [
    ...(configuredLinks?.facebook ? [{ name: "Facebook" as const, href: configuredLinks.facebook }] : []),
    ...(configuredLinks?.instagram ? [{ name: "Instagram" as const, href: configuredLinks.instagram }] : []),
    ...(configuredLinks?.tiktok ? [{ name: "TikTok" as const, href: configuredLinks.tiktok }] : []),
  ];
  return (
    <nav aria-label="روابط التواصل الاجتماعي" className={variant === "cards" ? "grid gap-2 sm:grid-cols-3" : "flex items-center gap-2"}>
      {links.map(({ name, href }) => (
        <a
          key={name}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={name}
          title={name}
          className={variant === "cards"
            ? "inline-flex min-h-12 items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-sm font-bold transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)]"
            : "inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface-raised)] text-[var(--ink)] transition hover:border-[var(--brand-orange)] hover:text-[var(--brand-orange)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-orange)]"}
        >
          <SocialIcon platform={name} />
          {variant === "cards" ? <span>{name}</span> : <span className="sr-only">{name}</span>}
        </a>
      ))}
    </nav>
  );
}

function SocialIcon({ platform }: { platform: SocialPlatform }) {
  if (platform === "Facebook") {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M13.5 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.4-.1-2.6-.1-2.6 0-4.4 1.6-4.4 4.5v2.1H7v3.2h2.8V21h3.7Z" /></svg>;
  }
  if (platform === "Instagram") {
    return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.7" r=".9" fill="currentColor" stroke="none"/></svg>;
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M19.6 8.1a7.4 7.4 0 0 1-4.3-1.4v7.1a5.8 5.8 0 1 1-5-5.7v3.7a2.2 2.2 0 1 0 1.6 2.1V2.5h3.4c.2 2 1.5 3.6 3.4 4.1.3.1.6.1.9.2v1.3Z" /></svg>;
}
