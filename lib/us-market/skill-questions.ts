import type { Prompt } from '@/components/dashboard/skill-prompts';
import { usTypeLabel } from './labels';

// One scored case type per branch. Its four follow-up prompts are for practice only.
type Exercise = [title:string, idea:string, question:string, answer:string];
function branch(type: string, name: string, questions: [Exercise, Exercise, Exercise, Exercise, Exercise]) {
  const items: Prompt[] = questions.map(([title,idea,question,answer],i) =>
    ({id:i === 0 ? type : null,title,idea,question,answer}));
  return {name, label:usTypeLabel(type), items};
}

export const US_BRANCHES = [
  branch('profitability','Profitability',[
    ['Profit drivers','Separate the change in sales from the change in costs.','A grocer sells $12,000 more this month. Costs rise $15,000. What happens to profit?','Profit falls $3,000. Costs grew by $3,000 more than sales.'],
    ['Contribution','Subtract the variable cost of the next sale.','A café sells a latte for $5. Ingredients and the cup cost $1.80. What is left to cover rent and other fixed costs?','$3.20 per latte, assuming no other variable costs.'],
    ['Margin pressure','Check how a change in volume affects total contribution.','A café sells 20% more cups, but contribution per cup falls from $5 to $4. Does total contribution rise?','No. At 100 cups it was $500. At 120 cups it is $480, a 4% drop.'],
    ['Break-even sales','Divide fixed costs by contribution per unit.','Each order contributes $8. How many cover $24,000 in rent and payroll per month?','3,000 orders per month. Each additional order contributes $8 if costs stay the same.'],
    ['Product mix','Compare the contribution on the sale won and the sale lost.','A hundred customers switch from a $6 contribution lunch to a $4 one. How much profit is lost?','$200, assuming fixed costs stay the same.'],
  ]),
  branch('guesstimate','Market sizing',[
    ['Top-down sizing','Start with the relevant population and narrow it down.','A city has 2 million people. One in five rides the subway twice a day. How many rides is that?','800,000 passenger rides per day. Count the return trip separately.'],
    ['Bottom-up sizing','Build the total from the smallest unit you can observe.','A station has 10 coffee stands. Each serves 30 cups an hour for 12 hours. How many cups a day?','3,600 cups a day if that hourly rate is the average across all 12 hours.'],
    ['Capacity check','Test your estimate against physical limits.','A kiosk can serve 2 drinks per minute for 8 hours. Can it sell 1,200 drinks in a day?','No. Its ceiling is 960 drinks even without breaks.'],
    ['Sensitivity','Change one assumption at a time.','A station sees 50,000 daily visitors. What if coffee purchases rise from 8% to 12%, one cup each?','Volume rises from 4,000 to 6,000 cups a day. That is a 50% increase.'],
    ['Cross-check','Use an independent estimate.','Cafés use 180 pounds of beans a day. Each pound makes 40 cups. Is an estimate of 20,000 cups plausible?','The beans suggest 7,200 cups. Check the serving size and whether all cafés were counted.'],
  ]),
  branch('growth','Growth',[
    ['Revenue drivers','Break sales into customers, visits and spending per visit.','A gym has 800 members paying $50 per month. What does a 10% membership increase add?','80 more members yield $4,000 more per month at the same price.'],
    ['Retention','Follow a single group of customers over time.','Of 400 first-time buyers in June, 120 return in July. What share came back?','30%. The denominator is the original group of 400.'],
    ['Acquisition cost','Count new paying customers.','A $12,000 campaign drives 600 sign-ups and 150 new paying customers. What is the cost per new customer?','$80. Dividing by sign-ups would measure a different outcome.'],
    ['Payback','Compare acquisition cost with contribution per order.','Each new buyer costs $60 to acquire and contributes $15 per order. How many orders cover that cost?','Four orders, ignoring financing costs. Check how many buyers make it to four.'],
    ['Cannibalization','Remove sales that moved between locations.','A new store sells 500 lunches daily. Nearby stores lose 180 to it. What is the net gain?','320 lunches per day across the chain.'],
  ]),
  branch('pricing','Pricing',[
    ['Customer value','Estimate what the customer saves.','A flexible airline ticket avoids a $120 change fee. Plans change on one trip in four. What is the expected saving?','$30 per trip. Willingness to pay may differ because travelers value certainty differently.'],
    ['Bundles','Compare a bundle with what the buyer would actually choose.','A bag costs $35, a seat $25 and both together $50. Does a traveler who only needs a bag save?','No. The bundle costs that traveler $15 more.'],
    ['Elasticity','Divide the percent change in quantity by the percent change in price.','Fares rise 10% and bookings fall 15%. Using starting values, what is the elasticity?','−1.5. Demand changed more than proportionally to price.'],
    ['Revenue impact','Multiply the price and volume factors.','Fares rise 10% and sales fall 15%. How does revenue change?','1.10 × 0.85 = 0.935. Revenue falls 6.5%.'],
    ['Capacity pricing','Compare a sale today with the expected value of waiting.','A room sells for $150 now. Waiting gives a 40% chance of $300 and otherwise nothing. Which earns more on average?','Take $150. Waiting is worth $120 in expected revenue.'],
  ]),
  branch('cost reduction','Cost reduction',[
    ['Cost drivers','Separate unit cost from usage.','A fleet buys 10% more fuel and pays 10% less per gallon. What happens to the fuel bill?','1.10 × 0.90 = 0.99. The bill falls 1%.'],
    ['Fixed costs','Identify spending that remains even if volume changes.','A warehouse pays $50,000 in monthly rent. Orders fall 20%. How much rent is saved under the same lease?','None. Rent per order rises 25%.'],
    ['Supplier terms','Include freight in the unit comparison.','One supplier charges $8 delivered. Another charges $7 plus $1,500 shipping per order. Which wins for 2,000 units?','The second costs $15,500 versus $16,000, saving $500.'],
    ['Waste','Convert a rate improvement into dollars.','A store buys $80,000 of produce monthly. Waste falls from 6% to 4%. How much less stock is discarded at cost?','$1,600 a month. Cash savings depend on selling the stock or reducing future orders.'],
    ['Service risk','Check whether savings survive the customer impact.','Shorter support hours save $8,000 but cost 100 subscribers worth $90 each in monthly contribution. What is the net monthly impact?','A $1,000 loss. The lost contribution exceeds the savings.'],
  ]),
  branch('go to market','Go-to-market',[
    ['Channel choice','Compare the contribution left after reaching the customer.','A sale earns $40 before selling costs. Direct acquisition costs $17 and a retailer takes $12. Which contributes more per sale?','Retail contributes $28 versus $23 direct. Check volume and repeat sales before choosing.'],
    ['Sales funnel','Follow the same group through each step.','Of 2,000 leads, 10% book a demo and 25% of those buy. How many customers sign?','50 customers. The overall conversion rate is 2.5%.'],
    ['Pilot design','Use a comparison group to isolate the effect of a launch.','Orders rise 12% in a pilot city and 8% in a similar city without the launch. What is the difference in growth?','Four percentage points. Check prior trends before attributing it to the launch.'],
    ['Target segment','Prioritize reachable buyers.','A team can reach 10% of 50,000 households or 60% of 10,000 students. Which audience is larger after reach?','6,000 students versus 5,000 households. Conversion and value per sale still matter.'],
    ['Sales capacity','Check whether the team can handle demand.','Four reps each run 12 demos weekly. Demand is 60. How many go unserved?','12 a week. One more rep at the same productivity closes the gap.'],
  ]),
  branch('operations','Operations',[
    ['Throughput','Look for the step that caps the whole process.','A kitchen prepares 60 meals an hour but can pack only 45. How many can leave each hour?','At most 45. Packing is the bottleneck.'],
    ['Bottlenecks','Recheck the constraint after each change.','Packing expands from 45 to 75 meals per hour. Preparation stays at 60. What is the new limit?','60 meals per hour. The constraint moved to preparation.'],
    ['Capacity','Use productive time.','A machine runs 8 hours with 30 minutes of downtime. It makes 20 parts an hour. How many parts can it make?','7.5 productive hours × 20 = 150 parts.'],
    ['Utilization','Compare output with available capacity.','A clinic has 200 appointment slots and fills 164. What is utilization?','82%. The other 36 slots represent unused capacity.'],
    ['Queues','Track arrivals and departures in the same unit.','During a rush, 100 people arrive per hour and 85 are served. How much does the line grow in two hours?','30 people if nobody leaves the line.'],
  ]),
  branch('market entry','Market entry',[
    ['Market potential','Start with the part of the market the business can serve.','Of a $200 million market, 25% is reachable. What sales follow from winning 10% of that segment?','$5 million. The reachable segment is $50 million.'],
    ['Entry mode','Weigh speed against control.','A partner already distributes to 400 stores. The launch window is six weeks. What would you check first?','Confirm the partner can place the product on shelves within six weeks at an acceptable margin.'],
    ['Local economics','Estimate how much demand justifies opening.','Opening costs $120,000. Each new customer contributes $60 annually. How many cover the opening cost in year one?','2,000 full-year customers before other fixed expenses.'],
    ['Competitive response','Test how a rival could change the economics.','Matching a rival cuts contribution from $10 to $8 per sale. What volume increase protects total contribution?','25%. It takes 125 sales at $8 to match 100 at $10.'],
    ['Rollout','Define the decision rule before starting the pilot.','A location needs 90 orders a day to break even. A launch promotion brings 110. Is that enough to expand?','Check sustained demand and margins once discounts end. A launch spike alone is weak evidence.'],
  ]),
  branch('m&a','M&A',[
    ['Synergies','Separate recurring benefits from one-time costs.','A merger saves $8 million a year in overhead and adds $3 million in support costs. What is the annual benefit?','$5 million a year before tax and one-time integration expenses.'],
    ['Valuation','Start with standalone value and add benefits only once.','A business is worth $80 million alone. Net synergies are worth $12 million today. What is the break-even acquisition price?','$92 million, assuming all costs and risks are already reflected in those values.'],
    ['Integration','Compare upfront spending with recurring savings.','Integration costs $12 million and saves $3 million each year. What is simple payback?','Four years if the full savings start immediately.'],
    ['Customer overlap','Remove double-counting.','Two firms serve 20,000 and 15,000 customers. They share 6,000. How many distinct customers are there?','29,000. Subtract the overlap once.'],
    ['Due diligence','Look beyond the headline revenue number.','A target earns 60% of sales from one client. What would you verify first?','Check the renewal date, termination rights and whether a change of ownership affects that contract.'],
  ]),
  branch('competitive strategy','Strategy',[
    ['Market share','Use the market as the denominator.','Sales rise from $10 million to $11 million while the market grows from $100 million to $125 million. What happens to share?','It falls from 10% to 8.8%, a drop of 1.2 percentage points.'],
    ['Positioning','Translate a promise into something measurable.','A coffee stand by a commuter station promises speed. What would you measure?','Track the share of customers served within two minutes at rush hour, alongside order accuracy.'],
    ['Trade-offs','Test the cost of adding choice.','Adding custom drinks raises average contribution 10% but cuts orders per hour 20%. What changes?','Hourly contribution falls 12%. Multiply 1.10 by 0.80.'],
    ['Defensibility','Consider how easily a competitor can respond.','Which is harder to copy, a one-week discount or exclusive access to airport kiosks?','Exclusive access, assuming the agreement is enforceable and lasts long enough to matter.'],
    ['Make or buy','Compare avoidable costs at the same volume.','A supplier charges $9 per unit. Making it costs $6 per unit plus $6,000 monthly. When do costs match?','At 2,000 units per month. Above that, making it costs less if spare capacity exists.'],
  ]),
];
