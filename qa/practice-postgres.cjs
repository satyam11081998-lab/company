// Runs in disposable PostgreSQL (PGlite), never against a network database.
// Install @electric-sql/pglite@0.6.4 in a temporary npm prefix, expose its
// node_modules via NODE_PATH and run node qa/practice-postgres.cjs.
const { PGlite } = require('@electric-sql/pglite');
const { readFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const read = name => readFileSync(name, 'utf8');
async function test() {
  const db = new PGlite();
  try {
    // Supabase roles and auth.uid are simulated. Use the repository's actual
    // attempt tables, owner policies, grants, triggers and SQL test below.
    await db.exec("create role authenticated; create role anon; create schema auth; " +
      "create table auth.users(id uuid primary key); " +
      "create function auth.uid() returns uuid language sql stable as $$ " +
      "select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$; " +
      "grant usage on schema auth to authenticated, anon; " +
      "create table public.users(id uuid primary key references auth.users(id)); " +
      "create table public.cases(id uuid primary key); create table public.submissions(id uuid primary key); " +
      "alter default privileges in schema public grant all on tables to anon, authenticated;");
    await db.exec(read('supabase/migrations/0002_conversational_attempts.sql'));
    const attempts = [];
    for (const kind of ['text','voice']) {
      const [uid,cid,sid,aid] = Array.from({length:4}, () => randomUUID());
      attempts.push(aid);
      for (const [table,id] of [['auth.users',uid],['public.users',uid],['public.cases',cid],['public.submissions',sid]]) {
        await db.query('insert into '+table+' (id) values ($1)', [id]);
      }
      await db.query("insert into public.attempts (id,user_id,case_id,submission_id,tier_at_start,clarification_quota,status) " +
        "values ($1,$2,$3,$4,'free',5,'submitted')", [aid,uid,cid,sid]);
      await db.query("insert into public.attempt_messages (attempt_id,role,kind,content) values ($1,'user',$2,'A test explanation')",[aid,kind]);
    }
    for (let pass=1;pass<=2;pass++) {
      for(const file of ['0083_practice_reviews','0084_practice_checks']) {
        await db.exec(read('supabase/migrations/'+file+'.sql'));
      }
      console.log('Applied both practice migrations, pass '+pass);
    }
    const script=read('qa/practice-ownership.sql').replace(/^\\set ON_ERROR_STOP on\r?$/m,'');
    for (const [a,b] of [attempts,[...attempts].reverse()]) {
      await db.exec(script.replaceAll(":'attempt_a'","'"+a+"'").replaceAll(":'attempt_b'","'"+b+"'"));
      assert.equal((await db.query('select * from practice_reviews')).rows.length,0);
      assert.equal((await db.query('select * from practice_check_events')).rows.length,0);
      assert.equal((await db.query('select * from attempts')).rows.length,2);
    }
    console.log('PASS owner isolation in both directions, signed-out grants, source links, immutable first answers, stale writes, delete cascade, rollback.');
  } finally { await db.close(); }
}
test().catch(error=>{console.error(error.code, error.message, error.detail, error.where); process.exitCode=1;});
