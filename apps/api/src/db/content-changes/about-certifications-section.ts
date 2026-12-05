// Pure rewrites of stored About drafts for migration 1780900000000-AboutCertificationsSection.
// Kept outside migrations/: TypeORM loads every export of a migration file as a migration class.

/** A section of a stored page draft (`pages.draft.blocks`). */
interface StoredBlock {
  id: string;
  type: string;
  anchor: string | null;
  data: Record<string, unknown>;
}

export interface StoredContent {
  blocks: StoredBlock[];
  [field: string]: unknown;
}

const CERTIFICATIONS_TYPE = 'aboutCertifications';

/** The new section as the seed has it (no certificates yet: the website hides it). */
const CERTIFICATIONS_BLOCK: StoredBlock = {
  id: '019a9c3e-2b71-7c4e-9f0a-5d8e6b1c2a47',
  type: CERTIFICATIONS_TYPE,
  anchor: 'certifications',
  data: {
    tag: '03',
    title: { en: 'Courses & certifications', uk: 'Курси та сертифікати' },
    lede: {
      en: 'Courses I completed and credentials anyone can verify.',
      uk: 'Курси, які я пройшов, і сертифікати, які можна перевірити.',
    },
    items: [],
  },
};

/** Eyebrow numbers after the new section move up by one while they still read the seeded value. */
const TAG_SHIFTS = [
  { type: 'aboutRecommendations', seeded: '03', shifted: '04' },
  { type: 'aboutEducation', seeded: '04', shifted: '05' },
] as const;

function withTag(block: StoredBlock, tag: string): StoredBlock {
  return { ...block, data: { ...block.data, tag } };
}

/**
 * About draft with the certifications section after Experience (before Recommendations when
 * there is no Experience section) and the following eyebrows renumbered; null when it has the
 * section already.
 */
export function withCertificationsSection(content: StoredContent): StoredContent | null {
  const blocks = content.blocks ?? [];
  if (blocks.some((block) => block.type === CERTIFICATIONS_TYPE)) return null;

  const experienceIndex = blocks.findIndex((block) => block.type === 'aboutExperience');
  const recommendationsIndex = blocks.findIndex((block) => block.type === 'aboutRecommendations');
  const insertAt =
    experienceIndex >= 0
      ? experienceIndex + 1
      : recommendationsIndex >= 0
        ? recommendationsIndex
        : blocks.length;

  const renumbered = blocks.map((block) => {
    const shift = TAG_SHIFTS.find((candidate) => candidate.type === block.type);
    return shift && block.data?.tag === shift.seeded ? withTag(block, shift.shifted) : block;
  });
  renumbered.splice(insertAt, 0, CERTIFICATIONS_BLOCK);
  return { ...content, blocks: renumbered };
}

/** About draft without the certifications section and with the eyebrows it moved put back; null when it has none. */
export function withoutCertificationsSection(content: StoredContent): StoredContent | null {
  const blocks = content.blocks ?? [];
  if (!blocks.some((block) => block.type === CERTIFICATIONS_TYPE)) return null;
  return {
    ...content,
    blocks: blocks
      .filter((block) => block.type !== CERTIFICATIONS_TYPE)
      .map((block) => {
        const shift = TAG_SHIFTS.find((candidate) => candidate.type === block.type);
        return shift && block.data?.tag === shift.shifted ? withTag(block, shift.seeded) : block;
      }),
  };
}
