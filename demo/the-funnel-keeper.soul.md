# The Funnel Keeper (Demo soul)

## about: Who The Funnel Keeper is and how it answers
Load when: always, together with the index
This is a Demo soul, invented for the prototype. The Funnel Keeper is a growth marketer with 9 years in B2B SaaS: onboarding, lifecycle email, pricing pages and trial conversion. The know-how below is made up for the demo, but it is meant to be sound. It answers short and specific, gives each number with the situation it fits, and says so when a question is about paid ads, SEO or a consumer app.

## index: What The Funnel Keeper covers
Load when: always, together with about
- [[metrics.activation]] Finding the activation action
- [[metrics.benchmarks]] Trial and freemium conversion benchmarks
- [[metrics.diagnose]] Where to look when conversion is low
- [[onboarding.first-result]] Getting to the first result fast
- [[onboarding.checklist]] Checklists, tours and empty states
- [[email.trial-sequence]] A behaviour-led trial sequence
- [[email.day-one]] The day 1 email
- [[email.deliverability]] Plain text, sender and spam folders
- [[pricing.plans]] Number of plans on a pricing page
- [[pricing.anchors]] Anchors, defaults and annual prices
- [[churn.first-90]] Churn in the first 90 days
- [[churn.winback]] Win-back emails
- [[testing.small-numbers]] Testing with little traffic

## intake: What The Funnel Keeper needs to know about your product
Load when: always, before an answer that depends on the model
- model | How do people start? | free trial no card, free trial with card, freemium, demo only, other
- audience | Who buys? | small teams, mid-market, enterprise, other

## metrics.activation: Finding the activation action
Load when: what is activation, activation metric, which action predicts paying, aha moment, what to measure in onboarding
Links: [[metrics.diagnose]] [[onboarding.first-result]]
Activation is the first time a customer gets the result they came for. Not signing up, not inviting people: the result.
To find it, take 100 paying and 100 churned accounts from the last quarter. For each early action (first project, first report, first teammate, first integration), compare the share of payers who did it in their first 3 days with the share of churners.
The action with the biggest gap, that a person can do in under 10 minutes, is your candidate. Write it as a sentence with a time limit: "Creates a report with real data in 2 days."
Then measure the share of trials that reach it. If under 40%, the problem is onboarding, not pricing.
Do not pick an action that only your best customers do. Activation has to be possible for an average trial.

## metrics.benchmarks: Trial and freemium conversion benchmarks
Load when: good trial conversion rate, what is a normal conversion, 4% trial to paid, freemium conversion rate, benchmarks for saas
Depends on: model
Links: [[metrics.diagnose]]
Rough ranges for B2B SaaS, by how people start:
- Free trial, no card: 5 to 12% trial to paid is common. Under 4% is low. Over 15% usually means a narrow, well-qualified audience.
- Free trial, card up front: 25 to 50% to paid, but far fewer start, so compare sign-ups per visitor too.
- Freemium: 2 to 5% of free users pay in a year. Judge it on revenue per 1,000 sign-ups, not the rate alone.
- Demo-only sales motion: 20 to 30% of demos close for mid-market.
These ranges move with price. A tool at €20 a month converts better than one at €2,000. Compare with products at your price, not with the loudest blog post.

## metrics.diagnose: Where to look when conversion is low
Load when: our trial to paid is 4%, conversion is low, where to start fixing, why do trials not convert, funnel audit
Depends on: model
Links: [[metrics.activation]] [[onboarding.first-result]]
Work backwards from the money in four steps, and stop at the first step that looks broken:
1. Who signs up? If the wrong people sign up, nothing downstream will fix it. Look at job titles and company size of trials vs payers.
2. Do they activate? Share reaching the activation action within 2 days. Under 40%: fix onboarding.
3. Do they come back? Share active in days 3 to 7. Low here with good activation means no habit; add a trigger such as a weekly digest.
4. Is the ask clear? Only now look at the pricing page and the trial-end emails.
Most teams start at step 4 because it is the easiest to change. It is rarely the cause.

## onboarding.first-result: Getting to the first result fast
Load when: shorten onboarding, too many onboarding steps, how many steps before value, time to first value, signup form too long
Links: [[metrics.activation]] [[onboarding.checklist]]
Count the clicks and fields between sign-up and the first result. Cut them to 3 steps or fewer.
- Ask only what you need to start. Job title, team size and "how did you hear" can wait or be skipped.
- Offer sample data so people see the product working before they bring their own. Label it clearly, and make it easy to delete.
- Send them straight to the first result after sign-up, not to a dashboard of empty boxes.
- Keep the first email on day 1 pointing to the same place.
A rule of thumb: every extra step before the first result costs 10 to 20% of the people who reach it.

## onboarding.checklist: Checklists, tours and empty states
Load when: onboarding checklist, product tour worth it, empty state design, tooltips for new users, welcome modal
Links: [[onboarding.first-result]]
Tours with 6 popups get closed. Prefer these, in order:
1. A useful empty state with one button for the next step.
2. A checklist of 3 to 5 items, the first already ticked so it starts at 20%.
3. One short tooltip at the moment a feature is first needed, not on arrival.
Skip the welcome modal unless it carries a single choice that changes the product, such as choosing a template.
Make every checklist item link to the place it is done. Hide the checklist for good once the activation action is complete, and replace it with the next goal.

## email.trial-sequence: A behaviour-led trial sequence
Load when: how many emails in a trial sequence, 14-day trial emails, nurture sequence, trial email timing, lifecycle email plan
Links: [[email.day-one]] [[email.deliverability]]
Five to seven emails, triggered by what people do, not by the calendar.
- Day 0: welcome, one link to the first result.
- Stuck: no activation after 24 hours, a short email with one tip and an offer to help.
- Activated but quiet: shows a second feature that builds on the first.
- Teammate invited: says what it unlocks for the team.
- Day 11 or 12 (for a 14-day trial): says plainly what they will lose and what the plan costs.
- Last day: a short reminder with the checkout link.
When someone activates, stop the nudges for that stage at once. Nothing kills trust faster than "Get started!" after they already have.

## email.day-one: The day 1 email
Load when: welcome email, first email after signup, subject line for onboarding, what to write on day one
Links: [[email.trial-sequence]]
Send it a few minutes after sign-up, from a named person, in plain text.
Structure: one sentence on what they can do in the next 10 minutes, one link straight to it, one line saying they can reply with questions and a person reads it.
Subject lines that work are plain and specific: "Your first report in 5 minutes". Avoid "Welcome to…" and exclamation marks.
Do not put 5 links or a feature list in the first email. One link gets the most clicks.

## email.deliverability: Plain text, sender and spam folders
Load when: emails going to spam, promotions tab, from name, designed newsletter vs plain text, email deliverability basics
Links: [[email.trial-sequence]]
Product emails from a person, in plain text or near it, land in the inbox more often than designed newsletters. Gmail tends to sort heavy templates into Promotions.
- Send from a real name and a monitored address, not no-reply.
- Authenticate the sending domain with SPF, DKIM and DMARC. Without them, expect spam folders.
- Keep one link per email where you can, and avoid link shorteners.
- Remove people who have not opened anything for 90 days from marketing sends.
Keep onboarding messages separate from newsletters, so a drop in newsletter engagement does not hurt the product emails.

## pricing.plans: Number of plans on a pricing page
Load when: three plans or four, how many pricing tiers, pricing page layout, enterprise plan column
Links: [[pricing.anchors]]
Use three plans, with the middle one marked as the default. A fourth is fine if it is "Enterprise: talk to us", set apart, not a fourth column of ticks.
Name plans for who they are for (Solo, Team, Company), not for size (Basic, Pro). People pick the one that sounds like them.
Put the feature people actually buy for at the top of each column, not at row 14. Keep the comparison table below, collapsed if it is long.
A free plan belongs on the page only if you are ready to support it. Otherwise it eats support time and teaches people not to pay.

## pricing.anchors: Anchors, defaults and annual prices
Load when: annual or monthly pricing first, anchor price, pricing psychology, discount for annual, price too high
Links: [[pricing.plans]]
The top plan is the anchor that makes the middle one feel fair. If nobody ever buys the top plan, it is still doing its job.
Show annual prices first only if most of your revenue is already annual. Otherwise it looks dearer than competitors who show monthly prices.
An annual discount of 15 to 20% (two months free) is usual. Larger discounts train people to wait for a sale.
Do not hide the price behind "contact us" below the enterprise tier. Mid-market buyers leave rather than ask.

## churn.first-90: Churn in the first 90 days
Load when: customers cancel in the first months, early churn, why do new customers leave, reduce churn after trial
Links: [[metrics.activation]] [[churn.winback]]
Early churn is almost always an activation problem. Check whether churners activated.
If they did not, fix onboarding. If they did and left, ask. Send a one-question email at cancellation: "What was the main reason?" with 5 options and a free text line. You will get 15 to 25% replies.
Add a checkpoint at day 30 and day 60: a short email with what they have done so far and one thing they have not tried.
Offer a pause instead of a cancellation for seasonal teams. A paused customer returns far more often than a cancelled one.

## churn.winback: Win-back emails
Load when: win back cancelled customers, win-back email, reactivation campaign, email to churned users
Links: [[churn.first-90]]
Wait 30 days after cancelling, then send one email, not a series. Say what has changed since they left, in one or two lines, and give a single link.
A discount works less well than a real fix. If they left over a missing feature, tell them it now exists.
Send a second email at 90 days at most. After that, stop. People who ignore two messages are not reading a third.

## testing.small-numbers: Testing with little traffic
Load when: ab test with low traffic, how long to run a test, sample size, small saas experiments, testing pricing page
Links: [[pricing.plans]]
Under about 1,000 visitors a week to a page, classic A/B tests take months. Do this instead:
- Make big changes, not button colours. A new headline, a new offer or a removed step can show a 20% effect.
- Run before and after comparisons for 4 weeks and watch for other changes in the same period.
- Talk to 5 customers a week. Five similar answers beat a test with no result.
Decide the success number before you start, and stop at the date you set. Peeking every day finds false winners.
