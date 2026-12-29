// Run with node qa/india-welcome.cjs. No account, network requests or live records.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(path, imports = {}) {
  const { outputText } = ts.transpileModule(fs.readFileSync(path, 'utf8'), {
    fileName: path,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true }
  });
  const out = {};
  new Function('exports', 'require', outputText)(out, key => imports[key] ?? require(key));
  return out;
}

const { welcomeName } = load('lib/welcome-name.ts');
const { getDailyProgress } = load('lib/dashboard/daily-progress.ts');
const { default: Welcome, indiaPeriod } = load('components/dashboard/india-welcome.tsx', {
  './india-skyline': load('components/dashboard/india-skyline.tsx')
});

assert.equal(welcomeName('  Dr. Aditi   Kumar  ', 'Prefers Last'), 'Aditi');
assert.equal(welcomeName(null, 'Guest', 'सत्याम कुमार'), 'सत्याम');
assert.equal(welcomeName('Jean-Luc Dupont'), 'Jean-Luc');
assert.equal(welcomeName('O’Neil'), 'O’Neil');
for (const value of ['  ', 'guest', 'anonymous', 'null', {}, 'a@b.co', '9999999999',
  'login_125', 'X'.repeat(60), '<img>', 'user', 'undefined', 'https://example.org']) {
  assert.equal(welcomeName(value), null);
}
for (const [utc, period] of [['23:29','night'],['23:30','morning'],['06:29','morning'],
  ['06:30','afternoon'],['11:29','afternoon'],['11:30','evening'],['16:29','evening'],['16:30','night']]) {
  assert.equal(indiaPeriod(new Date('2026-12-28T' + utc + ':00Z')), period);
}

function render(ids = [], overrides = {}) {
  const submissions = ids.map(id => ({ id, case_id: id, score: null }));
  const progress = getDailyProgress(submissions, 'case', 'guess');
  const props = { firstName: 'Aditi', period: 'morning', hasCase: true, hasEstimate: true,
    returning: !!ids.length, reviewHref: null, lastKind: 'case', progress, ...overrides };
  const html = renderToStaticMarkup(React.createElement(Welcome, props));
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.ok(html.includes('aria-hidden="true"'));
  assert.doesNotMatch(html, /undefined|null|@|\/100|streak|% off/);
  return html;
}
assert.match(render(), /Good morning, <bdi>Aditi<\/bdi>/);
assert.match(render(), /one step at a time/);
assert.match(render(['case']), /href="#guess-title"/);
assert.match(render(['guess']), /href="#focus-title"/);
assert.match(render(['case', 'guess']), /good place to pause/);
assert.doesNotMatch(render(['case'], {hasEstimate:false}), /#guess-title/);
assert.doesNotMatch(render(['guess'], {hasCase:false}), /#focus-title/);
assert.match(render(['other'], {period:'night'}), /Welcome back/);
assert.doesNotMatch(render([], {firstName:null}), /<bdi>|morning,|there/);
assert.match(render(['other'], {reviewHref:'/history/sample#review', lastKind:'guesstimate'}), /href="\/history\/sample#review">your last guesstimate/);
assert.match(render(['other'], {reviewHref:'/results/sample'}), /href="\/results\/sample">your last case/);
const dashboard = fs.readFileSync('app/(app)/dashboard/page.tsx','utf8');
assert.ok(dashboard.includes('isGuestSession ? null : welcomeName('));
assert.ok(!dashboard.includes('authUser.email'));
assert.ok(dashboard.indexOf('<UsDashboardPage') < dashboard.indexOf('<IndiaWelcome'));
assert.ok(dashboard.indexOf('<IndiaWelcome') < dashboard.indexOf('<PracticeReturn'));
assert.ok(fs.readFileSync('components/dashboard/guesstimate-card.tsx', 'utf8').includes('id="guess-title"'));
const focus = fs.readFileSync('components/dashboard/focus-hero.tsx', 'utf8');
assert.match(focus, /<h2 id="focus-title"/);
assert.doesNotMatch(focus, /strongest domain|new record|first three cases|BCG/);
const iris = fs.readFileSync('components/iris/iris-panel.tsx','utf8');
assert.doesNotMatch(iris, /gemini|openai|leave out personal|backend/i);
assert.match(iris, /How can I help/);
console.log('PASS India greeting, IST periods, names, daily progress, review destinations and Iris copy.');
