// Offline responsive checks. No real account, clipboard, payment, or network.
const { chromium } = require('playwright');
const fs = require('node:fs'), ts = require('typescript'), assert = require('node:assert/strict');
const compile = p => ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{
  jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true
}}).outputText;
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.PRACTICE_CHROME || undefined});
  try {
    for(const width of [360,1280]){
      const page = await browser.newPage({viewport:{width,height:850}});
      page.setDefaultTimeout(3000);
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',r=>r.abort());
      await page.setContent('<meta name="viewport" content="width=device-width"><main id="app"></main>');
      if(process.env.PRACTICE_CSS) await page.addStyleTag({path:process.env.PRACTICE_CSS});
      await page.addScriptTag({path:'node_modules/react/umd/react.production.min.js'});
      await page.addScriptTag({path:'node_modules/react-dom/umd/react-dom.production.min.js'});
      await page.evaluate(()=>{window.react=window.React});
      await page.addScriptTag({path:'node_modules/lucide-react/dist/umd/lucide-react.min.js'});
      await page.evaluate(([offers,modes])=>{
        const deps={'react':React,'next/link':'a','lucide-react':window.LucideReact,
          '@/app/actions/practice-access':{practiceAccess:async()=>window.balance,makeInvite:async()=>'https://www.mece.in/join/example'}};
        const load=src=>{const o={};new Function('require','exports',src)(k=>deps[k],o);return o};
        const ui=deps['@/components/practice-offer']=load(offers), Picker=load(modes).default;
        const root=ReactDOM.createRoot(document.querySelector('main'));
        window.render=(key,tier,balance)=>{
          window.balance=balance;
          root.render(React.createElement(key==='share'?ui.Friends:Picker,{key,tier,caseId:'case',guest:false,
            caseTitle:'Illustrative company',brief:'How should a store price its new line?',onChoose:m=>{window.pick=m}}));
        };
      },[compile('components/practice-offer.tsx'),compile('components/solve/mode-picker.tsx')]);
      await page.evaluate(()=>window.render('first','free',{remaining:2}));
      await page.getByText('2 free Learning starts',{exact:false}).waitFor();
      await page.locator('summary').click(); await page.getByText('7 clarifying questions',{exact:false}).waitFor();
      await page.evaluate(()=>window.render('cap','free',{remaining:0}));
      await page.getByRole('link',{name:'Compare Lite and Pro'}).waitFor();
      await page.getByRole('button',{name:/Start the interview/}).click();
      assert.equal(await page.evaluate(()=>window.pick),'interview');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await page.evaluate(()=>window.render('resume','free',{remaining:0,resume:true}));
      await page.getByText('Resume Learning').click();
      assert.equal(await page.evaluate(()=>window.pick),'whiteboard');
      await page.evaluate(()=>window.render('paid','lite',{remaining:0}));
      await page.getByText('Start learning mode').click();
      await page.evaluate(()=>window.render('share','free',{remaining:1,bonus:1,friend_offer:true}));
      await page.getByText('Preview my invite').click();
      assert.equal(await page.locator('input').inputValue(),'https://www.mece.in/join/example');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('PASS phone and desktop. Mode, cap, resume, paid access, invite preview and overflow.');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
