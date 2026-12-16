"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { primaryNavigation, site } from "@/lib/site";

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const menuButton = useRef<HTMLButtonElement>(null);
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <Link href={site.links.home} className="site-brand" onClick={() => setMenuOpen(false)}>
          <img src="/homepage-images/hand-logo.png" alt={`${site.name} logo`} className="site-brand-logo" width="88" height="88" />
          <span className="site-brand-copy">
            <span className="site-brand-name">{site.name}</span>
            <span className="site-brand-subtitle">{site.subtitle}</span>
          </span>
        </Link>
        <button ref={menuButton} type="button" className="site-menu-toggle" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(!menuOpen)}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">
            {menuOpen ? <path d="m5 5 14 14M5 19 19 5" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
          </svg>
        </button>
        <nav id="primary-navigation" className="site-navigation" data-open={menuOpen} onKeyDown={(event) => { if (event.key === "Escape") { setMenuOpen(false); menuButton.current?.focus(); } }}>
          {primaryNavigation.map((item) => (
            <Link key={item.label} href={item.href} aria-current={pathname === item.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>{item.label}</Link>
          ))}
          <Link href={site.links.login} aria-current={pathname === site.links.login ? "page" : undefined} onClick={() => setMenuOpen(false)}>Login</Link>
        </nav>
      </div>
    </header>
  );
}
