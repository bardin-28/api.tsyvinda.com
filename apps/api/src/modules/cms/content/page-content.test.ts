import { describe, it, expect } from 'vitest';
import { LOCALES, PAGE_KEYS, type PageContent } from '@tsyvinda/shared-types';
import { HttpError } from '../../../shared/http-error';
import { DEFAULT_PAGE_CONTENT } from '../seed/default-content';
import {
  emptyPageContent,
  translationProgress,
  missingRequired,
  normalizeEnabledLocales,
  normalizePageContent,
  ogImageFor,
  pageImageUrls,
  readOgImageUrls,
} from './page-content';

function fieldErrorsOf(run: () => unknown): Record<string, string> {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(HttpError);
    return ((error as HttpError).details as { fieldErrors: Record<string, string> }).fieldErrors;
  }
  throw new Error('expected a validation error');
}

describe('normalizePageContent', () => {
  it('accepts every seeded page as complete in all languages', () => {
    for (const key of PAGE_KEYS) {
      const content = normalizePageContent(key, DEFAULT_PAGE_CONTENT[key]);
      expect(missingRequired(content, LOCALES), key).toEqual([]);
    }
  });

  it('always returns the page’s fixed sections, in order, with their anchors', () => {
    const content = normalizePageContent('about', {
      ...emptyPageContent(),
      blocks: [
        { type: 'homeHero', data: {} },
        { type: 'aboutStack', anchor: 'custom', data: { tag: '07' } },
        { type: 'nope', data: {} },
      ],
    });
    expect(content.blocks.map((block) => [block.type, block.anchor])).toEqual([
      ['aboutHero', null],
      ['aboutStack', 'stack'],
      ['aboutExperience', 'experience'],
      ['aboutCertifications', 'certifications'],
      ['aboutRecommendations', 'recommendations'],
      ['aboutEducation', 'education'],
      ['ctaBanner', null],
    ]);
    // Matched by type: the stack keeps its data, the hero (none sent) starts empty
    expect(content.blocks[1]!.data.tag).toBe('07');
    expect(content.blocks[0]!.data.headlineFirst).toEqual({ en: '', uk: '' });
  });

  it('keeps every section’s content when a section is added between them', () => {
    // About as saved before it had a certifications section (between experience and recommendations)
    const savedBefore = DEFAULT_PAGE_CONTENT.about.blocks.filter(
      (block) => block.type !== 'aboutCertifications',
    );
    const content = normalizePageContent('about', {
      ...DEFAULT_PAGE_CONTENT.about,
      blocks: savedBefore,
    });

    expect(content.blocks.map((block) => block.type)).toEqual([
      'aboutHero',
      'aboutStack',
      'aboutExperience',
      'aboutCertifications',
      'aboutRecommendations',
      'aboutEducation',
      'ctaBanner',
    ]);
    for (const saved of savedBefore) {
      const kept = content.blocks.find((block) => block.type === saved.type)!;
      expect(kept.id, saved.type).toBe(saved.id);
      expect(kept.data, saved.type).toEqual(
        normalizePageContent('about', DEFAULT_PAGE_CONTENT.about).blocks.find(
          (block) => block.type === saved.type,
        )!.data,
      );
    }
    expect(content.blocks[3]!.data.items).toEqual([]);
  });

  it('keeps sections of one type in their sent order', () => {
    const sent = normalizePageContent('cookie-policy', DEFAULT_PAGE_CONTENT['cookie-policy']);
    const content = normalizePageContent('cookie-policy', sent);
    expect(content.blocks.map((block) => block.id)).toEqual(sent.blocks.map((block) => block.id));
  });

  it('accepts an uploaded image URL and refuses anything else', () => {
    const ok = normalizePageContent('home', {
      blocks: [{ type: 'homeHero', data: { avatar: 'https://cdn.example/pages/a.webp' } }],
    });
    expect(ok.blocks[0]!.data.avatar).toBe('https://cdn.example/pages/a.webp');
    expect(normalizePageContent('home', {}).blocks[0]!.data.avatar).toBeNull();
    const errors = fieldErrorsOf(() =>
      normalizePageContent('home', {
        blocks: [{ type: 'homeHero', data: { avatar: 'javascript:alert(1)' } }],
      }),
    );
    expect(errors).toEqual({ 'draft.blocks.0.data.avatar': 'Must be an uploaded image URL' });
  });

  it('validates fields inside groups', () => {
    const errors = fieldErrorsOf(() =>
      normalizePageContent('about', {
        blocks: [{ type: 'aboutHero', data: { industries: { items: 'MedTech' } } }],
      }),
    );
    expect(errors).toEqual({ 'draft.blocks.0.data.industries.items': 'Must be a list' });
  });

  it('keeps valid block ids and replaces missing or duplicate ones', () => {
    const id = '01930000-0000-7000-8000-000000000000';
    const content = normalizePageContent('contacts', {
      blocks: [
        { id, type: 'contactsHero', data: {} },
        { id, type: 'contactChannels', data: {} },
      ],
    });
    expect(content.blocks[0]!.id).toBe(id);
    expect(content.blocks[1]!.id).not.toBe(id);
  });

  it('keeps one set of OG texts: a separate social title is dropped', () => {
    const content = normalizePageContent('about', {
      seo: { title: { en: 'About' }, socialTitle: { en: 'About — Name' } },
    });
    expect(Object.keys(content.seo).sort()).toEqual([
      'description',
      'keywords',
      'noindex',
      'ogImageUrl',
      'title',
    ]);
  });

  it('accepts only https share images, per language', () => {
    const errors = fieldErrorsOf(() =>
      normalizePageContent('about', {
        seo: { ogImageUrl: { en: 'https://x.dev/a.png', uk: 'http://x.dev/b.png' } },
      }),
    );
    expect(errors).toEqual({ 'draft.seo.ogImageUrl.uk': 'Must be an https URL' });
  });

  it('keeps one share image per language and reads a legacy single URL as every language', () => {
    expect(
      normalizePageContent('about', { seo: { ogImageUrl: { uk: 'https://x.dev/uk.png' } } }).seo
        .ogImageUrl,
    ).toEqual({ en: null, uk: 'https://x.dev/uk.png' });
    expect(readOgImageUrls('https://x.dev/old.png')).toEqual({
      en: 'https://x.dev/old.png',
      uk: 'https://x.dev/old.png',
    });
  });

  it('shows a language its own share image, else the English one', () => {
    const urls = { en: 'https://x.dev/en.png', uk: null };
    expect(ogImageFor(urls, 'uk')).toBe('https://x.dev/en.png');
    expect(ogImageFor({ en: null, uk: 'https://x.dev/uk.png' }, 'uk')).toBe('https://x.dev/uk.png');
    expect(ogImageFor({ en: null, uk: 'https://x.dev/uk.png' }, 'en')).toBeNull();
    expect(
      pageImageUrls({
        ...emptyPageContent(),
        seo: {
          ...emptyPageContent().seo,
          ogImageUrl: { en: 'https://x.dev/en.png', uk: 'https://x.dev/uk.png' },
        },
      }),
    ).toEqual(['https://x.dev/en.png', 'https://x.dev/uk.png']);
  });
});

describe('missingRequired', () => {
  it('needs the page name, SEO title and description in each language', () => {
    const content: PageContent = emptyPageContent();
    content.title.en = 'About';
    expect(missingRequired(content, ['en'])).toEqual([
      'draft.seo.title.en',
      'draft.seo.description.en',
    ]);
  });
});

describe('translationProgress', () => {
  it('is 100% per language for a seeded page and drops for a missing translation', () => {
    const content = normalizePageContent('contacts', DEFAULT_PAGE_CONTENT.contacts);
    expect(translationProgress(content)).toEqual({ en: 100, uk: 100 });
    content.title.uk = '';
    const progress = translationProgress(content);
    expect(progress.en).toBe(100);
    expect(progress.uk).toBeLessThan(100);
  });
});

describe('normalizeEnabledLocales', () => {
  it('keeps known languages in canonical order and needs at least one', () => {
    expect(normalizeEnabledLocales(['uk', 'en', 'uk', 'de'])).toEqual(['en', 'uk']);
    expect(() => normalizeEnabledLocales([])).toThrow(HttpError);
  });
});
