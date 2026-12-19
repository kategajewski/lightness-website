// Update this content each zodiac season. Keep /a-little-light unchanged so
// printed gift-bag cards and their QR code can be reused.
export const seasonalNote = {
  title: "Capricorn Season Blessings ♡",
  welcome: [
    "Thank you for blessing The Lightness Of Being with your visit.",
    "We are so happy you’re here and always look forward to welcoming you back.",
  ],
  introduction:
    "It's Capricorn season, which also happens to be my birthday season! To celebrate, I've handpicked a few of my favorite things to share with you.",
  gifts:
    "Your Sacred Rebels Oracle card comes from one of my absolute favorite oracle decks, offering beautiful guidance for living creatively, courageously and authentically. Your Green Aventurine star is a little symbol of growth, abundance and new possibilities, serving as a reminder to keep reaching for your dreams. And of course, a little chocolate because life deserves to be savored!",
  oracleNote: {
    label: "A little note about your oracle card:",
    message:
      "The messages in this deck are beautifully detailed. You can look up your card's name along with “Sacred Rebels Oracle” on Google to explore its meaning. If you have trouble finding it, please reach out to me! I'm more than happy to share the full message with you.",
  },
  blessing:
    "May Capricorn season remind you of how far you've come while inspiring you to dream about all that is still possible. May you have the courage to pursue what lights you up, the patience to honor your own timing and the wisdom to know when to rest.",
  encouragement:
    "Dream big. Take your time. Invest in yourself. Celebrate the little victories. Give yourself permission to be both a masterpiece and a work in progress.",
  closing: "Remember to enjoy the beautiful life you're working so hard to create.",
  signoff: "Love & Blessings,",
  signature: "Kate & The Lightness Of Being",
  invitation: {
    title: "Until we meet again…",
    message:
      "If your visit brought a little more light into your life, we'd love to hear about your experience. Your kind words help others find their way to The Lightness Of Being.",
    review: { title: "Share a Little Light", label: "Leave a review" },
    booking: { title: "Make Time for You", label: "Book your next session" },
  },
} as const;

// Public Google review form, verified against the Patchogue studio listing.
// The older site.social.googleReviews value points to the owner dashboard.
export const guestReviewUrl =
  "https://search.google.com/local/writereview?placeid=ChIJC6gm6uRJ6IkRuCwbr4QYA1E";
