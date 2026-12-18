import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { caseStudies } from '../src/data/case-studies';
import { industries } from '../src/data/industries';
import {
  industryHubSeo,
  publishedResourceSeo,
  resourceCatalogLink,
  resourcesHubSeo,
  topicGuidePageTitle,
  topicGuideSeo,
} from '../src/lib/content-seo';
import {
  buildStaticSitemapEntries,
  getCaseStudyPaths,
  getTopicGuidePaths,
  isIndexableResource,
  validateStaticContentSeo,
} from '../src/lib/content-registry';
import type { Resource } from '../src/lib/resource-types';

const SITE = 'https://brisbaneservers.com';

const BROKEN_BREADCRUMB_PATHS = [
  '/resources/construction/overview',
  '/resources/finance/overview',
  '/resources/manufacturing/overview',
  '/resources/platform/inference-on-resources',
];

function catalogPaths(): Set<string> {
  const paths = new Set<string>(['/', '/resources', '/case-studies']);
  for (const industry of industries) {
    paths.add(`/resources/${industry.slug}`);
    for (const topic of industry.topics) {
      paths.add(`/resources/${industry.slug}/${topic.slug}`);
    }
  }
  for (const study of caseStudies) {
    paths.add(`/case-studies/${study.slug}`);
  }
  return paths;
}

function hrefs(items: Array<{ href?: string }>): string[] {
  return items.flatMap((item) => (item.href ? [item.href] : []));
}

function resource(overrides: Partial<Resource> = {}): Resource {
  return {
    id: 'test-resource',
    industry: 'retail',
    topic: 'inventory-pos',
    title: 'Inventory and POS integration',
    description: 'How retail teams unify stock and checkout.',
    content: 'word '.repeat(150),
    generatedAt: '2026-01-01T00:00:00.000Z',
    generatedBy: 'editor@example.com',
    version: 1,
    status: 'published',
    visibility: 'public',
    metadata: { wordCount: 150, voiceScore: 0.82 },
    ...overrides,
  };
}

describe('content-seo helpers', () => {
  it('builds topic guide SEO with breadcrumbs and article schema', () => {
    const industry = industries.find((item) => item.slug === 'healthcare')!;
    const topic = industry.topics[0];
    const seo = topicGuideSeo(industry, topic, 'Test headline', SITE);

    expect(seo.breadcrumbs).toHaveLength(4);
    expect(seo.structuredData.some((node) => node['@type'] === 'TechArticle')).toBe(true);
    expect(seo.structuredData.some((node) => node['@type'] === 'BreadcrumbList')).toBe(true);
    expect(topicGuidePageTitle(topic, industry)).toContain(topic.name);
  });

  it('links a published resource breadcrumb only when the topic route exists', () => {
    const seo = publishedResourceSeo(resource(), SITE, '/', 'Retail & E-commerce');
    expect(hrefs(seo.breadcrumbs)).toEqual(['/', '/resources', '/resources/retail', '/resources/retail/inventory-pos']);
    expect(resourceCatalogLink(resource())).toEqual({
      href: '/resources/retail/inventory-pos',
      label: 'Inventory & POS Systems resources',
    });
  });

  it('points overview and non-catalog resource breadcrumbs at existing hubs', () => {
    const cases: Array<{ industry: string; topic: string; name?: string; hrefs: string[]; back: string }> = [
      {
        industry: 'construction',
        topic: 'overview',
        name: 'Construction & Trades',
        hrefs: ['/', '/resources', '/resources/construction'],
        back: '/resources/construction',
      },
      {
        industry: 'finance',
        topic: 'overview',
        name: 'Finance & Accounting',
        hrefs: ['/', '/resources', '/resources/finance'],
        back: '/resources/finance',
      },
      {
        industry: 'manufacturing',
        topic: 'overview',
        name: 'Manufacturing & Production',
        hrefs: ['/', '/resources', '/resources/manufacturing'],
        back: '/resources/manufacturing',
      },
      {
        industry: 'platform',
        topic: 'inference-on-resources',
        hrefs: ['/', '/resources'],
        back: '/resources',
      },
      {
        industry: 'retail',
        topic: 'case-studies',
        name: 'Retail & E-commerce',
        hrefs: ['/', '/resources', '/resources/retail'],
        back: '/resources/retail',
      },
      {
        industry: 'healthcare',
        topic: 'case-studies',
        name: 'Healthcare & Medical Practices',
        hrefs: ['/', '/resources', '/resources/healthcare'],
        back: '/resources/healthcare',
      },
      {
        industry: 'professional-services',
        topic: 'case-studies',
        name: 'Professional Services',
        hrefs: ['/', '/resources', '/resources/professional-services'],
        back: '/resources/professional-services',
      },
    ];

    for (const item of cases) {
      const seo = publishedResourceSeo(
        resource({ id: `${item.industry}-${item.topic}`, industry: item.industry, topic: item.topic }),
        SITE,
        '/',
        item.name,
      );
      expect(hrefs(seo.breadcrumbs)).toEqual(item.hrefs);
      expect(resourceCatalogLink({ industry: item.industry, topic: item.topic }).href).toBe(item.back);
      const json = JSON.stringify(seo.structuredData);
      for (const broken of BROKEN_BREADCRUMB_PATHS) {
        expect(json).not.toContain(broken);
      }
    }
  });

  it('keeps every resources breadcrumb href on a real route', () => {
    const known = catalogPaths();
    const seen: string[] = [];

    seen.push(...hrefs(resourcesHubSeo(industries, SITE, '/', 'Resources').breadcrumbs));
    for (const industry of industries) {
      seen.push(...hrefs(industryHubSeo(industry, industry.name, SITE).breadcrumbs));
      for (const topic of industry.topics) {
        seen.push(...hrefs(topicGuideSeo(industry, topic, topic.name, SITE).breadcrumbs));
      }
    }

    const corpus = JSON.parse(
      readFileSync(new URL('../../voice-framework/storage/resources.json', import.meta.url), 'utf8'),
    ) as Resource[];
    const indexable = corpus.filter(isIndexableResource);
    expect(indexable.length).toBeGreaterThan(0);
    for (const entry of indexable) {
      const seo = publishedResourceSeo(entry, SITE, '/', industries.find((item) => item.slug === entry.industry)?.name);
      seen.push(...hrefs(seo.breadcrumbs));
      seen.push(resourceCatalogLink(entry).href);
    }

    const unknown = [...new Set(seen.filter((href) => !known.has(href)))];
    expect(unknown).toEqual([]);
    for (const broken of BROKEN_BREADCRUMB_PATHS) {
      expect(seen).not.toContain(broken);
    }
  });
});

describe('content registry', () => {
  it('includes case studies and topic guides in sitemap entries', () => {
    const entries = buildStaticSitemapEntries('2026-05-24');
    const paths = entries.map((entry) => entry.path);

    expect(paths).toEqual(expect.arrayContaining(getCaseStudyPaths()));
    expect(paths).toEqual(expect.arrayContaining(getTopicGuidePaths()));
    expect(paths).toEqual(expect.arrayContaining(['/case-studies', '/brisbane-2032']));
  });

  it('passes validation for current static content', () => {
    const issues = validateStaticContentSeo();
    const errors = issues.filter((issue) => issue.severity === 'error');
    expect(errors).toHaveLength(0);
  });

  it('requires SEO fields on case studies', () => {
    const study = caseStudies[0];
    const issues = validateStaticContentSeo();
    expect(issues.some((issue) => issue.id === `case-study:${study.slug}` && issue.severity === 'error')).toBe(
      false,
    );
  });
});
