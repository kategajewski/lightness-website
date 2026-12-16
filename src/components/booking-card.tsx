import styles from "@/components/offer-redesign.module.css";
import Link from "next/link";
import { booking } from "@/lib/site";

export function BookingCard() {
  return (
    <div className={styles.bookingFeature}>
      <span className={styles.label}>
        Monthly Membership
      </span>
      <h2 className="display-section-title">
        Ongoing support with a steady monthly rhythm of care.
      </h2>
      <p className="mt-4 max-w-[42rem] text-[var(--color-muted)]">
        {booking.primaryDescription}
      </p>
      <div className={styles.actions}>
        <Link href={booking.primaryHref} className="button-pill">
          {booking.primaryLabel}
        </Link>
        {booking.secondaryOptions.map((option) => (
          <Link
            key={option.label}
            href={option.href}
            target={option.href.startsWith("http") ? "_blank" : undefined}
            rel={option.href.startsWith("http") ? "noreferrer" : undefined}
            className="button-pill button-pill-secondary"
          >
            {option.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
