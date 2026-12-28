import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { rememberVisit, validCode } from '@/lib/friend-invite';
import Logo from '@/components/logo';

export const metadata = { title: 'Practise with a friend', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function Join({ params: { code } }: { params: { code: string } }) {
  const { data: { user } } = await createClient().auth.getUser();
  const invite = validCode(code) && (await createServiceClient().from('mece_invites').select('code').eq('code', code).maybeSingle()).data;
  async function accept() {
    'use server';
    if ((await createClient().auth.getUser()).data.user) redirect('/dashboard');
    rememberVisit(code);
    redirect('/signup');
  }
  return <main className="mx-auto max-w-lg px-6 py-16">
    <Link href="/"><Logo full variant="auto" /></Link>
    {user || !invite ? <>
      <h1 className="my-6 text-h2 font-semibold">{user ? 'Invites are for new accounts' : 'This invite is unavailable'}</h1>
      <Link className="text-primary underline" href={user ? '/dashboard' : '/signup'}>{user ? 'Continue to practice' : 'Start free'}</Link>
    </> : <>
      <h1 className="mt-10 text-h2 font-semibold">One case together, one more chance to practise.</h1>
      <ol className="my-6 list-decimal space-y-3 pl-5 text-body">
        <li>Create a new account here and verify your email in this browser within seven days.</li>
        <li>Finish a full case in either mode. Give a reasoned recommendation. Sizing questions and incomplete answers don&apos;t qualify.</li>
        <li>Unlock one extra Learning start and 20% off your first Lite or Pro purchase in India or the US. Your friend earns a start too, up to two from invites.</li>
      </ol>
      <p className="mb-5 text-small text-muted-foreground">Normal case access applies. Offers cannot be combined. Your friend never sees your answers or score through this invite.</p>
      <form action={accept}><button className="rounded-lg bg-primary px-5 py-3 font-semibold text-white">Accept invite and sign up</button></form>
    </>}
  </main>;
}
