// Run from the frontend root with node qa/dashboard-progress.cjs. No network or account required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function compile(file, deps = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
    jsx: ts.JsxEmit.React, esModuleInterop: true
  }});
  const out = {};
  new Function('exports','require',outputText)(out, name => deps[name] ?? require(name));
  return out;
}

const { interviewTrend } = compile('lib/dashboard/interview-trend.ts', {
  '../constants':compile('lib/constants.ts')
});
const { getHeatmap } = compile('lib/dashboard/heatmap.ts');
const prompts = compile('components/dashboard/skill-prompts.ts');
const compass = compile('components/dashboard/skill-compass.tsx', {
  'next/link':'a', './skill-prompts':prompts,
  '@/lib/dashboard/skill-briefs':compile('lib/dashboard/skill-briefs.ts')
});
const StudyProgress = compile('components/dashboard/study-progress.tsx', {
  '@/lib/career-tiers':compile('lib/career-tiers.ts'), './skill-compass':compass
}).default;
const now = new Date('2026-12-28T12:00:00Z');
const row = { score: 82, case_type:'growth', created_at:'2026-12-27T18:30:00Z',
  feedback_json:{breakdown:{structure:20, presence:9, creativity:20}} };
const ignored = [{...row,score:null}, {...row,is_first_attempt:false}, {...row,case_type:'guesstimate'}];
const trend = rows => interviewTrend(rows, rows.map((r,i)=>'Interview '+i), now);
const single = trend([...ignored,row]);
assert.deepEqual(single.points,[{date:row.created_at,title:'Interview 3',score:82}]);
assert.equal(single.week,1);
assert.equal(trend([{...row,created_at:'2026-12-27T18:29:59Z'}]).week,0);
assert.equal(single.dimensions[0].value,80);
assert.equal(single.dimensions[0].previous,null);
assert.equal(single.dimensions.find(d=>d.label==='Creativity').value,null);
assert(!JSON.stringify(single).includes('breakdown'));
const many = trend([{...row,score:96},...Array(5).fill({...row,feedback_json:{breakdown:{structure:15}}}),...Array(5).fill(row)]);
assert.equal(many.best,96);
assert.equal(many.points.length,10);
assert.equal(many.dimensions[0].previous,60);
assert.equal(many.dimensions[0].value,80);
const skills = Object.values(prompts.exercises).flat().filter(q=>q.id).map(q=>q.id);
assert.equal(skills.length,22);
assert.equal(new Set(skills).size,22);
const render = t => renderToStaticMarkup(React.createElement(StudyProgress,{
  user:{readiness:null,totalPoints:0,streak:0},trend:t,feed:[],graph:{nodes:[],edges:[]},
  targets:new Map(),heatmap:{weeks:Array.from({length:52},()=>Array(7).fill(0)),through:'2026-12-28'}
}));
const empty=render(trend(ignored));
assert(!empty.includes('scoreDot'));
assert(empty.includes('Your first scored case'));
assert.equal((render(single).match(/class="scoreDot"/g)||[]).length,1);
assert.equal((render(many).match(/class="scoreDot"/g)||[]).length,10);
assert.equal((empty.match(/data-skill="/g)||[]).length,50);
assert.equal((empty.match(/class="heatCell/g)||[]).length,91);
const fake = { from(){return this}, select(){return this}, eq(){return this}, gte(){
  return {data:Array(7).fill({created_at:new Date().toISOString()})};
}};
getHeatmap(fake,'fixture').then(data=>{
  assert.equal(data.weeks.flat().length,364);
  assert.equal(data.weeks[51][6],7);
  assert.equal(data.totalCases,7);
  console.log('Passed dashboard progress, skill map, first attempts, IST dates and uncapped activity counts.');
}).catch(error=>{ console.error(error); process.exitCode=1; });
