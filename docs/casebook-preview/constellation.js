// Illustrative learning paths for the offline Casebook preview.
// Each point has a specific habit, a prompt and a worked answer.
const skillsAtlas = [
  ["Profitability", 2, "case", "More coffee, less profit.", [
    ["Profit drivers","Split the change in profit into revenue and costs first.","Sales rise by ₹12,000. Costs rise by ₹15,000. How does profit change?","Profit falls by ₹3,000. Subtract the extra cost from the extra revenue."],
    ["Cost structure","Separate costs that move with each order from costs you pay even on a quiet day.","A café pays ₹40,000 monthly rent and ₹18 per cup for ingredients. What does one extra cup cost?","₹18, assuming spare capacity and no other variable costs. The rent stays the same."],
    ["Margin pressure","Check how much each cup contributes before you factor in rent.","A café sells 20% more cups, but contribution per cup falls from ₹50 to ₹40. Does total contribution rise?","No. Start with 100 cups. ₹5,000 becomes 120 × ₹40 = ₹4,800. Total contribution falls 4%."],
    ["Break-even volume","Find the number of units needed to cover fixed costs.","At ₹40 contribution per cup, how many cups cover ₹60,000 in monthly fixed costs?","₹60,000 ÷ ₹40 per cup = 1,500 cups a month. Every cup after that adds ₹40 to profit at the same cost structure."],
    ["Product mix","Look for a change in what people buy, even when total orders stay flat.","Coffee contributes ₹50 and tea ₹20. What if 100 customers switch from coffee to tea?","Each switch costs ₹30 in contribution. Across 100 drinks, that is ₹3,000 less."]
  ]],
  ["Market sizing", 2, "estimate", "Delhi e-rickshaws", [
    ["Top-down estimates","Name the population and the period before applying a share.","Of 21 million people, 30% each take one ride a day. How many passenger rides is that?","21 million × 30% × 1 ride per person per day = 6.3 million passenger rides per day."],
    ["Bottom-up estimates","Build the daily output of one vehicle from its working hours.","One driver completes 3 trips an hour for 10 hours. Each trip carries 2 riders. How many passenger rides per day?","3 trips per hour × 10 hours × 2 riders per trip = 60 passenger rides per vehicle per day."],
    ["Sanity checks","Check that demand and capacity use the same unit and time period.","Demand is 6.3 million passenger rides a day. Each vehicle serves 60 passenger rides a day. How many active vehicles?","6,300,000 ÷ 60 = 105,000 vehicles. That only holds if your ridership and utilisation assumptions hold."],
    ["Sensitivity","Check how much the answer moves when one uncertain input changes.","If each vehicle serves just 50 passengers daily instead of 60, what fleet would serve 6.3 million daily rides?","6,300,000 ÷ 50 = 126,000 vehicles. That is 21,000 more than the first estimate."],
    ["Cross-checks","Use an independent source of demand or capacity to challenge your estimate.","Sites handle 90,000 charges daily. If 90% of vehicles use them once a day, what fleet does that suggest?","90,000 ÷ 0.90 = 100,000 vehicles. Compare with 105,000 and check how often drivers charge at home."]
  ]],
  ["Growth", 1, "case", "More coffee, less profit.", [
    ["Revenue drivers","Break sales into buyers, frequency and spend per order.","A café has 800 regulars who visit twice a month and spend ₹150 each time. What are monthly sales?","800 × 2 × ₹150 = ₹2,40,000 a month from regulars."],
    ["Repeat customers","Track the same group over time so new sign-ups cannot hide churn.","Of 400 new customers in June, 120 returned in July. What share came back?","120 ÷ 400 = 30%. Keep the denominator fixed at the original June group."],
    ["Acquisition cost","Measure the cost of gaining a paying customer.","A ₹12,000 campaign drove 300 sign-ups and 60 first orders from new buyers. What did each new buyer cost?","₹12,000 ÷ 60 = ₹200 per buyer. ₹40 is the cost per sign-up."],
    ["Payback period","Compare the cost of acquiring a customer with what their orders contribute.","A new buyer costs ₹200 to acquire and contributes ₹50 per order. When do you recover the cost?","After four orders. At two orders a month that takes about two months, if the buyer stays."],
    ["Cannibalisation","Count only the sales a new outlet adds across the whole chain.","A new outlet sells 500 cups a day. Nearby outlets lose 180 sales to it. How much did the chain grow?","500 − 180 = 320 extra cups a day, assuming other demand stayed steady."]
  ]],
  ["Pricing", 1, "brief", "Airline fares", [
    ["Customer value","Estimate what a feature is worth to the buyer.","A flexible ticket saves a ₹2,000 change fee if plans shift. That happens one time in four. What is the expected saving?","¼ × ₹2,000 = ₹500. A traveller who dislikes risk might value the flexibility even more."],
    ["Bundles","Compare a package with what the customer actually buys separately.","A seat costs ₹400 and a bag ₹800. A bundle costs ₹1,000. Does a traveller who only needs a bag save money?","No. The bundle costs that traveller ₹200 more. It saves ₹200 only if they would have bought both."],
    ["Elasticity","Compare the percentage change in demand with the percentage change in price.","Fares rise 10% and bookings fall 15%. Using the starting values, what is price elasticity?","−15% ÷ 10% = −1.5. Bookings fell proportionally more than the price rose."],
    ["Revenue impact","Multiply the new fare by the new number of bookings.","If fares rise 10% and ticket sales fall 15%, what happens to revenue?","1.10 × 0.85 = 0.935. Revenue falls 6.5%, even though the fare is higher."],
    ["Capacity pricing","Consider what you give up by selling a scarce seat now.","A seat can sell for ₹3,000 now. Waiting gives a 40% chance of selling it for ₹6,000. Which has higher expected revenue?","Sell now. Waiting is worth 0.40 × ₹6,000 = ₹2,400 if the seat otherwise goes empty."]
  ]],
  ["Communication", 1, "interview", "A difficult decision", [
    ["Framing","Start by agreeing on the decision the client needs to make.","A founder says sales are weak. Which question would sharpen the brief?","Ask which sales measure is down, over what period, and what decision the founder faces."],
    ["Synthesis","Lead with the decision, then defend it with your strongest number.","A pilot lifted orders by 20% but lost ₹30 on each extra order. What would you tell the founder?","“Hold the rollout. Orders grew 20%, but every extra order lost ₹30. I would test a delivery fee first.”"],
    ["Signposting","Give the listener a reason for your next calculation.","After finding that footfall is flat, how would you move to average spend?","“Customer visits held steady, so I’ll check whether people are spending less per visit.”"],
    ["Handling pushback","Name the assumption you would revisit when challenged.","The interviewer says your daily rider capacity sounds high. How do you respond?","“I used ten working hours. Let me allow two hours for breaks and charging, then recalculate the fleet.”"],
    ["Closing a case","End with a decision, a risk and a test that could change your mind.","How would you close a recommendation to pilot a new delivery fee?","“Try it in two stores for a month. Watch repeat orders. Expand only if weekly contribution improves without losing regulars.”"]
  ]],
  ["Data analysis", 2, "sizing", "Coffee at the station", [
    ["Chart reading","Check what each axis measures and whether it starts at zero.","A chart starts at 90 and orders rise from 100 to 110. Did orders double?","Orders rose 10%. The visible bars doubled in height because the first 90 orders were cut off."],
    ["Percent changes","Use the initial value as your base.","The share of passengers buying coffee rises from 8% to 10%. How big is the increase?","Two percentage points, or a 25% increase relative to the starting share of 8%."],
    ["Weighted averages","Give each group a weight based on its size.","At one gate, 10% of 1,000 passengers buy coffee. At another, 5% of 4,000 do. What is the combined rate?","100 + 200 = 300 buyers among 5,000 passengers. That is 6%, which gives the busier gate more weight."],
    ["Sample bias","Ask who was missing when the data was collected.","A station survey asks people in the café queue how often they buy coffee. Can you apply it to all passengers?","The queue leaves out non-buyers. Sample across gates and times, including people who walk past the café."],
    ["Cause and effect","Look for a comparison group before crediting a change to a campaign.","Coffee sales jumped on the day a new sign went up. What else could explain it?","Station traffic may have risen. Compare cups per passenger with a similar gate that kept the old sign."]
  ]],
  ["Operations", 0, "drill", "The cost of free delivery", [
    ["Throughput","Count completed orders over a consistent period.","A rider completes one delivery every 12 minutes, including the return trip. How many fit in a busy hour?","60 minutes ÷ 12 minutes per delivery = 5 deliveries an hour, assuming no idle time."],
    ["Bottlenecks","Find the slowest step that every order must pass through.","Picking handles 80 orders an hour, packing 60 and dispatch 75. What limits the line?","Packing caps output at 60 orders an hour. A faster dispatch team alone cannot raise that limit."],
    ["Capacity planning","Round up when the answer represents whole people or machines.","Each rider handles 5 orders an hour. How many riders do 63 orders an hour require?","63 ÷ 5 = 12.6, so at least 13 riders. That leaves little room for late deliveries."],
    ["Utilisation","Compare actual throughput with sustainable capacity.","The team can pack 60 orders an hour but averages 45. What share of capacity is in use?","45 ÷ 60 = 75%. Check peak hours separately before reducing staffing."],
    ["Queue build-up","Compare arrivals with completions over the same interval.","Orders arrive at 80 an hour and the team packs 60 an hour for 30 minutes. How many orders join the backlog?","The gap is 20 orders an hour. Over half an hour the backlog grows by 10 orders."]
  ]],
  ["Market entry", 1, "primer", "Industry primers", [
    ["Market potential","Estimate the spending you can realistically reach.","20,000 households each spend ₹500 a month on delivery. What is their combined monthly spend?","20,000 × ₹500 = ₹1 crore a month. Your share will be a fraction of that total."],
    ["Entry route","Compare the speed, control and cost of different ways to enter.","A retailer wants to test local demand before signing a long lease. How could it start?","Run a short delivery pilot through a local store. Agree on access to repeat-order data before the pilot begins."],
    ["Competitive response","Anticipate the move an incumbent could afford to sustain.","An incumbent matches your launch discount. What would you measure before spending more?","Compare repeat orders and contribution after discounts expire. A first order alone tells you little about loyalty."],
    ["Pilot design","Set a clear decision rule before you start the test.","A new store needs 100 orders a day to break even. Is a one-day launch spike to 120 enough?","No. Check sustained orders after promotions end and recalculate break-even using actual margins."],
    ["Rollout risks","Check which features of a successful pilot will travel.","A pilot worked in a dense university district. What would you test before expanding to the suburbs?","Check delivery distance and orders per rider per hour. Lower density can make the same fee unprofitable."]
  ]],
  ["Finance", 2, "case", "More coffee, less profit.", [
    ["Operating profit","Account for the costs of running the business.","Sales are ₹1 lakh, ingredients cost ₹35,000 and other operating costs are ₹45,000. What is operating profit?","₹1,00,000 − ₹35,000 − ₹45,000 = ₹20,000. That is 20% of sales."],
    ["Cash flow","Separate when a sale is recorded from when the customer pays.","A café delivers a ₹15,000 order in June and gets paid in July. How much cash comes in from this order in June?","₹0. The sale creates a receivable in June. The cash arrives in July."],
    ["Working capital","Find the cash tied up in running the business.","Inventory is ₹80,000, receivables ₹30,000 and supplier credit ₹45,000. How much is tied up?","₹80,000 + ₹30,000 − ₹45,000 = ₹65,000 in operating working capital."],
    ["Return on investment","Compare the annual gain with the amount invested.","A ₹2 lakh machine saves ₹50,000 a year after running costs. What is the simple annual return?","₹50,000 ÷ ₹2,00,000 = 25% a year, before taxes and financing costs."],
    ["Investment payback","Count the time needed to recover the upfront cost.","How long until ₹50,000 in annual cash savings covers a ₹2 lakh machine?","₹2,00,000 ÷ ₹50,000 per year = 4 years, assuming steady savings and ignoring the time value of money."]
  ]],
  ["Strategy", 1, "primer", "Industry primers", [
    ["Segmentation","Group customers by the different jobs they need a product to do.","How might commuters and students use the same café differently?","Commuters may value a fast takeaway. Students may value a quiet seat. Check visit length and purchase patterns to test that split."],
    ["Positioning","Choose which customer need the business will serve best.","A café sits beside a busy station. What promise could it make and measure?","“Coffee before your train.” Track the share of takeaway orders ready in under three minutes."],
    ["Trade-offs","Name what the business gives up when it makes a choice.","A café adds more made-to-order drinks. What could it lose at rush hour?","Longer preparation can mean fewer orders served. Compare contribution per minute at the busiest station."],
    ["Defensibility","Ask what a rival would struggle to replicate.","Which is harder to copy, a temporary discount or exclusive access to station kiosks?","Exclusive kiosk access is harder to replicate for the life of the agreement. Check renewal rights and fees."],
    ["Make or buy","Compare the avoidable cost of doing work inside the business with an outside quote.","A supplier charges ₹18 per pastry. In-house costs are ₹12 each plus ₹6,000 monthly setup. When do the costs match?","At 1,000 pastries a month. Divide ₹6,000 by the ₹6 saving per pastry, assuming equal quality and no other costs."]
  ]]
];

// Map coordinates are in a 660 × 470 drawing. The five points in each
// branch form a short foundation and a pair of alternative applications.
const skyGeometry = [
  [[220,14],[280,144],[260,94],[199,84],[157,54],[240,49]],
  [[444,14],[382,141],[410,93],[471,84],[429,49],[514,52]],
  [[87,83],[230,176],[182,142],[121,151],[76,119],[43,161]],
  [[580,83],[430,176],[477,145],[539,154],[582,118],[619,160]],
  [[92,268],[208,235],[158,205],[98,227],[60,196],[21,234]],
  [[572,268],[452,235],[502,206],[562,229],[601,196],[639,234]],
  [[91,372],[233,295],[182,327],[121,313],[74,343],[41,305]],
  [[571,372],[427,295],[478,326],[539,310],[580,343],[618,306]],
  [[222,457],[281,331],[266,369],[201,400],[149,428],[238,428]],
  [[437,457],[380,332],[394,368],[459,400],[420,428],[514,428]]
];
const starStates = ['Mastered', 'Active', 'Next', 'Locked'];
const starParents = [-1, 0, 1, 2, 2];
const starStatus = (branch, j) => j < branch[1] ? 0 : j === branch[1] ? 1 : starParents[j] === branch[1] ? 2 : 3;
const starPos = ([x, y]) => 'left:' + 100 * x / 660 + '%;top:' + 100 * y / 470 + '%';
const skyCenter = [330, 235];
let selectedCluster = 0,
  selectedNode = skillsAtlas[0][1];
function pathToStar(i, j) {
  const coords = skyGeometry[i];
  let path = '';
  for (let k = j; k >= 0; k = starParents[k]) path = 'L' + coords[k + 1].join(' ') + path;
  return 'M330 235' + path;
}
function compass(done, total) {
  let ticks = '';
  for (let angle = 0; angle < 360; angle += 6) {
    ticks += '<path d="M60 1V' + (angle % 30 === 0 ? 7 : 4) + '" transform="rotate(' + angle + ' 60 60)"/>';
  }
  return '<div class="skillCompass" aria-label="' + done + ' of ' + total + ' skills mastered">' + '<svg aria-hidden="true" viewBox="0 0 120 120"><g class="ticks">' + ticks + '</g><circle cx="60" cy="60" r="49" class="baseRing"/>' + '<circle cx="60" cy="60" r="49" class="doneRing" pathLength="100" stroke-dasharray="' + 100 * done / total + ' 100" transform="rotate(-90 60 60)"/></svg>' + '<strong>' + done + '<small> / ' + total + '</small></strong><span>Mastered</span></div>';
}
function drawMap() {
  const map = $('skillmap');
  let wires = '',
    controls = '',
    total = 0,
    done = 0;
  skillsAtlas.forEach((branch, i) => {
    const [title, count,,, skills] = branch;
    done += count;
    total += skills.length;
    const [label, ...coords] = skyGeometry[i];
    wires += '<g id="wires' + i + '" class="starBranch">';
    controls += '<div class="skyGroup" role="group" aria-label="' + title + '">' + '<button type="button" class="branchLabel" style="' + starPos(label) + '" data-branch="' + i + '" aria-label="' + title + ', ' + count + ' of ' + skills.length + ' mastered">' + title + '</button>';
    skills.forEach(([name], j) => {
      const status = starStatus(branch, j);
      const parent = starParents[j] < 0 ? skyCenter : coords[starParents[j]];
      wires += '<path class="wire phase' + status + '" d="M' + parent.join(' ') + ' L' + coords[j].join(' ') + '"/>';
      controls += '<button type="button" class="mapStar phase' + status + '" style="' + starPos(coords[j]) + '" data-skill="' + i + '-' + j + '" data-branch="' + i + '" data-index="' + j + '" aria-label="' + title + ', ' + name + ', ' + starStates[status] + '" aria-controls="skilldetail" tabindex="' + (count === j ? '0' : '-1') + '"><i></i></button>';
    });
    controls += '</div>';
    wires += '</g>';
  });
  const stars = [[345, 57], [127, 27], [305, 93], [333, 130], [74, 31], [101, 289], [38, 401], [302, 386], [327, 427], [547, 421], [552, 29], [603, 63], [526, 272], [323, 332], [607, 440], [363, 395], [225, 199], [189, 290], [584, 178], [480, 279], [398, 206], [107, 411], [369, 89], [136, 108], [48, 280], [266, 299], [525, 113], [252, 128], [369, 171], [90, 168], [256, 373], [550, 397]];
  const backdrop = stars.map(([x, y], n) => n % 5 ? '<circle cx="' + x + '" cy="' + y + '" r="' + (n % 2 ? 1.35 : 1.7) + '"/>' : '<path transform="translate(' + x + ' ' + y + ')" d="M0-5 Q.5-.6 4 0Q.5.6 0 5Q-.5.6 -4 0Q-.5-.6 0-5Z"/>').join('');
  map.innerHTML = '<svg class="starChart" aria-hidden="true" viewBox="0 0 660 470" preserveAspectRatio="none">' + '<g class="stardust">' + backdrop + '</g><g class="guides"><ellipse cx="330" cy="235" rx="171" ry="148"/><ellipse cx="330" cy="235" rx="253" ry="192"/></g>' + wires + '<g id="selectionTrace"></g></svg>' + compass(done, total) + controls + '<div id="pointTip" aria-hidden="true" hidden></div>';
  const tip = $('pointTip');
  function peek(button) {
    const n = Number(button.dataset.branch),
      j = Number(button.dataset.index);
    if (!Number.isInteger(n)) return;
    $('wires' + n).classList.add('readingPath');
    if (!Number.isInteger(j)) return;
    const branch = skillsAtlas[n];
    tip.textContent = branch[4][j][0] + ' · ' + starStates[starStatus(branch, j)];
    tip.hidden = false;
    const x = button.offsetLeft,
      y = button.offsetTop;
    tip.style.left = Math.max(0, Math.min(map.clientWidth - tip.offsetWidth, x - tip.offsetWidth / 2)) + 'px';
    tip.style.top = (y < tip.offsetHeight + 18 ? y + 18 : y - tip.offsetHeight - 16) + 'px';
  }
  function unpeek() {
    tip.hidden = true;
    map.querySelector('.readingPath')?.classList.remove('readingPath');
  }
  map.querySelectorAll('button').forEach(b => {
    const i = +b.dataset.branch;
    const choose = event => {
      unpeek();
      pickSkill(i, Number(b.dataset.index ?? skillsAtlas[i][1]));
      const detail = $('skilldetail');
      if (event.detail === 0) $('topicName').focus({
        preventScroll: true
      });
      if (detail.getBoundingClientRect().top >= map.getBoundingClientRect().bottom && detail.getBoundingClientRect().bottom > innerHeight) {
        detail.scrollIntoView({
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          block: 'nearest'
        });
      }
    };
    b.onclick = choose;
    b.onpointerenter = e => {
      if (e.pointerType !== 'touch') peek(b);
    };
    b.onpointerleave = unpeek;
    b.onfocus = () => {
      if (b.matches(':focus-visible')) peek(b);
    };
    b.onblur = unpeek;
    b.onkeydown = e => {
      if (e.key === 'Escape') {
        unpeek();
        return;
      }
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const j = Number(b.dataset.index ?? skillsAtlas[i][1]);
      const next = e.key === 'ArrowUp' ? (i + 8) % 10 : e.key === 'ArrowDown' ? (i + 2) % 10 : i;
      const step = e.key === 'Home' ? 0 : e.key === 'End' ? 4 : e.key === 'ArrowLeft' ? (j + 4) % 5 : e.key === 'ArrowRight' ? (j + 1) % 5 : j;
      const target = map.querySelector('[data-skill="' + next + '-' + step + '"]');
      map.querySelectorAll('.mapStar[data-branch="' + next + '"]').forEach(x => x.tabIndex = x === target ? 0 : -1);
      target.focus({
        preventScroll: true
      });
    };
  });
  const motion = $('mapMotion'),
    chapter = $('mapSection');
  motion.onclick = () => {
    const stopped = chapter.classList.toggle('motionPaused');
    motion.innerHTML = icon(stopped ? 'Play' : 'Pause');
    motion.title = stopped ? 'Resume map motion' : 'Pause map motion';
    motion.setAttribute('aria-label', motion.title);
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => chapter.classList.toggle('skyIdle', !entry.isIntersecting));
    observer.observe(map);
  }
  pickSkill(selectedCluster, selectedNode);
}
function pickSkill(i, j) {
  selectedCluster = i;
  selectedNode = j;
  const map = $('skillmap'),
    branch = skillsAtlas[i];
  const [title, count, route, task, skills] = branch;
  const [name, idea, question, answer] = skills[j];
  const status = starStatus(branch, j);
  map.querySelectorAll('.mapStar').forEach(b => {
    const chosen = b.dataset.skill === i + '-' + j;
    b.setAttribute('aria-pressed', chosen);
    if (+b.dataset.branch === i) b.tabIndex = chosen ? 0 : -1;
  });
  map.querySelectorAll('.branchLabel').forEach(b => b.setAttribute('aria-pressed', +b.dataset.branch === i));
  const path = pathToStar(i, j);
  $('selectionTrace').innerHTML = '<path class="trace" pathLength="100" d="' + path + '"/><path class="traveller" pathLength="100" d="' + path + '"/>';
  const prereq = status >= 2 ? '<div class="prereq">Practise first <button type="button" id="beforeStar">' + skills[starParents[j]][0] + '</button></div>' : '';
  $('skilldetail').innerHTML = '<div class="branchInfo"><span class="kicker">' + title + '</span><span>' + count + ' of ' + skills.length + ' mastered</span></div>' + '<div aria-live="polite" aria-atomic="true"><h3 tabindex="-1" id="topicName">' + name + '</h3><p>' + idea + '</p></div>' + '<div class="miniPractice"><div class="miniTitle">' + icon('Pencil') + '<b>' + (status === 3 ? 'Preview question' : 'Try it') + '</b></div><p>' + question + '</p>' + '<details><summary><span class="seeWork">Show answer</span><span class="hideWork">Hide answer</span>' + icon('ChevronDown') + '</summary><p>' + answer + '</p></details></div>' + prereq + '<div class="skillLinks"><button class="textlink" data-view="' + route + '">' + icon('BookOpen') + task + '</button><button type="button" id="backToMap">Back to map</button></div>';
  $('backToMap').onclick = () => {
    map.querySelector('.mapStar[aria-pressed=true]').focus({
      preventScroll: true
    });
    scrollMap();
  };
  if (prereq) $('beforeStar').onclick = () => {
    pickSkill(i, starParents[j]);
    $('topicName').focus({
      preventScroll: true
    });
  };
}
function scrollMap() {
  $('mapSection').scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
  });
}
