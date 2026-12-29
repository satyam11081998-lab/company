import type { DailyProgress } from '@/lib/dashboard/daily-progress';
import IndiaSkyline from './india-skyline';

const hourIST = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata',
});

export function indiaPeriod(now: Date) {
  const hour = Number(hourIST.format(now));
  if (hour < 5 || hour >= 22) return 'night';
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

type WelcomeProps = {
  firstName: string | null;
  period: ReturnType<typeof indiaPeriod>;
  progress: DailyProgress;
  hasCase: boolean;
  hasEstimate: boolean;
  returning: boolean;
  reviewHref: string | null;
  lastKind: 'case' | 'guesstimate';
};

function NextStep({ progress, hasCase, hasEstimate, returning, reviewHref, lastKind }: WelcomeProps) {
  const doneCase = progress.case.attempted;
  const doneEstimate = progress.guesstimate.attempted;
  const link = 'font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-current';
  if (doneCase && doneEstimate) return <>You&rsquo;ve worked on both of today&rsquo;s questions. That&rsquo;s a good place to pause.</>;
  if (doneCase && hasEstimate) {
    return <>You&rsquo;ve worked on today&rsquo;s case. Up for a <a className={link} href="#guess-title">guesstimate</a>?</>;
  }
  if (doneEstimate && hasCase) {
    return <>You&rsquo;ve tried the guesstimate. Ready for <a className={link} href="#focus-title">today&rsquo;s case</a>?</>;
  }
  if (reviewHref) return <>Good to see you again. Want to revisit <a className={link} href={reviewHref}>your last {lastKind}</a>?</>;
  if (returning) return <>Glad you&rsquo;re here. What would you like to practise today?</>;
  if (hasCase) return <>Welcome to MECE. Let&rsquo;s take your first case one step at a time.</>;
  return <>Welcome to MECE. Take a look around and start wherever you feel comfortable.</>;
}

export default function IndiaWelcome(props: WelcomeProps) {
  const { firstName, period, returning } = props;
  const hello = period === 'night' ? (returning ? 'Welcome back' : 'Hi') : 'Good ' + period;
  return (
    <header className="india-welcome">
      <div>
        <h1 className="text-balance font-semibold tracking-[-0.045em] text-foreground">
          {hello}{firstName && <>, <bdi>{firstName}</bdi></>}<span className="text-primary">.</span>
        </h1>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
          <NextStep {...props} />
        </p>
      </div>
      <IndiaSkyline period={period} />
    </header>
  );
}
