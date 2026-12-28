'use client';
import { studentError } from '@/lib/user-errors';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useTrackAction } from '@/hooks/use-track-action';
import { AFTER_ONBOARDING_KEY, isReturnDestination } from '@/lib/after-onboarding';
import { pendingRecSessionKey, readPendingSubmit } from '@/lib/guest-pending-submit';
import {
  EMPTY_ONBOARDING_FORM,
  PLACEMENT_FOCUS_OPTIONS,
  REFERRAL_SOURCES,
  batchYearOptions,
  validateOnboarding,
  type CollegeRow,
  type OnboardingFormData,
} from '@/lib/types-onboarding';

interface Props {
  colleges: CollegeRow[];
  prefill?: Partial<OnboardingFormData>;
  /** True when the user authenticated via LinkedIn (name + photo already set). */
  linkedinConnected?: boolean;
  /**
   * The user's most recent submission id, resolved server-side. Used as a robust
   * fallback destination after onboarding when sessionStorage was wiped by an
   * email-confirmation round trip (so email-signup guests still land on their score).
   */
  fallbackResultsId?: string | null;
  /**
   * Where the onboarding gate found the user heading (?next=, validated by the
   * page): /results/<id> or /cases/<id>. Wins over everything else, because it
   * comes from this very request — it survives a new tab or device, where
   * sessionStorage does not. (2026-10-07)
   */
  returnTo?: string | null;
  /** Auth user id — to recognise this account's own answer waiting to be scored. */
  userId?: string | null;
  /**
   * International account (0070, US + Europe). The college list is India's
   * campuses, so the school is typed instead, and the recruiting vocabulary
   * is the US one. Same fields, same API, same validation.
   */
  intl?: boolean;
}

// US recruiting vocabulary for the same three stored values.
const INTL_FOCUS_OPTIONS: typeof PLACEMENT_FOCUS_OPTIONS = [
  { value: 'summer', label: 'Summer internship recruiting', hint: 'Internship offers (MBA or undergrad)' },
  { value: 'final', label: 'Full-time recruiting', hint: 'Full-time offers, including return offers' },
  { value: 'both', label: 'Both', hint: "I'll prep for whichever comes up first" },
];

/**
 * Single-scroll onboarding form.
 *
 * UX rules (owner directive 2026-06-08):
 *   - Required fields show a red asterisk + inline "Required" label on miss
 *   - Optional fields are clearly tagged so users know they can skip
 *   - College dropdown is a searchable combobox with "Other" as the last
 *     option; selecting "Other" reveals a free-text input (also required)
 *   - Submit button gates on validation; failed fields scroll into view
 *   - Branded styling — cream cards, var(--red) accents, no third-party UI
 */
export default function OnboardingForm({ colleges, prefill = {}, linkedinConnected = false, fallbackResultsId = null, returnTo = null, userId = null, intl = false }: Props) {
  // Where to go when they finish, decided up front so the screen can SAY so.
  // Order: the gate's ?next= (this request) → the path the solve screen parked
  // in this tab → the account's latest submission → the dashboard.
  const [destination, setDestination] = useState<string | null>(
    returnTo ?? (fallbackResultsId ? `/results/${fallbackResultsId}` : null),
  );
  // True when the destination is a case whose finished answer is waiting to be
  // scored (this tab's copy, or the cross-tab copy for THIS account). A
  // /cases/<id> destination without one is just a case link they opened before
  // onboarding: they go back to it, but nothing is promised about a score.
  const [answerWaiting, setAnswerWaiting] = useState(false);
  useEffect(() => {
    let dest = returnTo;
    if (!dest) {
      try {
        const parked = sessionStorage.getItem(AFTER_ONBOARDING_KEY);
        if (isReturnDestination(parked)) dest = parked;
      } catch {
        /* storage unavailable — keep the server-side choice */
      }
      if (dest) setDestination(dest);
    }
    const caseId = dest?.startsWith('/cases/') ? dest.slice('/cases/'.length) : null;
    if (!caseId) return;
    let waiting = false;
    try {
      waiting = !!sessionStorage.getItem(pendingRecSessionKey(caseId))?.trim();
    } catch {
      /* ignore */
    }
    if (!waiting && userId) waiting = readPendingSubmit(caseId, userId) !== null;
    setAnswerWaiting(waiting);
  }, [returnTo, userId]);
  const headingToScore =
    !!destination && (destination.startsWith('/results/') || (destination.startsWith('/cases/') && answerWaiting));
  const router = useRouter();
  const trackAction = useTrackAction();
  const [form, setForm] = useState<OnboardingFormData>({
    ...EMPTY_ONBOARDING_FORM,
    // International: no campus picker — the school is always typed ("Other").
    ...(intl ? { college_id: '__other__' } : {}),
    ...prefill,
  });
  const focusOptions = intl ? INTL_FOCUS_OPTIONS : PLACEMENT_FOCUS_OPTIONS;
  const [errors, setErrors] = useState<Set<string>>(new Set());
  const [submitting, setSubmitting] = useState(false);
  const [collegeSearch, setCollegeSearch] = useState('');

  // Group colleges by tier for the dropdown. Tier 1 first, then 2, then 3.
  const filteredColleges = useMemo(() => {
    const q = collegeSearch.toLowerCase().trim();
    if (!q) return colleges;
    return colleges.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.short_name ?? '').toLowerCase().includes(q) ||
        (c.city ?? '').toLowerCase().includes(q),
    );
  }, [colleges, collegeSearch]);

  const update = <K extends keyof OnboardingFormData>(k: K, v: OnboardingFormData[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => {
      const n = new Set(e);
      n.delete(k as string);
      return n;
    });
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = validateOnboarding(form);
    if (missing.length > 0) {
      setErrors(new Set(missing));
      // Scroll the first missing field into view so users don't have to hunt.
      const first = document.querySelector<HTMLElement>(`[data-field="${missing[0]}"]`);
      first?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast.error('Please fill the required fields highlighted in red.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.error ?? `Failed (HTTP ${res.status})`);
      }
      // GUEST MODE (0045): a visitor who solved a case before signing up was
      // sent here by the onboarding gate mid-way to their results. Their score
      // is the only reason they created an account, so return them to it
      // rather than to a dashboard they have no context for yet. Anyone who
      // arrived the ordinary way has no destination and lands on /dashboard.
      // (Resolved above as `destination`; see the order there.)
      const after = destination ?? '/dashboard';
      try {
        sessionStorage.removeItem(AFTER_ONBOARDING_KEY);
      } catch {
        /* ignore */
      }
      // Three destinations, three honest messages. A guest returning via OAuth
      // goes back to /cases/<id> to finish the submit that the onboarding gate
      // interrupted — promising "here's your analysis" there would be a lie for
      // the few seconds before scoring completes.
      trackAction('sign_up', 'auth', linkedinConnected ? 'linkedin' : 'email');
      trackAction('complete_onboarding', 'lifecycle', form.placement_focus ?? undefined, { college_id: form.college_id, batch_year: form.batch_year });
      toast.success(
        after.startsWith('/results/')
          ? "You're in. Here's your analysis."
          : after.startsWith('/cases/') && answerWaiting
          ? "You're in. Scoring your answer now…"
          : after.startsWith('/cases/')
          ? "You're in. Back to your case."
          : after.startsWith('/upgrade')
          ? "You're in. Review your plan."
          : "You're in. Let's get to the dashboard.",
      );
      if (isReturnDestination(after)) {
        // Back to the score / case: a full load. The client router may hold a
        // cached copy of this URL from when the onboarding gate redirected it
        // here (the solve screen pushed /results/<id> a moment ago), and
        // replaying that kept the address bar on /onboarding. A fresh request
        // goes through the gate again, now onboarded, and lands for real.
        // Analytics events still flush on unload (lib/analytics.ts).
        window.location.assign(after);
        return; // keep the button in its busy state while the page changes
      }
      router.push(after);
      router.refresh();
      setSubmitting(false);
    } catch (err: any) {
      toast.error(studentError(err, 'Something went wrong. Try again?'));
      setSubmitting(false);
    }
  };

  const isOther = form.college_id === '__other__';

  return (
    <form
      onSubmit={onSubmit}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 24,
        fontSize: 14,
        color: 'var(--ink)',
      }}
    >
      <header style={{ marginBottom: 8 }}>
        <h1
          className="serif"
          style={{ fontSize: 'clamp(28px, 3vw, 36px)', lineHeight: 1.15, margin: 0 }}
        >
          {headingToScore ? 'One quick step, then your score.' : <>One quick set-up, then you&apos;re in.</>}
        </h1>
        {headingToScore && (
          <p
            role="status"
            style={{
              marginTop: 12,
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid var(--line)',
              borderLeft: '3px solid var(--red)',
              background: 'var(--paper, transparent)',
              fontSize: 14,
              lineHeight: 1.5,
              color: 'var(--ink)',
              maxWidth: 540,
            }}
          >
            {destination!.startsWith('/results/')
              ? 'Your score is ready. Fill this in and we’ll take you straight to your results.'
              : 'Your answer is saved. Fill this in and we’ll score it and take you straight to your results.'}
          </p>
        )}
        <p style={{ marginTop: 8, fontSize: 14, color: 'var(--ink-3)', maxWidth: 540 }}>
          {intl
            ? 'We use this to personalize your practice and your leaderboard. It takes about 30 seconds.'
            : 'We use this to personalise your cases, your cohort, and the GD feature coming next. It takes about 30 seconds.'}
        </p>
      </header>

      {/* ── Full name ──────────────────────────────────────────────── */}
      <Field
        label="Full name"
        required
        error={errors.has('full_name') ? 'Required' : undefined}
        dataField="full_name"
      >
        <input
          type="text"
          value={form.full_name}
          onChange={(e) => update('full_name', e.target.value)}
          placeholder="As it appears on your CV"
          autoComplete="name"
          style={inputStyle(errors.has('full_name'))}
        />
      </Field>

      {/* ── College ────────────────────────────────────────────────── */}
      {intl ? (
      <Field
        label="School / university"
        required
        error={errors.has('college_other') ? 'Required' : undefined}
        hint="Your business school, college or university."
        dataField="college_other"
      >
        <input
          type="text"
          value={form.college_other}
          onChange={(e) => update('college_other', e.target.value)}
          placeholder="e.g. Wharton, Booth, Kellogg, NYU Stern, INSEAD, LBS"
          style={inputStyle(errors.has('college_other'))}
          data-field="college_other"
          autoComplete="organization"
        />
      </Field>
      ) : (
      <Field
        label="College / B-school"
        required
        error={errors.has('college_id') ? 'Required' : undefined}
        hint="Type to search. Pick 'Other' if you don't see yours."
        dataField="college_id"
      >
        <input
          type="text"
          value={collegeSearch}
          onChange={(e) => setCollegeSearch(e.target.value)}
          placeholder="Type to search — e.g. IIM Ahmedabad, ISB, XLRI…"
          style={{ ...inputStyle(false), marginBottom: 8 }}
        />
        <div
          style={{
            maxHeight: 240,
            overflowY: 'auto',
            border: `1px solid ${errors.has('college_id') ? 'var(--red)' : 'var(--line)'}`,
            borderRadius: 10,
            background: 'var(--card)',
          }}
        >
          {filteredColleges.length === 0 ? (
            <div style={{ padding: '12px 14px', color: 'var(--ink-4)', fontSize: 13 }}>
              No matches. Try a different search, or pick &quot;Other&quot; below.
            </div>
          ) : (
            filteredColleges.map((c) => (
              <CollegeRowItem
                key={c.id}
                college={c}
                selected={form.college_id === c.id}
                onSelect={() => {
                  update('college_id', c.id);
                  setCollegeSearch(c.short_name ?? c.name);
                }}
              />
            ))
          )}
          <CollegeOtherRow
            selected={isOther}
            onSelect={() => {
              update('college_id', '__other__');
              setCollegeSearch('Other');
            }}
          />
        </div>
        {isOther && (
          <input
            type="text"
            value={form.college_other}
            onChange={(e) => update('college_other', e.target.value)}
            placeholder="Type your college name"
            style={{ ...inputStyle(errors.has('college_other')), marginTop: 10 }}
            data-field="college_other"
          />
        )}
      </Field>
      )}

      {/* ── Batch year ─────────────────────────────────────────────── */}
      <Field
        label="Graduation year"
        required
        error={errors.has('batch_year') ? 'Required' : undefined}
        hint={intl ? 'The year you graduate.' : 'The year you finish your MBA.'}
        dataField="batch_year"
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {batchYearOptions().map((y) => (
            <button
              key={y}
              type="button"
              onClick={() => update('batch_year', y)}
              style={chipStyle(form.batch_year === y, errors.has('batch_year'))}
            >
              {y}
            </button>
          ))}
        </div>
      </Field>

      {/* ── Placement focus ────────────────────────────────────────── */}
      <Field
        label={intl ? 'What are you recruiting for?' : 'What are you prepping for?'}
        required
        error={errors.has('placement_focus') ? 'Required' : undefined}
        dataField="placement_focus"
      >
        <div style={{ display: 'grid', gap: 10 }}>
          {focusOptions.map((o) => {
            const selected = form.placement_focus === o.value;
            return (
              <label
                key={o.value}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: `1.5px solid ${
                    selected ? 'var(--red)' : errors.has('placement_focus') ? 'var(--red)' : 'var(--line)'
                  }`,
                  background: selected ? 'rgba(200,16,46,0.04)' : 'var(--card)',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="placement_focus"
                  checked={selected}
                  onChange={() => update('placement_focus', o.value)}
                  style={{ accentColor: 'var(--red)', marginTop: 3 }}
                />
                <div>
                  <div style={{ fontWeight: 600 }}>{o.label}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-3)', marginTop: 2 }}>{o.hint}</div>
                </div>
              </label>
            );
          })}
        </div>
      </Field>

      {/* ── Optional section ───────────────────────────────────────── */}
      <div
        style={{
          marginTop: 12,
          paddingTop: 16,
          borderTop: '1px dashed var(--line)',
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        <div style={{ fontSize: 11, color: 'var(--ink-4)', letterSpacing: '0.08em', fontWeight: 700, textTransform: 'uppercase' }}>
          {intl ? 'Optional — helps us personalize (skip if you want)' : 'Optional — helps us personalise (skip if you want)'}
        </div>

        <Field label="LinkedIn URL" optional dataField="linkedin_url">
          <input
            type="url"
            value={form.linkedin_url}
            onChange={(e) => update('linkedin_url', e.target.value)}
            placeholder="https://www.linkedin.com/in/…"
            style={inputStyle(false)}
            autoComplete="url"
          />
          {linkedinConnected && (
            <p style={{ marginTop: 6, fontSize: 12, color: 'var(--ink-4)', lineHeight: 1.4 }}>
              ✓ Signed in with LinkedIn — your name and photo are already set. Add your public
              profile URL here only if you want it shown on the leaderboard.
            </p>
          )}
        </Field>

        <Field label="Show LinkedIn on the leaderboard" optional dataField="show_linkedin">
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', fontSize: 14, lineHeight: 1.45 }}>
            <input
              type="checkbox"
              checked={form.show_linkedin}
              onChange={(e) => update('show_linkedin', e.target.checked)}
              style={{ width: 16, height: 16, marginTop: 2, accentColor: 'var(--red)', cursor: 'pointer' }}
            />
            <span>Show a LinkedIn link next to your name on the leaderboard so other aspirants can connect. You can change this anytime in your profile.</span>
          </label>
        </Field>

        <Field label="How did you hear about us?" optional dataField="referral_source">
          <select
            value={form.referral_source}
            onChange={(e) => update('referral_source', e.target.value)}
            style={inputStyle(false)}
          >
            <option value="">— pick one —</option>
            {REFERRAL_SOURCES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </Field>

        <Field
          label="Prep hours per week (target)"
          optional
          hint={form.weekly_hours_target ? `${form.weekly_hours_target} hrs/week` : 'Move the slider to set a goal'}
          dataField="weekly_hours_target"
        >
          <input
            type="range"
            min={0}
            max={40}
            step={1}
            value={form.weekly_hours_target ?? 0}
            onChange={(e) => update('weekly_hours_target', Number(e.target.value))}
            style={{ width: '100%', accentColor: 'var(--red)' }}
          />
        </Field>

        <Field label="What does success look like for you?" optional dataField="goal_text">
          <textarea
            value={form.goal_text}
            onChange={(e) => update('goal_text', e.target.value)}
            placeholder={intl ? 'e.g. An MBB summer internship offer, or nailing my first-round case interviews.' : 'e.g. PPO from BCG by Day 1, or top decile in summers.'}
            rows={3}
            style={{ ...inputStyle(false), resize: 'vertical', minHeight: 80 }}
          />
        </Field>
      </div>

      {/* ── Submit ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginTop: 8 }}>
        <button
          type="submit"
          className="btn primary pulse-soft"
          disabled={submitting}
          style={{
            padding: '14px 26px',
            fontSize: 14,
            fontWeight: 700,
            borderRadius: 10,
            opacity: submitting ? 0.6 : 1,
            cursor: submitting ? 'not-allowed' : 'pointer',
          }}
        >
          {submitting
            ? headingToScore ? 'Opening your results…' : 'Setting up your dashboard…'
            : headingToScore ? 'See my results →' : "Let's go →"}
        </button>
        <span style={{ fontSize: 12, color: 'var(--ink-4)' }}>
          You can update any of this later on your profile.
        </span>
      </div>
    </form>
  );
}

/* ─────────────────────────────────────────────────────────────────── */

function Field({
  label,
  required,
  optional,
  hint,
  error,
  dataField,
  children,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  dataField: string;
  children: React.ReactNode;
}) {
  return (
    <div data-field={dataField}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
        <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
          {label}
          {required && <span style={{ color: 'var(--red)', marginLeft: 4 }}>*</span>}
        </label>
        {optional && (
          <span style={{ fontSize: 10.5, color: 'var(--ink-4)', letterSpacing: '0.06em', fontWeight: 600, textTransform: 'uppercase' }}>
            Optional
          </span>
        )}
        {error && (
          <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--red)', fontWeight: 600 }}>
            {error}
          </span>
        )}
      </div>
      {hint && !error && (
        <div style={{ fontSize: 11.5, color: 'var(--ink-4)', marginBottom: 8 }}>{hint}</div>
      )}
      {children}
    </div>
  );
}

function inputStyle(invalid: boolean): React.CSSProperties {
  return {
    width: '100%',
    padding: '11px 14px',
    fontSize: 14,
    fontFamily: 'inherit',
    color: 'var(--ink)',
    background: 'var(--card)',
    border: `1.5px solid ${invalid ? 'var(--red)' : 'var(--line)'}`,
    borderRadius: 10,
    outline: 'none',
    boxSizing: 'border-box',
  };
}

function chipStyle(selected: boolean, invalid: boolean): React.CSSProperties {
  return {
    padding: '9px 16px',
    fontSize: 13.5,
    fontWeight: 600,
    fontFamily: 'var(--ff-mono)',
    color: selected ? 'white' : 'var(--ink)',
    background: selected ? 'var(--red)' : 'var(--card)',
    border: `1.5px solid ${selected ? 'var(--red)' : invalid ? 'var(--red)' : 'var(--line)'}`,
    borderRadius: 999,
    cursor: 'pointer',
  };
}

function CollegeRowItem({
  college,
  selected,
  onSelect,
}: {
  college: CollegeRow;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        width: '100%',
        background: selected ? 'rgba(200,16,46,0.06)' : 'transparent',
        border: 'none',
        borderBottom: '1px solid var(--line)',
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: 'inherit',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>
          {college.short_name ?? college.name}
        </div>
        {college.city && (
          <div style={{ fontSize: 11, color: 'var(--ink-4)' }}>
            {college.city}
          </div>
        )}
      </div>
      <span
        style={{
          fontSize: 10,
          padding: '3px 8px',
          borderRadius: 999,
          background: college.tier === 1 ? 'rgba(200,16,46,0.10)' : 'var(--bg-2)',
          color: college.tier === 1 ? 'var(--red)' : 'var(--ink-3)',
          letterSpacing: '0.08em',
          fontWeight: 700,
        }}
      >
        T{college.tier}
      </span>
    </button>
  );
}

function CollegeOtherRow({ selected, onSelect }: { selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '10px 14px',
        width: '100%',
        background: selected ? 'rgba(200,16,46,0.06)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: 'inherit',
        fontSize: 13,
        fontWeight: 600,
        color: 'var(--ink)',
      }}
    >
      ＋ Other / not listed
    </button>
  );
}
