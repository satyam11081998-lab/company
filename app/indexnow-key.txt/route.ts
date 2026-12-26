/**
 * Public IndexNow verification key endpoint (https://www.indexnow.org/documentation).
 * Returns the key configured in INDEXNOW_KEY as text/plain so Bing, ChatGPT Search,
 * Copilot, and Perplexity can verify domain ownership when we push fresh /insights URLs.
 */
export async function GET() {
  const key = (process.env.INDEXNOW_KEY || '').trim();
  if (!key || !/^[A-Za-z0-9-]{8,128}$/.test(key)) {
    return new Response('Not configured', { status: 404 });
  }
  return new Response(key, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
