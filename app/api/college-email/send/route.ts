import { withIncident, atFailure } from '@/lib/server-incidents';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { sendTransactional } from '@/lib/email/send';
import { collegeVerificationEmail } from '@/lib/email/templates';

/**
 * POST /api/college-email/send
 *
 * Sends a verification link directly to the user's claimed college email via
 * MECE's transactional email transport (`sendTransactional`, which uses Gmail
 * SMTP or Resend), storing only the SHA-256 token hash in
 * `college_email_verifications` so `/api/college-email/verify` can validate it.
 *
 * IMPORTANT: We send this ourselves instead of calling Supabase
 * `auth.admin.generateLink`, because `generateLink` only returns a link object
 * without emailing it and silently creates a separate free `auth.users` row if
 * the college email does not already exist in Supabase Auth.
 */
async function servePOST(req: Request) {
  try {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = (await req.json().catch(() => ({}))) as { email?: string };
    const email = (body.email ?? '').trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
    }

    // Domain guard: only academic domains may receive a verification link.
    // Stops this endpoint from being used to spam arbitrary inboxes via our
    // sending reputation. (.ac.in / .edu / .edu.in / .ac.* cover Indian + intl.)
    const domain = email.toLowerCase().split('@')[1] || '';
    const isAcademic = /(^|\.)(ac|edu)\.[a-z.]+$/.test(domain) || domain.endsWith('.edu');
    if (!isAcademic) {
      return NextResponse.json(
        { error: 'Please use your official college email (e.g. an .ac.in or .edu address).' },
        { status: 400 },
      );
    }

    // Throttle: one verification email per user per 60s (persistent, so it
    // holds across serverless instances unlike an in-memory limiter).
    const sixtySecAgo = new Date(Date.now() - 60 * 1000).toISOString();
    const { count: recentCount } = await supabase
      .from('college_email_verifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', sixtySecAgo);
    if ((recentCount ?? 0) > 0) {
      return NextResponse.json(
        { error: 'A verification email was just sent — please wait a minute before retrying.' },
        { status: 429 },
      );
    }

    // Don't allow re-sending if already verified for this user with this email.
    const { data: existing } = await supabase
      .from('users')
      .select('name, full_name, college_email, college_email_verified_at')
      .eq('id', user.id)
      .maybeSingle();
    if (
      existing?.college_email_verified_at &&
      existing?.college_email?.toLowerCase() === email.toLowerCase()
    ) {
      return NextResponse.json({ ok: true, already: true });
    }

    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return atFailure(NextResponse.json(
        { error: 'Something went wrong. Please try again in a moment.' },
        { status: 500 },
      ), 77);
    }

    // Generate the token & its hash. Raw token only travels in the email URL.
    const rawToken = crypto.randomBytes(24).toString('hex'); // 48 hex chars
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24h

    const admin = createServiceClient();

    // Drop any prior pending tokens for this user (one outstanding at a time).
    await admin.from('college_email_verifications').delete().eq('user_id', user.id);

    const { data: insertedRow, error: insertErr } = await admin
      .from('college_email_verifications')
      .insert({
        user_id: user.id,
        email,
        token_hash: tokenHash,
        expires_at: expiresAt,
      })
      .select('id')
      .single();
    if (insertErr) {
      return atFailure(NextResponse.json(
        { error: 'Something went wrong. Please try again in a moment.' },
        { status: 500 },
      ), 104, insertErr);
    }

    // Build the verify URL we want the user to land on when they click the email.
    const origin = (
      req.headers.get('origin') ??
      process.env.NEXT_PUBLIC_SITE_URL ??
      'http://localhost:3000'
    ).replace(/\/+$/, '');
    const verifyUrl = `${origin}/api/college-email/verify?token=${rawToken}&uid=${user.id}`;

    const mail = collegeVerificationEmail({
      name: existing?.full_name || existing?.name || user.user_metadata?.full_name || null,
      collegeEmail: email,
      verifyUrl,
    });
    const sendRes = await sendTransactional({
      to: email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });
    if (!sendRes.sent) {
      // Roll back the token so the 60s throttle does not block immediate retry.
      if (insertedRow?.id) {
        await admin.from('college_email_verifications').delete().eq('id', insertedRow.id);
      }
      return NextResponse.json(
        { error: 'Something went wrong. Please try again in a moment.' },
        { status: sendRes.skipped ? 503 : 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('college-email/send fatal', err);
    return atFailure(NextResponse.json(
      { error: 'Something went wrong. Please try again in a moment.' },
      { status: 500 },
    ), 143, err);
  }
}

export const POST = withIncident('/api/college-email/send', 'POST', servePOST);
