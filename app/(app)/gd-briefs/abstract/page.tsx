'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/client';
import { useUser } from '@/components/user-context';
import { generateAbstractBrief } from '@/lib/api';
import {
  ABSTRACT_PRIMER, TOPIC_CATEGORIES, topicKey,
  type AbstractBrief, type AbstractFramework, type AbstractPerspective,
} from '@/lib/abstract-gd';
import {
  Brain, Sparkles, Lightbulb, Compass, Quote, AlertTriangle,
  Loader2, ArrowLeft, Lock, Check, ChevronDown, Library, Newspaper,
  Layers, MessageSquare, ThumbsUp, ThumbsDown, Mic, Flag, Route,
} from 'lucide-react';

interface LibraryItem {
  topic_key: string;
  topic: string;
  created_at: string;
}

type BriefTab = 'playbook' | 'frameworks' | 'debate' | 'all';

/** Split a leading `[Tag] ...` or `Tag: ...` prefix into a pill label + clean body. */
function splitLabel(raw: string): { label: string | null; body: string } {
  const s = (raw || '').trim();
  const bracket = s.match(/^\[([^\]]{2,42})\]\s*(.+)$/);
  if (bracket) return { label: bracket[1].trim(), body: bracket[2].trim() };
  const colon = s.match(/^([^:]{2,42}):\s+(.+)$/);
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
  const [loading, setLoading] = useState(false);
  const [loadingTopic, setLoadingTopic] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Shared library: every brief ANY user has generated (abstract_briefs cache).
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [libOpenMobile, setLibOpenMobile] = useState(false);

  // Topic-bank categories: collapsed by default (first one open).
  const [openCats, setOpenCats] = useState<Record<string, boolean>>(
    () => (TOPIC_CATEGORIES[0] ? { [TOPIC_CATEGORIES[0].category]: true } : {}),
  );

  const viewerRef = useRef<HTMLDivElement>(null);
  const readyKeys = useMemo(() => new Set(library.map((b) => b.topic_key)), [library]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/abstract-briefs', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (mounted && Array.isArray(data.briefs)) setLibrary(data.briefs);
      } catch { /* library is progressive enhancement — page works without it */ }
    })();
    return () => { mounted = false; };
  }, []);

  function scrollToViewer() {
    requestAnimationFrame(() => viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  /** Open an already-generated brief straight from the shared cache — zero tokens. */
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
      setError(err instanceof Error ? err.message : 'Could not load this brief');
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
      setError(err instanceof Error ? err.message : 'Could not generate brief');
    } finally {
      setLoading(false);
    }
  }

  const librarySidebar = (
    <nav className="space-y-1">
      {library.length === 0 ? (
        <p className="px-2 py-3 text-xs text-muted-foreground">
          No briefs yet — generate the first one and it appears here for everyone.
        </p>
      ) : (
        library.map((b) => (
          <button
            key={b.topic_key}
            onClick={() => { setLibOpenMobile(false); openFromLibrary(b.topic_key, b.topic); }}
            className={`flex w-full items-start gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
              activeKey === b.topic_key
                ? 'bg-primary/10 font-medium text-primary'
                : 'text-foreground/80 hover:bg-muted hover:text-foreground'
            }`}
          >
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/70" />
            <span className="line-clamp-2">{b.topic}</span>
          </button>
        ))
      )}
    </nav>
  );

  const tabs: { id: BriefTab; label: string; badge?: number }[] = brief
    ? [
        { id: 'playbook', label: 'Room Playbook' },
        { id: 'frameworks', label: 'Frameworks', badge: brief.frameworks?.length || brief.lenses.length },
        { id: 'debate', label: 'Both Sides & Examples' },
        { id: 'all', label: 'Full View' },
      ]
    : [];

  return (
    <div className="min-h-screen bg-muted">
      <main className="container max-w-6xl py-6 sm:py-8">
        <Link href="/gd-briefs" className="mb-4 inline-flex items-center gap-1.5 text-small text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> GD Briefs
        </Link>

        <div className="mb-6">
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            <Brain className="h-7 w-7 shrink-0 text-primary" /> GD Topics
          </h1>
          <p className="mt-1 text-sm text-muted-foreground sm:text-base">
            Practice GD on Abstract prompts and every domain — HR, business, tech, economy, society.
            {locked && ' Browse the method and library free; viewing or generating a brief is Lite/Pro.'}
          </p>
        </div>

        <div className="lg:grid lg:grid-cols-[270px_minmax(0,1fr)] lg:gap-6">
          {/* Left rail — the shared library (desktop) */}
          <aside className="hidden lg:block">
            <div className="sticky top-24 rounded-xl border border-border bg-card p-3">
              <p className="mb-2 flex items-center gap-1.5 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Library className="h-3.5 w-3.5" /> Generated briefs · {library.length}
              </p>
              <div className="max-h-[70vh] overflow-y-auto">{librarySidebar}</div>
            </div>
          </aside>

          <div className="min-w-0">
            {/* Mobile: library as a collapsible card */}
            <div className="mb-4 lg:hidden">
              <button
                onClick={() => setLibOpenMobile((v) => !v)}
                className="flex w-full items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground"
              >
                <span className="flex items-center gap-2">
                  <Library className="h-4 w-4 text-primary" /> Generated briefs
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{library.length}</span>
                </span>
                <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${libOpenMobile ? 'rotate-180' : ''}`} />
              </button>
              {libOpenMobile && (
                <div className="mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-card p-2">{librarySidebar}</div>
              )}
            </div>

            {/* Generator */}
            <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex items-center gap-2">
                <Sparkles className="h-5 w-5 shrink-0 text-primary" />
                <h2 className="text-base font-semibold text-foreground sm:text-lg">
                  Crack any GD topic — abstract, business, HR, or internal
                </h2>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') generate(topic); }}
                  placeholder='Enter any topic — e.g. "Black or White", "Is GST helping small businesses?", or an internal GD prompt'
                  className="h-11 flex-1 rounded-lg border border-border bg-background px-4 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                <button
                  onClick={() => generate(topic)}
                  disabled={loading || !topic.trim()}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : locked ? <Lock className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                  {loading ? 'Generating…' : 'Generate brief'}
                </button>
              </div>
              <p className="mt-2 text-micro text-muted-foreground">
                Topics with a <Check className="inline h-3 w-3 text-primary" /> are already generated — they open instantly, no tokens spent.
              </p>
            </Card>

            {/* ── THE VIEWER ── */}
            <div ref={viewerRef} className="scroll-mt-24">
              {loading && (
                <Card className="mt-4 border-border bg-card p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-primary" />
                    <div>
                      <p className="text-sm font-semibold text-foreground">Preparing &ldquo;{loadingTopic}&rdquo;</p>
                      <p className="text-xs text-muted-foreground">Building your OpenAI GD playbook — frameworks, openings, entry tactics, and closings (~8–15 s).</p>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="h-3 w-2/3 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-full animate-pulse rounded bg-muted" />
                    <div className="h-3 w-5/6 animate-pulse rounded bg-muted" />
                  </div>
                </Card>
              )}

              {error && !loading && (
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-destructive">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div className="text-sm">{error}</div>
                </div>
              )}

              {brief && !loading && (
                <div className="mt-5 space-y-5">
                  {/* Topic banner + View Tabs */}
                  <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-widest text-primary">GD Playbook</span>
                        <h2 className="mt-0.5 text-xl font-bold text-foreground sm:text-2xl">&ldquo;{brief.topic}&rdquo;</h2>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5 border-t border-border pt-3">
                      {tabs.map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              active
                                ? 'bg-primary text-primary-foreground shadow-sm'
                                : 'bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground'
                            }`}
                          >
                            {tab.label}
                            {tab.badge ? (
                              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                                active ? 'bg-white/20 text-white' : 'bg-background text-foreground/80'
                              }`}>
                                {tab.badge}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* TAB 1: ROOM PLAYBOOK — Open, Close, Enter without stopping, Flow */}
                  {(activeTab === 'playbook' || activeTab === 'all') && (
                    <div className="space-y-5">
                      <div className="grid gap-4 md:grid-cols-2">
                        <ScriptCards
                          icon={Mic}
                          accent="primary"
                          title="How to open the GD"
                          subtitle="Pick one frame to lead in the first 30 seconds"
                          items={brief.opening_lines}
                          fallbackPrefix="Open"
                        />
                        <ScriptCards
                          icon={Flag}
                          accent="emerald"
                          title="How to close with synthesis"
                          subtitle="Name both sides + the core trade-off"
                          items={brief.closing_lines}
                          fallbackPrefix="Close"
                        />
                      </div>

                      {brief.entry_tactics && brief.entry_tactics.length > 0 && (
                        <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
                          <div className="mb-3 flex items-center gap-2">
                            <MessageSquare className="h-4 w-4 text-primary" />
                            <div>
                              <h3 className="text-base font-semibold text-foreground">How to enter mid-GD without stopping</h3>
                              <p className="text-xs text-muted-foreground">Ready bridges for noisy, stuck, or fast-moving discussions</p>
                            </div>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {brief.entry_tactics.map((tactic, i) => {
                              const { label, body } = splitLabel(tactic);
                              return (
                                <div key={i} className="rounded-lg border border-border/80 bg-muted/40 p-3.5">
                                  <span className="inline-block rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary">
                                    {label ?? `Scenario ${i + 1}`}
                                  </span>
                                  <p className="mt-2 text-sm leading-relaxed text-foreground">&ldquo;{body}&rdquo;</p>
                                </div>
                              );
                            })}
                          </div>
                        </Card>
                      )}

                      {brief.sample_structure.length > 0 && (
                        <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
                          <div className="mb-4 flex items-center gap-2">
                            <Route className="h-4 w-4 text-primary" />
                            <div>
                              <h3 className="text-base font-semibold text-foreground">10-minute room flow</h3>
                              <p className="text-xs text-muted-foreground">Step-by-step sequence from opening frame to final synthesis</p>
                            </div>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {brief.sample_structure.map((step, i) => {
                              const { label, body } = splitLabel(step);
                              return (
                                <div key={i} className="relative rounded-lg border border-border bg-background/60 p-3.5">
                                  <div className="flex items-center gap-2">
                                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                                      {i + 1}
                                    </span>
                                    <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                      {label ?? `Step ${i + 1}`}
                                    </span>
                                  </div>
                                  <p className="mt-2 text-sm leading-snug text-foreground">{body}</p>
                                </div>
                              );
                            })}
                          </div>
                        </Card>
                      )}
                    </div>
                  )}

                  {/* TAB 2: FRAMEWORKS & QUICK ANGLES */}
                  {(activeTab === 'frameworks' || activeTab === 'all') && (
                    <div className="space-y-5">
                      {brief.frameworks && brief.frameworks.length > 0 && (
                        <section>
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
                              <Layers className="h-4 w-4 text-primary" /> Thinking frameworks to carry into the room
                            </h3>
                            <span className="text-xs text-muted-foreground">Customer · Company · Industry · Time · Ethics</span>
                          </div>
                          <div className="grid gap-4 md:grid-cols-2">
                            {brief.frameworks.map((fw, i) => <FrameworkCard key={i} fw={fw} index={i} />)}
                          </div>
                        </section>
                      )}

                      {brief.lenses.length > 0 && (
                        <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                            <Compass className="h-4 w-4 text-primary" /> Quick one-line lenses
                          </h3>
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {brief.lenses.map((lens, i) => {
                              const { label, body } = splitLabel(lens);
                              return (
                                <div key={i} className="rounded-lg border border-border/70 bg-muted/30 p-3">
                                  {label && (
                                    <span className="mb-1 inline-block rounded bg-accent px-2 py-0.5 text-[11px] font-bold text-accent-foreground">
                                      {label}
                                    </span>
                                  )}
                                  <p className="text-sm leading-snug text-foreground">{body}</p>
                                </div>
                              );
                            })}
                          </div>
                        </Card>
                      )}

                      {brief.idea_pool.length > 0 && (
                        <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                            <Lightbulb className="h-4 w-4 text-primary" /> Fast brainstorm hooks
                          </h3>
                          <div className="flex flex-wrap gap-2">
                            {brief.idea_pool.map((idea, i) => (
                              <span
                                key={i}
                                className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs leading-snug text-foreground"
                              >
                                {idea}
                              </span>
                            ))}
                          </div>
                        </Card>
                      )}
                    </div>
                  )}

                  {/* TAB 3: BOTH SIDES, INTERPRETATIONS, EXAMPLES & PITFALLS */}
                  {(activeTab === 'debate' || activeTab === 'all') && (
                    <div className="space-y-5">
                      {brief.perspectives && brief.perspectives.length > 0 && (
                        <section>
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                            <Newspaper className="h-4 w-4 text-primary" /> Editorial angles
                          </h3>
                          <div className="grid gap-4 md:grid-cols-2">
                            {brief.perspectives.map((p, i) => <PerspectiveCard key={i} p={p} />)}
                          </div>
                        </section>
                      )}

                      {brief.interpretations.length > 0 && (
                        <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                            <Compass className="h-4 w-4 text-primary" /> Interpretations — pick your framing door
                          </h3>
                          <div className="grid gap-3 md:grid-cols-3">
                            {brief.interpretations.map((interp, i) => {
                              const { label, body } = splitLabel(interp);
                              return (
                                <div key={i} className="rounded-lg border border-border bg-muted/30 p-3.5">
                                  <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                                    {label ?? `Door ${i + 1}`}
                                  </span>
                                  <p className="mt-1.5 text-sm leading-relaxed text-foreground">{body}</p>
                                </div>
                              );
                            })}
                          </div>
                        </Card>
                      )}

                      <div className="grid gap-4 md:grid-cols-2">
                        <Card className="border-emerald-500/30 bg-emerald-500/5 p-4 shadow-sm sm:p-5">
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-emerald-600 dark:text-emerald-400">
                            <ThumbsUp className="h-4 w-4" /> Case for / supportive arguments
                          </h3>
                          <div className="space-y-2.5">
                            {brief.balanced_for.map((pt, i) => (
                              <div key={i} className="rounded-lg border border-emerald-500/20 bg-card/70 p-3 text-sm leading-snug text-foreground">
                                {pt}
                              </div>
                            ))}
                          </div>
                        </Card>

                        <Card className="border-rose-500/30 bg-rose-500/5 p-4 shadow-sm sm:p-5">
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-rose-600 dark:text-rose-400">
                            <ThumbsDown className="h-4 w-4" /> Counter-case / critical risks
                          </h3>
                          <div className="space-y-2.5">
                            {brief.balanced_against.map((pt, i) => (
                              <div key={i} className="rounded-lg border border-rose-500/20 bg-card/70 p-3 text-sm leading-snug text-foreground">
                                {pt}
                              </div>
                            ))}
                          </div>
                        </Card>
                      </div>

                      {brief.analogies.length > 0 && (
                        <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-foreground">
                            <Quote className="h-4 w-4 text-primary" /> Real examples &amp; analogies to cite
                          </h3>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {brief.analogies.map((ex, i) => {
                              const { label, body } = splitLabel(ex);
                              return (
                                <div key={i} className="rounded-lg border-l-2 border-primary bg-muted/40 p-3.5">
                                  {label && (
                                    <p className="mb-1 text-xs font-bold uppercase tracking-wide text-primary">{label}</p>
                                  )}
                                  <p className="text-sm leading-relaxed text-foreground">{body}</p>
                                </div>
                              );
                            })}
                          </div>
                        </Card>
                      )}

                      {brief.pitfalls.length > 0 && (
                        <Card className="border-amber-500/30 bg-amber-500/5 p-4 shadow-sm sm:p-5">
                          <h3 className="mb-3 flex items-center gap-2 text-base font-semibold text-amber-600 dark:text-amber-400">
                            <AlertTriangle className="h-4 w-4" /> Pitfalls to avoid
                          </h3>
                          <div className="grid gap-2.5 sm:grid-cols-2">
                            {brief.pitfalls.map((pit, i) => (
                              <div key={i} className="rounded-lg border border-amber-500/20 bg-card/70 p-3 text-sm leading-snug text-foreground">
                                {pit}
                              </div>
                            ))}
                          </div>
                        </Card>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Topic bank — collapsible categories */}
            <Card className="mt-6 border-border bg-card p-4 shadow-sm sm:p-5">
              <h2 className="mb-3 text-base font-semibold text-foreground sm:text-lg">Topic bank</h2>
              <div className="space-y-2">
                {TOPIC_CATEGORIES.map((cat) => {
                  const open = !!openCats[cat.category];
                  return (
                    <div key={cat.category} className="rounded-lg border border-border">
                      <button
                        onClick={() => setOpenCats((prev) => ({ ...prev, [cat.category]: !prev[cat.category] }))}
                        className="flex w-full items-center justify-between px-3 py-2.5 text-left"
                      >
                        <span>
                          <span className="text-sm font-semibold text-foreground">{cat.category}</span>
                          <span className="ml-2 hidden text-xs text-muted-foreground sm:inline">{cat.blurb}</span>
                        </span>
                        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
                      </button>
                      {open && (
                        <div className="flex flex-wrap gap-2 px-3 pb-3">
                          {cat.topics.map((t) => {
                            const ready = readyKeys.has(topicKey(t));
                            return (
                              <button
                                key={t}
                                onClick={() => { setTopic(t); generate(t); }}
                                disabled={loading}
                                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition-colors disabled:opacity-50 ${
                                  ready
                                    ? 'border-primary/40 bg-primary/5 font-medium text-primary hover:bg-primary/10'
                                    : 'border-border bg-background text-foreground hover:border-primary/40 hover:bg-muted'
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
            </Card>

            {/* The method primer */}
            <div className="mb-4 mt-8 flex items-center gap-2">
              <Brain className="h-5 w-5 shrink-0 text-primary" />
              <h2 className="text-lg font-semibold text-foreground sm:text-xl">The method — learn this once, crack any GD topic</h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {ABSTRACT_PRIMER.map((step) => (
                <Card key={step.title} className="border-border bg-card p-4 shadow-sm sm:p-5">
                  <h3 className="text-base font-semibold text-foreground">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                  <p className="mt-3 rounded-md bg-muted px-3 py-2 text-xs text-foreground">
                    <span className="font-semibold">Drill:</span> {step.drill}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function ScriptCards({
  icon: Icon,
  accent,
  title,
  subtitle,
  items,
  fallbackPrefix,
}: {
  icon: React.FC<{ className?: string }>;
  accent: 'primary' | 'emerald';
  title: string;
  subtitle: string;
  items: string[];
  fallbackPrefix: string;
}) {
  if (!items || items.length === 0) return null;
  const borderClass = accent === 'emerald' ? 'border-l-emerald-500 bg-emerald-500/5' : 'border-l-primary bg-primary/5';
  const badgeClass =
    accent === 'emerald'
      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
      : 'bg-primary/15 text-primary';

  return (
    <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <Icon className={`h-4 w-4 shrink-0 ${accent === 'emerald' ? 'text-emerald-500' : 'text-primary'}`} />
        <div>
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <div className="space-y-3">
        {items.map((raw, i) => {
          const { label, body } = splitLabel(raw);
          return (
            <div key={i} className={`rounded-r-lg border-l-2 p-3 ${borderClass}`}>
              <span className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badgeClass}`}>
                {label ?? `${fallbackPrefix} ${i + 1}`}
              </span>
              <p className="mt-1.5 text-sm leading-relaxed text-foreground">&ldquo;{body}&rdquo;</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function FrameworkCard({ fw, index }: { fw: AbstractFramework; index: number }) {
  return (
    <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-primary">
            Framework {index + 1}
          </span>
          <h4 className="mt-0.5 text-sm font-bold text-foreground">{fw.name}</h4>
        </div>
      </div>
      {fw.when_to_use && (
        <p className="mt-1 text-xs italic text-muted-foreground">{fw.when_to_use}</p>
      )}
      {fw.dimensions && fw.dimensions.length > 0 && (
        <div className="mt-3 space-y-2 border-t border-border pt-3">
          {fw.dimensions.map((raw, i) => {
            const { label, body } = splitLabel(raw);
            return (
              <div key={i} className="rounded-md bg-muted/40 px-3 py-2 text-sm leading-snug text-foreground">
                {label ? (
                  <>
                    <span className="mr-1.5 inline-block rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
                      {label}
                    </span>
                    <span>{body}</span>
                  </>
                ) : (
                  <span>{body}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function PerspectiveCard({ p }: { p: AbstractPerspective }) {
  return (
    <Card className="border-border bg-card p-4 shadow-sm sm:p-5">
      <p className="text-micro font-bold uppercase tracking-widest text-primary">{p.title}</p>
      <p className="mt-1 text-sm font-semibold italic text-foreground">{p.stance}</p>
      <p className="mt-2 text-sm leading-relaxed text-foreground/90">{p.argument}</p>
      {p.data_points && p.data_points.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-border pt-3">
          {p.data_points.map((d, i) => (
            <li key={i} className="flex gap-2 text-xs text-muted-foreground">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
              <span>{d}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
