import { withIncident } from '@/lib/server-incidents';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { SITE_URL } from '@/lib/seo';

export const dynamic = 'force-dynamic';

/**
 * On-demand refresh of /insights, RSS, XML sitemaps, llms.txt, and MBA prep hubs
 * when the backend auto-publishes an insight, plus best-effort IndexNow push
 * for instant Bing / ChatGPT Search / Perplexity indexing when INDEXNOW_KEY
 * is configured. Auth: shared CRON_SECRET.
 */
async function servePOST(req: Request) {
  const secret = (process.env.CRON_SECRET || '').trim();
  const auth = req.headers.get('authorization') || '';
  const headerSecret = (req.headers.get('x-cron-secret') || '').trim();
  const authorized = !!secret && (auth === `Bearer ${secret}` || headerSecret === secret);
  if (!authorized) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let slug = '';
  let topicSlug = '';
  try {
    const body = (await req.json()) as { slug?: unknown; topic_slug?: unknown };
    if (typeof body?.slug === 'string') {
      slug = body.slug.trim().replace(/[^a-z0-9-]/gi, '');
    }
    if (typeof body?.topic_slug === 'string') {
      topicSlug = body.topic_slug.trim().replace(/[^a-z0-9-]/gi, '');
    }
  } catch {
    /* optional body */
  }

  const revalidated: string[] = [
    '/insights',
    '/insights/feed.xml',
    '/sitemap.xml',
    '/news-sitemap.xml',
    '/llms.txt',
    '/insights/gd-topics',
    '/insights/wat-topics',
    '/insights/pi-questions',
  ];

  revalidatePath('/insights', 'page');
  revalidatePath('/insights/feed.xml');
  revalidatePath('/sitemap.xml');
  revalidatePath('/news-sitemap.xml');
  revalidatePath('/llms.txt');
  revalidatePath('/insights/gd-topics', 'page');
  revalidatePath('/insights/wat-topics', 'page');
  revalidatePath('/insights/pi-questions', 'page');
  if (topicSlug) {
    revalidatePath(`/insights/topic/${topicSlug}`, 'page');
    revalidated.push(`/insights/topic/${topicSlug}`);
  }
  if (slug) {
    revalidatePath(`/insights/${slug}`, 'page');
    revalidated.push(`/insights/${slug}`);
  }

  let indexnowStatus: number | null = null;
  const indexNowKey = (process.env.INDEXNOW_KEY || '').trim();
  if (indexNowKey && /^[A-Za-z0-9-]{8,128}$/.test(indexNowKey) && slug) {
    try {
      const host = new URL(SITE_URL).host;
      const urlList = [
        `${SITE_URL}/insights/${slug}`,
        `${SITE_URL}/insights`,
        `${SITE_URL}/insights/gd-topics`,
        `${SITE_URL}/insights/wat-topics`,
        `${SITE_URL}/insights/pi-questions`,
      ];
      const res = await fetch('https://api.indexnow.org/indexnow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify({
          host,
          key: indexNowKey,
          keyLocation: `${SITE_URL}/indexnow-key.txt`,
          urlList,
        }),
        signal: AbortSignal.timeout(4000),
      });
      indexnowStatus = res.status;
    } catch {
      indexnowStatus = 0;
    }
  }

  return NextResponse.json({
    ok: true,
    revalidated,
    ...(indexnowStatus !== null ? { indexnow_status: indexnowStatus } : {}),
  });
}

export const POST = withIncident('/api/revalidate/insights', 'POST', servePOST);
