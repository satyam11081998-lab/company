// A practice prompt does not confer mastery. Only a matching skill node supplies status.
export type Prompt = { id: string | null; title: string; idea: string; question: string; answer: string };
export const exercises: Record<string, Prompt[]> = {
  "Profitability": [
    {"id":"p1","title":"Profit drivers","idea":"Split the change in profit into revenue and costs first.","question":"Sales rise by ₹12,000. Costs rise by ₹15,000. How does profit change?","answer":"Profit falls by ₹3,000. Subtract the extra cost from the extra revenue."},
    {"id":"p2","title":"Cost structure","idea":"Separate costs that move with each order from costs you pay even on a quiet day.","question":"A café pays ₹40,000 monthly rent and ₹18 per cup for ingredients. What does one extra cup cost?","answer":"₹18, assuming spare capacity and no other variable costs. The rent stays the same."},
    {"id":"p3","title":"Margin pressure","idea":"Check how much each cup contributes before you factor in rent.","question":"A café sells 20% more cups, but contribution per cup falls from ₹50 to ₹40. Does total contribution rise?","answer":"No. Start with 100 cups. ₹5,000 becomes 120 × ₹40 = ₹4,800. Total contribution falls 4%."},
    {"id":null,"title":"Break-even volume","idea":"Find the number of units needed to cover fixed costs.","question":"At ₹40 contribution per cup, how many cups cover ₹60,000 in monthly fixed costs?","answer":"₹60,000 ÷ ₹40 per cup = 1,500 cups a month. Every cup after that adds ₹40 to profit at the same cost structure."},
    {"id":null,"title":"Product mix","idea":"Look for a change in what people buy, even when total orders stay flat.","question":"Coffee contributes ₹50 and tea ₹20. What if 100 customers switch from coffee to tea?","answer":"Each switch costs ₹30 in contribution. Across 100 drinks, that is ₹3,000 less."},
    {"id":"p4","title":"Combined ratio","idea":"For an insurer, compare claims and operating costs with premiums earned.","question":"An insurer earns ₹100 in premiums, pays ₹68 in claims and spends ₹24 on operations. Is underwriting profitable?","answer":"Yes. The combined ratio is 92%. Underwriting earns ₹8 per ₹100 of premium, before investment income."},
  ],
  "Market sizing": [
    {"id":"s1","title":"Top-down estimates","idea":"Name the population and the period before applying a share.","question":"Of 21 million people, 30% each take one ride a day. How many passenger rides is that?","answer":"21 million × 30% × 1 ride per person per day = 6.3 million passenger rides per day."},
    {"id":"s2","title":"Bottom-up estimates","idea":"Build the daily output of one vehicle from its working hours.","question":"One driver completes 3 trips an hour for 10 hours. Each trip carries 2 riders. How many passenger rides per day?","answer":"3 trips per hour × 10 hours × 2 riders per trip = 60 passenger rides per vehicle per day."},
    {"id":"s3","title":"Sanity checks","idea":"Check that demand and capacity use the same unit and time period.","question":"Demand is 6.3 million passenger rides a day. Each vehicle serves 60 passenger rides a day. How many active vehicles?","answer":"6,300,000 ÷ 60 = 105,000 vehicles. That only holds if your ridership and utilisation assumptions hold."},
    {"id":null,"title":"Sensitivity","idea":"Check how much the answer moves when one uncertain input changes.","question":"If each vehicle serves just 50 passengers daily instead of 60, what fleet would serve 6.3 million daily rides?","answer":"6,300,000 ÷ 50 = 126,000 vehicles. That is 21,000 more than the first estimate."},
    {"id":"s4","title":"Cross-checks","idea":"Use an independent source of demand or capacity to challenge your estimate.","question":"Sites handle 90,000 charges daily. If 90% of vehicles use them once a day, what fleet does that suggest?","answer":"90,000 ÷ 0.90 = 100,000 vehicles. Compare with 105,000 and check how often drivers charge at home."},
  ],
  "Growth": [
    {"id":null,"title":"Revenue drivers","idea":"Break sales into buyers, frequency and spend per order.","question":"A café has 800 regulars who visit twice a month and spend ₹150 each time. What are monthly sales?","answer":"800 × 2 × ₹150 = ₹2,40,000 a month from regulars."},
    {"id":null,"title":"Repeat customers","idea":"Track the same group over time so new sign-ups cannot hide churn.","question":"Of 400 new customers in June, 120 returned in July. What share came back?","answer":"120 ÷ 400 = 30%. Keep the denominator fixed at the original June group."},
    {"id":null,"title":"Acquisition cost","idea":"Measure the cost of gaining a paying customer.","question":"A ₹12,000 campaign drove 300 sign-ups and 60 first orders from new buyers. What did each new buyer cost?","answer":"₹12,000 ÷ 60 = ₹200 per buyer. ₹40 is the cost per sign-up."},
    {"id":null,"title":"Payback period","idea":"Compare the cost of acquiring a customer with what their orders contribute.","question":"A new buyer costs ₹200 to acquire and contributes ₹50 per order. When do you recover the cost?","answer":"After four orders. At two orders a month that takes about two months, if the buyer stays."},
    {"id":null,"title":"Cannibalisation","idea":"Count only the sales a new outlet adds across the whole chain.","question":"A new outlet sells 500 cups a day. Nearby outlets lose 180 sales to it. How much did the chain grow?","answer":"500 − 180 = 320 extra cups a day, assuming other demand stayed steady."},
  ],
  "Pricing": [
    {"id":"r1","title":"Customer value","idea":"Estimate what a feature is worth to the buyer.","question":"A flexible ticket saves a ₹2,000 change fee if plans shift. That happens one time in four. What is the expected saving?","answer":"¼ × ₹2,000 = ₹500. A traveller who dislikes risk might value the flexibility even more."},
    {"id":"r2","title":"Bundles","idea":"Compare a package with what the customer actually buys separately.","question":"A seat costs ₹400 and a bag ₹800. A bundle costs ₹1,000. Does a traveller who only needs a bag save money?","answer":"No. The bundle costs that traveller ₹200 more. It saves ₹200 only if they would have bought both."},
    {"id":"r3","title":"Elasticity","idea":"Compare the percentage change in demand with the percentage change in price.","question":"Fares rise 10% and bookings fall 15%. Using the starting values, what is price elasticity?","answer":"−15% ÷ 10% = −1.5. Bookings fell proportionally more than the price rose."},
    {"id":null,"title":"Revenue impact","idea":"Multiply the new fare by the new number of bookings.","question":"If fares rise 10% and ticket sales fall 15%, what happens to revenue?","answer":"1.10 × 0.85 = 0.935. Revenue falls 6.5%, even though the fare is higher."},
    {"id":null,"title":"Capacity pricing","idea":"Consider what you give up by selling a scarce seat now.","question":"A seat can sell for ₹3,000 now. Waiting gives a 40% chance of selling it for ₹6,000. Which has higher expected revenue?","answer":"Sell now. Waiting is worth 0.40 × ₹6,000 = ₹2,400 if the seat otherwise goes empty."},
  ],
  "Communication": [
    {"id":"c1","title":"Framing","idea":"Start by agreeing on the decision the client needs to make.","question":"A founder says sales are weak. Which question would sharpen the brief?","answer":"Ask which sales measure is down, over what period, and what decision the founder faces."},
    {"id":"c2","title":"Synthesis","idea":"Lead with the decision, then defend it with your strongest number.","question":"A pilot lifted orders by 20% but lost ₹30 on each extra order. What would you tell the founder?","answer":"“Hold the rollout. Orders grew 20%, but every extra order lost ₹30. I would test a delivery fee first.”"},
    {"id":null,"title":"Signposting","idea":"Give the listener a reason for your next calculation.","question":"After finding that footfall is flat, how would you move to average spend?","answer":"“Customer visits held steady, so I’ll check whether people are spending less per visit.”"},
    {"id":null,"title":"Handling pushback","idea":"Name the assumption you would revisit when challenged.","question":"The interviewer says your daily rider capacity sounds high. How do you respond?","answer":"“I used ten working hours. Let me allow two hours for breaks and charging, then recalculate the fleet.”"},
    {"id":null,"title":"Closing a case","idea":"End with a decision, a risk and a test that could change your mind.","question":"How would you close a recommendation to pilot a new delivery fee?","answer":"“Try it in two stores for a month. Watch repeat orders. Expand only if weekly contribution improves without losing regulars.”"},
    {"id":"c3","title":"Hypothesis-led","idea":"Make your first explanation testable.","question":"A café earns less despite higher volume. What would you check first?","answer":"One hypothesis is that customers switched to lower-margin drinks. Compare product mix and contribution per cup across both periods."},
  ],
  "Data analysis": [
    {"id":null,"title":"Chart reading","idea":"Check what each axis measures and whether it starts at zero.","question":"A chart starts at 90 and orders rise from 100 to 110. Did orders double?","answer":"Orders rose 10%. The visible bars doubled in height because the first 90 orders were cut off."},
    {"id":null,"title":"Percent changes","idea":"Use the initial value as your base.","question":"The share of passengers buying coffee rises from 8% to 10%. How big is the increase?","answer":"Two percentage points, or a 25% increase relative to the starting share of 8%."},
    {"id":null,"title":"Weighted averages","idea":"Give each group a weight based on its size.","question":"At one gate, 10% of 1,000 passengers buy coffee. At another, 5% of 4,000 do. What is the combined rate?","answer":"100 + 200 = 300 buyers among 5,000 passengers. That is 6%, which gives the busier gate more weight."},
    {"id":null,"title":"Sample bias","idea":"Ask who was missing when the data was collected.","question":"A station survey asks people in the café queue how often they buy coffee. Can you apply it to all passengers?","answer":"The queue leaves out non-buyers. Sample across gates and times, including people who walk past the café."},
    {"id":null,"title":"Cause and effect","idea":"Look for a comparison group before crediting a change to a campaign.","question":"Coffee sales jumped on the day a new sign went up. What else could explain it?","answer":"Station traffic may have risen. Compare cups per passenger with a similar gate that kept the old sign."},
  ],
  "Operations": [
    {"id":"o1","title":"Throughput","idea":"Count completed orders over a consistent period.","question":"A rider completes one delivery every 12 minutes, including the return trip. How many fit in a busy hour?","answer":"60 minutes ÷ 12 minutes per delivery = 5 deliveries an hour, assuming no idle time."},
    {"id":"o2","title":"Bottlenecks","idea":"Find the slowest step that every order must pass through.","question":"Picking handles 80 orders an hour, packing 60 and dispatch 75. What limits the line?","answer":"Packing caps output at 60 orders an hour. A faster dispatch team alone cannot raise that limit."},
    {"id":null,"title":"Capacity planning","idea":"Round up when the answer represents whole people or machines.","question":"Each rider handles 5 orders an hour. How many riders do 63 orders an hour require?","answer":"63 ÷ 5 = 12.6, so at least 13 riders. That leaves little room for late deliveries."},
    {"id":null,"title":"Utilisation","idea":"Compare actual throughput with sustainable capacity.","question":"The team can pack 60 orders an hour but averages 45. What share of capacity is in use?","answer":"45 ÷ 60 = 75%. Check peak hours separately before reducing staffing."},
    {"id":null,"title":"Queue build-up","idea":"Compare arrivals with completions over the same interval.","question":"Orders arrive at 80 an hour and the team packs 60 an hour for 30 minutes. How many orders join the backlog?","answer":"The gap is 20 orders an hour. Over half an hour the backlog grows by 10 orders."},
  ],
  "Market entry": [
    {"id":"e1","title":"Market potential","idea":"Estimate the spending you can realistically reach.","question":"20,000 households each spend ₹500 a month on delivery. What is their combined monthly spend?","answer":"20,000 × ₹500 = ₹1 crore a month. Your share will be a fraction of that total."},
    {"id":"e2","title":"Entry route","idea":"Compare the speed, control and cost of different ways to enter.","question":"A retailer wants to test local demand before signing a long lease. How could it start?","answer":"Run a short delivery pilot through a local store. Agree on access to repeat-order data before the pilot begins."},
    {"id":"e3","title":"Competitive response","idea":"Anticipate the move an incumbent could afford to sustain.","question":"An incumbent matches your launch discount. What would you measure before spending more?","answer":"Compare repeat orders and contribution after discounts expire. A first order alone tells you little about loyalty."},
    {"id":null,"title":"Pilot design","idea":"Set a clear decision rule before you start the test.","question":"A new store needs 100 orders a day to break even. Is a one-day launch spike to 120 enough?","answer":"No. Check sustained orders after promotions end and recalculate break-even using actual margins."},
    {"id":null,"title":"Rollout risks","idea":"Check which features of a successful pilot will travel.","question":"A pilot worked in a dense university district. What would you test before expanding to the suburbs?","answer":"Check delivery distance and orders per rider per hour. Lower density can make the same fee unprofitable."},
  ],
  "Finance": [
    {"id":null,"title":"Operating profit","idea":"Account for the costs of running the business.","question":"Sales are ₹1 lakh, ingredients cost ₹35,000 and other operating costs are ₹45,000. What is operating profit?","answer":"₹1,00,000 − ₹35,000 − ₹45,000 = ₹20,000. That is 20% of sales."},
    {"id":null,"title":"Cash flow","idea":"Separate when a sale is recorded from when the customer pays.","question":"A café delivers a ₹15,000 order in June and gets paid in July. How much cash comes in from this order in June?","answer":"₹0. The sale creates a receivable in June. The cash arrives in July."},
    {"id":null,"title":"Working capital","idea":"Find the cash tied up in running the business.","question":"Inventory is ₹80,000, receivables ₹30,000 and supplier credit ₹45,000. How much is tied up?","answer":"₹80,000 + ₹30,000 − ₹45,000 = ₹65,000 in operating working capital."},
    {"id":null,"title":"Return on investment","idea":"Compare the annual gain with the amount invested.","question":"A ₹2 lakh machine saves ₹50,000 a year after running costs. What is the simple annual return?","answer":"₹50,000 ÷ ₹2,00,000 = 25% a year, before taxes and financing costs."},
    {"id":null,"title":"Investment payback","idea":"Count the time needed to recover the upfront cost.","question":"How long until ₹50,000 in annual cash savings covers a ₹2 lakh machine?","answer":"₹2,00,000 ÷ ₹50,000 per year = 4 years, assuming steady savings and ignoring the time value of money."},
  ],
  "Strategy": [
    {"id":null,"title":"Segmentation","idea":"Group customers by the different jobs they need a product to do.","question":"How might commuters and students use the same café differently?","answer":"Commuters may value a fast takeaway. Students may value a quiet seat. Check visit length and purchase patterns to test that split."},
    {"id":null,"title":"Positioning","idea":"Choose which customer need the business will serve best.","question":"A café sits beside a busy station. What promise could it make and measure?","answer":"“Coffee before your train.” Track the share of takeaway orders ready in under three minutes."},
    {"id":null,"title":"Trade-offs","idea":"Name what the business gives up when it makes a choice.","question":"A café adds more made-to-order drinks. What could it lose at rush hour?","answer":"Longer preparation can mean fewer orders served. Compare contribution per minute at the busiest station."},
    {"id":null,"title":"Defensibility","idea":"Ask what a rival would struggle to replicate.","question":"Which is harder to copy, a temporary discount or exclusive access to station kiosks?","answer":"Exclusive kiosk access is harder to replicate for the life of the agreement. Check renewal rights and fees."},
    {"id":null,"title":"Make or buy","idea":"Compare the avoidable cost of doing work inside the business with an outside quote.","question":"A supplier charges ₹18 per pastry. In-house costs are ₹12 each plus ₹6,000 monthly setup. When do the costs match?","answer":"At 1,000 pastries a month. Divide ₹6,000 by the ₹6 saving per pastry, assuming equal quality and no other costs."},
  ],
  "M&A": [
    {"id":"m1","title":"Synergies","idea":"Estimate the additional value of combining businesses.","question":"A merger saves ₹8 lakh in rent per year but adds ₹3 lakh in support costs. What is the recurring benefit?","answer":"₹5 lakh per year before tax. Treat one-off integration costs separately."},
    {"id":"m2","title":"Valuation","idea":"Check the price against the value a buyer expects to receive.","question":"A business is worth ₹80 crore on its own. Net synergies are worth ₹12 crore today. What is the most this buyer should pay?","answer":"₹92 crore before any further costs. At that price all of the expected upside goes to the seller."},
    {"id":"m3","title":"Integration","idea":"Include the cost of achieving the promised savings.","question":"A merger costs ₹12 lakh to integrate and then saves ₹3 lakh annually. What is the simple payback?","answer":"Four years, assuming the savings start immediately and ignoring discounting."},
  ],
};

export const positions: [number, number][][] = [
  [[220,14],[280,144],[260,94],[199,84],[157,54],[240,49]],
  [[444,14],[382,141],[410,93],[471,84],[429,49],[514,52]],
  [[87,83],[230,176],[182,142],[121,151],[76,119],[43,161]],
  [[580,83],[430,176],[477,145],[539,154],[582,118],[619,160]],
  [[92,268],[208,235],[158,205],[98,227],[60,196],[21,234]],
  [[572,268],[452,235],[502,206],[562,229],[601,196],[639,234]],
  [[91,372],[233,295],[182,327],[121,313],[74,343],[41,305]],
  [[571,372],[427,295],[478,326],[539,310],[580,343],[618,306]],
  [[222,457],[281,331],[266,369],[201,400],[149,428],[238,428]],
  [[437,457],[380,332],[394,368],[459,400],[420,428],[514,428]],
];
