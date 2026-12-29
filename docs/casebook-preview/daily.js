// Local preview. Financial comparisons are from IndiGo's 29 Oct 2026 release.
// The client exercise is illustrative. No request is made to the live case API.
const releaseUrl = document.querySelector('.dailyByline a').href;
let airStep = 0,
  airDone = false,
  airNote = '',
  airEstimate = '';
const airlineExhibit = '<table><thead><tr><th>September quarter</th><th>Year-on-year change</th></tr></thead><tbody><tr><td>Passengers</td><td>−4.7%</td></tr><tr><td>Revenue from operations</td><td>+25.9%</td></tr></tbody></table>';
const airlineSource = '<p class="subline"><a class="dispatchSource" href="' + releaseUrl + '" rel="noopener noreferrer" target="_blank">IndiGo results, 29 October 2026</a> · September quarter</p>';
function showDispatch() {
  show('Daily brief  /  Aviation', 'Fewer passengers, more revenue.', airlineSource + '<p>In the three months to September 2026, IndiGo carried 27.5 million passengers. Compared with the same quarter a year earlier, fewer people flew but the airline took in more money.</p>' + airlineExhibit + '<h3>Why did revenue rise?</h3><p>IndiGo reported higher yield, meaning it earned more in passenger fares per kilometre flown by a paying passenger. That can change with ticket prices, route mix and when people book.</p>' + '<h3>What about profit?</h3><p>The airline still recorded a loss. Fuel costs rose sharply and the rupee weakened. A pricing decision has to account for costs as well as the number of seats filled.</p>' + '<div class="actions">' + button(airDone ? 'Review the 15-min case' : airStep ? 'Resume the 15-min case' : 'Turn into a 15-min case', 'startAirCase()') + button('Close brief', 'closeView()', 'readStory') + '</div>');
}
function updateAirLink() {
  $('newsStart').querySelector('span').textContent = airDone ? 'Review the 15-min case' : airStep ? 'Resume the 15-min case' : 'Turn into a 15-min case';
}
function startAirCase(n = airStep) {
  airStep = n;
  updateAirLink();
  const caption = 'News to case  /  15 min  /  ' + (n < 3 ? 'Step ' + (n + 1) + ' of 3' : 'Review');
  if (n === 0) {
    quiz = {
      key: 1,
      right: 'That separates volume from value.',
      why: ['We do not know how far passengers travelled, which routes grew or how much revenue came from services beyond tickets.', 'Multiply passenger count by operating revenue per passenger. This tells you which part of the change needs explaining.', 'A higher load factor would mean fuller planes. The two reported figures alone cannot tell us whether seats were fuller.'],
      next: 'Work out the change',
      fn: 'startAirCase(1)'
    };
    return show(caption, 'What changed on board?', '<p>You’re advising an airline’s commercial director. Use IndiGo’s results as a benchmark. How would you explain the rise in operating revenue?</p>' + airlineExhibit + '<h3>Where would you start?</h3>' + choices(['Assume all fares went up by 25.9%.', 'Split revenue into passengers and revenue per passenger.', 'Assume the planes flew with fewer empty seats.']) + airlineSource);
  }
  if (n === 1) {
    show(caption, 'How much more per passenger?', '<p>Set last year’s revenue and passenger count to 100 each. This year’s revenue index is 125.9 and the passenger index is 95.3.</p>' + '<label for="airChange">Your estimate of the percentage increase</label><input id="airChange" inputmode="decimal" maxlength="10" placeholder="Enter a percentage" aria-describedby="airFeedback">' + '<details><summary>Show a hint</summary><p>Divide the new revenue index by the new passenger index. Subtract one, then multiply by 100.</p></details>' + button('Check my answer', 'checkAirChange()') + '<div id="airFeedback" aria-live="polite"></div>');
    const input = $('airChange');
    input.value = airEstimate;
    input.oninput = () => {
      airEstimate = input.value;
      $('airFeedback').replaceChildren();
    };
    input.onkeydown = event => {
      if (event.key === 'Enter') checkAirChange();
    };
    return;
  }
  if (n === 2) {
    show(caption, 'Would you raise fares?', '<p>Revenue per passenger rose about 32.1%. The director wants to raise fares across the network. What would you recommend, and which two pieces of evidence would you request first?</p>' + '<label for="directorNote">Your recommendation</label><textarea id="directorNote" rows="4" maxlength="1000" placeholder="I would…"></textarea>' + '<p class="subline">Your draft stays in this preview. This exercise is unscored.</p>' + button('Compare with a sample answer', 'reviewAirCase()'));
    $('directorNote').value = airNote;
    $('directorNote').oninput = e => airNote = e.target.value;
    return;
  }
  show(caption, 'Before changing the fare', (airNote.trim() ? '<h3>Your recommendation</h3><p id="airAnswer"></p>' : '') + '<h3>Sample recommendation</h3><p>I’d test a modest increase on a few routes first. Separate fare changes from changes in flight distance and ancillary sales. Then compare bookings and contribution per flight against similar routes with unchanged fares.</p>' + '<h3>What the figures support</h3><p>125.9 ÷ 95.3 = 1.321. Operating revenue per passenger rose about 32.1%. That measure includes revenue beyond fares, so it cannot tell us what happened to the price of the same seat.</p>' + airlineSource + '<div class="actions">' + button('Back to dashboard', 'closeView()') + button('Edit recommendation', 'startAirCase(2)', 'readStory') + button('Retry case', 'restartAirCase()', 'readStory') + '</div>');
  if ($('airAnswer')) $('airAnswer').textContent = airNote;
}
function checkAirChange() {
  const raw = $('airChange').value.trim().replace(/%$/, '').trim();
  const valid = /^[+]?\d+(?:[.,]\d+)?$/.test(raw),
    v = Number(raw.replace(',', '.'));
  const correct = valid && Math.abs(v - (125.9 / 95.3 - 1) * 100) < .51;
  const fb = $('airFeedback');
  if (!valid) {
    fb.textContent = 'Enter a number, such as 15 or 15.5.';
    return;
  }
  fb.innerHTML = '<div class="explanation ' + (correct ? 'correct' : '') + '"><strong>' + (correct ? 'That’s right.' : 'Check the denominator.') + '</strong>' + (correct ? '(125.9 ÷ 95.3 − 1) × 100 ≈ 32.1%. That is the change in revenue per passenger.' : 'The passenger count fell. Divide 125.9 by 95.3 before converting the difference from 1 into a percentage.') + '</div>' + (correct ? button('Make a recommendation', 'startAirCase(2)') : '<details><summary>See the calculation</summary><p>(125.9 ÷ 95.3 − 1) × 100 ≈ 32.1%.</p>' + button('Make a recommendation', 'startAirCase(2)') + '</details>');
  fb.scrollIntoView({
    block: 'nearest'
  });
}
function reviewAirCase() {
  airDone = true;
  startAirCase(3);
}
function restartAirCase() {
  airDone = false;
  airEstimate = '';
  airNote = '';
  startAirCase(0);
}
const coffeeGuessKey = 'casebook:station-coffee:2026-12-29';
const bands = ['under 2,000', '2,000 to 5,000', 'over 5,000'];
let coffeeBand = null;
function chooseBand(index) {
  coffeeBand = index;
  document.querySelectorAll('#gut input').forEach((radio, n) => radio.checked = n === index);
  $('sizeStart').querySelector('span').textContent = index === null ? 'Start guesstimate' : 'Test my estimate';
  $('resetGuess').hidden = index === null;
  try {
    if (index === null) sessionStorage.removeItem(coffeeGuessKey);else sessionStorage.setItem(coffeeGuessKey, String(index));
  } catch {}
}
$('gut').addEventListener('change', e => chooseBand(Number(e.target.value)));
try {
  const existing = sessionStorage.getItem(coffeeGuessKey);
  if (existing !== null && /^[012]$/.test(existing)) chooseBand(Number(existing));
} catch {}
function compareGuess(sales) {
  const result = $('cupsOutput');
  if (coffeeBand === null || !result) return;
  const inBand = (sales < 2000 ? 0 : sales <= 5000 ? 1 : 2) === coffeeBand;
  const note = document.createElement('div');
  note.className = 'guessCompare';
  note.textContent = 'Your first guess was ' + bands[coffeeBand] + '. The estimate of ' + fmt(sales) + ' cups falls ' + (inBand ? 'inside' : 'outside') + ' that range.';
  result.append(note);
}
