'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';

const drills = {
  capacity: {
    title: 'Can you apply this at an airport?',
    question: 'An airport expects 900 passengers in the next hour. One lane processes 5 passengers a minute. What is the minimum number of lanes at steady demand?',
    choices: ['180 lanes', '3 lanes', '5 lanes'],
    feedback: ['You divided an hourly volume by a rate per minute. Convert the time window first.',
      'You matched demand and throughput over one hour.',
      'Five is a processing rate. How many people can one lane serve in a full hour?'],
    answer: 1,
    solution: 'One lane processes 5 × 60 = 300 passengers per hour. 900 ÷ 300 = 3 lanes. Real queues may require spare capacity.',
  },
  margin: {
    title: 'Can you defend a recommendation?',
    question: 'A retailer wants to double orders without sacrificing margin. Which question should come before recommending a discount?',
    choices: ['What minimum contribution margin must each order earn?', 'Can we offer a 15% coupon?', 'Which competitor is cheapest?'],
    feedback: ['You identified the constraint that determines whether the offer works.',
      'A discount is a proposed action. First establish how much room you have.',
      'A competitor price alone cannot tell you whether each order is profitable.'],
    answer: 0,
    solution: 'Ask for the margin floor. If it is unknown, state an assumption and explain when your decision would change.',
  },
  decision: {
    title: 'Try a short decision case',
    question: 'A college café is considering a second outlet. Before choosing a location, which question would you ask first?',
    choices: ['Which menu is trending?', 'Is the goal more profit or shorter queues?', 'Can we add a loyalty programme?'],
    feedback: ['Menu trends might matter once you know what success means.',
      'You identified the decision criterion. A faster queue and more profit can favour different sites.',
      'That is a possible intervention. Clarify the goal before proposing it.'],
    answer: 1,
    solution: 'If queues are the issue, check peak arrivals and service time. If profit is the goal, compare contribution with rent and staffing.',
  },
  sizing: {
    title: 'Try a fresh estimate',
    question: 'A campus has 2,000 students. On an average day, 30% buy tea and each buyer orders two cups. How many cups are sold per day?',
    choices: ['600 cups', '4,000 cups', '1,200 cups'],
    feedback: ['That is the buyer count. Include cups per buyer.', 'Only 30% buy tea that day.', 'You kept buyers separate from cups sold.'],
    answer: 2,
    solution: '2,000 students × 30% = 600 buyers. Each buys two cups, so demand is 1,200 cups per day.',
  },
};

export default function SkillRetry({skill}: {skill: keyof typeof drills}) {
  const d = drills[skill];
  const [answer, setAnswer] = useState<number>();
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <details className="mt-5 border-t border-border pt-4">
      <summary className="cursor-pointer py-1.5 text-body font-semibold text-primary">{d.title}</summary>
      <p className="mt-2 text-small text-muted-foreground">Free practice · No marks or attempt used</p>
      <p className="mt-2 text-body">{d.question}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {d.choices.map((choice,i) => <button type="button" key={choice}
          onClick={() => setAnswer(i)} aria-pressed={answer === i}
          className="min-h-11 rounded-lg border border-border px-3 py-2 text-small font-medium hover:bg-muted aria-pressed:border-primary aria-pressed:text-primary">{choice}</button>)}
      </div>
      <div aria-live="polite">
        {answer !== undefined && <div className="mt-3 rounded-lg bg-muted p-4 text-small">
          <p className="font-semibold">{d.feedback[answer]}</p>
          <p className="mt-1">{answer === d.answer ? d.solution : 'Try once more.'}</p>
        </div>}
      </div>
      {answer !== undefined && answer !== d.answer && <details className="mt-3 text-small">
        <summary className="cursor-pointer font-semibold">Show explanation</summary><p>{d.solution}</p></details>}
      <details className="mt-3 text-small">
        <summary className="cursor-pointer py-2 font-medium">Preview a challenge for a friend</summary>
        <blockquote className="my-3 rounded-lg bg-muted p-3">{d.question}</blockquote>
        <p className="mb-2 text-muted-foreground">Only the question above is copied. No personal details, answers or links.</p>
        <Button type="button" variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(d.question); setCopied(true); setFailed(false); }
          catch { setFailed(true); }
        }}>{copied ? 'Question copied' : 'Copy question'}</Button>
        {failed && <p role="status">Select the question above to copy it manually.</p>}
      </details>
    </details>
  );
}
