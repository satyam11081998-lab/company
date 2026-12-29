const routes = {
  dashboard: '/dashboard',
  case: '/practice?tab=scored',
  sizing: '/practice?tab=guesstimates',
  estimate: '/history/delhi-rickshaws',
  drill: '/practice?tab=drills',
  interview: '/interview-intelligence',
  progress: '/progress',
  history: '/history',
  brief: '/gd-briefs',
  primer: '/learn/casebook/industry-primers',
  saved: '/saved',
  profile: '/profile'
};
let current = 'dashboard',
  inlinePage = false;
// Dashboard actions remain in the local demonstration. The rail uses the
// same dedicated destinations as the India app, including the practice tabs.
const captions = {
  dashboard: 'Dashboard',
  profile: 'Profile',
  estimate: 'Delhi e-rickshaws',
  case: 'Cases',
  sizing: 'Guesstimates',
  drill: 'Quick drills',
  interview: 'Interview practice',
  progress: 'Skill progress',
  history: 'Practice history',
  brief: 'Airline pricing',
  primer: 'Industry primers',
  saved: 'Saved'
};
const indiaGroups = [
  ["Practice", [
    ["/practice","LayoutGrid","All practice"],
    ["/practice?tab=scored","BriefcaseBusiness","Cases"],
    ["/practice?tab=guesstimates","Scale","Guesstimates"],
    ["/interview-intelligence","Mic","Interview Intelligence"],
    ["/gd-arena","Users","Group Discussions"],
    ["/resume","FilePenLine","CV Pointer Lab"]
  ]],
  ["Your progress", [
    ["/practice?tab=attempted","CheckCircle2","Attempted"],
    ["/history","History","My conversations"],
    ["/leaderboard","Trophy","Leaderboard"]
  ]],
  ["Read & learn", [
    ["/insights","Lightbulb","Insights"],
    ["/gd-briefs","Newspaper","News briefs"],
    ["/gd-briefs/radar","Radar","Topic Radar"],
    ["/gd-briefs/abstract","MessagesSquare","Abstract GD"],
    [null,"Building2","Industry Primers"],
    ["/learn/casebook/case-competitions/why-they-matter","GraduationCap","Case Competitions"],
    ["/learn/casebook","BookOpen","Learn"],
    ["/skeletons","Presentation","Deck Vault"],
    ["/cheat-sheet","ScrollText","Cheat Sheet"],
    ["/testimonials","Quote","Testimonials"]
  ]]
];
const primerPages = industryPrimers;
const shortcuts = ['/practice', '/practice?tab=scored', '/practice?tab=guesstimates', '/history', '/leaderboard', '/learn/casebook'];
function railLink([path, glyph, label]) {
  if (path === null) return '<details class="primerNav"><summary class="nav-item">' + icon(glyph) + '<span>' + label + '</span>' + icon('ChevronDown') + '</summary><div class="primerLinks">' + primerPages.map(railLink).join('') + '</div></details>';
  return '<a class="nav-item' + (shortcuts.includes(path) ? ' shortcut' : '') + '" href="https://www.mece.in' + path + '" referrerpolicy="no-referrer" title="' + label + '" aria-label="' + label + '">' + (glyph ? icon(glyph) : '') + '<span>' + label + '</span></a>';
}
$('navgroups').innerHTML = indiaGroups.map(([label, items], i) => '<section class="group"><button type="button" class="group-title" aria-expanded="true" aria-controls="navPart' + i + '" onclick="this.setAttribute(&quot;aria-expanded&quot;,this.getAttribute(&quot;aria-expanded&quot;)!==&quot;true&quot;)">' + label + icon('ChevronDown') + '</button><div id="navPart' + i + '">' + items.map(railLink).join('') + '</div></section>').join('');
function navigate(key) {
  const hash = '#' + routes[key];
  if (location.hash === hash) displayRoute();else location.hash = hash;
}
function paintInline(context, title, html) {
  $('routeBody').innerHTML = '<div class="kicker">' + context + '</div><h1 tabindex="-1" id="modalTitle">' + title + '</h1>' + html;
  $('modalTitle').focus({
    preventScroll: true
  });
  window.scrollTo(0, 0);
}
function displayRoute() {
  hideMenu();
  if (panel.open) panel.close();
  clearInterval(timer);
  $('content').replaceChildren();
  const showSkills = location.hash === '#/dashboard/skills';
  const showDaily = location.hash === '#/dashboard/daily';
  const wanted = showSkills || showDaily ? routes.dashboard : location.hash.slice(1);
  current = Object.keys(routes).find(k => routes[k] === wanted) || 'dashboard';
  const isHome = current === 'dashboard',
    stats = current === 'progress';
  inlinePage = !isHome && !stats;
  $('routePage').hidden = isHome;
  $('homePage').hidden = !isHome;
  $('progressHost').append($('studyProgress'));
  $('routeBody').replaceChildren();
  $('crumb').textContent = captions[current] || '';
  document.title = 'MECE · ' + (isHome ? 'Aditi’s study desk' : captions[current]);
  document.querySelectorAll('a.nav-item').forEach(a => {
    const on = a.hash === '#' + routes[current];
    a.classList.toggle('current', on);
    if (on) a.setAttribute('aria-current', 'page');else a.removeAttribute('aria-current');
  });
  $('identity').classList.toggle('current', current === 'profile');
  $('routeBody').className = stats ? 'statsPage' : 'dialogContent routeContent';
  if (stats) {
    $('routeBody').innerHTML = '<h1>Skill progress</h1>';
    $('routeBody').append($('studyProgress'));
  } else if (!isHome) openView(current);
  sync();
  window.scrollTo(0, 0);
  if (showSkills) requestAnimationFrame(() => $('mapSection').scrollIntoView({
    block: 'start'
  }));
  if (showDaily) requestAnimationFrame(() => $('dailyPractice').scrollIntoView({
    block: 'start'
  }));
}
function startNavigation() {
  window.addEventListener('hashchange', displayRoute);
  document.addEventListener('click', e => {
    const anchor = e.target.closest('a.nav-item[href^="#"]');
    if (anchor && anchor.hash === location.hash && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      displayRoute();
    }
  });
  displayRoute();
  drawTrajectory(10);
  momentum();
  drawMap();
  heat(innerWidth < 681 ? 13 : 52);
}
