import { describe, it, expect } from 'vitest';
import { normalizePageContent } from '../modules/cms/content/page-content';
import { DEFAULT_PAGE_CONTENT } from '../modules/cms/seed/default-content';
import {
  withCertificationsSection,
  withoutCertificationsSection,
} from './content-changes/about-certifications-section';
import * as migrationModule from './migrations/1780900000000-AboutCertificationsSection';

/** About as stored before the certifications section existed (seed of that time). */
function aboutSavedBefore() {
  const current = normalizePageContent('about', DEFAULT_PAGE_CONTENT.about);
  return {
    ...current,
    blocks: current.blocks
      .filter((block) => block.type !== 'aboutCertifications')
      .map((block) => {
        if (block.type === 'aboutRecommendations')
          return { ...block, data: { ...block.data, tag: '03' } };
        if (block.type === 'aboutEducation')
          return { ...block, data: { ...block.data, tag: '04' } };
        return block;
      }),
  };
}

describe('AboutCertificationsSection migration', () => {
  it('adds the section after Experience and renumbers the eyebrows after it', () => {
    const before = aboutSavedBefore();
    const after = withCertificationsSection(before)!;

    expect(after.blocks.map((block) => [block.type, block.data.tag ?? null])).toEqual([
      ['aboutHero', null],
      ['aboutStack', '01'],
      ['aboutExperience', '02'],
      ['aboutCertifications', '03'],
      ['aboutRecommendations', '04'],
      ['aboutEducation', '05'],
      ['ctaBanner', null],
    ]);
    // Same as the seed has it, and valid content the API accepts as is
    expect(normalizePageContent('about', after)).toEqual(
      normalizePageContent('about', DEFAULT_PAGE_CONTENT.about),
    );
  });

  it('keeps eyebrows an editor changed', () => {
    const before = aboutSavedBefore();
    before.blocks.find((block) => block.type === 'aboutEducation')!.data.tag = '★';
    const after = withCertificationsSection(before)!;
    expect(after.blocks.find((block) => block.type === 'aboutEducation')!.data.tag).toBe('★');
  });

  it('changes nothing twice, and down restores the content it started from', () => {
    const before = aboutSavedBefore();
    const after = withCertificationsSection(before)!;
    expect(withCertificationsSection(after)).toBeNull();
    expect(withoutCertificationsSection(after)).toEqual(before);
    expect(withoutCertificationsSection(before)).toBeNull();
  });

  it('exports only the migration class (TypeORM instantiates every export of the file)', () => {
    expect(Object.keys(migrationModule)).toEqual(['AboutCertificationsSection1780900000000']);
  });
});
