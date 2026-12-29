const icons = previewIcons,
  $ = id => document.getElementById(id),
  body = document.body,
  panel = $('panel');
const icon = k => icons[k] || '';
function renderIcons() {
  document.querySelectorAll('[data-icon]').forEach(i => i.outerHTML = icon(i.dataset.icon));
}
const sketches = {
  drill: '<path fill="#dfcca5" stroke="none" d="m4 23 22-12 17 6-23 12z"/><path d="m5 23 21-12 18 6-23 12zM5 23l2 14 16 6 22-11-1-15M21 29l2 14M9 21l16 6 15-8M10 36l5 2m14-12v9m4-11v9m4-11v9m4-11v8"/><path fill="#f5f2e8" d="M17 16 8 13l23-9 11 3-16 8 13 3-14 6Z"/><path stroke="#b32f30" d="m17 16 9-4 6 2m-14 2 8 3"/>',
  brief: '<path fill="#ebe6da" d="m9 8 32-2 4 32-29 4z"/><path fill="#faf8f1" d="M11 35 8 8l30 3 4 27-28 3c-6 1-9-2-9-7L3 17l5-1"/><path d="m6 18 2 15q2 7 6 3l-1-8m1-10 21 2m-20 3 10 1v8l-9-1Zm13 1 7 1m-7 3 8 1m-7 3 7 1m-19 2 19 1"/><path stroke="#9e363c" stroke-width="2.6" d="m15 14 19 2"/>',
  estimate: '<path fill="#f0c26a" d="M4 17Q4 7 14 7h19q5 0 8 10z"/><path fill="#92ab95" d="m6 18 35-1 2 16-5 4H8L4 31z"/><path fill="#faf4e1" d="m9 16 4-5h16l-1 10H8Zm24-6h3l5 11h-9Z"/><path d="m18 11-1 10m11 2v12M6 29h33M1 39h44"/><circle cx="11" cy="36" r="4" fill="#253950"/><circle cx="36" cy="36" r="4" fill="#253950"/><path stroke="white" d="M10 36h2m23 0h2"/>',
  interview: '<path d="M9 31V20C10 3 37 0 40 20v11M12 23C12 2 39 6 37 23"/><path fill="#c2d0da" d="M8 22q-4 1-3 11 1 7 9 4l-2-16zm29-1h4q4 1 3 10 0 5-8 5Z"/><path d="M37 34c-1 6-5 7-15 7"/><rect x="18" y="39" width="8" height="4" fill="#c8102e" rx="2"/>',
  case: '<path fill="#ddbd92" d="M6 21h34v18H6z"/><path d="M13 20V7h20v13M18 40V27h9v12M30 27h6v7h-6ZM9 26h5v7H9Z"/><path d="M3 21l7-9h25l8 9Z" fill="#cc5f55"/>'
};
sketches.sizing = sketches.estimate;
const ink = k => '<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" stroke="#26354a" fill="none" stroke-width="1.35" stroke-linejoin="round" stroke-linecap="round">' + sketches[k] + '</svg>';
let short = false,
  saved = false,
  step = 0,
  complete = false,
  drilled = false,
  practised = false,
  readBrief = false,
  params = [10, 6],
  interviewText = '',
  timer,
  toastId;
const entries = {
  sizing: ['How many cups can one station sell?', 'Daily guesstimate', '10 min'],
  case: ['More coffee, less profit.', 'Case study', '20 min'],
  drill: ['The cost of free delivery', 'Quick drill', '5 min'],
  brief: ['Why airlines sell the same seat at different prices', 'Pricing primer', '4 min read'],
  estimate: ['How many e-rickshaws run in Delhi?', 'Guesstimate', 'Review'],
  interview: ['Tell me about a difficult decision', 'Interview practice', '2 min']
};
function hideMenu() {
  body.classList.remove('menu');
  if (innerWidth > 680 && innerWidth <= 1000) toggleRail(true);
}
function showMenu() {
  body.classList.add('menu');
  document.querySelector('.closer').focus();
}
function home() {
  navigate('dashboard');
}
function toggleRail(force) {
  const slim = body.classList.toggle('compact', typeof force === 'boolean' ? force : !body.classList.contains('compact'));
  const txt = slim ? 'Expand navigation' : 'Collapse navigation';
  $('railbtn').innerHTML = icon(slim ? 'PanelLeftOpen' : 'PanelLeftClose');
  $('railbtn').title = txt;
  $('railbtn').setAttribute('aria-label', txt);
}
function responsive() {
  const iris = document.querySelector('.iris');
  const dest = innerWidth <= 680 ? document.querySelector('.mobilehead .icon-only:last-child') : $('identity');
  dest.before(iris);
  toggleRail(innerWidth <= 1000 && innerWidth > 680);
  hideMenu();
}
matchMedia('(max-width:1000px)').addEventListener('change', responsive);
matchMedia('(max-width:680px)').addEventListener('change', responsive);
function toggleTheme() {
  const dark = body.classList.toggle('dark');
  document.querySelectorAll('[aria-label="Switch theme"]').forEach(b => b.innerHTML = icon(dark ? 'Sun' : 'Moon'));
}
function toast(message) {
  $('snack').innerText = message;
  $('snack').classList.add('show');
  clearTimeout(toastId);
  toastId = setTimeout(() => $('snack').classList.remove('show'), 2400);
}
function saveCase() {
  saved = !saved;
  sync();
  toast(saved ? 'Added to Saved' : 'Removed from Saved');
}
function toggleTimes() {
  const hidden = $('times').hidden;
  $('times').hidden = !hidden;
  $('time').setAttribute('aria-expanded', hidden);
}
document.addEventListener('click', e => {
  const item = e.target.closest('[data-view]');
  if (item) {
    if (panel.open) panel.close();
    navigate(item.dataset.view);
  }
  ;
  if (!e.target.closest('#timeContainer') && !$('times').hidden) toggleTimes();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    hideMenu();
    if (!$('times').hidden) {
      toggleTimes();
      $('time').focus();
    }
  }
});
function chooseTime(minutes) {
  short = minutes === 5;
  toggleTimes();
  sync();
  $('time').focus();
}
function row(key) {
  let [title, type, duration] = entries[key];
  if (key === 'brief' && readBrief) duration = 'Read';
  if (key === 'drill' && drilled) duration = 'Reviewed';
  if (key === 'case' && complete) duration = 'Completed';
  return '<button class="row" data-view="' + key + '">' + ink(key) + '<span><small>' + type + ' &nbsp;·&nbsp; ' + duration + '</small><strong>' + title + '</strong></span>' + icon('ChevronRight') + '</button>';
}
function sync() {
  $('savedAccess').hidden = !saved;
  $('attemptList').innerHTML = historyRows(false);
  $('start').textContent = short ? 'Try the drill' : complete ? 'Review case' : step ? 'Resume case' : 'Start case';
  $('length').textContent = short ? '5 min' : '20 min';
  $('level').textContent = short ? 'Quick drill' : 'Medium';
  $('caseLabel').textContent = short ? 'A quick warm-up' : complete ? 'Case completed' : step ? 'Continue your case' : 'Today’s case';
  $('summary').textContent = short ? 'The café sells 12,000 cups a month. Work out what one extra rupee of cost per cup means for profit.' : 'A neighbourhood café is selling more cups than ever, yet profits are down 15%. What changed?';
  $('saveBtn').setAttribute('aria-pressed', saved);
  $('saveBtn').querySelector('span').textContent = saved ? 'Saved' : 'Save for later';
  $('saveCount').textContent = saved ? '1' : '';
  $('list').innerHTML = ['drill', 'brief', 'interview'].map(row).join('');
  $('rides').textContent = params[0] * params[1];
  $('fleet').textContent = fmt(6300000 / (params[0] * params[1]));
  const cap = params[0] * params[1];
  $('rides').parentElement.setAttribute('aria-label', 'Change ' + cap + ' rides per vehicle');
  document.querySelector('.formula').setAttribute('aria-label', '6.3 million divided by ' + cap + ' equals about ' + $('fleet').textContent);
  document.querySelector('.formula').style.fontSize = cap < 7 ? '1.36rem' : '';
  if (practised) $('noteText').textContent = 'You allowed ' + params[0] + ' working hours and ' + params[1] + ' rides per hour. How would a quieter shift affect the fleet?';
}
function closeView() {
  if (panel.open) panel.close();else if (current !== 'dashboard') home();
  clearInterval(timer);
}
panel.addEventListener('close', () => {
  clearInterval(timer);
  sync();
});
panel.addEventListener('click', e => {
  if (e.target === panel) {
    const b = panel.getBoundingClientRect();
    if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) closeView();
  }
});
function show(context, title, html, iris = false) {
  if (!iris && inlinePage && !panel.open) {
    paintInline(context, title, html);
    return;
  }
  hideMenu();
  clearInterval(timer);
  panel.classList.toggle('irisPanel', iris);
  $('context').textContent = context;
  $('content').innerHTML = '<h2 id="modalTitle" tabindex="-1">' + title + '</h2>' + html;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
  $('modalTitle').focus({
    preventScroll: true
  });
}
function button(name, handler, kind = 'primary') {
  return '<button class="' + kind + '" onclick="' + handler + '">' + name + '</button>';
}
const fmt = x => Math.round(x).toLocaleString('en-US');
function study() {
  if (short) openView('quick');else runCase(step);
}
function choices(list) {
  return list.map((s, i) => '<button class="choice" onclick="answer(this,' + i + ')">' + s + '</button>').join('') + '<div aria-live="polite" id="feedback"></div>';
}
let quiz;
function answer(btn, i) {
  document.querySelectorAll('.choice').forEach(b => b.classList.toggle('active', b === btn));
  const ok = i === quiz.key;
  $('feedback').innerHTML = '<div class="explanation ' + (ok ? 'correct' : '') + '"><strong>' + (ok ? quiz.right : 'Take another look') + '</strong>' + quiz.why[i] + '</div>' + (ok ? button(quiz.next, quiz.fn) : '');
  if (ok && quiz.onWin) quiz.onWin();
  $('feedback').scrollIntoView({
    block: 'nearest'
  });
}
const table = '<table><thead><tr><th>Monthly figures</th><th>Before</th><th>Now</th></tr></thead><tbody><tr><td>Cups sold</td><td>10,000</td><td>12,000</td></tr><tr><td>Price per cup</td><td>₹100</td><td>₹100</td></tr><tr><td>Cost per cup</td><td>₹65</td><td>₹70</td></tr><tr><td>Fixed costs</td><td>₹250,000</td><td>₹275,000</td></tr></tbody></table>';
function runCase(n) {
  step = n;
  sync();
  if (n === 0) {
    quiz = {
      key: 1,
      right: 'You’ve defined the problem.',
      why: ['A bigger menu could add even more cost. Find the cause before deciding on a remedy.', 'This separates a change in sales from a change in what each sale earns. Now look at the figures.', 'Competition may matter, but it doesn’t tell us where profit went. Start inside the business.'],
      next: 'See the figures',
      fn: 'runCase(1)',
      onWin: () => {
        step = 1;
      }
    };
    show('Learning mode  /  Opening question', 'More coffee, less profit.', '<p>The owner says the café is busier than ever, yet monthly profit has fallen by 15%. You have a few minutes with her. What do you ask first?</p>' + choices(['Should we add more items to the menu?', 'How did volume, price per cup and costs change?', 'Did another café open nearby?']));
  } else if (n === 1) {
    quiz = {
      key: 0,
      right: '₹85,000 in monthly profit.',
      why: ['Each cup contributes ₹30. Together, 12,000 cups contribute ₹360,000 before fixed costs. Subtract ₹275,000.', 'That was last month’s profit. Update the cost per cup and fixed costs.', 'That’s contribution before the café pays its fixed costs.'],
      next: 'Explain the change',
      fn: 'runCase(2)',
      onWin: () => {
        step = 2;
      }
    };
    show('Learning mode  /  Economics', 'What does the café earn now?', table + '<details><summary>Show a hint</summary><p>Multiply the number of cups by the amount left after paying the cost per cup. Then subtract fixed costs.</p></details>' + choices(['₹85,000', '₹100,000', '₹360,000']));
  } else if (n === 2) {
    quiz = {
      key: 2,
      right: 'That reconciles the full change.',
      why: ['The café sold 2,000 more cups. At the old margin those are worth ₹70,000.', 'The price held at ₹100. The amount left per cup dropped from ₹35 to ₹30.', 'Increased volume added ₹70,000 at last month’s margin. Higher costs absorbed ₹85,000. The net change was a loss of ₹15,000.'],
      next: 'Finish and review',
      fn: 'finishCase()'
    };
    show('Learning mode  /  Recommendation', 'What would you tell the owner?', '<p>Profit fell from ₹100,000 to ₹85,000. Which explanation accounts for all of it?</p>' + choices(['There weren’t enough customers.', 'A drop in selling price erased the gains.', 'The extra cups helped, but higher costs per cup and fixed costs more than offset the gain.']) + '<details><summary>Check the figures</summary>' + table + '</details>');
  } else {
    show('Case review  /  Learning mode', 'Where the profit went', '<p>Volume helped the café. Costs rose faster.</p><table><tr><th>Starting profit</th><td>₹100,000</td></tr><tr><td>2,000 more cups at ₹35</td><td>+ ₹70,000</td></tr><tr><td>₹5 more per cup across 12,000 cups</td><td>− ₹60,000</td></tr><tr><td>Higher fixed costs</td><td>− ₹25,000</td></tr><tr><th>Final profit</th><th>₹85,000</th></tr></table><h3>One question to take with you</h3><p>What caused the ₹5 increase per cup? Separate ingredient prices, waste and a change in the drinks people ordered.</p><div class="actions">' + button('Back to my desk', 'closeView()') + button('Practise again', 'retryCase()', 'quiet') + '</div>');
  }
}
function retryCase() {
  complete = false;
  runCase(0);
}
function finishCase() {
  complete = true;
  runCase(3);
}
function openView(type) {
  if (type === 'sizing') return dailySizing();
  switch (type) {
    case 'case':
      return runCase(step);
    case 'quick':
    case 'drill':
      {
        const coffee = type === 'quick';
        quiz = coffee ? {
          key: 1,
          right: 'Every cup counts.',
          why: ['That uses last month’s volume. Use the current 12,000 cups.', '12,000 cups × ₹1 gives ₹12,000 less profit. A tiny cost change matters at scale.', 'At unchanged volume and price, costs rise by just ₹1 per cup.'],
          next: 'Try the full case',
          fn: 'short=false;sync();runCase(step)'
        } : {
          key: 2,
          right: '₹14 left per order.',
          why: ['₹54 is the gross margin. The delivery still costs ₹40.', '₹40 goes to the courier. Subtract that from the gross margin.', '₹300 × 18% = ₹54 gross margin. Subtract delivery of ₹40. ₹14 remains before fixed costs.'],
          next: 'Finish drill',
          fn: 'drilled=true;closeView();sync()'
        };
        return show('Quick drill  /  Unit economics', coffee ? 'One rupee per cup' : 'The cost of free delivery', coffee ? '<p>The café sells 12,000 cups a month. Each cup now costs ₹1 more to make. Price and volume stay the same. How much does monthly profit fall?</p>' + choices(['₹10,000', '₹12,000', '₹120,000']) : '<p>A grocer earns an 18% gross margin on a ₹300 order. The customer gets free delivery, which costs the grocer ₹40. How much is left before fixed costs?</p>' + choices(['₹54', '₹40', '₹14']));
      }
    case 'estimate':
      show('Review your reasoning  /  Guesstimate', 'Delhi e-rickshaws', '<p>In your example, 21 million people × 30% × one ride per day gives 6.3 million rides daily. How many can one vehicle handle?</p><div class="range"><label for="hours">Working hours per day</label><output id="hoursOut"></output></div><input id="hours" type="range" value="' + params[0] + '" min="4" max="14" oninput="recalc()"><div class="range"><label for="rate">Rides per hour</label><output id="rateOut"></output></div><input id="rate" type="range" value="' + params[1] + '" min="1" max="10" oninput="recalc()"><div class="calc" aria-live="polite" id="result"></div><small>These are practice assumptions. The original estimate of 105,000 stays in your history.</small><div class="actions">' + button('Keep my version', 'keepEstimate()') + button('Reset to original', 'restoreEstimate()', 'quiet') + '</div>');
      recalc();
      return;
    case 'brief':
      return show('Pricing primer  /  Aviation', 'Why airlines sell the same seat at different prices', '<p>Imagine a flight with ten unsold seats left. A traveller booking a holiday has several dates to choose from. Someone flying to an urgent meeting tomorrow has far fewer options.</p><h3>The decision</h3><p>Filling the plane early at a discount can mean turning away someone willing to pay much more later. Hold too many seats back and the aircraft takes off with empty seats.</p><h3>Try it in an interview</h3><p>Would you take ₹4,000 today or wait for a 60% chance of selling the seat for ₹7,000? Assume no other buyers.</p><details><summary>Compare the two options</summary><p>Waiting has an expected value of ₹4,200. An airline maximising expected revenue would wait, although it risks receiving nothing.</p></details>' + button(readBrief ? 'Back to my desk' : 'Mark as read', 'readBrief=true;closeView();sync()'));
    case 'interview':
      show('Mock interview  /  Self-practice', 'Tell me about a difficult decision', '<p>Practise aloud for two minutes. Explain what you traded off, what you chose and what happened. No microphone is needed.</p><div class="calc"><b id="seconds">2:00</b><button id="timerBtn" onclick="toggleTimer()">Start timer</button></div><label for="notesText">One thing to improve next time</label><textarea id="notesText" placeholder="I could explain why I ruled out…"></textarea>' + button('Keep my note', 'saveInterview()'));
      $('notesText').value = interviewText;
      return;
    case 'saved':
      return show('Read & learn', 'Saved for later', saved ? row('case') + button('Remove from saved', 'saved=false;sync();openView(&quot;saved&quot;)', 'quiet') : '<p>Bookmark today’s case to keep it here in this preview.</p>' + button('Save the café case', 'saved=true;sync();openView(&quot;saved&quot;)'));
    case 'library':
      return show('Practice & reading', 'Your study list', ['case', 'sizing', 'estimate', 'drill', 'brief', 'interview'].map(row).join(''));
    case 'history':
      return show('Your progress', 'Practice history', '<p>Return to an earlier attempt. Learning sessions stay unscored.</p>' + historyRows(true));
    case 'progress':
      return;
    case 'primer':
      return show('Read & learn', 'Industry primers', '<p>Three ways to frame a business problem before you reach for a formula.</p><details open><summary>Food service</summary><p>Revenue comes from orders multiplied by average bill value. Split costs into ingredients and packaging per order, then fixed items like rent. Before assuming all growth is profitable, compare dine-in and delivery margins.</p>' + row('case') + '</details><details><summary>Aviation</summary><p>Available seats, the share filled and the average fare drive passenger revenue. Fuel, leases and airport fees shape costs. Empty seats expire at takeoff.</p>' + row('brief') + '</details><details><summary>Quick commerce</summary><p>Look at basket value, product margin, picking costs and the number of deliveries per rider per hour. Higher order density can reduce the cost of delivery.</p>' + row('drill') + '</details>');
    case 'profile':
      return show('Profile  /  Sample account', 'Aditi Rao', '<p>Pro member · 6,540 points</p><h3>This week’s focus</h3><p>Explain assumptions clearly before doing the maths.</p>' + row('estimate') + button('Switch theme', 'toggleTheme()', 'textlink'));
    case 'iris':
      return show('Iris  /  Study help', 'How can I help, Aditi?', '<p>Choose what you’d like to work on.</p>' + button('I have five minutes', 'short=true;sync();closeView()', 'choice') + button('Help me with the café case', 'runCase(step)', 'choice') + button('Where did the 60 come from?', 'openView(&quot;estimate&quot;)', 'choice') + button('Show my saved work', 'openView(&quot;saved&quot;)', 'choice') + '<p class="subline" style="margin-top:16px">This preview uses local shortcuts.</p>', true);
  }
}
function recalc() {
  const h = +$('hours').value,
    r = +$('rate').value,
    v = h * r;
  $('hoursOut').textContent = h + ' hours';
  $('rateOut').textContent = r + ' rides';
  $('result').innerHTML = '<strong>' + h + ' × ' + r + ' = ' + v + ' rides per vehicle per day</strong><div>6,300,000 daily rides ÷ ' + v + '</div><b>≈ ' + fmt(6300000 / v) + ' vehicles</b>';
}
function restoreEstimate() {
  $('hours').value = 10;
  $('rate').value = 6;
  recalc();
}
function keepEstimate() {
  params = [+$('hours').value, +$('rate').value];
  practised = true;
  sync();
  closeView();
  toast('Your practice copy is on the desk');
}
function toggleTimer() {
  const btn = $('timerBtn');
  if (btn.textContent === 'Pause') {
    clearInterval(timer);
    btn.textContent = 'Resume';
    return;
  }
  let [m, s] = $('seconds').textContent.split(':').map(Number),
    t = m * 60 + s || 120;
  btn.textContent = 'Pause';
  timer = setInterval(() => {
    --t;
    $('seconds').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    if (t === 0) {
      clearInterval(timer);
      btn.textContent = 'Start again';
    }
  }, 1000);
}
function saveInterview() {
  interviewText = $('notesText').value.trim();
  closeView();
  toast(interviewText ? 'Note saved in practice history' : 'Practice closed');
}
