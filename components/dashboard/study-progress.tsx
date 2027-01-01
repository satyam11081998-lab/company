'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CAREER_TIERS, currentTier, nextTier, tierProgress } from '@/lib/career-tiers';
import type { InterviewTrend } from '@/lib/dashboard/interview-trend';
import type { HeatmapData } from '@/lib/dashboard/heatmap';
import type { UserVariant } from './hero';
import SkillCompass, { type CompassProps } from './skill-compass';

const numbers = (us:boolean) => (n:number) => n.toLocaleString(us ? 'en-US' : 'en-IN');
const dates = (timeZone?:string, calendar=false) => new Intl.DateTimeFormat(timeZone?'en-US':'en-GB',
  {timeZone:calendar?'UTC':timeZone ?? 'Asia/Kolkata',day:'numeric',month:'short'});

function Period({ values, value, onChange, label }: {
  values: number[]; value: number; onChange: (value: number) => void; label: (n: number) => string;
}) {
  return <div className="period">{values.map(n => (
    <button key={n} type="button" aria-pressed={value === n} onClick={() => onChange(n)}>{label(n)}</button>
  ))}</div>;
}

function Scores({ trend, readiness, timeZone }: { trend?: InterviewTrend; readiness: number | null; timeZone?:string }) {
  const day = dates(timeZone);
  const [window, setWindow] = useState(10);
  const [index, setIndex] = useState(-1);
  const points = trend?.points.slice(-window) ?? [];
  const active = index >= 0 && index < points.length ? index : points.length - 1;
  const selected = points[active];
  const x = (i: number) => points.length === 1 ? 52 : 8 + 89 * i / (points.length - 1);
  const low = Math.max(0, Math.min(50, Math.floor(Math.min(...points.map(p => p.score)) / 20) * 20));
  const y = (v: number) => 5 + (100 - v) / (100 - low) * 81;
  const path = points.map((p,i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.score)).join(' ');
  return <section className="trajectory">
    <div className="sectitle"><h2>Score trajectory</h2>
      <Period values={[5,10]} value={window} label={n => 'Last ' + n}
        onChange={n => { setWindow(n); setIndex(-1); }} /></div>
    <div className="metricline">
      <div><b>{readiness ?? '-'}</b><small>{timeZone?'First-attempt average':'Readiness'}</small></div>
      <div><b>{trend?.best ?? '–'}</b><small>Best score</small></div>
      <div><b>{trend?.week ?? 0}</b><small>Scored this week</small></div>
    </div>
    {selected ? <>
      <div id="scores">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <defs><linearGradient id="scoreTint" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop stopColor="currentColor" stopOpacity=".14"/><stop offset="100%" stopColor="currentColor" stopOpacity="0"/>
          </linearGradient></defs>
          {[100,(100+low)/2,low].map(v => <path key={v} d={'M8 '+y(v)+'H97'} stroke="var(--line)"
            strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>)}
          {points.length > 1 && <>
            <path d={path+' V89 H8 Z'} fill="url(#scoreTint)"/>
            <path d={path} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
          </>}
        </svg>
        {[100,(100+low)/2,low].map(v => <span key={v} className="yaxis" style={{top:y(v)+'%'}}>{v}</span>)}
        {points.map((p,i) => <button type="button" key={i} className="scoreDot" aria-pressed={i === active}
          aria-label={[day.format(new Date(p.date)),p.title,p.score+' out of 100'].join(', ')}
          style={{left:x(i)+'%',top:y(p.score)+'%'}} onFocus={() => setIndex(i)}
          onPointerEnter={() => setIndex(i)} onClick={() => setIndex(i)} />)}
        <small className="leftAxis">{day.format(new Date(points[0].date))}</small>
        {points.length > 1 && <small className="rightAxis">{day.format(new Date(points[points.length-1].date))}</small>}
      </div>
      <div className="reading" aria-live="polite"><span>{day.format(new Date(selected.date))} · {selected.title}</span>
        <b>{selected.score}/100</b></div>
      <p className="fine">First scored case interviews only.</p>
    </> : <p className="fine">Your first scored case interview will appear here.</p>}
  </section>;
}

function Momentum({ trend }: { trend?: InterviewTrend }) {
  const enough = (trend?.points.length ?? 0) === 10;
  return <section className="momentum">
    <div className="sectitle"><h2>Skill momentum</h2></div>
    <p className="fine">{enough ? 'Last five interviews compared with the five before.'
      : 'Your latest interviews. Comparisons appear after ten scored cases.'}</p>
    <div id="skills">{trend?.dimensions.map(({ label, value, previous }) => {
      const delta = previous != null && value != null ? value - previous : null;
      return <div className="movement" key={label}>
        <span>{label}</span><div className="meter" aria-hidden>
          <i style={{width:(value ?? 0)+'%'}}/>{previous != null && <b style={{left:previous+'%'}}/>}
        </div><strong>{value ?? '–'}</strong>
        <span className={'change'+(delta != null && delta < 0 ? ' decline' : '')}>
          {delta == null ? '–' : (delta > 0 ? '+' : '') + delta}
        </span>
      </div>;
    })}</div>
    <a className="textlink" href="#mapSection">Explore the skill constellation</a>
  </section>;
}

function Ladder({ points, us }: { points: number; us:boolean }) {
  const format = numbers(us);
  const level = (name:string) => us
    ? ({'Fundae Machine':'Framework Builder','PPO Chaser':'Offer Contender'} as Record<string,string>)[name] ?? name
    : name;
  const [expanded, toggle] = useState(false);
  const current = currentTier(points);
  const next = nextTier(points);
  return <section className="ladder">
    <div className="sectitle"><h2>Career ladder</h2>
      <button className="quiet" type="button" aria-expanded={expanded} aria-controls="tiers"
        onClick={() => toggle(!expanded)}>{expanded ? 'Hide levels' : 'All levels'}</button></div>
    <div className="rungs">
      <div><b>{level(current.name)}</b><span>{format(points)} points</span></div>
      <div className="track" role="progressbar" aria-label="Progress through current level"
        aria-valuenow={Math.round(100*tierProgress(points))}><i style={{width:100*tierProgress(points)+'%'}}/></div>
      <div>{next ? <><b>{level(next.name)}</b><span>{format(next.threshold-points)} points to go</span></> : <b>Highest level reached</b>}</div>
    </div>
    {expanded && <ol id="tiers">{CAREER_TIERS.map(tier => (
      <li className={tier === current ? 'here' : ''} key={tier.name}>
        <span>{level(tier.name)}{tier === current ? ' · You' : ''}</span><b>{format(tier.threshold)} pts</b>
      </li>
    ))}</ol>}
  </section>;
}

type CalendarData = Pick<HeatmapData,'weeks'|'through'>;
function Activity({ data, streak, timeZone }: { data: CalendarData; streak: number; timeZone?:string }) {
  const day = dates(timeZone,true);
  const monthName = new Intl.DateTimeFormat(timeZone?'en-US':'en-GB',{month:'short',timeZone:'UTC'});
  const format = numbers(!!timeZone);
  const [span, setSpan] = useState(13);
  const [age, setAge] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (frame.current && frame.current.clientWidth >= 655) setSpan(52);
  }, []);
  const end = data.through ? Date.parse(data.through+'T00:00:00Z') : Date.now();
  const counts = data.weeks.slice(-span).flat();
  let total = 0, best = 0, run = 0;
  const days = counts.map((count,i) => {
    total += count;
    run = count ? run + 1 : 0;
    best = Math.max(best,run);
    const offset = counts.length - i - 1;
    const date = new Date(end - offset * 86400000);
    return { offset, count, label: day.format(date)+' · '+count+(count === 1?' submission':' submissions'),
      month: monthName.format(date) };
  });
  return <section className="activity">
    <div className="sectitle"><h2>Submission activity</h2>
      <Period values={[13,52]} value={span} label={n => n+' weeks'} onChange={n => {
        setSpan(n); setAge(0);
        requestAnimationFrame(() => { if (frame.current) frame.current.scrollLeft = frame.current.scrollWidth; });
      }}/></div>
    <div id="heatframe" ref={frame}>
      <div id="heat" className={span === 52 ? 'year' : 'quarter'}>
        <div className="monthNames">{days.map(({month},i) =>
          i%7 === 0 && i < days.length-14 && (i ? month !== days[i-7].month : month === days[14]?.month)
            ? <span key={i} style={{left:i/days.length*100+'%'}}>{month}</span> : null)}</div>
        <div className="calendar" style={{'--weeks':span} as React.CSSProperties}>
          {days.map(({ offset, count, label },i) => (
            <button type="button" key={offset} className={'heatCell fill'+Math.min(3,count)}
              tabIndex={age === offset ? 0 : -1} aria-label={label} title={label}
              onClick={() => setAge(offset)} onPointerEnter={() => setAge(offset)}
              onFocus={() => setAge(offset)} onKeyDown={event => {
                const delta = ({ArrowRight:7,ArrowLeft:-7,ArrowUp:-1,ArrowDown:1} as Record<string,number>)[event.key];
                if (!delta) return;
                event.preventDefault();
                (event.currentTarget.parentElement?.children[i+delta] as HTMLButtonElement | undefined)?.focus();
              }}/>
          ))}
        </div>
      </div>
    </div>
    <div className="heatfoot"><div><b>{format(total)} {total === 1 ? 'submission' : 'submissions'}</b>
      <span>{streak}-day streak</span><span>Best in period · {best} {best === 1 ? 'day':'days'}</span></div>
      <div className="heatscale">Less <i/><i/><i/><i/> More</div></div>
    <div id="heatnote" className="fine" aria-live="polite">{days[days.length-1-age]?.label}</div>
  </section>;
}

export default function StudyProgress({ user, trend, heatmap, ...compass }: CompassProps & {
  user: Pick<UserVariant,'readiness'|'totalPoints'|'streak'>; trend?: InterviewTrend; heatmap: CalendarData;
}) {
  return <section id="studyProgress" aria-label="Practice progress">
    <div className="analytics"><Scores timeZone={compass.timeZone} trend={trend} readiness={user.readiness}/><Momentum trend={trend}/></div>
    <SkillCompass {...compass}/>
    <Ladder us={!!compass.timeZone} points={user.totalPoints}/>
    <Activity timeZone={compass.timeZone} data={heatmap} streak={user.streak}/>
  </section>;
}
