import Link from "next/link";
import { site } from "@/lib/site";

const footerLinks = [
  { label: "Gift Certificate", href: site.links.giftCertificate },
  { label: "Instagram", href: site.social.instagram },
  { label: "Email Updates", href: site.links.emailUpdates },
  { label: "Send a Message", href: site.links.contact },
  { label: "Member Login", href: site.links.login },
] as const;

const legalLinks = [
  { label: "Privacy", href: site.links.privacyPolicy },
  { label: "Terms", href: site.links.terms },
  { label: "Refunds", href: site.links.refundPolicy },
] as const;

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-grid">
          <div className="flex flex-col items-center gap-3 text-center md:items-start md:text-left">
            <div className="flex items-center gap-3">
              <img
                src="/homepage-images/hand-logo.png"
                alt={`${site.name} logo`}
                className="h-9 w-9 rounded-full object-cover opacity-90"
              />
              <div>
                <strong className="block">
                  {site.name}
                </strong>
                <span className="block text-[0.86rem]">{site.subtitle}</span>
              </div>
            </div>
            <p className="max-w-[28rem] text-[0.9rem] leading-relaxed">
              Patchogue, NY and remote healing sessions.
            </p>
          </div>

          <div className="site-footer-links">
            {footerLinks.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                target={item.href.startsWith("http") ? "_blank" : undefined}
                rel={item.href.startsWith("http") ? "noreferrer" : undefined}
                className="transition-colors hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="site-footer-legal">
          <span>98 Medford Ave, Patchogue, NY 11772</span>
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
            {legalLinks.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="transition-colors hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
