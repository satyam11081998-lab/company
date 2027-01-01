// Offline regression check. Run from the frontend root with node qa/us-dashboard-progress.cjs.
const assert = require('node:assert/strict');
const path = require('node:path').posix;
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const modules = new Map([
  ['next/link', 'a'],
  ['components/dashboard/hand-font', { dashHand: { variable: 'hand' } }],
]);
function load(name, source = '') {
  if (name.endsWith('.css')) return {};
  const id = name.startsWith('.') ? path.join(path.dirname(source), name) : name.replace(/^@\//, '');
  if (modules.has(id)) return modules.get(id);
  if (!id.startsWith('lib/') && !id.startsWith('components/')) return require(id);
  const file = id + (fs.existsSync(id + '.tsx') ? '.tsx' : '.ts');
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions:{
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true,
  }});
  const exports = {};
  modules.set(id, exports);
  new Function('React', 'exports', 'require', outputText)(React, exports, dep => load(dep, id));
  return exports;
}

const { buildUsDashboard, buildToday } = load('lib/us-market/dashboard');
const { localCalendar, usProgress } = load('lib/us-market/practice-progress');
const { US_CASE_TYPES } = load('lib/us-market/labels');
const { lastSevenDays, relativeDay, safeTz } = load('components/us/dashboard/format');
const UsDashboard = load('components/us/dashboard/us-dashboard').default;
const { TodayPractice } = load('components/us/dashboard/modules');
const tz = 'America/Los_Angeles';
const now = new Date('2026-03-09T08:00:00Z');
const local = localCalendar(tz);
assert.equal(local('2026-03-09T06:59:59Z'), '2026-03-08');
assert.equal(local('2026-03-09T07:00:00Z'), '2026-03-09');
assert.equal(safeTz('bogus'), 'America/New_York');
for (const instant of ['2026-03-09T07:30:00Z', '2026-11-02T07:30:00Z']) {
  const days = lastSevenDays([], tz, new Date(instant));
  assert.equal(new Set(days.map(d => d.key)).size, 7);
  assert.equal(relativeDay(days[5].key + 'T15:00:00Z', tz, new Date(instant)), 'Yesterday');
}

const row = { case_id:'a', title:'Regional groceries', type:'profitability', score:82,
  created_at:'2026-03-09T07:10:00Z', breakdown:{structure:20, quantitative:16} };
const rows = [
  {...row, id:'repeat', firstAttempt:false, score:100},
  {...row, id:'sizing', case_id:'b', rubric:'guesstimate', score:99},
  {...row, id:'learning', case_id:'c', score:null, breakdown:null},
  {...row, id:'first', firstAttempt:true},
  {...row, id:'sunday', case_id:'d', created_at:'2026-03-09T06:59:59Z'},
];
function props(subs) {
  const model = buildUsDashboard(subs, [], now, local);
  return {model, progress:usProgress(subs,model,tz,now), tz, points:6500, streak:2,
    firstName:'Taylor', isGuest:false, day:local(now), tier:'pro', expiresAt:null};
}
const {model,progress} = props(rows);
const {trend,compass,heatmap} = progress;
assert.equal(model.metrics.casesThisWeek, 3);
assert.equal(model.metrics.sizingThisWeek, 1);
assert.equal(trend.week, 1);
assert.equal(trend.best, 82);
assert.equal(progress.interviewAverage, 82);
assert.equal(trend.dimensions[0].value, 80);
assert.deepEqual(trend.points.map(p=>p.score), [82,82]);
assert.deepEqual(heatmap.weeks.flat().slice(-2), [1,4]);
assert.equal(heatmap.through, '2026-03-09');
const root = p => p.compass.graph.nodes.find(n=>n.id==='profitability');
assert.equal(root(progress).s, 'done');
assert.equal(root(progress).attempts, 2);
const oneScored = props(rows.slice(0,4)).progress;
assert.notEqual(root(oneScored).s, 'done');
assert.equal(oneScored.trend.points.length, 1);
assert.equal(props([rows[2]]).progress.trend.points.length, 0);
assert.equal(props([rows[0]]).progress.trend.points.length, 0);
assert.equal(props([{...row,id:'duplicate'},{...row,id:'old'}]).progress.trend.points.length, 1);
const longer = props(Array.from({length:12}, (_,i)=>({...row,id:String(i),case_id:String(i),
  score:90-i,breakdown:{structure:i<5?20:15}}))).progress;
assert.equal(longer.trend.points.length,10);
assert.equal(longer.trend.dimensions[0].previous,60);
assert.equal(longer.trend.dimensions[0].value,80);
assert.equal(longer.heatmap.weeks.flat().at(-1),12);

assert.deepEqual(new Set(compass.branches.map(b=>b.items[0].id)), new Set([...US_CASE_TYPES,'guesstimate']));
const prompts = compass.branches.flatMap(b=>b.items);
assert.equal(new Set(prompts.map(p=>p.question)).size, 50);
assert.equal(prompts.filter(p=>p.id).length, 10);
for (const b of compass.branches) {
  assert.equal(b.items.length,5);
  const key = b.items[0].id;
  assert.equal(compass.targets.get(key).href, key === 'guesstimate'
    ? '/practice?tab=guesstimates' : '/practice?tab=scored&focus='+encodeURIComponent(key));
  for (const p of b.items) {
    assert.ok(p.answer && p.idea && p.title);
    assert.doesNotMatch(p.question+p.answer, /₹|lakh|crore/i);
  }
}
const item = { id:'new', title:'New York commuter pricing', type:'pricing', difficulty:'easy',
  interview_meta:{industry:'Transportation',est_minutes:25,points_reward:100},blurb:'A $5 fare.' };
const todayCase = buildToday(item, rows);
const todaySizing = buildToday({...item,id:'size',type:'guesstimate',title:'Size US commuter demand'},rows);
const render = p => renderToStaticMarkup(React.createElement(UsDashboard,p));
const html = render({...props(rows),todayCase,todaySizing});
for (const text of ['Score trajectory','Skill momentum','Skill constellation','Career ladder','Submission activity',
  'id="skill-map"', 'id="analytics"', 'href="/cases/new"', 'href="/cases/size"', 'href="/profile#plan"',
  'href="/results/first"', '6,500 points', 'New York commuter pricing', 'Market sizing', 'First-attempt average']) {
  assert.ok(html.includes(text),text);
}
assert.equal((html.match(/data-skill="/g) || []).length,50);
assert.doesNotMatch(html.replace(/<[^>]+>/g,''),/₹|Fundae|PPO Chaser|guesstimate|Readiness/i);
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
const guest = render({...props([]),isGuest:true,points:0,todayCase:null,todaySizing:null});
assert.ok(guest.indexOf('us-welcome') < guest.indexOf('Sign up free'));
const followUp = render({...props(rows),todayCase,todaySizing,followUp:React.createElement('section',{},'Try another problem')});
assert.ok(followUp.indexOf('us-welcome') < followUp.indexOf('Try another problem'));
assert.ok(followUp.indexOf('Try another problem') < followUp.indexOf('id="today"'));
assert.match(guest,/Sign up free/);
assert.match(guest,/Browse market sizing/);
assert.match(guest,/Your first scored case interview/);
const reviewed = render({...props(rows),todayCase:buildToday({...item,id:'c'},rows),todaySizing});
assert.match(reviewed,/href="\/results\/learning"/);
assert.match(reviewed,/Review your attempt/);
const landing = renderToStaticMarkup(React.createElement(TodayPractice,{item:todayCase}));
assert.doesNotMatch(landing,/dash-photo-hero|us-focus-copy|daily-line/);
console.log('Passed US content, 50 prompts, scoring, local dates, guest, review and landing preview checks.');
