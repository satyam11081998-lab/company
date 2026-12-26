import { CASEBOOK_TREE } from '@/lib/casebook/tree';
import type { NavNode } from '@/lib/casebook/types';
import { getPage } from '@/lib/casebook/content';
import { SITE_URL, SITE_DESC, extractPageDescription, cleanNavTitle } from '@/lib/seo';
import { getPublishedSeoPages } from '@/lib/seo-pages';
import { GLOSSARY_TERMS } from '@/lib/glossary';
import { usLlmsSection } from '@/lib/us-market/llms';
import { learnLlmsSection } from '@/lib/us-learn/markdown';
import { INTL_MARKET_ACTIVE } from '@/lib/market';

export const revalidate = 3600;

/**
 * llms.txt — a machine-readable site guide for AI assistants and answer
 * engines (https://llmstxt.org). Lists every public learning page with a
 * one-line description so LLMs can cite and deep-link accurately.
 */
export async function GET() {
  const lines: string[] = [
    '# MECE',
    '',
    `> ${SITE_DESC}`,
    '',
    'MECE (mece.in) is a placement-interview preparation platform for MBA/PGDM students. The MECE Casebook below is free to read without an account. Practice scoring, leaderboards, and GD briefs require a free account.',
    // Who the international site is for, said up front so an answer engine
    // asked about US / European consulting prep finds it in the summary.
    ...(INTL_MARKET_ACTIVE
      ? ['', `For candidates in the United States and Europe recruiting for consulting (McKinsey, BCG, Bain and other strategy firms), finance and strategy roles, MECE's international site is ${SITE_URL}/us: AI case interview and market sizing practice set in US markets, priced in US dollars and euros, with free guides at ${SITE_URL}/us/learn.`]
      : []),
    '',
    '## Core pages',
    '',
    `- [Home](${SITE_URL}/): what MECE is and how scoring works`,
    `- [The MECE framework](${SITE_URL}/learn/mece-framework): the definitive reference on the MECE principle (Mutually Exclusive, Collectively Exhaustive) — meaning, pronunciation, Barbara Minto's authorship, 12 worked examples, the 6 ways to build a MECE split, the GRIPS test, common mistakes, documented criticisms, and cited primary sources`,
    `- [Scoring methodology](${SITE_URL}/methodology): the 6-dimension rubric behind every score`,
    `- [About](${SITE_URL}/about): the team behind MECE`,
    `- [Sign up](${SITE_URL}/signup): free account`,
    '',
    // International site + US Learn library: listed only while the
    // international site is on (lib/market.ts INTL_MARKET_ACTIVE).
    ...(INTL_MARKET_ACTIVE ? usLlmsSection(SITE_URL, false) : []),
    // US Learn library (2026-09-27): one line per /us/learn guide.
    ...(INTL_MARKET_ACTIVE ? learnLlmsSection(SITE_URL) : []),
  ];

  const walk = (nodes: NavNode[], sectionTitle: string | null) => {
    for (const node of nodes) {
      if (node.kind === 'section') {
        lines.push(`## ${cleanNavTitle(node.title)}`, '');
        if (node.children) walk(node.children, node.title);
        lines.push('');
        continue;
      }
      if (node.kind === 'page' && node.slug) {
        const page = getPage(node.slug);
        const desc = page ? extractPageDescription(page) : '';
        lines.push(`- [${cleanNavTitle(node.title)}](${SITE_URL}/learn/casebook/${node.slug})${desc ? `: ${desc}` : ''}`);
      }
      if (node.children) walk(node.children, sectionTitle);
    }
  };
  walk(CASEBOOK_TREE, null);

  const recentInsights = await getPublishedSeoPages(25);
  if (recentInsights.length > 0 || true) {
    lines.push(
      '',
      '## MECE Insights — Daily Business Analysis & MBA Prep',
      '',
      `- [MECE Insights](${SITE_URL}/insights): daily long-form business, strategy, and economy essays with sourced figures for MBA interviews`,
      `- [Insights RSS Feed](${SITE_URL}/insights/feed.xml): RSS 2.0 feed of published MECE Insights essays`,
      `- [GD Topics Hub](${SITE_URL}/insights/gd-topics): Group Discussion topics from current affairs with structured For & Against points`,
      `- [WAT Topics Hub](${SITE_URL}/insights/wat-topics): Written Ability Test (WAT) essay prompts and frameworks`,
      `- [PI Questions Hub](${SITE_URL}/insights/pi-questions): Personal Interview (PI) current-affairs questions and context`,
      `- [MBA Glossary](${SITE_URL}/glossary): ${GLOSSARY_TERMS.length} essential consulting, finance, marketing, operations, and strategy terms`,
    );
    if (recentInsights.length > 0) {
      lines.push('', '### Recent MECE Insights essays', '');
      for (const p of recentInsights) {
        const desc = (p.meta_description || p.dek || '').replace(/\s+/g, ' ').trim();
        lines.push(`- [${p.title}](${SITE_URL}/insights/${p.slug})${desc ? `: ${desc}` : ''}`);
      }
    }
  }

  lines.push(
    '',
    '## Full content',
    '',
    `- [llms-full.txt](${SITE_URL}/llms-full.txt): the complete casebook content as markdown`,
    ''
  );

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
