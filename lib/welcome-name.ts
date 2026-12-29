// Never fall back to an email, account id or guest label.
export function welcomeName(...candidates: unknown[]): string | null {
  for (const value of candidates) {
    if (typeof value !== 'string' || /[@<>/:\\\u202a-\u202e\u2066-\u2069]/u.test(value)) continue;
    const first = value.trim().replace(/^(?:mr|mrs|ms|miss|dr|prof)\.?\s+/i, '').split(/\s+/)[0];
    if (!first || first.length > 36 || /^(?:guest|anonymous|there|user|student|undefined|null|mece|test|unknown)$/i.test(first)) continue;
    if (/^\p{L}[\p{L}\p{M}\u200c\u200d]*(?:[-'’]\p{L}[\p{L}\p{M}\u200c\u200d]*)*$/u.test(first)) return first;
  }
  return null;
}
