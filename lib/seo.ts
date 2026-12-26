import type { Block, NavNode, Page } from '@/lib/casebook/types';
import { CASEBOOK_TREE } from '@/lib/casebook/tree';
import { INTL_MARKET_ACTIVE } from '@/lib/market';

/**
 * Central SEO module — single source of truth for site identity, canonical
 * URLs, descriptions, and JSON-LD builders. Every public route's metadata
 * derives from here so search engines and AI crawlers see one consistent
 * entity graph.
 */

// Canonicals, metadataBase, the sitemap, hreflang, JSON-LD ids and llms.txt all
// derive from this one value, so it must name the address that actually ANSWERS,
// not one that redirects. The site is served at www.mece.in and Vercel
// 308-redirects the bare mece.in there (2026-10-08: these all said
// https://mece.in, so every canonical pointed at a redirect, and Bing — the
// index behind ChatGPT search — flags sitemap URLs that redirect).
//
// Env-driven because the domain is moving. Hardcoded, a cutover serves the new
// domain while every page still declares the OLD one canonical, which is not a
// cosmetic bug: it asks Google to keep indexing a host that no longer exists.
// NEXT_PUBLIC_ so the value survives into any client component that imports it
// (a server-only var inlines to `undefined` in the browser), and so this and
// lib/email/send.ts read the SAME variable rather than drifting apart.
//
// Set it to the variant that serves 200, WITH the scheme and WITHOUT a trailing
// slash: `https://www.newdomain.com`. Pointing it at a host that 308s is the
// exact mistake logged above.
// Checked at module load, which on the SEO surfaces is build time. A bad value
// must fail the BUILD, not fall back quietly: Vercel keeps the previous
// deployment serving when a build fails, so a loud failure costs nothing, while
// a silent fallback to the old domain is invisible until organic traffic dies.
function resolveSiteUrl(): string {
  // Trim BEFORE the fallback: a whitespace-only var means "not set", same as empty.
  const raw = ((process.env.NEXT_PUBLIC_SITE_URL || '').trim() || 'https://www.mece.in')
    .replace(/\/+$/, '');
  let parsed: URL | null = null;
  try {
    parsed = new URL(raw);
  } catch {
    parsed = null;
  }
  if (!parsed) {
    throw new Error(`NEXT_PUBLIC_SITE_URL is not a URL: ${JSON.stringify(raw)}. ` +
      'Expected something like https://www.example.com — scheme included, no trailing slash.');
  }
  const u: URL = parsed;
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be http(s), got ${u.protocol}`);
  }
  // A path, query or hash here would be concatenated into every canonical.
  if (u.pathname !== '/' || u.search || u.hash) {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be an origin only, got ${JSON.stringify(raw)}. ` +
      'Drop everything after the host.');
  }
  return u.origin;
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = 'MECE';
export const SITE_TITLE = 'Practice real cases & guesstimates for MBA placements | MECE';
export const SITE_DESC =
  'Practice guesstimates and real business cases, not textbook samples, scored in about 60 seconds. MBA & PGDM placement-interview prep. Free to start.';

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/* ── Canonical overrides ───────────────────────────────────────────── */

/**
 * Casebook slugs whose canonical URL lives OUTSIDE the casebook.
 *
 * This lives here, in the SEO module, rather than in any one consumer, because
 * three unrelated files have to agree about it and a disagreement is silent:
 *
 *   - app/(app)/learn/casebook/[[...slug]]/page.tsx  emits the rel=canonical
 *     and suppresses the page's Article JSON-LD
 *   - app/sitemap.ts                                 must NOT list the page
 *   - app/llms-full.txt/route.ts                     must print the canonical
 *     URL, not the casebook URL, or an AI answer will cite the wrong page
 *
 * The first version of this shipped as three hand-synced copies with a comment
 * telling the next person to keep them aligned. Comments do not keep anything
 * aligned. One exported constant does.
 *
 * Current entry: `core-frameworks/mece` and `/learn/mece-framework` target the
 * same query. Two of our own URLs competing for one term splits link equity and
 * lets Google choose the winner for us. The full guide is the stronger
 * candidate (far more depth, cited sources), so the casebook version
 * canonicalises to it and stays as the in-course read.
 */
export const CASEBOOK_CANONICAL_OVERRIDES: Record<string, string> = {
  'core-frameworks/mece': '/learn/mece-framework',
};

/** The canonical path for a casebook slug: an override if one exists, else its own path. */
export function casebookCanonicalPath(slug: string): string {
  return CASEBOOK_CANONICAL_OVERRIDES[slug] ?? `/learn/casebook/${slug}`;
}

/** True when the slug's canonical URL points somewhere else. */
export function isCanonicalisedAway(slug: string): boolean {
  return slug in CASEBOOK_CANONICAL_OVERRIDES;
}

/** Strip restricted inline markdown (**bold**, *italic*, `code`, [text](url)) to plain text. */
export function stripInlineMd(md: string): string {
  return md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Clamp to a search-snippet-friendly length on a word boundary. */
export function clampText(s: string, max = 160): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

/** First meaningful prose in a page's blocks (recursing into sections). */
function firstProse(blocks: Block[]): string | null {
  for (const block of blocks) {
    if (block.type === 'prose' || block.type === 'hook') {
      const text = stripInlineMd(block.md);
      if (text) return text;
    }
    if (block.type === 'caseSection' || block.type === 'reveal') {
      const found = firstProse(block.blocks);
      if (found) return found;
    }
    if (block.type === 'columns') {
      for (const col of block.columns) {
        const found = firstProse(col);
        if (found) return found;
      }
    }
  }
  return null;
}

/** Meta description for a casebook page: subtitle first, else first prose. */
export function extractPageDescription(page: Page): string {
  const base = page.subtitle ? stripInlineMd(page.subtitle) : firstProse(page.blocks);
  return clampText(base || SITE_DESC);
}

/** Path of nav nodes from the tree root down to the page with this slug. */
export function findTrail(slug: string, nodes: NavNode[] = CASEBOOK_TREE, current: NavNode[] = []): NavNode[] | null {
  for (const node of nodes) {
    const path = [...current, node];
    if (node.slug === slug) return path;
    if (node.children) {
      const found = findTrail(slug, node.children, path);
      if (found) return found;
    }
  }
  return null;
}

export function cleanNavTitle(title: string): string {
  return title.replace(/^[A-Z] · /, '');
}

const KIND_TO_RESOURCE_TYPE: Record<Page['kind'], string> = {
  concept: 'Concept explainer',
  framework: 'Framework guide',
  toolkit: 'Interview toolkit',
  case: 'Worked case interview',
  guesstimate: 'Worked guesstimate',
  primer: 'Industry primer',
  landing: 'Guide',
};

/* ── JSON-LD builders ──────────────────────────────────────────────── */

export const ORG_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

/**
 * Official, *live* off-domain profiles that corroborate MECE as a real named
 * entity. Wiring these into Organization.sameAs is the single highest-leverage
 * entity-recognition signal: it lets Google's Knowledge Graph (and the LLMs
 * trained on it) reconcile "mece.in" to one organization and tell it apart
 * from the MECE problem-solving principle.
 *
 * RULE: add a URL only once the profile is PUBLISHED and resolves 200. A 404
 * in sameAs is worse than an omission. Uncomment / extend as each goes live.
 */
export const SOCIAL_PROFILES: string[] = [
  'https://www.linkedin.com/company/mece-prep/',
  // 'https://www.crunchbase.com/organization/mece-prep',
  // 'https://www.wikidata.org/wiki/Q__________',
  // 'https://x.com/mece_in',
  'https://www.instagram.com/mece.in/',
  // 'https://www.youtube.com/@mece-in',
];

export function organizationJsonLd() {
  return {
    '@type': 'EducationalOrganization',
    '@id': ORG_ID,
    name: SITE_NAME,
    legalName: 'MECE Prep',
    alternateName: ['MECE Prep', 'MECE.in'],
    url: SITE_URL,
    logo: {
      '@type': 'ImageObject',
      url: `${SITE_URL}/logo.png`,
    },
    image: `${SITE_URL}/opengraph-image`,
    description: SITE_DESC,
    // Hard disambiguation from the McKinsey/Minto MECE *principle*. This single
    // field tells search + AI systems the platform is a distinct named entity,
    // not the consulting concept it shares a name with.
    // 2026-09-27: widened from India-only wording now that the US + Europe
    // site and the /us/learn library exist; the India sentence is unchanged in
    // substance. Keep in step with US_ENTITY_LINE (lib/us-learn/seo.ts).
    disambiguatingDescription:
      'MECE (mece.in) is an AI practice platform for case interviews and business problem solving: MBA & PGDM placement-interview preparation in India, and consulting and business-role interview preparation in the United States and Europe. It is named after, and distinct from, the MECE problem-solving principle (Mutually Exclusive, Collectively Exhaustive) used in management consulting.',
    slogan: 'Placement interview prep, the structured way.',
    foundingDate: '2025',
    // India first; the US + Europe product launched 2026-09 at /us.
    areaServed: ['IN', 'US', 'Europe'],
    email: 'team@mece.in',
    contactPoint: {
      '@type': 'ContactPoint',
      email: 'team@mece.in',
      contactType: 'customer support',
      areaServed: ['IN', 'US', 'Europe'],
      availableLanguage: ['English', 'Hindi'],
    },
    knowsAbout: [
      'case interviews',
      'guesstimates',
      'market sizing',
      'group discussions',
      'MBA placements',
      'consulting interview preparation',
      'business frameworks',
      'business problem solving',
    ],
    ...(SOCIAL_PROFILES.length ? { sameAs: SOCIAL_PROFILES } : {}),
  };
}

export function webSiteJsonLd() {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: SITE_NAME,
    url: SITE_URL,
    description: SITE_DESC,
    publisher: { '@id': ORG_ID },
    inLanguage: 'en',
  };
}

/** Root structured-data graph rendered once in the root layout. */
export function siteGraphJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [organizationJsonLd(), webSiteJsonLd()],
  };
}

/** BreadcrumbList for a casebook page, mirroring the visible breadcrumbs. */
export function casebookBreadcrumbJsonLd(slug: string): object | null {
  const trail = findTrail(slug);
  if (!trail) return null;
  const items = [
    { name: 'The MECE Casebook', url: absoluteUrl('/learn/casebook') },
    ...trail.map((node) => ({
      name: cleanNavTitle(node.title),
      url: node.slug ? absoluteUrl(`/learn/casebook/${node.slug}`) : undefined,
    })),
  ];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      ...(item.url ? { item: item.url } : {}),
    })),
  };
}

/** Article + LearningResource node for a casebook page. */
export function casebookArticleJsonLd(page: Page) {
  const url = absoluteUrl(`/learn/casebook/${page.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': ['Article', 'LearningResource'],
    '@id': `${url}#article`,
    mainEntityOfPage: url,
    url,
    headline: page.title,
    description: extractPageDescription(page),
    inLanguage: 'en',
    isAccessibleForFree: true,
    learningResourceType: KIND_TO_RESOURCE_TYPE[page.kind],
    educationalLevel: 'Postgraduate (MBA/PGDM)',
    audience: {
      '@type': 'EducationalAudience',
      educationalRole: 'student',
    },
    ...(page.meta?.tags?.length ? { keywords: page.meta.tags.join(', ') } : {}),
    ...(page.meta?.readingTimeMin
      ? { timeRequired: `PT${page.meta.readingTimeMin}M` }
      : {}),
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
  };
}

/* ── FAQ schema ────────────────────────────────────────────────────── */

/** FAQPage structured data — improves rich snippet eligibility and AEO extraction. */
export function faqPageJsonLd(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

/* ── SoftwareApplication / HowTo (AEO surfaces for /explore-mece) ───── */

/**
 * SoftwareApplication schema. Answer engines (ChatGPT, Perplexity, Google AI
 * Overviews) lean on this type to decide *what a product is* and *what it
 * costs* — it is the single highest-leverage schema for a SaaS product, and
 * `/` cannot carry it because `/` is already the FAQPage + WebSite entity.
 *
 * `offers` deliberately advertises the ₹0 tier: the extractable fact we want
 * cited is "free to start", not the paid price.
 */
export function softwareApplicationJsonLd(opts: {
  name?: string;
  description: string;
  url: string;
  ratingValue?: number;
  ratingCount?: number;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: opts.name || 'MECE',
    applicationCategory: 'EducationalApplication',
    applicationSubCategory: 'Interview preparation',
    operatingSystem: 'Web browser',
    url: absoluteUrl(opts.url),
    description: opts.description,
    inLanguage: 'en',
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
    audience: {
      '@type': 'EducationalAudience',
      educationalRole: 'student',
      audienceType: 'MBA and PGDM students',
    },
    featureList: [
      'Live AI case interview with a conversational interviewer',
      'Guesstimate practice with a scoring backstop',
      'Six-dimension scoring rubric with written feedback',
      'Group discussion briefs',
      'National and college leaderboards',
      'Free casebook with 50+ worked examples',
    ],
    offers: {
      '@type': 'Offer',
      price: 0,
      priceCurrency: 'INR',
      availability: 'https://schema.org/InStock',
      description: "Today's case and guesstimate are free, no account required.",
      url: absoluteUrl(opts.url),
      seller: { '@id': ORG_ID },
    },
    ...(opts.ratingValue && opts.ratingCount
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: opts.ratingValue,
            ratingCount: opts.ratingCount,
            bestRating: 5,
          },
        }
      : {}),
  };
}

/**
 * HowTo schema. This is the AEO workhorse: when someone asks an answer engine
 * "how do I practise case interviews for free", a HowTo with numbered steps is
 * the shape most likely to be lifted verbatim into the answer with a citation.
 * Keep step text short, imperative and self-contained.
 */
export function howToJsonLd(opts: {
  name: string;
  description: string;
  url: string;
  totalMinutes?: number;
  steps: { name: string; text: string }[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: opts.name,
    description: opts.description,
    inLanguage: 'en',
    ...(opts.totalMinutes ? { totalTime: `PT${opts.totalMinutes}M` } : {}),
    estimatedCost: { '@type': 'MonetaryAmount', currency: 'INR', value: 0 },
    supply: { '@type': 'HowToSupply', name: 'A web browser' },
    tool: { '@type': 'HowToTool', name: 'MECE' },
    publisher: { '@id': ORG_ID },
    step: opts.steps.map((s, i) => ({
      '@type': 'HowToStep',
      position: i + 1,
      name: s.name,
      text: s.text,
      url: `${absoluteUrl(opts.url)}#step-${i + 1}`,
    })),
  };
}

/* ── Pricing / Product schema ──────────────────────────────────────── */

/** Product + Offer structured data for the /pricing page. */
export function pricingProductJsonLd(plans: {
  name: string;
  description: string;
  price: number;
  currency?: string;
  url?: string;
}[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': plans.map((plan) => ({
      '@type': 'Product',
      name: `MECE ${plan.name}`,
      description: plan.description,
      brand: { '@id': ORG_ID },
      offers: {
        '@type': 'Offer',
        price: plan.price,
        priceCurrency: plan.currency || 'INR',
        availability: 'https://schema.org/InStock',
        url: plan.url || absoluteUrl('/pricing'),
        seller: { '@id': ORG_ID },
      },
    })),
  };
}

/* ── Generic Article schema ────────────────────────────────────────── */

/** Article JSON-LD for static pages like /methodology, /about. */
export function genericArticleJsonLd(opts: {
  title: string;
  description: string;
  url: string;
  datePublished?: string;
  dateModified?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: opts.title,
    description: opts.description,
    url: absoluteUrl(opts.url),
    mainEntityOfPage: absoluteUrl(opts.url),
    inLanguage: 'en',
    author: { '@id': ORG_ID },
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
    ...(opts.datePublished ? { datePublished: opts.datePublished } : {}),
    ...(opts.dateModified ? { dateModified: opts.dateModified } : {}),
  };
}

/* ── Generic Breadcrumb schema ─────────────────────────────────────── */

/** BreadcrumbList for any page — pass an array of {name, url} items. */
export function genericBreadcrumbJsonLd(items: { name: string; url?: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      ...(item.url ? { item: absoluteUrl(item.url) } : {}),
    })),
  };
}

/* ── Glossary / DefinedTerm schema ─────────────────────────────────── */

/** DefinedTerm JSON-LD for glossary pages — improves AI extraction. */
export function glossaryTermJsonLd(opts: {
  term: string;
  definition: string;
  url: string;
  category?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTerm',
    name: opts.term,
    description: opts.definition,
    url: absoluteUrl(opts.url),
    inDefinedTermSet: {
      '@type': 'DefinedTermSet',
      name: 'MECE MBA Glossary',
      url: absoluteUrl('/glossary'),
    },
    ...(opts.category
      ? { termCode: opts.category }
      : {}),
  };
}

/** DefinedTermSet JSON-LD for /glossary index — helps answer engines ingest the full vocabulary. */
export function glossarySetJsonLd(
  terms: { term: string; slug: string; definition: string }[]
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    name: 'MECE MBA Glossary',
    description:
      'Essential consulting, finance, marketing, operations, product, and strategy terms explained for MBA placement interviews.',
    url: absoluteUrl('/glossary'),
    publisher: { '@id': ORG_ID },
    inLanguage: 'en',
    hasDefinedTerm: terms.map((t) => ({
      '@type': 'DefinedTerm',
      name: t.term,
      description: t.definition,
      url: absoluteUrl(`/glossary/${t.slug}`),
    })),
  };
}

/* ── EEAT metadata helpers ─────────────────────────────────────────── */

export const EEAT_AUTHOR = 'MECE Editorial Team';
// Org-only EEAT (no individual named). The prior "Industry Experts / Ex-MBB &
// Tier 1 Consultants" placeholder read as manufactured authority (a Helpful-
// Content / quality-rater risk) and is removed. Authorship and editorial review
// are attributed to the MECE Editorial Team as an organisation.
export const EEAT_REVIEWER = {
  name: EEAT_AUTHOR,
  credential: 'for consulting-curriculum accuracy',
};

/** Author + reviewer (organisation-level) fragment for Article schema. */
export function eeatPersonJsonLd() {
  return {
    author: {
      '@type': 'Organization',
      name: EEAT_AUTHOR,
      url: SITE_URL,
    },
    reviewedBy: {
      '@type': 'Organization',
      name: EEAT_AUTHOR,
      url: SITE_URL,
    },
  };
}

/* ── Markdown serialization (llms-full.txt) ────────────────────────── */

/** Serialize typed blocks to plain markdown for AI/LLM consumption. */
export function blocksToMarkdown(blocks: Block[], depth = 0): string {
  const out: string[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case 'hook':
      case 'prose':
        out.push(block.md);
        break;
      case 'heading':
        out.push(`${'#'.repeat(block.level + 1)} ${block.text}`);
        break;
      case 'callout':
        out.push(`> **${block.title || block.variant.toUpperCase()}:** ${block.md}`);
        break;
      case 'keyTakeaways':
        out.push(`**${block.title || 'Key takeaways'}**\n${block.items.map((i) => `- ${i}`).join('\n')}`);
        break;
      case 'steps':
        out.push(
          block.items
            .map((item, i) => {
              const marker = block.ordered ? `${i + 1}.` : '-';
              return `${marker} ${item.title ? `**${item.title}:** ` : ''}${item.md}`;
            })
            .join('\n')
        );
        break;
      case 'table': {
        const header = `| ${block.headers.join(' | ')} |`;
        const sep = `| ${block.headers.map(() => '---').join(' | ')} |`;
        const rows = block.rows.map((r) => `| ${r.join(' | ')} |`).join('\n');
        out.push(`${block.caption ? `${block.caption}\n` : ''}${header}\n${sep}\n${rows}`);
        break;
      }
      case 'mathBox':
        out.push(`**${block.title || 'Math'}:** ${block.md}`);
        break;
      case 'quote':
        out.push(`> ${block.md}${block.attribution ? `\n> — ${block.attribution}` : ''}`);
        break;
      case 'dialogue':
        out.push(
          (block.title ? `**${block.title}**\n` : '') +
            block.turns
              .map((t) => `**${t.speaker[0].toUpperCase()}${t.speaker.slice(1)}:** ${t.md}${t.note ? `\n  _Note: ${t.note}_` : ''}`)
              .join('\n')
        );
        break;
      case 'drill':
        out.push(
          `**Drill — ${block.title}**\n${block.instructions}\n` +
            block.items.map((item, i) => `${i + 1}. Q: ${item.prompt}\n   A: ${item.answer}`).join('\n')
        );
        break;
      case 'comparison':
        out.push(
          `${block.title ? `**${block.title}**\n` : ''}| ${block.headers.join(' | ')} |\n| --- | --- | --- |\n` +
            block.rows.map((r) => `| ${r.label ? `**${r.label}** ` : ''}${r.cells.join(' | ')} |`).join('\n')
        );
        break;
      case 'caseSection':
        out.push(`## ${block.title || block.label[0].toUpperCase() + block.label.slice(1)}`);
        out.push(blocksToMarkdown(block.blocks, depth + 1));
        break;
      case 'reveal':
        out.push(`**${block.summary}**`);
        out.push(blocksToMarkdown(block.blocks, depth + 1));
        break;
      case 'columns':
        for (const col of block.columns) out.push(blocksToMarkdown(col, depth + 1));
        break;
      case 'svg':
      case 'diagram':
        if ('caption' in block && block.caption) out.push(`_Diagram: ${block.caption}_`);
        break;
      case 'divider':
        out.push('---');
        break;
    }
  }
  return out.filter(Boolean).join('\n\n');
}


/* ── International (US + Europe) site — 2026-09-25 ───────────────────── */

export const US_SITE_TITLE = 'AI Case Interview Practice for Consulting Recruiting | MECE';
export const US_SITE_DESC =
  'Practice case interviews and market sizing questions with an AI interviewer that pushes back like McKinsey, BCG and Bain. Scored on six dimensions in about a minute. Free daily case.';

/**
 * hreflang pairs. India is `/`, the international site is `/us`. x-default
 * stays on India's `/` (the primary market) — Google falls back to it only for
 * locales we have not listed. Europe is served English at /us (en-GB, en-IE).
 */
const HREFLANG_HOME_INTL = {
  'en-IN': '/',
  'en-US': '/us',
  'en-GB': '/us',
  'en-IE': '/us',
  'x-default': '/',
} as const;

const HREFLANG_PRICING_INTL = {
  'en-IN': '/pricing',
  'en-US': '/us/pricing',
  'en-GB': '/us/pricing',
  'en-IE': '/us/pricing',
  'x-default': '/pricing',
} as const;

// International site switched off (2026-10-07, lib/market.ts
// INTL_MARKET_ACTIVE): /us redirects, so it must not be declared as an
// alternate. India alone is left, self-referencing.
export const HREFLANG_HOME = INTL_MARKET_ACTIVE
  ? HREFLANG_HOME_INTL
  : ({ 'en-IN': '/', 'x-default': '/' } as const);

export const HREFLANG_PRICING = INTL_MARKET_ACTIVE
  ? HREFLANG_PRICING_INTL
  : ({ 'en-IN': '/pricing', 'x-default': '/pricing' } as const);

/** SoftwareApplication for the international site: USD offers, US audience. */
export function usSoftwareApplicationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'MECE',
    applicationCategory: 'EducationalApplication',
    applicationSubCategory: 'Case interview preparation',
    operatingSystem: 'Web browser',
    url: absoluteUrl('/us'),
    description: US_SITE_DESC,
    inLanguage: 'en-US',
    publisher: { '@id': ORG_ID },
    isPartOf: { '@id': WEBSITE_ID },
    audience: {
      '@type': 'EducationalAudience',
      educationalRole: 'student',
      audienceType: 'MBA and undergraduate candidates recruiting for consulting, finance and strategy roles',
    },
    featureList: [
      'Live AI case interview that answers clarifying questions and pushes back',
      'Consulting case bank set in US markets: profitability, market entry, M&A, pricing, growth, operations',
      'Market sizing (guesstimate) practice with an arithmetic check',
      'Six-dimension scoring with written feedback in about a minute',
      'A free daily case and market sizing question',
      'Leaderboard for candidates in the US and Europe',
    ],
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'USD',
      lowPrice: 0,
      highPrice: 119,
      offerCount: 5,
      url: absoluteUrl('/us/pricing'),
      seller: { '@id': ORG_ID },
    },
  };
}

/** ItemList for index pages (case examples, market sizing questions). */
export function itemListJsonLd(opts: { name: string; url: string; items: { name: string; url: string }[] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: opts.name,
    url: absoluteUrl(opts.url),
    numberOfItems: opts.items.length,
    itemListElement: opts.items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      url: absoluteUrl(it.url),
    })),
  };
}
