import "server-only";
import { createHash } from "node:crypto";

type Lesson = { slug: string; title: string; videoId: string; duration: string };
type CourseModule = { date: string; releaseAt: string; title: string; lessons: Lesson[] };

// Live-call recordings belong to this cohort, separately from Sunday lessons.
export const reikiRisingReplays: CourseModule[] = [
  {
    date: "September 30, 2026",
    releaseAt: "2026-10-02T00:00:00-04:00",
    title: "Opening Class Replay",
    lessons: [{
      slug: "live-call-2026-09-30",
      title: "September 30: Opening Class Replay",
      videoId: "5c5fa972-1d82-48e5-9ec1-2aa69818ff89",
      duration: "1 hour 13 minutes",
    }],
  },
  {
    date: "October 7, 2026",
    releaseAt: "2026-10-08T00:00:00-04:00",
    title: "Week 2 Class Replay",
    lessons: [{
      slug: "live-call-2026-10-07",
      title: "October 7: Week 2 Class Replay",
      videoId: "b1c84f74-8a47-4412-b632-7eec273b7055",
      duration: "49 minutes 31 seconds",
    }],
  },
  {
    date: "October 14, 2026",
    releaseAt: "2026-10-15T00:00:00-04:00",
    title: "Week 3 Class Replay",
    lessons: [{
      slug: "live-call-2026-10-14",
      title: "October 14: Week 3 Class Replay",
      videoId: "506ad462-a4ea-4d69-be21-2efc86dce843",
      duration: "1 hour 3 minutes 35 seconds",
    }],
  },
  {
    date: "October 21, 2026",
    releaseAt: "2026-10-22T00:00:00-04:00",
    title: "Week 4 Class Replay",
    lessons: [{
      slug: "live-call-2026-10-21",
      title: "October 21: Week 4 Class Replay",
      videoId: "e2945bf9-a193-4d60-a26e-dc17f513366e",
      duration: "52 minutes 55 seconds",
    }],
  },
  {
    date: "October 28, 2026",
    releaseAt: "2026-10-29T00:00:00-04:00",
    title: "Week 5 Class Replay",
    lessons: [{
      slug: "live-call-2026-10-28",
      title: "October 28: Week 5 Class Replay",
      videoId: "a4d024d8-7729-4b9c-8d57-480bbf93d5a7",
      duration: "1 hour 13 minutes 28 seconds",
    }],
  },
  {
    date: "November 4, 2026",
    releaseAt: "2026-11-05T00:00:00-05:00",
    title: "Week 6 Class Replay",
    lessons: [{
      slug: "live-call-2026-11-04",
      title: "November 4: Week 6 Class Replay",
      videoId: "4a3bd9aa-a6d7-4d28-b539-c342056b52b4",
      duration: "1 hour 3 minutes 14 seconds",
    }],
  },
  {
    date: "November 11, 2026",
    releaseAt: "2026-11-12T00:00:00-05:00",
    title: "Level 2 Placement Class Replay",
    lessons: [{
      slug: "live-call-2026-11-11",
      title: "November 11: Level 2 Placement Class Replay",
      videoId: "c9f3b59e-c4e0-49bb-878b-7d337d226309",
      duration: "31 minutes 14 seconds",
    }],
  },
  {
    date: "November 18, 2026",
    releaseAt: "2026-11-19T00:00:00-05:00",
    title: "Week 8 Class Replay",
    lessons: [{
      slug: "live-call-2026-11-18",
      title: "November 18: Week 8 Class Replay",
      videoId: "b5e8a4ea-bc44-4ad4-9ebc-a09cca8d25b3",
      duration: "49 minutes 3 seconds",
    }],
  },
  {
    date: "November 25, 2026",
    releaseAt: "2026-11-26T00:00:00-05:00",
    title: "Week 9 Class Replay",
    lessons: [{
      slug: "live-call-2026-11-25",
      title: "November 25: Week 9 Class Replay",
      videoId: "a9c0528e-9fd1-442c-91ba-e9e32de33909",
      duration: "1 hour 5 minutes 37 seconds",
    }],
  },
  {
    date: "December 2, 2026",
    releaseAt: "2026-12-02T00:00:00-05:00",
    title: "Final Class Replay",
    lessons: [{
      slug: "live-call-2026-12-02",
      title: "December 2: Final Class Replay",
      videoId: "eb5cf1d1-fdc9-49a1-978e-ca3954489b32",
      duration: "47 minutes 51 seconds",
    }],
  },
];

// New York midnight is still EDT on November 1; EST starts later that morning.
export const reikiRisingModules: CourseModule[] = [
  {
    date: "September 27, 2026", releaseAt: "2026-09-27T00:00:00-04:00",
    title: "The foundations of Reiki, how Reiki can feel, Reiki history, and the science behind energy healing",
    lessons: [
      { slug: "what-is-reiki", title: "What Is Reiki and How Does It Feel", videoId: "df773c45-ee9e-4004-b120-ee071e2e9785", duration: "22:26" },
      { slug: "holy-fire-reiki", title: "What Is Holy Fire Reiki", videoId: "95cdeabd-add9-4872-89ff-8675eb041385", duration: "6:05" },
      { slug: "science-behind-reiki", title: "The Science Behind Reiki", videoId: "016be248-4ac9-410f-bd05-0a5686c9c997", duration: "9:19" },
      { slug: "history-of-reiki", title: "History of Reiki", videoId: "60819e4b-f1e6-463e-8b49-3be6862d36ca", duration: "29:38" },
    ],
  },
  {
    date: "October 4, 2026", releaseAt: "2026-10-04T00:00:00-04:00",
    title: "Chakras, the aura, meridians, and how energy can show up in the body",
    lessons: [
      { slug: "energy-anatomy", title: "Intro to Energy Anatomy", videoId: "973b40e0-00a9-45a9-b32d-aa0c075fef8b", duration: "3:53" },
      { slug: "chakras", title: "Chakras", videoId: "00f97bcd-01c5-464f-8a0f-a935d4660950", duration: "2:42" },
      { slug: "root-chakra", title: "Root Chakra", videoId: "81a13ccf-09bf-480c-8bcd-a1e8ade3b372", duration: "9:01" },
      { slug: "sacral-chakra", title: "Sacral Chakra", videoId: "1f0ff622-18c2-4ffe-ae32-e1c1f2585532", duration: "4:06" },
      { slug: "solar-plexus-chakra", title: "Solar Plexus Chakra", videoId: "4e6191c4-6113-46fd-885b-d66c9604ba04", duration: "5:32" },
      { slug: "heart-chakra", title: "Heart Chakra", videoId: "713221d4-cdbd-4a5b-b7a3-609ab047e7e8", duration: "3:56" },
      { slug: "throat-chakra", title: "Throat Chakra", videoId: "b800d78d-4f4c-4b63-b61c-9af8edd3dfc1", duration: "5:59" },
      { slug: "third-eye-chakra", title: "Third Eye Chakra", videoId: "c786d32c-c460-4635-b9e2-e883cc796028", duration: "3:04" },
      { slug: "crown-chakra", title: "Crown Chakra", videoId: "89ae861e-f6a0-49a2-9bf3-71a08566ba79", duration: "7:50" },
      { slug: "meridians", title: "Meridians", videoId: "da0aa88e-6a81-4177-8f28-f1b992136acc", duration: "2:53" },
      { slug: "aura", title: "Aura", videoId: "f7fd4641-f255-45d0-8165-881794ed3008", duration: "7:14" },
    ],
  },
  {
    // Opened early on October 10 at Kate's request.
    date: "October 11, 2026", releaseAt: "2026-10-10T23:28:47-04:00",
    title: "Grounding, shielding and creating energetic safety",
    lessons: [
      { slug: "grounding", title: "Grounding", videoId: "9e985f97-b07a-4291-8aeb-88650ec325d4", duration: "10:22" },
      { slug: "shielding", title: "Shielding", videoId: "cd37036e-03cf-4fd8-a035-d584d2a9a611", duration: "21:06" },
    ],
  },
  {
    date: "October 18, 2026", releaseAt: "2026-10-18T00:00:00-04:00",
    title: "The Three Pillars of Reiki, self-Reiki and hand positions",
    lessons: [
      { slug: "importance-of-self-reiki", title: "The Importance of Self-Reiki", videoId: "0b47b5bf-6caf-4139-8762-21869b50c23a", duration: "8:19" },
      { slug: "three-pillars-of-reiki", title: "3 Pillars of Reiki", videoId: "6b9bb055-bdc6-4a9b-8451-3a7d195e6d16", duration: "3:38" },
      { slug: "preparing-for-a-reiki-session", title: "Preparing for a Reiki Session", videoId: "35c46261-2906-4a8f-9a41-f3574852ada8", duration: "2:35" },
      { slug: "byosen-scanning", title: "Byosen Scanning", videoId: "7fa1c01c-e601-4646-87fd-b8942dfa4965", duration: "6:09" },
      { slug: "self-reiki-hand-positions", title: "Self-Reiki Hand Positions", videoId: "ff4b9b5b-b384-4551-a9b7-9a077ccfd4fa", duration: "6:54" },
      { slug: "how-to-end-a-reiki-session", title: "How to End a Reiki Session", videoId: "afd9cf16-712f-479c-baed-7ea358ad9b6d", duration: "6:30" },
    ],
  },
  {
    // Opened early on October 24 at Kate's request.
    date: "October 25, 2026", releaseAt: "2026-10-24T23:40:14-04:00",
    title: "Sharing Reiki with others, animals, plants, food and water",
    lessons: [
      { slug: "preparing-to-share-reiki-with-others", title: "Preparing to Share Reiki with Others", videoId: "84e0f89f-e93a-4b4d-bbc7-d5fed140ebb4", duration: "4:28" },
      { slug: "hand-positions-for-sharing-reiki-with-others", title: "Hand Positions for Sharing Reiki with Others", videoId: "83de7a44-7d20-4d4c-9a3f-ccbd9d6ac3ed", duration: "9:58" },
      { slug: "sealing-a-reiki-session-with-others", title: "Sealing a Reiki Session with Others", videoId: "e5103b37-f2de-4853-8521-b5a930208e01", duration: "10:21" },
      { slug: "reiki-for-animals-and-plants", title: "Reiki for Animals and Plants", videoId: "32d58ddf-871c-4dc2-9a94-957fee645365", duration: "11:13" },
    ],
  },
  {
    date: "November 1, 2026", releaseAt: "2026-11-01T00:00:00-04:00",
    title: "Reiki symbols and Cho Ku Rei",
    lessons: [
      { slug: "intro-to-symbols", title: "Intro to Symbols", videoId: "42d29c33-9679-4b7f-b02c-ed91739d75ec", duration: "9:01" },
      { slug: "cho-ku-rei", title: "Cho Ku Rei", videoId: "b392e04c-cf6d-43da-8057-6e7a9dbbf556", duration: "18:34" },
    ],
  },
  {
    date: "November 8, 2026",
    // Opened early on November 7 at Kate's request.
    releaseAt: "2026-11-07T00:00:00-05:00",
    title: "Sei He Ki, Koki Ho and Gyoshi Ho",
    lessons: [
      { slug: "sei-he-ki", title: "Sei He Ki", videoId: "98202c3a-98ca-4d6b-80e2-5d175c981a7b", duration: "18:17" },
      { slug: "koki-ho", title: "Koki Ho", videoId: "d400a036-61d1-4d9d-8ad6-285f633d4a7a", duration: "9:19" },
      { slug: "gyoshi-ho", title: "Gyoshi Ho", videoId: "df37f195-a11c-4bae-b7d4-7dcac4bbbca1", duration: "8:02" },
    ],
  },
  {
    date: "November 15, 2026", releaseAt: "2026-11-15T00:00:00-05:00",
    title: "Hon Sha Ze Sho Nen and distant Reiki",
    lessons: [
      { slug: "hon-sha-ze-sho-nen", title: "Hon Sha Ze Sho Nen", videoId: "401530e4-3efd-4568-9268-91ee70ed4fda", duration: "23:49" },
      { slug: "steps-for-sending-distant-reiki", title: "Steps for Sending Distant Reiki", videoId: "c5a8aab9-b808-43b0-8a16-24adb574cff2", duration: "10:08" },
    ],
  },
  {
    date: "November 22, 2026", releaseAt: "2026-11-22T00:00:00-05:00",
    title: "Practicing a full Reiki session with symbols and documentation",
    lessons: [
      { slug: "conducting-a-full-reiki-session-with-symbols", title: "Conducting a Full Reiki Session with Symbols", videoId: "ecc0c980-0757-4f61-95cf-7f31e683be8a", duration: "3:55" },
      { slug: "reiki-client-intake-forms", title: "Reiki Client Intake Forms", videoId: "4e42f7bf-a4dd-4599-ab3b-be1cce037403", duration: "8:09" },
    ],
  },
  {
    date: "November 29, 2026",
    // Opened early on November 28 at Kate's request.
    releaseAt: "2026-11-28T00:00:00-05:00",
    title: "Bringing Reiki into the world, business foundations and psychic surgery",
    lessons: [
      { slug: "bonus-aura-clearing-psychic-surgery", title: "Bonus: Aura Clearing (Psychic Surgery)", videoId: "e21da14d-1f27-4b57-a4ee-fa4725cba387", duration: "15:20" },
      { slug: "bonus-after-training-and-business-questions", title: "Bonus: After Training and Business Questions", videoId: "b4ad15ef-e913-4c95-bc87-177e5c08e9c3", duration: "38:53" },
    ],
  },
];

export function isModuleReleased(module: CourseModule, now = Date.now()) {
  return Number.isFinite(now) && now >= Date.parse(module.releaseAt);
}

export function findReikiLesson(slug: string) {
  for (const courseModule of [...reikiRisingModules, ...reikiRisingReplays]) {
    const lesson = courseModule.lessons.find((item) => item.slug === slug);
    if (lesson) return { module: courseModule, lesson };
  }
  return null;
}

export function createReikiPlaybackUrl(videoId: string, now = Date.now()) {
  const key = process.env.BUNNY_STREAM_EMBED_TOKEN_KEY?.trim();
  if (!key) return null;
  const expires = Math.floor(now / 1000) + 2 * 60 * 60;
  const token = createHash("sha256").update(`${key}${videoId}${expires}`).digest("hex");
  const url = new URL(`https://player.mediadelivery.net/embed/762439/${videoId}`);
  url.searchParams.set("token", token);
  url.searchParams.set("expires", String(expires));
  url.searchParams.set("autoplay", "false");
  url.searchParams.set("preload", "false");
  url.searchParams.set("responsive", "true");
  return url.toString();
}
