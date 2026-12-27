import { createClient } from '@/lib/supabase/server';
import { framesOf, parseDraft, type Turn } from './review';

export async function loadReview(attemptId: string, userId: string, suppliedTurns?: Turn[]) {
  const db = createClient();
  const [attempt, messages, saved] = await Promise.all([
    db.from('attempts').select('id,submission_id,final_recommendation,structure:session_state->structure,edits:session_state->map_edits')
      .eq('id', attemptId).eq('user_id', userId).maybeSingle(),
    suppliedTurns ? Promise.resolve({ data: suppliedTurns }) :
      db.from('attempt_messages').select('id,role,kind,content').eq('attempt_id', attemptId).order('created_at').order('id'),
    db.from('practice_reviews').select('draft,revision,revision_turn_id,updated_at')
      .eq('attempt_id', attemptId).eq('user_id', userId).maybeSingle(),
  ]);
  if (!attempt.data?.submission_id) return null;
  const messagesWithClosing = (messages.data || []) as Turn[];
  const finalRecommendation = attempt.data.final_recommendation ||
    messagesWithClosing.find(t => t.kind === 'recommendation' && t.role === 'user')?.content || null;
  const turns = messagesWithClosing.filter(t => t.content && t.kind !== 'recommendation');
  const frames = framesOf(attempt.data.structure, attempt.data.edits);
  const userTurns = turns.filter(t => t.role === 'user' && t.content?.trim());
  if (!userTurns.length && !frames.length) return null;
  return {
    attemptId, userId, turns, frames, finalRecommendation,
    draft: parseDraft(saved.data?.draft, frames[frames.length - 1]),
    revision: String(saved.data?.revision || '').slice(0,1200),
    revisionTurn: userTurns.find(t => t.id === saved.data?.revision_turn_id)?.id || '',
    version: saved.data?.updated_at as string | undefined,
    canSave: !saved.error,
  };
}
export type ReviewData = NonNullable<Awaited<ReturnType<typeof loadReview>>>;
