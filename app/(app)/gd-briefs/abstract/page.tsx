'use client';
import { studentError } from '@/lib/user-errors';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/components/user-context';
import { createClient } from '@/lib/supabase/client';
import { generateAbstractBrief } from '@/lib/api';
import {
  ABSTRACT_PRIMER,
  TOPIC_CATEGORIES,
  GD_OPENING_TEMPLATES,
  GD_ENDING_TEMPLATES,
  GD_ENTRY_MOVES,
  GD_RECOMMENDED_PAIR,
  GD_SVBEF_FRAMEWORK,
  topicKey,
  type AbstractBrief,
  type AbstractFramework,
  type AbstractPerspective,
  type GdSpeechTemplate,
} from '@/lib/abstract-gd';
import {
  Brain,
  Sparkles,
  AlertTriangle,
  Loader2,
  ArrowLeft,
  Lock,
  Check,
  ChevronDown,
  ChevronRight,
  Library,
  Copy,
  Star,
  BookOpen,
  FileText,
  Mic,
  MessageSquare,
  Layers,
  Route,
  Flag,
  Lightbulb,
  Newspaper,
  Compass,
  Scale,
  Quote,
  Search,
  Zap,
  FolderOpen,
  Map,
  History,
  Clock,
  TrendingUp,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';

interface LibraryItem {
  topic_key: string;
  topic: string;
  created_at: string;
}

type BriefTab = 'playbook' | 'debate' | 'templates' | 'all';
type IconComp = React.FC<{ className?: string }>;

/** Split a leading `[Tag] ...` or `Tag: ...` prefix into a label + body. */
function splitLabel(raw: string): { label: string | null; body: string } {
  const s = (raw || '').trim();
  const bracket = s.match(/^\[([^\]]{2,44})\]\s*(.+)$/);
  if (bracket) return { label: bracket[1].trim(), body: bracket[2].trim() };
  const colon = s.match(/^([^:]{2,44}):\s+(.+)$/);
  if (colon) return { label: colon[1].trim(), body: colon[2].trim() };
  return { label: null, body: s };
}

export default function AbstractGdPage() {
  const router = useRouter();
  const { hasTierAccess } = useUser();
  const locked = !hasTierAccess('lite');

  const [topic, setTopic] = useState('');
  const [brief, setBrief] = useState<AbstractBrief | null>(null);
  const [activeTab, setActiveTab] = useState<BriefTab>('playbook');
  const [showHandbookPreBrief, setShowHandbookPreBrief] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingTopic, setLoadingTopic] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Shared library
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [libOpenMobile, setLibOpenMobile] = useState(false);

  // Topic-bank categories
  const [openCats, setOpenCats] = useState<Record<string, boolean>>(
    () => (TOPIC_CATEGORIES[0] ? { [TOPIC_CATEGORIES[0].category]: true } : {}),
  );

  const viewerRef = useRef<HTMLDivElement>(null);
  const autoTopicRan = useRef(false);
  const readyKeys = useMemo(() => new Set(library.map((b) => b.topic_key)), [library]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/abstract-briefs', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (mounted && Array.isArray(data.briefs)) setLibrary(data.briefs);
      } catch { /* progressive enhancement */ }
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (autoTopicRan.current || typeof window === 'undefined') return;
    const param = new URLSearchParams(window.location.search).get('topic')?.trim();
    if (!param) return;
    autoTopicRan.current = true;
    setTopic(param);
    void generate(param);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function scrollToViewer() {
    requestAnimationFrame(() => viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  async function openFromLibrary(key: string, title: string) {
    if (locked) { router.push('/upgrade'); return; }
    setLoading(true);
    setLoadingTopic(title);
    setError(null);
    setBrief(null);
    setActiveKey(key);
    setActiveTab('playbook');
    scrollToViewer();
    try {
      const res = await fetch(`/api/abstract-briefs?key=${encodeURIComponent(key)}`, { cache: 'no-store' });
      if (res.status === 403) { router.push('/upgrade'); return; }
      if (!res.ok) throw new Error('Could not load this brief');
      const data = await res.json();
      setBrief({ topic: data.topic, ...(data.brief as Omit<AbstractBrief, 'topic'>) });
    } catch (err) {
      setError(studentError(err, 'Could not load this brief'));
    } finally {
      setLoading(false);
    }
  }

  async function generate(t: string) {
    const clean = t.trim();
    if (!clean) return;
    if (locked) { router.push('/upgrade'); return; }

    const key = topicKey(clean);
    if (readyKeys.has(key)) {
      const item = library.find((b) => b.topic_key === key);
      await openFromLibrary(key, item?.topic ?? clean);
      return;
    }

    setLoading(true);
    setLoadingTopic(clean);
    setError(null);
    setBrief(null);
    setActiveKey(key);
    setActiveTab('playbook');
    scrollToViewer();
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const data = await generateAbstractBrief(clean, session?.access_token);
      setBrief(data);
      setLibrary((prev) => prev.some((b) => b.topic_key === key)
        ? prev
        : [{ topic_key: key, topic: data.topic || clean, created_at: new Date().toISOString() }, ...prev]);
    } catch (err) {
      setError(studentError(err, 'Could not generate brief'));
    } finally {
      setLoading(false);
    }
  }

  const librarySidebar = (
    <nav className="space-y-0.5">
      {library.length === 0 ? (
        <p className="px-2 py-2.5 text-xs text-muted-foreground">
          No pages yet — generate a topic and it saves here.
        </p>
      ) : (
        library.map((b) => (
          <button
            key={b.topic_key}
            onClick={() => { setLibOpenMobile(false); openFromLibrary(b.topic_key, b.topic); }}
            className={`flex w-full items-start gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors ${
              activeKey === b.topic_key
                ? 'bg-muted font-medium text-foreground'
                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            }`}
          >
            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/70" />
            <span className="line-clamp-2">{b.topic}</span>
          </button>
        ))
      )}
    </nav>
  );

  const tabs: { id: BriefTab; label: string }[] = [
    { id: 'playbook', label: 'Playbook' },
    { id: 'debate', label: 'Context, Voices & Debate' },
    { id: 'templates', label: 'Universal Templates' },
    { id: 'all', label: 'Full Page' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Link href="/gd-briefs" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> GD Briefs
          </Link>

          {!brief && (
            <button
              type="button"
              onClick={() => setShowHandbookPreBrief((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                showHandbookPreBrief
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              {showHandbookPreBrief ? 'Hide Universal GD Templates' : 'Universal GD Templates'}
            </button>
          )}
        </div>

        <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
          {/* Left Page Tree */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 border-r border-border/60 pr-4">
              <p className="mb-2 flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Library className="h-3.5 w-3.5" /> Pages · {library.length}
              </p>
              <div className="max-h-[72vh] overflow-y-auto">{librarySidebar}</div>
            </div>
          </aside>

          {/* Main Document Column */}
          <div className="min-w-0 max-w-4xl">
            {/* Mobile Pages Drawer */}
            <div className="mb-4 lg:hidden">
              <button
                onClick={() => setLibOpenMobile((v) => !v)}
                className="flex w-full items-center justify-between rounded-lg border border-border px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-muted/40"
              >
                <span className="flex items-center gap-2">
                  <Library className="h-4 w-4 text-muted-foreground" /> Generated pages ({library.length})
                </span>
                <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${libOpenMobile ? 'rotate-180' : ''}`} />
              </button>
              {libOpenMobile && (
                <div className="mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-card p-2">{librarySidebar}</div>
              )}
            </div>

            {/* Clean Page Title & Prompt Input */}
            <div className="pb-6 border-b border-border/70">
              <div className="flex items-center gap-2.5">
                <Brain className="h-7 w-7 shrink-0 text-primary" />
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">GD Topics</h1>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Generate a structured GD playbook for any abstract, business, HR, or internal topic not in the daily news.
                {locked && ' Method & templates are free; brief generation requires Lite/Pro.'}
              </p>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') generate(topic); }}
                  placeholder='Type any topic — e.g. "Black or White", "Is GST helping small businesses?", or an internal GD topic'
                  className="h-10 flex-1 rounded-lg border border-border bg-muted/30 px-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-primary/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
                <button
                  onClick={() => generate(topic)}
                  disabled={loading || !topic.trim()}
                  className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : locked ? <Lock className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                  {loading ? 'Generating…' : 'Generate'}
                </button>
              </div>
              <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                <Check className="h-3.5 w-3.5 text-primary" />
                Cached topics open instantly without using AI credits.
              </p>
            </div>

            {/* Optional Universal Handbook before a brief is generated */}
            {!brief && !loading && showHandbookPreBrief && (
              <div className="py-6 border-b border-border/70">
                <UniversalTemplatesHandbook />
              </div>
            )}

            {/* ── ACTIVE DOCUMENT VIEWER ── */}
            <div ref={viewerRef} className="scroll-mt-24">
              {loading && (
                <div className="my-6 rounded-xl border border-border/70 bg-muted/20 p-6">
                  <div className="flex items-center gap-3">
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">Writing playbook for &ldquo;{loadingTopic}&rdquo;…</p>
                      <p className="text-xs text-muted-foreground">Generating openings, mid-GD entry moves, frameworks, and closings (~8–15 s).</p>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-full animate-pulse rounded bg-muted" />
                    <div className="h-3 w-4/5 animate-pulse rounded bg-muted" />
                  </div>
                </div>
              )}

              {error && !loading && (
                <div className="my-5 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {brief && !loading && (
                <article className="py-6">
                  {/* Page Header + Tab Strip */}
                  <div className="mb-6">
                    <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Topic Playbook</div>
                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                      {brief.topic}
                    </h2>

                    <div className="mt-4 flex flex-wrap gap-1 border-b border-border/70">
                      {tabs.map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors sm:text-sm ${
                              active
                                ? 'border-primary text-foreground'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {tab.id === 'templates' && <Star className="h-3.5 w-3.5 text-primary" />}
                            <span>{tab.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* TAB: PLAYBOOK */}
                  {(activeTab === 'playbook' || activeTab === 'all') && (
                    <div className="space-y-8">
                      {/* 1. How to Open */}
                      {brief.opening_lines.length > 0 && (
                        <section>
                          <NotionHeading icon={Mic} title="How to open the GD" subtitle="Lead cleanly in the first 30 seconds" />
                          <QuoteBlock text={brief.opening_lines[0]} label="Primary Opening" />
                          {brief.opening_lines.length > 1 && (
                            <div className="mt-2">
                              <NotionToggle title={`${brief.opening_lines.length - 1} alternative opening styles`}>
                                <div className="space-y-2.5 pt-1">
                                  {brief.opening_lines.slice(1).map((line, i) => {
                                    const { label, body } = splitLabel(line);
                                    return <QuoteBlock key={i} text={body} label={label ?? `Option ${i + 2}`} />;
                                  })}
                                </div>
                              </NotionToggle>
                            </div>
                          )}
                        </section>
                      )}

                      {/* 2. What if someone already started? */}
                      {brief.entry_tactics && brief.entry_tactics.length > 0 && (
                        <section>
                          <NotionHeading
                            icon={MessageSquare}
                            title="What if someone already started? (Enter without stopping)"
                            subtitle="Pick the exact move that fits the moment in the room"
                          />
                          <div className="space-y-2">
                            {brief.entry_tactics.map((tactic, i) => {
                              const { label, body } = splitLabel(tactic);
                              return (
                                <NotionToggle
                                  key={i}
                                  defaultOpen={i < 2}
                                  badge={label ?? `Move ${i + 1}`}
                                  title={body.length > 90 && i >= 2 ? body.slice(0, 88) + '…' : 'Ready-to-speak bridge'}
                                >
                                  <QuoteBlock text={body} />
                                </NotionToggle>
                              );
                            })}
                          </div>
                        </section>
                      )}

                      {/* 3. Frameworks */}
                      {brief.frameworks && brief.frameworks.length > 0 && (
                        <section>
                          <NotionHeading
                            icon={Layers}
                            title={`Frameworks to carry in (${brief.frameworks.length})`}
                            subtitle="Adaptable mental models chosen specifically for this topic"
                          />
                          <div className="space-y-2.5">
                            {brief.frameworks.map((fw, i) => (
                              <FrameworkToggle key={i} fw={fw} index={i} defaultOpen={i < 2} />
                            ))}
                          </div>
                        </section>
                      )}

                      {/* 4. 10-minute room flow */}
                      {brief.sample_structure.length > 0 && (
                        <section>
                          <NotionHeading icon={Route} title="10-minute discussion flow" />
                          <ol className="space-y-2 pl-1">
                            {brief.sample_structure.map((step, i) => {
                              const { label, body } = splitLabel(step);
                              return (
                                <li key={i} className="flex items-start gap-3 rounded-lg px-2 py-1.5 text-sm leading-relaxed text-foreground">
                                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-muted text-xs font-semibold text-foreground">
                                    {i + 1}
                                  </span>
                                  <span>
                                    {label && <strong className="mr-1.5 font-semibold text-foreground">{label}:</strong>}
                                    <span className="text-foreground/90">{body}</span>
                                  </span>
                                </li>
                              );
                            })}
                          </ol>
                        </section>
                      )}

                      {/* 5. How to Close */}
                      {brief.closing_lines.length > 0 && (
                        <section>
                          <NotionHeading icon={Flag} title="How to close with synthesis" subtitle="Synthesise both sides — never just repeat your opening" />
                          <QuoteBlock text={brief.closing_lines[0]} label="Primary Conclusion" />
                          {brief.closing_lines.length > 1 && (
                            <div className="mt-2">
                              <NotionToggle title={`${brief.closing_lines.length - 1} alternative closing styles`}>
                                <div className="space-y-2.5 pt-1">
                                  {brief.closing_lines.slice(1).map((line, i) => {
                                    const { label, body } = splitLabel(line);
                                    return <QuoteBlock key={i} text={body} label={label ?? `Close ${i + 2}`} />;
                                  })}
                                </div>
                              </NotionToggle>
                            </div>
                          )}
                        </section>
                      )}

                      {/* Final Rule Callout */}
                      <NotionCallout icon={Lightbulb} title="One final rule" tone="insight">
                        <div className="grid gap-2 pt-1 sm:grid-cols-3">
                          {GD_RECOMMENDED_PAIR.rule.map((r) => (
                            <div key={r.phase} className="rounded-md border border-border/60 bg-background/70 px-3 py-2">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">{r.phase}</p>
                              <p className="mt-0.5 text-xs text-foreground">{r.question}</p>
                            </div>
                          ))}
                        </div>
                      </NotionCallout>

                      {/* Related GD Topics — quick expansion from Playbook */}
                      {brief.related_topics && brief.related_topics.length > 0 && (
                        <RelatedTopicsBlock
                          topics={brief.related_topics}
                          loading={loading}
                          onSelect={(t) => { setTopic(t); void generate(t); }}
                        />
                      )}
                    </div>
                  )}

                  {/* TAB: CONTEXT, VOICES & DEBATE */}
                  {(activeTab === 'debate' || activeTab === 'all') && (
                    <div className={`space-y-8 ${activeTab === 'all' ? 'mt-10 pt-8 border-t border-border/70' : ''}`}>
                      {(brief.timeline?.past || brief.timeline?.present || brief.timeline?.future) && (
                        <section>
                          <NotionHeading
                            icon={History}
                            title="Past · Present · Expected Future"
                            subtitle="Walk in knowing where the debate came from, today's facts, and what happens next"
                          />
                          <div className="grid gap-3 md:grid-cols-3">
                            {brief.timeline?.past && (
                              <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5">
                                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                  <History className="h-3.5 w-3.5 text-primary" /> Past roots
                                </p>
                                <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{brief.timeline.past}</p>
                              </div>
                            )}
                            {brief.timeline?.present && (
                              <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5">
                                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                  <Clock className="h-3.5 w-3.5 text-primary" /> Present stakes
                                </p>
                                <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{brief.timeline.present}</p>
                              </div>
                            )}
                            {brief.timeline?.future && (
                              <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5">
                                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                  <TrendingUp className="h-3.5 w-3.5 text-primary" /> Expected future
                                </p>
                                <p className="mt-1.5 text-sm leading-relaxed text-foreground/90">{brief.timeline.future}</p>
                              </div>
                            )}
                          </div>
                        </section>
                      )}

                      {brief.notable_voices && brief.notable_voices.length > 0 && (
                        <section>
                          <NotionHeading
                            icon={BookOpen}
                            title="Thinkers, philosophers & editorials"
                            subtitle="Well-read viewpoints and notable voices to elevate your contribution"
                          />
                          <div className="grid gap-3 sm:grid-cols-2">
                            {brief.notable_voices.map((v, i) => (
                              <div key={i} className="rounded-lg border border-border/70 bg-muted/20 p-3.5">
                                <p className="text-sm font-semibold text-foreground">{v.speaker}</p>
                                {v.context && <p className="text-xs text-muted-foreground">{v.context}</p>}
                                <p className="mt-2 text-sm leading-relaxed text-foreground/90">{v.take}</p>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {brief.further_reading && brief.further_reading.length > 0 && (
                        <section>
                          <NotionHeading
                            icon={ExternalLink}
                            title="Further reading — news, blogs & essays"
                            subtitle="Verified external sources you can open and read directly"
                          />
                          <div className="space-y-2">
                            {brief.further_reading.map((item, i) => (
                              <a
                                key={i}
                                href={item.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-start justify-between gap-3 rounded-lg border border-border/70 bg-card/40 p-3.5 transition-colors hover:border-primary/40 hover:bg-muted/40"
                              >
                                <div className="min-w-0">
                                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">{item.source}</p>
                                  <p className="mt-0.5 text-sm font-medium text-foreground">{item.title}</p>
                                  {item.takeaway && <p className="mt-1 text-xs text-muted-foreground">{item.takeaway}</p>}
                                </div>
                                <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" />
                              </a>
                            ))}
                          </div>
                        </section>
                      )}

                      {brief.perspectives && brief.perspectives.length > 0 && (
                        <section>
                          <NotionHeading icon={Newspaper} title="Editorial viewpoints" />
                          <div className="space-y-3">
                            {brief.perspectives.map((p, i) => <PerspectiveBlock key={i} p={p} />)}
                          </div>
                        </section>
                      )}

                      {brief.interpretations.length > 0 && (
                        <section>
                          <NotionHeading icon={Compass} title="Interpretations — ways to decode the topic" />
                          <ol className="space-y-2">
                            {brief.interpretations.map((interp, i) => {
                              const { label, body } = splitLabel(interp);
                              return (
                                <li key={i} className="flex items-start gap-2.5 text-sm leading-relaxed">
                                  <span className="mt-0.5 font-mono text-xs text-muted-foreground">0{i + 1}</span>
                                  <div>
                                    {label && <strong className="mr-1.5 text-foreground">{label}:</strong>}
                                    <span className="text-foreground/90">{body}</span>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                        </section>
                      )}

                      {/* 2-Column Comparison */}
                      <section>
                        <NotionHeading icon={Scale} title="Both sides — steelman arguments" />
                        <div className="grid gap-6 rounded-lg border border-border/70 bg-muted/15 p-4 md:grid-cols-2">
                          <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                              Supportive / Case For
                            </p>
                            <ul className="space-y-2 text-sm leading-relaxed text-foreground/90">
                              {brief.balanced_for.map((pt, i) => (
                                <li key={i} className="flex gap-2">
                                  <span className="text-emerald-500">+</span>
                                  <span>{pt}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div className="border-t border-border/60 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                              Critical / Risks Against
                            </p>
                            <ul className="space-y-2 text-sm leading-relaxed text-foreground/90">
                              {brief.balanced_against.map((pt, i) => (
                                <li key={i} className="flex gap-2">
                                  <span className="text-rose-500">−</span>
                                  <span>{pt}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      </section>

                      {brief.analogies.length > 0 && (
                        <section>
                          <NotionHeading icon={Quote} title="Real examples & analogies to cite" />
                          <div className="space-y-2.5">
                            {brief.analogies.map((ex, i) => {
                              const { label, body } = splitLabel(ex);
                              return <QuoteBlock key={i} text={body} label={label ?? `Example ${i + 1}`} />;
                            })}
                          </div>
                        </section>
                      )}

                      {brief.lenses.length > 0 && (
                        <section>
                          <NotionHeading icon={Search} title="Quick angle table" />
                          <div className="divide-y divide-border/60 rounded-lg border border-border/70">
                            {brief.lenses.map((lens, i) => {
                              const { label, body } = splitLabel(lens);
                              return (
                                <div key={i} className="grid gap-1 px-3.5 py-2.5 text-sm sm:grid-cols-[170px_minmax(0,1fr)] sm:gap-4">
                                  <span className="font-medium text-muted-foreground">{label ?? `Angle ${i + 1}`}</span>
                                  <span className="text-foreground/90">{body}</span>
                                </div>
                              );
                            })}
                          </div>
                        </section>
                      )}

                      {brief.idea_pool.length > 0 && (
                        <section>
                          <NotionHeading icon={Zap} title="Idea pool — brainstorm hooks" />
                          <div className="flex flex-wrap gap-1.5">
                            {brief.idea_pool.map((idea, i) => (
                              <span key={i} className="rounded-md bg-muted px-2.5 py-1 text-xs text-foreground/90">
                                {idea}
                              </span>
                            ))}
                          </div>
                        </section>
                      )}

                      {brief.pitfalls.length > 0 && (
                        <NotionCallout icon={AlertTriangle} title="Pitfalls to avoid" tone="warning">
                          <ul className="mt-1 space-y-1.5 text-sm text-foreground/90">
                            {brief.pitfalls.map((p, i) => (
                              <li key={i} className="flex gap-2">
                                <span className="text-warning">•</span>
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        </NotionCallout>
                      )}
                    </div>
                  )}

                  {/* TAB: UNIVERSAL TEMPLATES HANDBOOK */}
                  {activeTab === 'templates' && <UniversalTemplatesHandbook />}
                </article>
              )}
            </div>

            {/* Topic Bank */}
            <section className="mt-8 border-t border-border/70 pt-6">
              <NotionHeading icon={FolderOpen} title="Topic bank" subtitle="Click any prompt to open or generate its playbook" />
              <div className="space-y-1.5">
                {TOPIC_CATEGORIES.map((cat) => {
                  const open = !!openCats[cat.category];
                  return (
                    <div key={cat.category} className="rounded-lg border border-border/70 bg-card/40">
                      <button
                        onClick={() => setOpenCats((prev) => ({ ...prev, [cat.category]: !prev[cat.category] }))}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/40"
                      >
                        {open ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                        <span className="font-medium text-foreground">{cat.category}</span>
                        <span className="hidden text-xs text-muted-foreground sm:inline">— {cat.blurb}</span>
                      </button>
                      {open && (
                        <div className="flex flex-wrap gap-1.5 px-4 pb-3 pt-1">
                          {cat.topics.map((t) => {
                            const ready = readyKeys.has(topicKey(t));
                            return (
                              <button
                                key={t}
                                onClick={() => { setTopic(t); generate(t); }}
                                disabled={loading}
                                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs transition-colors disabled:opacity-50 ${
                                  ready
                                    ? 'border-primary/35 bg-primary/5 font-medium text-primary hover:bg-primary/10'
                                    : 'border-border/80 bg-background text-foreground/90 hover:bg-muted'
                                }`}
                              >
                                {ready && <Check className="h-3 w-3" />}
                                {t}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Method Primer */}
            <section className="mt-8 border-t border-border/70 pt-6 pb-8">
              <NotionHeading icon={Brain} title="The 6-step method — learn once, crack any GD" />
              <div className="space-y-1.5">
                {ABSTRACT_PRIMER.map((step) => (
                  <NotionToggle key={step.title} title={step.title}>
                    <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                    <p className="mt-2 rounded bg-muted/50 px-3 py-1.5 text-xs text-foreground">
                      <strong>Drill:</strong> {step.drill}
                    </p>
                  </NotionToggle>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

/* ───────────────────── MECE Building Blocks ───────────────────── */

function NotionHeading({ icon: Icon, title, subtitle }: { icon: IconComp; title: string; subtitle?: string }) {
  return (
    <div className="mb-3 border-b border-border/60 pb-1.5">
      <h3 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground sm:text-lg">
        <Icon className="h-4 w-4 shrink-0 text-primary" />
        <span>{title}</span>
      </h3>
      {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

function NotionCallout({
  icon: Icon,
  title,
  tone = 'neutral',
  children,
}: {
  icon: IconComp;
  title: string;
  tone?: 'neutral' | 'insight' | 'warning';
  children: React.ReactNode;
}) {
  const cls =
    tone === 'warning'
      ? 'border-border bg-warning/10'
      : tone === 'insight'
      ? 'border-border bg-primary/5'
      : 'border-border bg-muted/40';
  const iconCls =
    tone === 'warning' ? 'text-warning' : tone === 'insight' ? 'text-primary' : 'text-muted-foreground';

  return (
    <div className={`rounded-lg border p-4 ${cls}`}>
      <div className="flex items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconCls}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <div className="mt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

function QuoteBlock({
  text,
  label,
}: {
  text: string;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    }).catch(() => {});
  }

  return (
    <blockquote className="group relative border-l-2 border-border bg-muted/25 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {label && (
            <span className="mb-1 inline-block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
            </span>
          )}
          <p className="text-sm leading-relaxed text-foreground">&ldquo;{text}&rdquo;</p>
        </div>
        <button
          type="button"
          onClick={copy}
          title="Copy line"
          className="inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 text-[11px] text-muted-foreground opacity-70 transition hover:bg-muted hover:text-foreground group-hover:opacity-100"
        >
          {copied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </blockquote>
  );
}

function NotionToggle({
  title,
  badge,
  starred,
  defaultOpen = false,
  children,
}: {
  title: string;
  badge?: string;
  starred?: boolean;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-border/60 bg-card/30">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted/40"
      >
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        {badge && (
          <span className="shrink-0 rounded bg-muted px-2 py-0.5 text-[11px] font-semibold text-foreground">
            {badge}
          </span>
        )}
        <span className="flex-1 font-medium text-foreground">{title}</span>
        {starred && <Star className="h-3.5 w-3.5 shrink-0 fill-primary text-primary" />}
      </button>
      {open && <div className="border-t border-border/50 px-4 py-3">{children}</div>}
    </div>
  );
}

function FrameworkToggle({
  fw,
  index,
  defaultOpen,
}: {
  fw: AbstractFramework;
  index: number;
  defaultOpen?: boolean;
}) {
  return (
    <NotionToggle
      defaultOpen={defaultOpen}
      badge={`Framework ${index + 1}`}
      title={fw.name}
    >
      {fw.when_to_use && (
        <p className="mb-3 text-xs italic text-muted-foreground">{fw.when_to_use}</p>
      )}
      <div className="divide-y divide-border/50 rounded-md border border-border/60 bg-background/50">
        {fw.dimensions.map((raw, i) => {
          const { label, body } = splitLabel(raw);
          return (
            <div key={i} className="grid gap-1 px-3 py-2 text-sm sm:grid-cols-[165px_minmax(0,1fr)] sm:gap-4">
              <span className="font-medium text-primary">{label ?? `Point ${i + 1}`}</span>
              <span className="text-foreground/90">{body}</span>
            </div>
          );
        })}
      </div>
    </NotionToggle>
  );
}

function RelatedTopicsBlock({
  topics,
  loading,
  onSelect,
}: {
  topics: string[];
  loading: boolean;
  onSelect: (topic: string) => void;
}) {
  return (
    <section>
      <NotionHeading
        icon={Compass}
        title="Explore broader & related GD topics"
        subtitle="Click any connected topic to generate a full playbook for it"
      />
      <div className="flex flex-wrap gap-2">
        {topics.map((t, i) => (
          <button
            key={i}
            type="button"
            disabled={loading}
            onClick={() => onSelect(t)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary disabled:opacity-50"
          >
            <span>{t}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        ))}
      </div>
    </section>
  );
}

function PerspectiveBlock({ p }: { p: AbstractPerspective }) {
  return (
    <NotionToggle badge={p.title} title={p.stance} defaultOpen>
      <p className="text-sm leading-relaxed text-foreground/90">{p.argument}</p>
      {p.data_points && p.data_points.length > 0 && (
        <ul className="mt-2.5 space-y-1 border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
          {p.data_points.map((d, i) => (
            <li key={i}>• {d}</li>
          ))}
        </ul>
      )}
    </NotionToggle>
  );
}

function UniversalTemplatesHandbook() {
  return (
    <div className="space-y-8">
      <NotionCallout icon={Star} title="Recommended Opening & Closing Pair (if you memorise only one)" tone="insight">
        <p className="mb-3 text-xs text-muted-foreground">
          Adapt at least one sentence to the actual topic — never deliver word for word like a memorised speech.
        </p>
        <div className="space-y-2.5">
          <QuoteBlock text={GD_RECOMMENDED_PAIR.opening} label="Recommended Opening" />
          <QuoteBlock text={GD_RECOMMENDED_PAIR.closing} label="Recommended Conclusion" />
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {GD_RECOMMENDED_PAIR.rule.map((r) => (
            <div key={r.phase} className="rounded border border-border/60 bg-background/80 px-3 py-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary">{r.phase}</p>
              <p className="mt-0.5 text-xs text-foreground">{r.question}</p>
            </div>
          ))}
        </div>
      </NotionCallout>

      <section>
        <NotionHeading
          icon={Compass}
          title="The S-V-B-E-F + Time Framework"
          subtitle="Break almost any GD topic — business, social, abstract, tech, ethics, policy — into 6 sharp lenses"
        />
        <div className="space-y-3">
          <NotionCallout icon={Map} title="Mental Map: STAKEHOLDERS → VALUE → BUSINESS → ETHICS → FEASIBILITY + TIME">
            <p className="text-xs text-muted-foreground">{GD_SVBEF_FRAMEWORK.flowQuestions}</p>
            <div className="mt-2.5 divide-y divide-border/50 rounded-md border border-border/60 bg-background/60">
              {GD_SVBEF_FRAMEWORK.lenses.map((l) => (
                <div key={l.code} className="grid gap-1 px-3 py-2 text-xs sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
                  <span className="font-semibold text-foreground">
                    <span className="mr-1.5 inline-block rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-primary">
                      {l.code}
                    </span>
                    {l.name}
                  </span>
                  <span className="text-muted-foreground">{l.question}</span>
                </div>
              ))}
            </div>
          </NotionCallout>

          <QuoteBlock
            text={GD_SVBEF_FRAMEWORK.emergencySentence}
            label="Emergency GD Sentence (memorise this)"
          />

          <div className="space-y-1.5">
            {GD_SVBEF_FRAMEWORK.lenses.map((l, i) => (
              <NotionToggle key={l.code} badge={l.code} title={`${l.name} — ${l.question}`} defaultOpen={i === 0}>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {l.checklist.map((item) => (
                    <span key={item} className="rounded bg-muted px-2 py-0.5 text-xs text-foreground/90">
                      {item}
                    </span>
                  ))}
                </div>
                {l.template && <QuoteBlock text={l.template} label={`${l.name} Template`} />}
              </NotionToggle>
            ))}

            <NotionToggle badge="Ex" title={`Worked example: "${GD_SVBEF_FRAMEWORK.example.topic}"`}>
              <div className="divide-y divide-border/50 rounded-md border border-border/60 bg-background/50">
                {GD_SVBEF_FRAMEWORK.example.rows.map((r) => (
                  <div key={r.lens} className="grid gap-1 px-3 py-2 text-xs sm:grid-cols-[140px_minmax(0,1fr)] sm:gap-4">
                    <span className="font-semibold text-primary">{r.lens}</span>
                    <span className="text-foreground/90">{r.note}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2.5">
                <QuoteBlock text={GD_SVBEF_FRAMEWORK.example.conclusion} label="Example Conclusion" />
              </div>
            </NotionToggle>
          </div>
        </div>
      </section>

      <section>
        <NotionHeading
          icon={Mic}
          title="1. Generic GD Opening Templates (6)"
          subtitle="Adaptable structures for business, abstract, social, tech, economics, and policy GDs"
        />
        <div className="space-y-1.5">
          {GD_OPENING_TEMPLATES.map((tpl, i) => (
            <TemplateToggle key={tpl.title} tpl={tpl} defaultOpen={i === 0} />
          ))}
        </div>
      </section>

      <section>
        <NotionHeading
          icon={Flag}
          title="2. Generic GD Ending Templates (6)"
          subtitle="Conclude by synthesising — never simply repeat your opening"
        />
        <div className="space-y-1.5">
          {GD_ENDING_TEMPLATES.map((tpl, i) => (
            <TemplateToggle key={tpl.title} tpl={tpl} defaultOpen={i === 0} />
          ))}
        </div>
      </section>

      <section>
        <NotionHeading
          icon={MessageSquare}
          title="3. What if someone has already started the GD? (5 entry moves)"
          subtitle="Enter mid-discussion, disagree respectfully, connect camps, or steer back on track"
        />
        <div className="space-y-1.5">
          {GD_ENTRY_MOVES.map((m, i) => (
            <NotionToggle key={m.code} badge={m.code} title={m.situation} defaultOpen={i === 0}>
              <QuoteBlock text={m.script} />
            </NotionToggle>
          ))}
        </div>
      </section>
    </div>
  );
}

function TemplateToggle({
  tpl,
  defaultOpen,
}: {
  tpl: GdSpeechTemplate;
  defaultOpen?: boolean;
}) {
  return (
    <NotionToggle title={tpl.title} starred={tpl.starred} defaultOpen={defaultOpen}>
      <p className="mb-2 text-xs text-muted-foreground">
        <strong>Best for:</strong> {tpl.bestFor}
      </p>
      <QuoteBlock text={tpl.script} />
      {tpl.note && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lightbulb className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{tpl.note}</span>
        </p>
      )}
      {tpl.examples && tpl.examples.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tpl.examples.map((ex) => (
            <span key={ex} className="rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
              {ex}
            </span>
          ))}
        </div>
      )}
    </NotionToggle>
  );
}
