import styles from "@/components/offer-redesign.module.css";
import Link from "next/link";
import type { Offer } from "@/lib/offers";

type OfferCardProps = {
  offer: Offer;
};

export function OfferCard({ offer }: OfferCardProps) {
  const isMembership = offer.slug === "monthly-membership";

  return (
    <article className={styles.offerCard}>
      <div
        className={styles.offerPhoto}
        style={{
          backgroundImage: `linear-gradient(180deg, rgba(76,58,48,0.04), rgba(76,58,48,0.18)), url('${offer.image}')`,
        }}
      />
      <div className={styles.offerBody}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={styles.label}>
            {offer.category}
          </span>
          <span className={styles.priceBadge}>
            {offer.priceLabel}
          </span>
        </div>
        <div>
          <h2 className="display-card-title">
            {offer.name}
          </h2>
          <p className="mt-3 text-[var(--color-muted)]">{offer.description}</p>
        </div>
        <p className={styles.audience}>
          {offer.audience}
        </p>
        <ul className="grid gap-2 text-[0.96rem] text-[var(--color-muted)]">
          {offer.features.map((feature) => (
            <li key={feature} className="flex gap-3">
              <span className={styles.bullet} />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
        {isMembership ? (
          <form action="/api/checkout" method="post">
            <input type="hidden" name="slug" value={offer.slug} />
            <button type="submit" className="button-pill">
              {offer.cta}
            </button>
          </form>
        ) : (
          <Link
            href={offer.href}
            className="button-pill"
          >
            {offer.cta}
          </Link>
        )}
      </div>
    </article>
  );
}
