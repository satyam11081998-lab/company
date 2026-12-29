const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');
const { build, primers } = require('./build.cjs');

const page = build();
const js = page.split('<script>')[1].split('</script>')[0];
const source = file => fs.readFileSync(path.join(__dirname,file),'utf8');

test('build produces a self-contained practice script with just two optional publisher images', () => {
  assert.doesNotMatch(page,/asset:|\/\*program\*\/|\/\*theme\*\//);
  assert.match(page,/data:image\/png;base64,/);
  assert.match(page,/no-referrer/);
  assert.equal((page.match(/<img src="https:/g)||[]).length,2);
  assert.doesNotMatch(js,/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/);
  assert.doesNotMatch(js,/\bprocess\.env\b|[A-Z]:\\Users\\/i);
  const ids = [...page.split('<script>')[0].matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.includes('dailyPractice') && ids.includes('mapSection'));
});

test('the sidebar opens dedicated pages and contains every India primer', () => {
  const html = { innerHTML:'' };
  const icons = JSON.parse(js.split('const {previewIcons, industryPrimers} = ')[1].split(';\n')[0]).previewIcons;
  const scope = {
    $:()=>html,
    industryPrimers:primers(),
    icon:name=>{
      assert.match(icons[name], /<svg/, 'Missing sidebar icon ' + name);
      return icons[name];
    }
  };
  vm.runInNewContext(source('navigation.js'),scope);
  const urls = [...html.innerHTML.matchAll(/href="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(urls.length,new Set(urls).size);
  assert.ok(urls.every(url=>url.startsWith('https://www.mece.in/')));
  for (const target of ['/practice?tab=guesstimates','/practice?tab=scored','/gd-briefs','/history','/resume','/leaderboard']) {
    assert.ok(urls.includes('https://www.mece.in'+target),target);
  }
  assert.equal(urls.filter(url=>url.includes('/industry-primers/')).length,primers().length);
});

test('all 50 skills have unique questions, worked answers, valid practices and prerequisite links', () => {
  const elements = {
    skillmap:{querySelectorAll(){return []}}, skilldetail:{}, selectionTrace:{},
    beforeStar:{}, backToMap:{}, topicName:{focus(){}}
  };
  const scope = {$:id=>elements[id],icon:()=>''};
  const {skillsAtlas,starStatus,pickSkill,starParents,skyGeometry} = vm.runInNewContext(
    source('constellation.js') + '\n;({skillsAtlas,starStatus,pickSkill,starParents,skyGeometry})',scope);
  const questions = new Set(), answers = new Set();
  assert.equal(skillsAtlas.length,10);
  skillsAtlas.forEach((branch,i)=>{
    const [category,count,route,name,items] = branch;
    assert.ok(source('navigation.js').includes(route+": '/"));
    assert.equal(skyGeometry[i].length,items.length+1);
    assert.equal(items.filter((_,j)=>starStatus(branch,j)===0).length,count);
    assert.equal(items.filter((_,j)=>starStatus(branch,j)===1).length,1);
    items.forEach(([topic,goal,q,a],j)=>{
      pickSkill(i,j);
      const html = elements.skilldetail.innerHTML;
      for (const s of [category,topic,goal,q,a,'data-view="'+route+'"',name]) assert.ok(html.includes(s),s);
      const locked = starStatus(branch,j)>1;
      assert.equal(html.includes('Practise first'),locked);
      if(locked){
        elements.beforeStar.onclick();
        assert.ok(elements.skilldetail.innerHTML.includes(items[starParents[j]][0]+'</h3>'));
      }
      questions.add(q);
      answers.add(a);
    });
  });
  assert.equal(questions.size,50);
  assert.equal(answers.size,50);
});

function dailyHarness(){
  const nodes = {};
  function $(key){
    if (!nodes[key]) nodes[key] = {
      addEventListener(){}, scrollIntoView(){}, querySelector(){return this;},
      replaceChildren(){this.innerHTML='';}, append(child){this.note=child.textContent;}
    };
    return nodes[key];
  }
  const scope = {
    $, show(){}, button:()=>'', choices:()=>'', fmt:n=>n.toLocaleString('en-US'),
    document:{querySelector:()=>({href:''}),querySelectorAll:()=>[],createElement:()=>({})}
  };
  vm.runInNewContext(source('daily.js'),scope);
  return scope;
}

test('airline case checks the denominator, clears stale feedback and keeps drafts as text',()=>{
  const f=dailyHarness(), $=f.$;
  f.startAirCase(1);
  for(const [value,expected] of [['',/Enter a number/],['30.6',/denominator/],['32.1%',/That’s right/]]){
    $('airChange').value=value;
    $('airChange').oninput();
    assert.equal($('airFeedback').innerHTML,'');
    f.checkAirChange();
    assert.match($('airFeedback').innerHTML||$('airFeedback').textContent,expected);
  }
  f.startAirCase(1);
  assert.equal($('airChange').value,'32.1%');
  f.startAirCase(2);
  $('directorNote').oninput({target:{value:'<draft>Check unit revenue</draft>'}});
  f.reviewAirCase();
  assert.equal($('airAnswer').textContent,'<draft>Check unit revenue</draft>');
  f.restartAirCase();
  f.startAirCase(1);
  assert.equal($('airChange').value,'');
  f.startAirCase(2);
  assert.equal($('directorNote').value,'');
});

test('guesstimate bands handle boundaries and work with storage disabled',()=>{
  const f=dailyHarness();
  for (const [band,sales,expected] of [[0,1999,true],[0,2000,false],[1,2000,true],[1,5000,true],[2,5000,false],[2,5001,true]]){
    f.chooseBand(band);
    f.compareGuess(sales);
    assert.match(f.$('cupsOutput').note,expected?/inside/:/outside/);
  }
  f.chooseBand(null);
  assert.ok(f.$('resetGuess').hidden);
});
