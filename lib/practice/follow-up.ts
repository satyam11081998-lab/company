import { isCapacityQuestion } from './mode';

export type TaskKey = 'capacity-v1' | 'demand-v1' | 'margin-v1' | 'decision-v1';
export interface CheckEvent {
  task: TaskKey;
  action: 'hint' | 'first' | 'retry';
  answer: number | null;
  created_at: string;
}
export type Question = {
  task: TaskKey;
  skill: string;
  title: string;
  problem: string;
  hint: string;
  solution: string;
  correct: number;
  unit?: string;
  choices?: string[];
  feedback?: string[];
};

export function taskFor(title: string, type?: string | null): TaskKey {
  if (type === 'guesstimate') return isCapacityQuestion(title) ? 'capacity-v1' : 'demand-v1';
  if (/margin|profit|price|pricing|discount/i.test(title + ' ' + type)) return 'margin-v1';
  return 'decision-v1';
}

// Keep v1 deterministic so a saved answer still refers to the same question.
// This is a practice exercise. It does not issue marks or grant anything.
export function questionFor(id: string, task: TaskKey): Question {
  const seed = Array.from(id).reduce((acc, c) => (Math.imul(31,acc) + c.charCodeAt(0)) >>> 0, 7);
  const fmt = (x: number) => x.toLocaleString('en-US');
  if (task === 'capacity-v1') {
    const speed = 2 + seed % 4;
    const hours = 2 + (seed >>> 4) % 3;
    const total = speed * hours * 60;
    const orders = total * (3 + (seed >>> 8) % 6) + speed * 15;
    const count = Math.ceil(orders / total);
    return { task, skill:'Demand and capacity', title:'The lunch rush',
      problem:'A kitchen has ' + fmt(orders) + ' lunch boxes to pack in ' + hours + ' hours. Each packer finishes ' + speed + ' boxes per minute at a steady pace. How many packers do you need at a minimum?',
      hint:'Work out one person’s output over the full window. If a few boxes remain, what does that mean for staffing?',
      correct:count, unit:'packers',
      solution:'One person packs ' + speed + ' × 60 × ' + hours + ' = ' + fmt(total) + ' boxes. ' + (count - 1) + ' people leave ' + fmt(speed*15) + ' boxes unpacked, so round up to ' + count + '.' };
  }
  if (task === 'demand-v1') {
    const people = 800 + seed % 17 * 100;
    const pct = 20 + (seed >>> 5) % 6 * 5;
    const times = 2 + (seed >>> 8) % 4;
    const visits = people * pct / 100 * times;
    return { task, skill:'People and frequency', title:'A week at the gym',
      problem:'A company has ' + fmt(people) + ' employees. ' + pct + '% use the gym. Each user visits ' + times + ' times a week. How many visits does the gym receive in four weeks?',
      hint:'First count gym users, then visits per user over all four weeks.',
      correct:visits * 4, unit:'visits',
      solution:fmt(people) + ' × ' + pct + '% = ' + fmt(people * pct / 100) + ' users. That gives ' + fmt(visits) + ' weekly visits and ' + fmt(visits*4) + ' visits over four weeks.' };
  }
  if (task === 'margin-v1') {
    const price = 150 + seed % 16 * 10;
    const cost = 60 + (seed >>> 5) % 6 * 10;
    const floor = 15 + (seed >>> 8) % 4 * 5;
    return {task, skill:'Margin constraints', title:'The distributor’s offer',
      problem:'An item sells for ' + price + ' credits. Its variable cost is ' + cost + ' credits. You need at least ' + floor + ' credits of contribution per item. What is the largest discount you can give per item in credits?',
      hint:'What minimum selling price covers both variable cost and the contribution requirement?',
      correct:price-cost-floor, unit:'credits',
      solution:'The price floor is ' + cost + ' + ' + floor + ' = ' + (cost+floor) + ' credits. Subtract this from ' + price + ' to get a maximum discount of ' + (price-cost-floor) + ' credits.'};
  }
  const variants = [
    {title:'A second delivery partner', problem:'A retailer wants to reduce late deliveries without raising cost per order. Which check would best inform a switch?',
      choices:['Compare prices per parcel alone','Compare on-time rates and cost per order on matched routes','Choose the partner with the largest fleet'],
      correct:1, hint:'How would you compare the options fairly while accounting for both constraints?',
      feedback:['A lower price alone tells you little about delays.', '', 'A bigger fleet may still miss the delivery window.'],
      solution:'Compare cost and punctuality on similar routes. Different route lengths could otherwise explain the difference.'},
    {title:'A smaller pack', problem:'A brand proposes a smaller pack to attract first-time buyers while protecting profit. What should its pilot measure?',
      choices:['New buyers and total contribution versus comparable shops','The number of small packs sold','The number of stores displaying it'],
      correct:0, hint:'Would switching existing buyers into a smaller pack count as success?',
      feedback:['','Sales can come from existing buyers switching packs.', 'Display measures distribution. You still need evidence on buyers and profit.'],
      solution:'Compare new buyers and total contribution with similar stores. A pack can sell well by taking sales from an existing pack.'}
  ];
  return {task,skill:'Business judgement',...variants[seed % variants.length]};
}

export function parseAnswer(text: string): number | null {
  const raw = text.trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d\d)+,\d{3})$/.test(raw)) return null;
  const value = Number(raw.replace(/,/g,''));
  return value <= 1000000 ? value : null;
}

export function progress(q: Question, log: CheckEvent[]) {
  const event = (kind: CheckEvent['action']) => log.find(e => e.action === kind && e.task === q.task);
  const first = event('first'), hint = event('hint'), retry = event('retry');
  const direct = first?.answer === q.correct;
  const complete = direct || (!!first && retry?.answer === q.correct);
  // The database returns events in creation order. A hint opened later in
  // a different tab must not change an already correct first answer.
  const helped = first && hint && log.indexOf(hint) < log.indexOf(first);
  const label = direct ? (helped ? 'Solved with a hint' : 'First answer correct')
    : complete ? 'Solved after a retry' : first ? 'Try again' : hint ? 'Hint opened' : 'Ready to try';
  return {first,hint,helped:!!helped,complete,label};
}
