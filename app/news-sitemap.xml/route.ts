import { SITE_URL } from '@/lib/seo';
import { getPublishedSeoPages } from '@/lib/seo-pages';

export const revalidate = 900;

function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Google News & fresh-crawl XML sitemap for MECE Insights.
 * Articles published in the last 48 hours include <news:news> metadata per
 * Google News specifications; falls back to the 10 newest published insights
 * if none are within 48h so the sitemap is always valid and non-empty.
 */
export async function GET() {
  const pages = await getPublishedSeoPages(50);
  const now = Date.now();
  const cutoff48h = now - 48 * 60 * 60 * 1000;

  const recent48h = pages.filter((p) => {
    const t = Date.parse(p.published_at || p.created_at || '');
    return Number.isFinite(t) && t >= cutoff48h;
  });

  const rows = recent48h.length > 0 ? recent48h : pages.slice(0, 10);

  const items = rows
    .map((p) => {
      const pub = p.published_at || p.created_at;
      const mod = p.updated_at || pub;
      const loc = escXml(`${SITE_URL}/insights/${p.slug}`);
      const pubIso = new Date(pub).toISOString();
      const modIso = new Date(mod).toISOString();
      const isFresh = recent48h.length > 0;
      const newsBlock = isFresh
        ? `\n    <news:news>\n      <news:publication>\n        <news:name>MECE Insights</news:name>\n        <news:language>en</news:language>\n      </news:publication>\n      <news:publication_date>${escXml(pubIso)}</news:publication_date>\n      <news:title>${escXml(p.title)}</news:title>${
            p.keywords?.length ? `\n      <news:keywords>${escXml(p.keywords.slice(0, 10).join(', '))}</news:keywords>` : ''
          }\n    </news:news>`
        : '';
      return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${escXml(modIso)}</lastmod>${newsBlock}\n  </url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${items}\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=900',
    },
  });
}
