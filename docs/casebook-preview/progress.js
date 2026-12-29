const testData = [
  ["02 Dec","Coffee subscriptions",54,"List the number of active subscribers before applying a monthly fee."],
  ["04 Dec","A regional pharmacy chain",59,"Break rent and staffing apart from the cost of each order."],
  ["08 Dec","Entering a new city",56,"Test customer demand before recommending the launch."],
  ["11 Dec","Pricing a commuter pass",68,"Compare the pass with what a regular commuter currently spends."],
  ["14 Dec","A bakery’s second outlet",66,"Separate new customers from customers switching stores."],
  ["17 Dec","A freight operator’s costs",72,"Check how many kilometres a truck returns empty."],
  ["21 Dec","A grocery delivery network",74,"Check delivery density before comparing two neighbourhoods."],
  ["26 Dec","A regional airline’s fares",78,"Explain what happens to an unsold seat after departure."],
  ["27 Dec","A supermarket’s margins",86,"You separated volume from product mix. Keep that split in your next case."],
  ["28 Dec","The price of same-day delivery",80,"Test whether a higher fee changes the number of orders."]
];
let windowSize = 10;
function drawTrajectory(n) {
  windowSize = n;
  const set = testData.slice(-n);
  const x = i => 6 + 92 * i / (n - 1),
    y = v => (95 - v) * 1.75;
  const curve = set.map((r, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(r[2])).join(' ');
  const guides = [90, 70, 50].map(v => '<path d="M6 ' + y(v) + 'H98" stroke="var(--line)" stroke-dasharray="3 4" vector-effect="non-scaling-stroke" fill="none"/>').join('');
  const ticks = [90, 70, 50].map(v => '<span class="yaxis" style="top:' + y(v) + '%">' + v + '</span>').join('');
  const graph = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="tint" x1="0%" y1="0%" x2="0%" y2="100%"><stop stop-color="currentColor" stop-opacity=".12"/><stop offset="100%" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' + guides + '<path d="' + curve + ' V91 H6 Z" fill="url(#tint)"/><path d="' + curve + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  $('scores').innerHTML = ticks + graph + set.map(([date, title, score], i) => {
    const idx = i + 10 - n;
    return '<button style="left:' + x(i) + '%;top:' + y(score) + '%" title="' + date + ' · ' + title + ' · ' + score + '/100" class="scoreDot" aria-label="' + date + ', ' + title + ', ' + score + ' out of 100" data-pos="' + idx + '" onclick="setPoint(' + idx + ')" onfocus="setPoint(' + idx + ')"></button>';
  }).join('') + '<small class="leftAxis">' + set[0][0] + '</small><small class="rightAxis">' + set.at(-1)[0] + '</small>';
  [5, 10].forEach(v => $('period' + v).setAttribute('aria-pressed', v === n));
  setPoint(9);
}
function setPoint(i) {
  const [day, title, score] = testData[i];
  Array.from($('scores').querySelectorAll('button')).forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.pos) === i));
  $('scoreNote').innerHTML = '<span>' + day + ' &nbsp;·&nbsp; ' + title + '</span><b>' + score + '/100</b>';
}
function momentum() {
  const data = [['Structure', 68, 81], ['Quantitative skills', 64, 76], ['Synthesis', 58, 70], ['Business judgement', 71, 82], ['Creativity', 72, 70], ['Professional tone', 78, 86]];
  $('skills').innerHTML = data.map(([skill, old, value]) => '<div class="movement" aria-label="' + skill + ' from ' + old + ' to ' + value + '"><span>' + skill + '</span><div class="meter"><i style="width:' + value + '%"></i><b style="left:' + old + '%"></b></div><strong>' + value + '</strong><span class="change ' + (old > value ? 'decline' : '') + '">' + (old > value ? '−' : '+') + Math.abs(value - old) + '</span></div>').join('');
}
function toggleLadder() {
  const names = ['Day 0 Dreamer', 'Casebook Collector', 'MECE Believer', 'Deck Polisher', 'Fundae Machine', 'PPO Chaser', 'Summer Legend', 'Shortlist Maker', 'Final Round Regular', 'Day 1 Hero'];
  const show = $('tiers').hidden;
  $('tierbtn').setAttribute('aria-expanded', show);
  $('tierbtn').textContent = show ? 'Hide levels' : 'All levels';
  $('tiers').hidden = !show;
  $('tiers').innerHTML = names.map((name, i) => '<li class="' + (i === 8 ? 'here' : '') + '"><span>' + name + (i === 8 ? ' · You' : '') + '</span><b>' + fmt(100 * i * i) + ' pts</b></li>').join('');
}
function heat(weeks) {
  [13, 52].forEach(n => $(n === 13 ? 'shortHeat' : 'yearHeat').setAttribute('aria-pressed', weeks === n));
  const cells = [],
    months = [],
    today = Date.UTC(2026, 11, 29),
    days = weeks * 7;
  let count = 0,
    run = 0,
    longest = 0,
    prev = '';
  for (let i = 0; i < days; i++) {
    const age = days - 1 - i,
      d = new Date(today - age * 86400000);
    const label = d.toLocaleDateString('en-GB', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    });
    const month = d.toLocaleDateString('en-US', {
      month: 'short',
      timeZone: 'UTC'
    });
    if (i % 7 === 0 && month !== prev) {
      if (i < days - 14 && (i > 0 || d.getUTCDate() <= 14)) months.push('<span style="left:' + i / days * 100 + '%">' + month + '</span>');
      prev = month;
    }
    const hash = (age * 173 + age * age * 19 + Math.floor(age / 7) * 11) % 89;
    let num = hash < 59 ? 0 : hash < 76 ? 1 : hash < 85 ? 2 : 3;
    if (age < 13) num = [1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1][age];
    if (age >= 13 && age < 29) num = [15, 18, 21, 24, 25, 27].includes(age) ? 1 : 0;
    if (num) {
      run++;
      count++;
      longest = Math.max(run, longest);
    } else run = 0;
    const title = label + ' · ' + num + (num === 1 ? ' submission' : ' submissions');
    cells.push('<button class="heatCell fill' + num + '" title="' + title + '" aria-label="' + title + '" tabindex="' + (i === days - 1 ? '0' : '-1') + '" data-date="' + label + '" data-n="' + num + '"></button>');
  }
  $('heat').className = weeks === 52 ? 'year' : 'quarter';
  $('heat').innerHTML = '<div class="monthNames">' + months.join('') + '</div><div class="calendar" style="--weeks:' + weeks + '">' + cells.join('') + '</div>';
  $('daysCount').textContent = count + ' active days';
  $('heatbest').textContent = 'Longest streak · ' + longest + ' days';
  $('heatnote').textContent = '29 Dec · 1 submission';
  const grid = $('heat').querySelector('.calendar');
  function inspect(b) {
    if (!b.classList.contains('heatCell')) return;
    $('heatnote').textContent = b.title;
  }
  grid.onpointerover = e => inspect(e.target);
  grid.onfocusin = e => inspect(e.target);
  grid.onclick = e => {
    const b = e.target;
    if (b.classList.contains('heatCell')) {
      grid.querySelector('[tabindex="0"]').tabIndex = -1;
      b.tabIndex = 0;
      inspect(b);
    }
  };
  grid.onkeydown = e => {
    const diff = {
      ArrowLeft: -7,
      ArrowRight: 7,
      ArrowUp: -1,
      ArrowDown: 1
    }[e.key];
    if (!diff) return;
    e.preventDefault();
    const idx = Array.from(grid.children).indexOf(e.target);
    const next = grid.children[idx + diff];
    if (next) {
      e.target.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    }
  };
  $('heatframe').scrollLeft = $('heatframe').scrollWidth;
}
function historyRows(all) {
  const action = (title, sub, mark, behavior) => '<button class="attempt" onclick="' + behavior + '"><span><b>' + title + '</b><small>' + sub + '</small></span><span>' + mark + '</span></button>';
  let html = complete ? action('More coffee, less profit.', 'Today · Learning', 'Review', "navigate('case')") : '';
  if (practised) html += action('Delhi e-rickshaws', 'Practice copy · Learning', 'Revisit', "navigate('estimate')");
  html += action('Delhi e-rickshaws', '29 Dec · Learning', 'Revisit', "navigate('estimate')");
  if (drilled) html += action('The cost of free delivery', 'Quick drill', 'Retry', "navigate('drill')");
  if (interviewText) html += action('A difficult decision', 'Mock interview', 'Notes', "navigate('interview')");
  for (let i = 9; i >= (all ? 0 : 8); i--) {
    const [date, title, score] = testData[i];
    html += action(title, date + ' · Interview', score + '/100', 'reviewSample(' + i + ')');
  }
  return html;
}
function reviewSample(i) {
  const [date, title, score, insight] = testData[i];
  show('Interview review  /  ' + date, title, '<div class="source">Sample interview · ' + score + '/100</div><h3>One thing to take forward</h3><p>' + insight + '</p><button class="textlink" data-view="progress">See skill progress</button>');
}
function solution() {
  show('Study a solution  /  Market sizing', 'Start with charging stations', '<p>Suppose 1,500 charging sites handle 60 charging sessions each day. Each vehicle needs one full charge a day, and 90% of the fleet uses those sites.</p><div class="calc"><strong>1,500 sites × 60 sessions per day</strong><div>90,000 daily charges ÷ 0.9</div><b>100,000 vehicles</b></div><p>The rider-based estimate was 105,000. The gap is 5,000 vehicles. Neither figure confirms the true fleet size. Both depend on unverified assumptions.</p><details><summary>Which assumption would you check?</summary><p>Ask how many vehicles charge at home and how frequently drivers charge. Both change the number of vehicles represented by each site.</p></details><p class="fine">All figures here are illustrative.</p><button class="textlink" data-view="estimate">Revisit the original approach</button>');
}
function dailySizing() {
  show('Daily guesstimate  /  Learning', 'How many cups can one station sell?', '<p>Imagine a railway station with 50,000 passengers per day. Estimate how many buy coffee. Compare your estimate with what the kiosks can serve.</p><div class="range"><label for="take">Passengers buying one cup</label><output id="takeOut"></output></div><input type="range" min="1" max="30" value="8" id="take" oninput="checkCups()"><div class="range"><label for="stalls">Kiosks at the station</label><output id="stallOut"></output></div><input type="range" min="1" max="15" value="6" id="stalls" oninput="checkCups()"><div class="calc" id="cupsOutput" aria-live="polite"></div><details><summary>Show the working</summary><p>Each kiosk works for 12 hours and can prepare 50 cups an hour. Compare that daily capacity with demand and use whichever is smaller. Peak-hour queues could bring sales down further.</p></details><button class="textlink" data-view="estimate">Compare with your last estimate</button>');
  checkCups();
}
function checkCups() {
  const rate = +$('take').value,
    stalls = +$('stalls').value;
  const demand = 500 * rate,
    capacity = stalls * 12 * 50;
  $('takeOut').textContent = rate + '%';
  $('stallOut').textContent = stalls;
  $('cupsOutput').innerHTML = '<div>Demand · ' + fmt(demand) + ' cups</div><div>Capacity · ' + fmt(capacity) + ' cups</div><b>' + fmt(Math.min(demand, capacity)) + ' cups a day</b><span>' + (capacity === demand ? 'Capacity matches demand.' : capacity > demand ? 'Demand limits sales.' : 'Kiosk capacity limits sales.') + '</span>';
  compareGuess(Math.min(demand, capacity));
}
