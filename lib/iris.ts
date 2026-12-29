/** Approved help copy and destinations. A model can select a topic, never supply a URL or a claim. */
export type IrisMarket = 'IN' | 'US' | 'EU';
type Context = { market: IrisMarket; signedIn: boolean; tier?: string };
export type Guide = { title: string; body: string; action: string; href: string; related?: string };
const guide = (title: string, body: string, action: string, href: string, related?: string): Guide =>
  ({ title, body, action, href, related });

export function guides({ market, signedIn, tier }: Context): Record<string, Guide> {
  const india = market === 'IN';
  const sizing = india ? 'Guesstimates' : 'Market sizing';
  const plans = signedIn ? '/upgrade' : india ? '/pricing' : '/us/pricing';
  const learn = india ? '/learn/casebook' : '/us/learn';
  const account = signedIn ? '/profile' : '/login?next=%2Fprofile';
  const history = signedIn ? '/history' : '/login?next=%2Fhistory';
  const contact = 'mailto:team@mece.in';
  const all: Record<string, Guide> = {
    about: guide('What is MECE?', 'MECE stands for Method for Evaluating Corporate Excellence. Practise job interviews by working through a business problem, explaining your assumptions and reviewing your reasoning. For a first try, start with today\'s case in Learning mode.', 'See today\'s practice', '/dashboard', 'learning'),
    dashboard: guide('Find your way around', 'Your dashboard brings together today\'s practice and your progress. On desktop, use the arrow halfway down the sidebar to make room. On a phone, use the tabs along the bottom.', 'Open dashboard', '/dashboard', 'practice'),
    practice: guide('How do I get started?', 'Pick a case for a business decision, or a sizing question for number practice. Choose Learning for guidance or Interview for a scored run. Opening the practice list won\'t spend a start.', 'Browse practice', '/practice', 'learning'),
    cases: guide('Find a case', 'Open Cases and choose a problem. First clarify what the client is trying to decide. Then break down the drivers, test one assumption and finish with a recommendation.', 'Browse cases', '/practice?tab=scored', 'sizing'),
    sizing: guide('Try a sizing question', 'Choose ' + sizing + ' in Practice. Start with a place, a time period and a unit. For instance, rides per day and vehicles on the road are different quantities. Show how you move between them.', 'Open ' + sizing, '/practice?tab=guesstimates', 'map'),
    learning: guide('Learning or Interview?', 'Learning gives you hints and a review without a score or rank. Interview gives you a scored review. Free includes two lifetime Learning starts within your existing access. More Learning requires a bonus start, Lite or Pro. Interview access is separate.', 'Choose a case', '/practice', 'free'),
    interview: guide('Practise a scored interview', 'Choose a case or sizing question and select Interview. Talk through your reasoning, then submit to see your score and review. Learning sessions stay outside the rankings.', 'Find an interview', '/practice', 'review'),
    free: guide('What can I do for free?', 'Free includes the daily case and daily sizing question, plus one lifetime extra of each. The two lifetime Learning starts work within that access. Running out of Learning starts leaves your eligible Interview practice available.', 'See the daily pair', '/dashboard', market === 'EU' ? 'plans' : 'referral'),
    plans: guide('Which plan fits me?', 'Lite adds two extra cases and two extra sizing questions a day. Pro opens the full practice bank. Both include continued Learning. Compare the current prices and billing periods before paying.', 'Compare plans', plans, 'manage'),
    manage: guide('Where is my plan?', (signedIn && tier ? 'Your current plan is ' + tier + '. ' : '') + 'Open Profile and look for Your plan. Paid members can select Manage plan there. On Free, choose Compare plans.', signedIn ? 'Open my plan' : 'Sign in to check', signedIn ? '/profile#plan' : account, 'payment'),
    payment: guide('Paid but still seeing Free?', 'Check Profile using the same sign-in you used at checkout. If you were debited, avoid paying twice. Email team@mece.in with the transaction reference and date so the team can check. I can\'t verify a charge here. Never share a PIN, OTP or full card number.', 'Email support', contact, 'manage'),
    refund: guide('Cancellations and refunds', 'For a duplicate charge or a failed payment that was debited, email team@mece.in with the transaction reference and date. The team reviews requests. I can\'t cancel a plan or approve a refund.', 'Read the refund policy', '/refund', 'contact'),
    login: guide('Trouble signing in?', 'Use the same email and sign-in method you used when you joined. For a missing verification email, check spam and the address you entered. If you still can\'t sign in, contact the team without sharing a code or password.', 'Go to sign in', '/login', 'password'),
    password: guide('Reset a password', 'Use Forgot password with your registered email and open the newest link in your inbox. If you joined with Google, try the Google sign-in option. Never paste a password or reset link here.', 'Reset password', '/forgot-password', 'contact'),
    signup: guide('Start a free account', 'Sign up to keep practice history across visits. If a friend invited you, open their invite link before signing up. Use an email address you can verify.', 'Create an account', '/signup', 'free'),
    profile: guide('Edit your profile', 'Open your avatar to change personal details. You\'ll also find your current plan, email preferences and Sign out on the profile page.', 'Go to profile', account, 'manage'),
    history: guide('Find an earlier attempt', 'Open your conversation history, then choose the case and date. Open a completed attempt for the transcript and feedback. For an unfinished attempt, use Resume where available in Practice.', 'Open history', history, 'review'),
    review: guide('Read your practice review', 'In history, open a completed conversation and select the review. Interview reviews show where marks went. Learning reviews focus on feedback and stronger ways to phrase your reasoning, without a score.', 'Find a review', history, 'map'),
    map: guide('Revisit a reasoning map', 'Open a completed conversation and look for Review your reasoning. Use Fit or expand the view to inspect branches. Edit a copy to try another assumption without changing the submission. Older attempts may only have a final map or no saved map.', 'Find my conversation', history, 'review'),
    leaderboard: guide('How do rankings work?', 'Tap your points to open the leaderboard. Look at the all-time standings or today\'s results. Only eligible scored Interviews count toward rankings. Learning is for unranked practice.', 'View leaderboard', '/leaderboard', 'interview'),
    learn: guide('Where can I study?', india ? 'The casebook covers frameworks, industry primers and worked examples. Try applying one framework to a fresh case before reading another.' : 'The Learn library covers case interviews and market sizing. Pick a guide, then try applying it to a practice problem.', india ? 'Open the casebook' : 'Open Learn', learn, 'practice'),
    reminders: guide('Change practice reminders', 'Open Profile, find Practice reminders and use the email preference there to opt in or turn reminders off.', 'Open preferences', account, 'privacy'),
    contact: guide('Talk to the MECE team', 'Email team@mece.in for personal help. Include the page, what you expected and what happened. For an in-app report, choose Send feedback and add an email if you\'d like a reply.', 'Email team@mece.in', contact, 'feedback'),
    feedback: guide('Send feedback', 'Report an issue, flag inaccurate content or suggest an improvement. Your report goes to the team after you press Send. Include an email if you\'d like a reply.', 'Write feedback', '#feedback', 'contact'),
    issue: guide('Something isn\'t working', 'Save any unsent work before refreshing. If the problem persists, report what you clicked and what happened. The form includes this page automatically. Leave out passwords, payment details and private answers.', 'Report a problem', '#feedback', 'contact'),
    privacy: guide('Privacy and account requests', 'Read the privacy policy for how MECE handles information. For account changes or deletion requests, contact the team from your registered email. Iris can\'t change account records.', 'View privacy policy', '/privacy', 'contact'),
    campus: guide('MECE for a campus or club', 'For college access or a placement cell partnership, email team@mece.in with your institution, approximate group size and the practice you need.', 'Contact the team', contact, 'plans'),
    microphone: guide('Voice or microphone trouble', 'Allow microphone access for MECE in your browser\'s site settings. Check which input device is selected and close other apps using it. If voice still fails, try text where available and report your browser and device.', 'Report a voice issue', '#feedback', 'contact'),
  };
  if (market !== 'EU') all.referral = guide('Invite a friend', 'Open Profile and preview your invite. A new friend must join through the link, verify their email and finish a full case with a recommendation. You can earn up to two bonus Learning starts. Your friend gets a bonus start and 20% off their first Lite or Pro purchase.', 'Find my invite', account, 'learning');
  if (india) Object.assign(all, {
    college: guide('Verify a college email', 'Check your college and email details in Profile. Look in spam or your institution\'s quarantine for the verification email. If it hasn\'t arrived, tell the team your college and when you tried. Never forward a verification code.', 'Open profile', account, 'contact'),
    cv: guide('Improve a CV bullet', 'Open CV Pointer Lab and describe what you did and what changed. Replace any suggested figures with numbers you can verify, or remove them. Don\'t paste a CV in this support window.', 'Open CV Pointer Lab', '/resume', 'practice'),
    gd: guide('Group discussion practice', 'The live discussion arena is in development. You can prepare with News briefs, Topic Radar and Abstract GD. Pick a topic and practise a one-minute opening.', 'Browse GD briefs', '/gd-briefs', 'briefs'),
    briefs: guide('News briefs and Topic Radar', 'News briefs cover current topics. Topic Radar groups developments around discussion questions. If you have paid access but a brief stays locked, check the account shown in Profile.', 'Read news briefs', '/gd-briefs', 'payment'),
    decks: guide('Find competition decks', 'Deck Vault is under Read & learn. Open a deck to see its access requirements and examples of how teams structure a presentation.', 'Open Deck Vault', '/skeletons', 'learn'),
    cheat: guide('Find the Cheat Sheet', 'Open Read & learn and select Cheat Sheet. If access is locked, check the features included in your plan.', 'Open Cheat Sheet', '/cheat-sheet', 'plans'),
    insights: guide('Read business insights', 'Insights brings together business analysis you can use to build examples for your next interview.', 'Browse Insights', '/insights', 'learn'),
    intelligence: guide('Interview Intelligence', 'If Interview Intelligence is enabled for you, open it from Practice and choose an existing CV or upload one there. The team can check availability for your account.', 'Ask about access', contact, 'cv'),
  });
  return all;
}

export function screenTopic(path: string) {
  const first = path.split('/')[1];
  const route: Record<string, string> = {
    dashboard: 'dashboard', practice: 'practice', profile: 'manage', results: 'review', history: 'history',
    leaderboard: 'leaderboard', login: 'login', signup: 'signup', 'forgot-password': 'password',
    resume: 'cv', 'gd-briefs': 'briefs', 'gd-arena': 'gd', pricing: 'plans', upgrade: 'plans', learn: 'learn',
    skeletons: 'decks', 'cheat-sheet': 'cheat', insights: 'insights', 'interview-intelligence': 'intelligence',
    privacy: 'privacy', refund: 'refund',
  };
  if (path.startsWith('/history/')) return 'map';
  if (path.startsWith('/us/pricing')) return 'plans';
  if (path.startsWith('/us/learn')) return 'learn';
  return route[first] || 'about';
}

// Instant paths for common requests, plus a network-independent index for outages.
const matches: [string, RegExp][] = [
  ['payment', /\b(debit\w*|paid|charged?|razorpay|money deducted|payment\w*|paisa|paise|katt? gay\w*|still free|not activated)\b/i],
  ['refund', /\b(refunds?|cancel\w*)\b/i],
  ['password', /password|reset link/i],
  ['login', /\b(log ?in|sign ?in|otp|verification (link|email)|locked out|login)\b/i],
  ['college', /college (email|mail|id|verification)|verify (my )?college/i],
  ['referral', /refer|coupons?|invites?|friend|discount|bonus|dost/i],
  ['signup', /sign ?up|register|create.*account/i],
  ['reminders', /unsubscribe|marketing|reminder|stop.*mail/i],
  ['contact', /\b(contact|support|agent|human|email|connect|helpline|team|insaan)\b/i],
  ['privacy', /privacy|delete.*account|personal data/i],
  ['issue', /\b(error|bug|glitch|broken|crash|stuck)\b/i],
  ['feedback', /give feedback|send feedback|share feedback|suggestion|report (an? )?(issue|problem|bug)/i],
  ['manage', /my (plan|subscription|membership)|renew|expir|manage.*plan/i],
  ['map', /reasoning|tree|hierarchy|map|zoom|diagram/i],
  ['review', /marks|scorecard|scoring|review|feedback/i],
  ['history', /hist(or)?y|earlier|conversations?|transcript|previous|yesterday|past (attempt|case)|resume.*(case|practice)/i],
  ['leaderboard', /rank|leader ?board|points?|standing/i],
  ['learning', /\blearning\b|hint|guided|unranked/i],
  ['free', /\bfree\b|limit|quota|allowance/i],
  ['plans', /\b(pro|lite|plans?|subscriptions?|upgrade|pricing|price|cost|fees?|kitne)\b/i],
  ['sizing', /gues+timat|sizing|estimate/i],
  ['cv', /\bcv\b|resume|bullet|pointer/i],
  ['intelligence', /interview intelligence/i],
  ['microphone', /voice|microphone|\bmic\b|audio/i],
  ['interview', /interview|scored/i],
  ['briefs', /brief|news|topic radar/i],
  ['gd', /group discussion|\bgd\b/i],
  ['campus', /campus|placement (club|cell)|institution/i],
  ['decks', /deck|vault|competitions?/i],
  ['learn', /learn|casebook|primer|framework|library/i],
  ['insights', /insights/i],
  ['cheat', /cheat ?sheet/i],
  ['profile', /profile|avatar|log ?out|sign ?out/i],
  ['dashboard', /dashboard|side ?bar|menu|dark mode|night mode/i],
  ['cases', /cases?/i],
  ['practice', /practi[cs]e|begin|start|shuru/i],
  ['about', /mece|who are you|what is this/i],
];

export function localMatch(q: string) {
  if (/\b(?:support|help) (?:email|address|number)|contact.*team/i.test(q)) return 'contact';
  if (/refund|cancel.*plan/i.test(q)) return 'refund';
  if (/forgot.*password|password reset|reset.*password/i.test(q)) return 'password';
  if (/college.*(verify|mail|id)|verify.*college/i.test(q)) return 'college';
  if (/learning.*(leaderboard|rank|score)|interview.*learning/i.test(q)) return 'learning';
  if (/speak.*human|connect.*(mece|person)|team se baat/i.test(q)) return 'contact';
  if (/cv.*(point|bullet)/i.test(q)) return 'cv';
  return matches.find(([, test]) => test.test(q))?.[0];
}

// Never send suspected secrets, long identifiers, contact details or links to a model.
const sensitive = /@|https?:\/\/|www\.|(?:\d[\s.()+-]*){5}|[a-z0-9_-]{26,}|\b(bearer|cvv|cvc|upi pin|api key|secret|token|otp|password|passcode)\b|(?:pay|order|sub|rzp)_[a-z0-9_]+/i;

export type Selection = { id: string; source: 'instant' | 'ai' | 'local' | 'private' };
export async function selectGuide(question: string, market: IrisMarket, page: string, previous: string,
                                  book: Record<string, Guide>, controller: AbortController): Promise<Selection> {
  const q = question.trim().slice(0, 350);
  const known = (value: unknown): value is string =>
    typeof value === 'string' && Object.prototype.hasOwnProperty.call(book, value);
  const offline = localMatch(q);
  const backup = known(offline) ? offline : 'unknown';
  if (sensitive.test(q)) return { id: backup, source: 'private' };
  if (/^(hi|hello|hey|help|namaste|what is mece)\W*$/i.test(q)) return { id: 'about', source: 'instant' };
  if (/^(what is (this|this page)|where am i|how does this work)\W*$/i.test(q)) return { id: known(page) ? page : 'about', source: 'instant' };
  if (/^feedback\W*$/i.test(q)) return { id: 'feedback', source: 'instant' };
  if (offline && (q.split(/\s+/).length <= 3 || ['payment', 'refund', 'contact', 'issue', 'feedback'].includes(offline))) {
    return { id: backup, source: 'instant' };
  }
  const root = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '');
  if (!root || navigator.onLine === false) return { id: backup, source: 'local' };
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(root + '/iris/help', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: q, page, previous, market }),
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
    });
    if (res.ok) {
      const result = await res.json();
      if (result.source === 'primary' || result.source === 'backup') {
        return { id: known(result.topic) ? result.topic : 'unknown', source: 'ai' };
      }
    }
  } catch { /* The help library and escalation links are always available. */ }
  finally { clearTimeout(timer); }
  return { id: backup, source: 'local' };
}
