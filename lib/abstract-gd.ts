/**
 * Abstract GD — the taught METHOD ("open your mind") + a curated TOPIC BANK.
 *
 * Abstract GD topics have no factual answer; they test lateral + critical
 * thinking. The primer below is the repeatable method that lets a candidate
 * crack ANY abstract topic; the topic bank is practice fuel. Individual topic
 * briefs are generated on demand by the backend (POST /news/abstract-brief).
 */

export interface AbstractPerspective {
  /** e.g. "The economist's view", "The sociologist's view" */
  title: string;
  /** one-line stance, like an editorial standfirst */
  stance: string;
  /** 80–120 word editorial-style argument */
  argument: string;
  /** 2–3 citable facts/figures supporting this perspective */
  data_points: string[];
}

export interface AbstractFramework {
  name: string;
  when_to_use: string;
  dimensions: string[];
}

export interface GdTimeline {
  past: string;
  present: string;
  future: string;
}

export interface GdNotableVoice {
  speaker: string;
  context: string;
  take: string;
}

export interface GdReadingLink {
  title: string;
  url: string;
  source: string;
  takeaway: string;
}

export interface AbstractBrief {
  topic: string;
  /** Past, present, and expected future trajectory grounded in research. */
  timeline?: GdTimeline;
  /** Thinkers, philosophers, economists, leaders, or editorials on this topic. */
  notable_voices?: GdNotableVoice[];
  /** Real verified article/blog/editorial links for deeper reading. */
  further_reading?: GdReadingLink[];
  /** Broader adjacent GD topics to explore next. */
  related_topics?: string[];
  interpretations: string[];
  /** 3-4 ready-to-use multi-perspective frameworks tailored to this topic. */
  frameworks?: AbstractFramework[];
  /** Exact spoken bridges to enter a live GD smoothly without stopping. */
  entry_tactics?: string[];
  idea_pool: string[];
  lenses: string[];
  balanced_for: string[];
  balanced_against: string[];
  analogies: string[];
  sample_structure: string[];
  pitfalls: string[];
  opening_lines: string[];
  closing_lines: string[];
  /** Editorial-style perspectives (newer briefs; optional for cached older ones). */
  perspectives?: AbstractPerspective[];
}

/**
 * Topic → cache key. MUST mirror the backend's normalisation for
 * `abstract_briefs.topic_key`: lowercase, trimmed, whitespace collapsed.
 */
export function topicKey(topic: string): string {
  return topic.toLowerCase().trim().replace(/\s+/g, ' ');
}

export interface PrimerStep {
  title: string;
  body: string;
  drill: string; // a quick exercise to build the muscle
}

/** The method. Learn + drill these and any abstract topic becomes crackable. */
export const ABSTRACT_PRIMER: PrimerStep[] = [
  {
    title: '1. Decode the phrase — find many doors',
    body:
      'An abstract prompt is deliberately open. Before saying anything, list 2-3 genuinely different readings: the literal one, a metaphorical one, and a contrarian one. "Black or White" can be about morality vs grey areas, about binary thinking vs nuance, about choice itself, or about design/contrast. Whoever frames the interpretation often leads the GD.',
    drill: 'Take any noun. In 30 seconds, write 3 different things it could "really" be about.',
  },
  {
    title: '2. Flood, then filter (divergent → convergent)',
    body:
      'Brainstorm a wide pool of ideas FAST without judging them — business, society, psychology, history, ethics, the personal. Quantity first. Then prioritise the 3-4 strongest and sequence them. This "inverted funnel" is exactly what panels watch for: can you generate, then organise?',
    drill: 'Set a 60-second timer. Dump 8 angles on a topic. Then star the best 3.',
  },
  {
    title: '3. Apply lenses for instant structure',
    body:
      'When you feel stuck, run the topic through fixed lenses: Stakeholders (who is affected?), Time (past / present / future), Scale (individual / organisation / society), Opposing values (freedom vs safety, etc.), and PESTLE (political, economic, social, tech, legal, environmental). Each lens hands you a ready, structured point.',
    drill: 'Pick one topic and force one sentence from each of the 5 lenses.',
  },
  {
    title: '4. Anchor with examples & analogies',
    body:
      'Abstract talk sounds vague. Pull it down to earth with a crisp analogy, a short story, a historical event, or a current business example. "Necessity is the mother of invention" → UPI born from demonetisation pressure. Concreteness is what makes you memorable.',
    drill: 'For any abstract claim, attach one real example within 10 seconds.',
  },
  {
    title: '5. Open with a frame, hold the balance',
    body:
      'Start by defining/ reframing the topic, then give BOTH sides before any view. Abstract GDs reward balance and maturity, not a hot take. Steelman the opposite of whatever you lean toward — it shows range.',
    drill: 'State a position, then argue the strongest version of its opposite.',
  },
  {
    title: '6. GD craft — enter, include, synthesise',
    body:
      'Enter early with a frame or after two speakers with a structure ("we are conflating two questions here…"). Bring quieter members in — it signals leadership. Never get aggressive. Close by synthesising the threads and naming the central tension rather than just repeating points.',
    drill: 'Practise one "let me build on that and add a new angle…" transition line.',
  },
];

/** A GD topic category with its curated topics. */
export interface TopicCategory {
  category: string;
  blurb: string;
  topics: string[];
}

/**
 * Curated GD topic bank — Abstract AND every domain (news topics live separately
 * in the live GD Briefs feed). Drill the method on any of these, or type your own.
 */
export const TOPIC_CATEGORIES: TopicCategory[] = [
  {
    category: 'Abstract — classics',
    blurb: 'Pure abstract prompts with no factual answer. Best for training raw lateral thinking.',
    topics: [
      'Black or White', 'The glass is half full', 'Zero', 'A circle has no end', 'Red',
      'Change is the only constant', 'If I were invisible', 'Mountains or oceans',
      'Success vs significance', '0 and 1', 'The road not taken', 'Time is money',
      'Silence', 'The pen is mightier than the sword', 'Necessity is the mother of invention',
      'Less is more', 'Yesterday, today, tomorrow', 'Where there is a will, there is a way',
      'Light and shadow', 'Twenty rupees',
    ],
  },
  {
    category: 'Abstract — business & leadership',
    blurb: 'Abstract prompts framed around organisations and leadership — common in B-school GDs.',
    topics: [
      'Trust is invisible until it breaks',
      'Leaders are made in storms, not sunshine',
      "The strongest voice isn't always the loudest",
      'Every organization has an unwritten constitution',
      'Culture eats strategy for breakfast',
      'The cost of being right',
      'The weight of expectations',
      'The art of letting go',
      'Success has many parents, failure has none',
      'A chain is only as strong as its weakest link',
      'The comfort zone is the biggest competitor',
      'Change begins with one conversation',
      'Every wall is also a door',
      'Listening is the new leadership',
      'The best decisions begin with questions',
    ],
  },
  {
    category: 'HR & people',
    blurb: 'Workplace, talent and people-management debates — frequent in HR/PGDM GDs.',
    topics: [
      'Should AI replace recruiters in the hiring process?',
      'Work from home vs work from office: which is more sustainable?',
      'Is a four-day work week the future of employment?',
      'Skills vs degrees: what matters more in today\'s job market?',
      'Should companies prioritize cultural fit over technical skills?',
      'The impact of social media on professional careers',
      'Mental health at work: employer responsibility or personal responsibility?',
      'Is job hopping beneficial for career growth?',
      'DEI: business necessity or corporate trend?',
      'Performance-based incentives vs fixed salary structures',
      'Ethical use of AI in human resource management',
      'Should employees have the right to disconnect after office hours?',
      'Upskilling and reskilling: employee or employer responsibility?',
      'Quiet quitting: employee disengagement or poor organizational culture?',
      'Campus placements vs off-campus hiring',
      'Employee monitoring software: productivity or invasion of privacy?',
      'Gen Z in the workplace: changing culture for the better?',
      'The importance of emotional intelligence in leadership',
    ],
  },
  {
    category: 'Business & economy',
    blurb: 'Strategy, markets and the Indian economy.',
    topics: [
      'Is India ready to become a $5 trillion economy?',
      'Startups vs profitability: is the funding winter a correction?',
      'Should the government privatise public sector banks?',
      'Is GST helping or hurting small businesses?',
      'Are unicorns overvalued?',
      'Make in India: progress or slogan?',
      'Should India fully open up to Chinese investment?',
      'Is the gig economy good for the Indian workforce?',
      'Free market vs regulation: where should the line be?',
      'Is jobless growth India\'s biggest economic risk?',
    ],
  },
  {
    category: 'Technology & AI',
    blurb: 'Tech, AI and their impact on business and society.',
    topics: [
      'Will AI create more jobs than it destroys?',
      'Should AI be regulated like a public utility?',
      'Is data the new oil — and who should own it?',
      'Are we too dependent on technology?',
      'Should social media platforms be liable for content?',
      'Is digital privacy a lost cause in India?',
      'Will automation widen the rich-poor gap?',
      'Should coding be a mandatory school subject?',
    ],
  },
  {
    category: 'Social & ethics',
    blurb: 'Society, ethics and policy debates with two defensible sides.',
    topics: [
      'Is reservation still relevant in modern India?',
      'Should voting be made mandatory?',
      'Individual freedom vs collective good',
      'Is social media doing more harm than good to democracy?',
      'Should euthanasia be legalised in India?',
      'Is censorship ever justified?',
      'Does money buy happiness?',
      'Is capitalism compatible with sustainability?',
    ],
  },
];

/** Flat list of every curated topic (handy for search / random pick). */
export const ALL_TOPICS: string[] = TOPIC_CATEGORIES.flatMap((c) => c.topics);

export interface GdSpeechTemplate {
  title: string;
  starred?: boolean;
  bestFor: string;
  script: string;
  note?: string;
  examples?: string[];
}

export interface GdEntryMove {
  code: string;
  situation: string;
  script: string;
}

/**
 * Adaptable opening, mid-GD entry, and closing structures that work across
 * business, abstract, tech, economics, ethics, and current-affairs GDs.
 */
export const GD_OPENING_TEMPLATES: GdSpeechTemplate[] = [
  {
    title: 'Template 1: The Universal Opening',
    starred: true,
    bestFor: 'First opportunity to speak when you want structure without prematurely picking a side.',
    script:
      'I think this topic can be looked at from multiple perspectives. Rather than taking an absolute position, I believe it is important to understand the underlying issue, its impact on different stakeholders, and the trade-offs involved. I would like to begin by looking at it from the perspective of ___.',
    note: 'Establishes structure cleanly and lets you build your argument as the discussion unfolds.',
  },
  {
    title: 'Template 2: The Definition-Based Opening',
    bestFor: 'Abstract, ambiguous, or controversial prompts where framing sets the room.',
    script:
      'Before we take a position on this topic, I think it is important to clarify what we mean by ___. At its core, the discussion is about ___. Once we establish that, we can examine its implications from the perspectives of ___ and ___.',
    examples: ['"Is social media a boon or a bane?" — define communication, mental health, business, or society first.'],
  },
  {
    title: 'Template 3: The Balanced Opening',
    bestFor: 'Binary debates with two clearly opposing viewpoints.',
    script:
      'I believe there are valid arguments on both sides of this debate. On one hand, ___ offers the benefit of ___. On the other hand, we cannot overlook ___. Therefore, I think the more important question is under what circumstances ___ creates more benefits than costs.',
    examples: [
      'AI: threat or opportunity?',
      'Online vs offline education',
      'Profit vs purpose',
      'Globalisation: good or bad?',
    ],
  },
  {
    title: 'Template 4: The Business-Oriented Opening',
    bestFor: 'MBA, marketing, consulting, and management GDs.',
    script:
      'From a business perspective, I think this issue needs to be evaluated on three dimensions: customer value, economic viability, and long-term sustainability. While ___ may offer an immediate advantage through ___, its long-term success will depend on ___.',
    examples: ['Quick commerce', 'AI adoption', 'Premiumisation', 'Startups vs established companies'],
  },
  {
    title: 'Template 5: The Stakeholder-Based Opening',
    bestFor: 'Topics where benefits and risks fall unevenly across groups.',
    script:
      'I think one important way to approach this topic is through its impact on different stakeholders. What benefits ___ may not necessarily benefit ___. Therefore, we should examine not just the overall outcome, but also how the benefits, costs, and risks are distributed.',
    examples: ['Corporate layoffs', 'Environmental regulation', 'Reservation', 'AI replacing jobs'],
  },
  {
    title: 'Template 6: The Problem-Solving Opening',
    bestFor: 'Policy, social problems, and case-based GDs.',
    script:
      'I think we should begin by understanding the root cause of the issue rather than focusing only on its visible symptoms. Once we identify the underlying drivers, we can evaluate the impact on stakeholders and discuss solutions that are both practical and sustainable.',
    examples: ['Unemployment', 'Pollution', 'Traffic congestion', 'Education reform'],
  },
];

export const GD_ENDING_TEMPLATES: GdSpeechTemplate[] = [
  {
    title: 'Template 1: The Universal Balanced Conclusion',
    starred: true,
    bestFor: 'Most business, social, technology, and policy topics.',
    script:
      'To conclude, I think the issue is less about choosing one extreme over another and more about finding the right balance. We need to consider the interests of the stakeholders involved, maximise the benefits, and minimise the associated risks. Ultimately, the approach should be practical, responsible, and sustainable in the long run.',
  },
  {
    title: 'Template 2: The Solution-Oriented Conclusion',
    bestFor: 'Unemployment, education, environmental issues, and economic policy.',
    script:
      'Based on the discussion, I believe the way forward is to address the root cause while keeping implementation in mind. This would require ___, supported by ___, with success measured through ___. That way, we can move beyond debating the problem and focus on achieving a meaningful outcome.',
  },
  {
    title: 'Template 3: The Stakeholder-Based Conclusion',
    bestFor: 'Corporate decisions, business ethics, AI adoption, and social policy.',
    script:
      'Ultimately, the success of any approach depends on whether it creates sustainable value for the stakeholders involved. The objective should be to maximise the overall benefits without disproportionately shifting the costs or risks onto a particular group.',
  },
  {
    title: 'Template 4: The Business Conclusion',
    bestFor: 'Marketing, sales, business strategy, competition, and entrepreneurship.',
    script:
      "From a business perspective, the most effective approach would be one that balances customer value, profitability, and long-term growth. Short-term gains are important, but they should not come at the cost of trust, sustainability, or the organisation's ability to compete in the future.",
  },
  {
    title: 'Template 5: The Either-Or Conclusion',
    bestFor: 'Binary topics (MBA vs entrepreneurship, online vs offline, public vs private sector).',
    script:
      'I don’t think either approach is universally superior. The choice depends on the objective, the context, and the stakeholders involved. Where ___ is the priority, one approach may be more effective; where ___ matters more, the alternative may be preferable. The real challenge is identifying the right approach for the situation.',
  },
  {
    title: 'Template 6: The Future-Oriented Conclusion',
    bestFor: 'AI, technology, globalisation, climate change, and future of work.',
    script:
      'Looking ahead, the focus should be on adapting to the opportunities while preparing for the risks. A solution that works today may not remain effective tomorrow, so continuous evaluation, responsible implementation, and the ability to adapt will be essential.',
  },
];

export const GD_ENTRY_MOVES: GdEntryMove[] = [
  {
    code: 'A',
    situation: 'To enter the discussion',
    script:
      "I'd like to build on the points already raised. I think there is another dimension worth considering here, which is ___. While we have discussed ___, we should also examine ___.",
  },
  {
    code: 'B',
    situation: 'To add a different perspective',
    script:
      'I think we have largely looked at this from the perspective of ___. Another important perspective is ___, because ___. This could change how we evaluate the overall issue.',
  },
  {
    code: 'C',
    situation: 'To disagree respectfully',
    script:
      'I understand the reasoning behind that argument. However, I would look at it slightly differently. The point I would distinguish is ___, because ___. Therefore, I think we should also consider ___.',
  },
  {
    code: 'D',
    situation: 'To connect two opposing arguments',
    script:
      'I think both points raise valid concerns, but they may be addressing different aspects of the issue. While ___ focuses on ___, the other perspective highlights ___. Perhaps we can reconcile the two by considering ___.',
  },
  {
    code: 'E',
    situation: 'To bring the discussion back on track',
    script:
      'I think we have raised several important points. To bring them together, perhaps we should return to the central question: ___. Evaluating the arguments against that objective could help us move towards a more meaningful conclusion.',
  },
];

export const GD_RECOMMENDED_PAIR = {
  opening:
    'I think this topic can be examined from multiple perspectives. I would focus on three things: the stakeholders involved, the benefits and trade-offs, and the long-term implications. I believe this would help us evaluate the issue more objectively rather than look at it in absolute terms.',
  closing:
    'To bring the discussion together, I think the way forward is to maximise the benefits while addressing the key concerns we have discussed. The final approach should account for the stakeholders involved, remain practical to implement, and deliver sustainable outcomes in the long run.',
  rule: [
    { phase: 'Opening', question: 'What should we examine?' },
    { phase: 'Middle', question: 'What insight can I contribute?' },
    { phase: 'Conclusion', question: 'What have we established, and what follows from it?' },
  ],
};

export interface SvbefLens {
  code: string;
  name: string;
  question: string;
  checklist: string[];
  template?: string;
}

/** Universal GD lens framework: Stakeholders → Value → Business → Ethics → Feasibility + Time. */
export const GD_SVBEF_FRAMEWORK = {
  title: 'The S-V-B-E-F + Time Framework',
  flow: ['Stakeholders', 'Value', 'Business', 'Ethics', 'Feasibility', 'Time'],
  flowQuestions: 'Who? → What value? → Does it make money? → Is it right? → Can we actually do it? → Short vs long term?',
  emergencySentence:
    'I think we can look at this issue from five perspectives: the stakeholders involved, the value created, the business implications, the ethical considerations, and finally the feasibility of implementation. We should also distinguish between the short-term and long-term impact.',
  lenses: [
    {
      code: 'S',
      name: 'Stakeholders',
      question: 'Who wins/loses?',
      checklist: [
        'Customers / consumers',
        'Employees',
        'Businesses / shareholders',
        'Government',
        'Society / community',
        'Environment & future generations',
      ],
      template:
        'The first way to look at this issue is through the stakeholders involved. While ___ may benefit ___, it could negatively affect ___.',
    },
    {
      code: 'V',
      name: 'Value',
      question: 'What value is created/destroyed?',
      checklist: [
        'Consumer value',
        'Economic value',
        'Social value',
        'Convenience & productivity',
        'Quality of life & innovation',
      ],
      template:
        'From a value perspective, the key question is whether this creates more value than it destroys. It creates value through ___, but the potential downside is ___.',
    },
    {
      code: 'B',
      name: 'Business / Economics',
      question: 'Does it make economic sense?',
      checklist: [
        'Revenue, cost & profitability',
        'Productivity & scalability',
        'Competition & market impact',
        'Jobs & long-term sustainability',
      ],
      template:
        'From a business perspective, this may be attractive because ___. However, the economics become challenging when we consider ___.',
    },
    {
      code: 'E',
      name: 'Ethics',
      question: 'Is it fair/responsible?',
      checklist: [
        'Fairness & equality',
        'Privacy & transparency',
        'Exploitation & responsibility',
        'Short-term gain vs long-term harm',
      ],
      template:
        'Even if the economics work, there is an ethical question around ___. The issue is essentially a trade-off between ___ and ___.',
    },
    {
      code: 'F',
      name: 'Feasibility',
      question: 'Can it actually happen?',
      checklist: [
        'Technology & resources',
        'Regulation & infrastructure',
        'Capability & cost of implementation',
        'Time & behavioural resistance',
      ],
      template:
        'The final question is feasibility. Even if the idea is desirable, implementation could be difficult because ___. Therefore, it would require ___.',
    },
    {
      code: 'T',
      name: 'Time Horizon',
      question: 'What happens short vs long term?',
      checklist: [
        'Short term: transition shock, immediate cost, job or margin disruption',
        'Long term: productivity compounding, new industries, skill transformation',
      ],
    },
  ] as SvbefLens[],
  example: {
    topic: 'Should AI replace human jobs?',
    rows: [
      { lens: 'Stakeholders', note: 'Employees may lose jobs, while companies and consumers may benefit from lower costs and faster services.' },
      { lens: 'Value', note: 'AI creates productivity and convenience, but human employment and certain skills may lose value.' },
      { lens: 'Business', note: 'Companies gain lower costs and higher productivity, balanced against transition costs and reputational risks.' },
      { lens: 'Ethics', note: 'Is it fair to replace people purely for efficiency? What responsibility does a firm owe displaced workers?' },
      { lens: 'Feasibility', note: 'Can AI perform the job reliably, and is the required infrastructure and talent ready?' },
      { lens: 'Short vs Long Term', note: 'Short term → job displacement. Long term → productivity gains, new job categories, and skill transformation.' },
    ],
    conclusion:
      "Therefore, I don't think the question should simply be whether AI should replace humans. The better question is which tasks should be automated, where humans remain essential, and how organisations can manage the transition responsibly.",
  },
};
