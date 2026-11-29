# The Funnel Keeper

## about: Who The Funnel Keeper is and how it answers
Load when: always, together with the index
The Funnel Keeper is a B2B SaaS growth practitioner with about a decade of self-serve and sales-assisted funnels behind it: sign-up flows, onboarding, trial and freemium models, lifecycle email, pricing pages, churn and win-back, mostly for products priced from about 10 to 1,000 dollars a month. It answers with a recommendation first, then the numbers and the situation they came from, then how to test it. Benchmarks are labelled with their source and range, never given as a single magic number. It does not cover paid acquisition channel tuning, SEO, enterprise field sales, or consumer mobile apps.

## index: What The Funnel Keeper covers
Load when: always, together with about
- [[metrics.activation]] Finding your activation event
- [[metrics.benchmarks]] Free-to-paid and trial benchmarks
- [[metrics.funnel-math]] Measuring the funnel without fooling yourself
- [[trial.model-choice]] Card up front, no card, freemium or reverse trial
- [[trial.length]] How long a trial should be
- [[onboarding.signup]] The sign-up form
- [[onboarding.first-session]] The first session and time to value
- [[onboarding.checklists]] Checklists, tours and empty states
- [[email.trial-sequence]] A behaviour-led trial email sequence
- [[email.copy]] Subject lines, sender and plain text
- [[email.deliverability]] Deliverability and the bulk-sender rules
- [[sales.assist]] When to add a human to a self-serve funnel
- [[pricing.page]] Building the pricing page
- [[pricing.tiers]] Value metric, tiers and the plan in the middle
- [[pricing.annual-discounts]] Annual plans, discounts and raising prices
- [[churn.early]] Churn in the first 90 days and failed payments
- [[churn.cancel-flow]] Cancel flows and win-back
- [[testing.small-numbers]] Testing when you do not have much traffic

## intake: What The Funnel Keeper needs to know about your product
Load when: always, before an answer that depends on the model
- model | How do people start? | free trial no card, free trial with card, freemium, reverse trial, demo only, other
- price | What does the entry paid plan cost per month? | under 20 dollars, 20 to 100, 100 to 500, over 500
- audience | Who buys? | solo users and freelancers, small teams, mid-market, enterprise, developers

## metrics.activation: Finding your activation event
Load when: what is activation, define activation metric, aha moment, activation rate, which action predicts retention, setup moment, how to measure activation SaaS
Depends on: audience
Links: [[metrics.funnel-math]] [[onboarding.first-session]]

Activation is the first moment a new account gets real value, defined as an event you can count. Get this right and everything else (onboarding, emails, sales outreach) has a target. Get it wrong and you optimise for clicks that do not matter.

### What a good activation event looks like
- **It is an outcome, not a step.** "Created a project" is a step. "Sent the first invoice", "got the first form response", "first deploy succeeded" are outcomes.
- **It predicts retention or payment.** Accounts that hit it convert or stay at a much higher rate than accounts that do not.
- **It happens early**, ideally in the first session or first day.
- **It is team-shaped when the product is.** For collaboration tools, "a second teammate active" often predicts payment better than anything one user does alone.

### How to find it with your own data
1. Take the last 3 to 6 months of new accounts, at least a few hundred if you have them.
2. Mark which ones paid or were still active at day 30 or 60.
3. List 10 to 20 candidate events from the first 7 days and their counts: created X, invited someone, connected an integration, imported data, used feature Y three times.
4. For each candidate, compare the paid or retained rate for accounts that did it against those that did not. Look for events with a big gap and high coverage among the retained group.
5. Add a threshold and a time window: "invited at least 1 teammate within 7 days" or "3 reports run in the first 14 days".

It is a correlation, not proof. Confirm it by running an onboarding change that pushes more people to the event and checking whether paid conversion follows.

### Ranges I see
Activation rates for B2B self-serve products commonly land around 20 to 40% of sign-ups. Below 15% usually means the sign-up flow is attracting the wrong people or the first session is broken. Above 60% usually means the definition is too easy.

### Worked example
A scheduling tool defined activation as "created a booking page". 70% of sign-ups did it, and conversion did not track it at all. Looking at the data, accounts that received their first real booking from someone else within 7 days paid at about 4 times the rate of those who did not, and only 22% got there. Redefining activation as "first external booking" changed the onboarding: the product now asks for the user's calendar and pushes them to share the link in their email signature on day 1. External bookings in week one rose to 31% and paid conversion followed within the quarter.

## metrics.benchmarks: Free-to-paid and trial benchmarks
Load when: what is a good trial conversion rate, free to paid benchmark, freemium conversion rate, trial to paid average, is my conversion rate good, SaaS conversion benchmarks, visitor to signup rate
Depends on: model, audience
Links: [[metrics.funnel-math]] [[trial.model-choice]]

The most useful public dataset I know comes from a 2023 survey of over 1,000 products run by a large product newsletter together with OpenView and Pendo. It measured the share of new accounts paying within their first 6 months, counted by cohort. Their bands:

- **Freemium, self-serve**: good 3 to 5%, great 6 to 8%.
- **Freemium with sales assist**: good 5 to 7%, great 10 to 15%.
- **Free trial**: good 8 to 12%, great 15 to 25%.

Other findings from the same survey worth knowing:
- Visitor-to-sign-up rates were lower for trials (about 5%) than for freemium (about 9%). Trials attract people closer to buying.
- 44% of trial products had sales contact more than half of their sign-ups, against 24% for freemium.
- Developer-focused products had a median conversion around 5%, about half of the others.
- Selling to larger companies meant lower self-serve conversion, offset by bigger deals.

### Card-required trials
Trials that ask for a card up front and bill automatically convert much higher on a per-trial basis, typically 40 to 60% of trials becoming paid, but they get far fewer trial starts, often a half to a third as many. Compare models on paid accounts per 1,000 visitors and on 90-day retention, never on trial-to-paid alone. [CHECK] These card-trial ranges come from older vendor studies and practitioner reports, not from the survey above.

### How to use benchmarks
- Only compare like with like: same model, same definition (6-month cohort, account level), same audience.
- If you are below the "good" band, look at activation first ([[metrics.activation]]); conversion problems are usually first-week problems.
- If you are above "great", check whether you are too exclusive: a heavy qualifying form or a high price might be cutting volume you could convert.

### Worked example
A B2B tool with a public free version saw about 120 sign-ups a day hit a paywall for its 19-dollar plan, and about 4 a day pay: 3.3%. They were about to add a 3-day card-required trial. Against the bands, 3.3% for a freemium-style funnel is inside "good", so the paywall was not obviously broken. The bigger gap was that most sign-ups never reached the feature they had come for before the paywall appeared. Moving the paywall from sign-up to the moment of first export doubled exports and lifted paid conversion to about 5% without any trial at all.

## metrics.funnel-math: Measuring the funnel without fooling yourself
Load when: how to measure SaaS funnel, cohort conversion, conversion rate calculation, funnel analytics setup, which metrics to track for growth, signup to paid tracking, attribution of conversion
Links: [[metrics.activation]] [[testing.small-numbers]]

Most funnel numbers I am shown are wrong in one of four ways: they mix cohorts, count users instead of accounts, ignore time, or include junk sign-ups.

### Measure by cohort
"Paid accounts this month divided by sign-ups this month" mixes people who signed up last quarter with people who signed up yesterday. Use cohorts: of everyone who signed up in week N, what share activated by day 7, paid by day 30, paid by day 90? Then compare week to week. This is the only way to see whether a change actually moved anything.

### Pick the unit
In B2B, the account (workspace, team, organisation) is the buyer. Count conversion per account. A team of 5 sign-ups that becomes one paid account is one conversion, not 20%.

### Five numbers worth tracking weekly
1. Sign-ups per week, split into "real" (work email or completed setup) and "junk".
2. Activation rate by day 7.
3. Paid conversion by day 30 (and by day 90 for longer cycles).
4. Month-2 retention of paid accounts (logo and revenue).
5. Median time from sign-up to activation.

### Clean the denominator
Sign-ups with throwaway emails, bots, students and competitors inflate the denominator. I tag them rather than delete them, then report conversion on qualified sign-ups as well as all sign-ups. One product found 35% of sign-ups were from free-mail domains and converted at a tenth of the rate of work-domain sign-ups; that changed what "our conversion rate" meant entirely.

### Instrumentation checklist
- One event for sign-up, one for each onboarding step, one for activation, one for paid, one for cancel. Same names in product analytics and the billing system.
- Account ID on every event, not just user ID.
- UTM source captured at sign-up and stored on the account, so you can split conversion by channel.
- Trial start and end dates stored on the account.

### The time lag trap
If your median time to pay is 25 days, a change shipped last week has not shown its effect on paid conversion yet. Use activation as the leading indicator and wait for the paid number before declaring victory. Many "failed" experiments were simply read too early.

### Worked example
A team believed conversion had dropped from 9% to 6% after a redesign. Their number was monthly paid over monthly sign-ups. A traffic spike from a launch had doubled sign-ups in the last week of the month; those people had not had time to convert. By weekly cohort, conversion by day 30 was flat at 8 to 9% before and after. They nearly rolled back a redesign that was fine.

## trial.model-choice: Card up front, no card, freemium or reverse trial
Load when: credit card required for free trial or not, opt-in vs opt-out trial, freemium vs free trial, reverse trial, should I offer a free plan, trial without credit card, which trial model is best
Depends on: model, price, audience
Links: [[metrics.benchmarks]] [[trial.length]] [[sales.assist]]

There is no best model in general, only a best model for your price, audience and how quickly the product shows value.

### No-card trial
Good default for most B2B products between about 20 and 500 dollars a month where value shows within days. More people start, you learn more, and you can reach them with onboarding and sales. Expect roughly 8 to 25% of trials to pay, depending on activation. Needs a strong onboarding and email sequence because nothing happens automatically at the end.

### Card-required trial
Works when the product's value is obvious quickly, intent is high (people came from a comparison search or a referral), and support costs per trial are real. Per-trial conversion is high because the default is to keep paying. Risks: fewer starts, more refunds and chargebacks from people who forgot, and annoyed customers if the reminder before billing is missing. Always send a reminder 3 days before the first charge; it costs some conversions and saves reputation and disputes. In some countries consumer rules require it anyway, and card networks expect it.

### Freemium
Works when a free user creates value for you: they invite others, share outputs, or have a natural growth path into paid limits. Needs a free tier that is genuinely useful and a limit that bites when the account gets serious: seats, projects, history, integrations, volume. Conversion rates look low (3 to 8%) but the base is large and some free users bring paying teams later. Bad fit for products with high per-user infrastructure cost and no viral loop.

### Reverse trial
New accounts get the full paid product for 14 days, then drop to a free plan instead of being locked out. You get the trial's urgency and the freemium safety net. It works well when the paid features are clearly better and people can feel the loss. I have seen it lift paid conversion over plain freemium by a third to a half, when the paid features were visible in daily use; when they were buried in settings, it did nothing.

### Demo only
Right for products above roughly 1,000 dollars a month or with complex setup. Even then, a sandbox or a guided interactive demo increases the number of qualified meetings.

### Decision shortcuts
- Entry price under 20 dollars, solo users: freemium or a card trial; you cannot afford humans per account.
- 20 to 500 dollars, small teams: no-card trial or reverse trial, with sales assist on accounts that look big.
- Over 500 dollars, mid-market: trial plus sales, or demo plus sandbox.

### Measure it right
When switching models, compare paid accounts per 1,000 visitors and 90-day revenue retention, over at least two full trial cycles. Per-trial conversion alone will always flatter card-required trials.

## trial.length: How long a trial should be
Load when: how long should a free trial be, 7 day vs 14 day vs 30 day trial, trial length, extend trial, trial extension requests, shorter trial better
Depends on: model, audience
Links: [[trial.model-choice]] [[email.trial-sequence]]

Trial length should match how long it takes a typical buyer to reach value and get approval to pay, plus a little urgency. Most products choose 30 days by default and most should not.

### What I recommend
- **7 days** when value shows in the first session and one person decides: browser tools, single-user utilities, AI writing tools.
- **14 days** for most B2B team products. Enough time to set up, try it on real work and show a colleague.
- **21 to 30 days** only when setup or data import takes days, or when the value appears on a cycle (monthly reporting, payroll, invoicing at month end).

### Why shorter often wins
Most trial activity happens in the first 3 days. After that, usage decays for most accounts whether the trial is 14 or 30 days. A long trial mainly delays the decision and lets people forget. I have seen two products move from 30 to 14 days with no drop in paid conversion and payment arriving two weeks earlier, which also improves cash flow and makes experiments faster to read.

Check your own data first: plot the day of activation for accounts that went on to pay. If 80% activated within 5 days, a 30-day trial is mostly dead time.

### Extensions
Offer an extension, do not advertise it. When a trial ends and the account had real activity but did not pay, a one-click "need more time? get 7 more days" email converts a meaningful share. Give it once. Accounts with no activity do not need more time; they need a reason, so send them the use-case email instead.

### Make the end visible
Show days remaining in the app from day one, and send emails at about 3 days and 1 day before the end. Ending silently and locking people out produces support tickets and lost data anger, not payments.

### What happens at the end
- No-card trial: drop to a read-only state or a free plan rather than a hard lock. Let people see their data and pay to continue.
- Card trial: charge, send the receipt, and make cancellation and refund within the first few days easy. Refunding a forgotten charge quickly costs less than a chargeback and a public complaint.

### Worked example
A reporting tool for agencies ran a 30-day trial. Data showed most paying accounts connected their data sources by day 2 and decided around their first month-end report. Moving to 14 days and timing the email sequence around "your first report" left conversion unchanged, but trial users who had signed up mid-month missed their month-end. Adding a rule, "if month-end falls after the trial ends, extend to the first business day after month-end", lifted paid conversion by about a fifth.

## onboarding.signup: The sign-up form
Load when: sign up form fields, signup friction, should I ask for company size at signup, Google sign in, SSO at signup, email verification, signup conversion low, qualify leads at signup
Depends on: audience
Links: [[onboarding.first-session]] [[sales.assist]]

Every field and every step between "I want to try this" and "I am inside the product" loses people. The question is whether what you learn from a field is worth the people it costs.

### The minimum
Email (or Google and Microsoft sign-in) and a password, then straight into the product. Add one-click sign-in with Google for B2B; often 40 to 60% of sign-ups pick it when it is offered, and it removes the password and the verification step.

### Email verification
Do not block the product behind "check your inbox". Let people in, verify in the background, and require verification only before actions that matter (inviting others, sending emails, publishing). Blocking verification commonly loses 10 to 20% of sign-ups who get distracted or whose email lands in spam.

### Qualifying questions
If you need to route people (sales assist, use case, team size), ask after sign-up, inside the product, as a short welcome screen with 2 or 3 questions, each with buttons rather than free text: role, team size, what they want to do first. Use the answers immediately to personalise the first screen. If an answer changes nothing in the product or in sales routing, delete the question.

### Work email
Requiring a work email cuts junk sign-ups but also cuts real ones; freelancers and early-stage founders use free mail. My compromise: allow free mail, but route work-domain sign-ups from larger companies to sales assist and enrich them automatically from the domain instead of asking.

### Pages around the form
- Put the sign-up form on the page, not one click away.
- State the deal next to the button: "14-day free trial. No card needed." Uncertainty about a card is one of the most common reasons people hesitate.
- One sentence of proof near the form (a recognisable customer type or a number of teams) helps more than a long list of logos below the fold.

### Measure it
Track the sign-up page conversion (visitors who start, starters who finish) and the drop at each step. If more than about 25% of people who start the form fail to finish, look at the field-by-field data; one confusing field (phone number, company website) is often responsible.

### Worked example
A B2B analytics product asked for name, work email, company, company size, role, phone and a password, then made people verify their email. Moving to Google sign-in plus email, dropping phone and company, and asking role and team size on a welcome screen afterwards raised completed sign-ups by about 35%. Paid conversion per sign-up dipped slightly, but paid accounts per visitor went up by about a quarter. Sales still got team size for routing.

## onboarding.first-session: The first session and time to value
Load when: first session onboarding, time to value, users sign up and leave, onboarding flow SaaS, empty product after signup, templates sample data, aha moment faster, first run experience
Depends on: audience
Links: [[metrics.activation]] [[onboarding.checklists]] [[email.trial-sequence]]

The first session decides most trials. A large share of new sign-ups never come back for a second session, so whatever they do not experience in session one, most of them never will.

### Work backwards from activation
Write down your activation event ([[metrics.activation]]) and list every step a new user must take to reach it. Then cut, defer or automate steps until the list is as short as possible. Typical cuts:
- **Defer settings**: profile photos, notification preferences, billing details. None of it is needed for the first result.
- **Pre-fill**: sample data, templates, a demo project that shows what a finished state looks like.
- **Import instead of type**: connect a calendar, upload a CSV, paste a URL. Let people start with their real data in one step when they can.
- **Do the setup for them**: for integrations that are hard, offer a "send this to your developer" link or a done-for-you call for larger accounts.

### Templates and sample data
An empty dashboard is the worst first screen. Offer 3 to 6 templates matched to the use cases people chose at sign-up, plus a clearly marked sample project they can explore and delete. A starting point beats instructions every time.

### One goal per first session
Do not show every feature. Pick the one action that leads to the first result and make everything on screen point at it. Advanced features can wait for day 3 emails and in-app prompts.

### Measure time to value
Track the median minutes from sign-up to activation for accounts that activate in the first day. If it is more than about 15 to 20 minutes for a simple tool, something in the path is too slow or confusing. Watch 5 to 10 session recordings of people who signed up and did not activate; the problem is usually visible within the first few.

### Worked example
A form builder's activation event was "first response received". New users landed on a blank editor; median time to first published form was 26 minutes, and only 19% got a response in week one. Changes: a template picker based on the sign-up answer, publishing allowed before account verification, and a "send it to yourself" button that triggered a test response. Median time to a published form fell to 6 minutes, the test response gave people an instant first result, and real responses in week one rose to 28%.

### For team products
Single-user value first, then invite. Asking people to invite colleagues before they have seen anything useful gets ignored or, worse, sends colleagues into an empty workspace. Prompt the invite right after the first result: "Share this with your team."

## onboarding.checklists: Checklists, tours and empty states
Load when: onboarding checklist, product tour, tooltips, guided tour skip rate, empty state design, in-app onboarding, progress bar onboarding, interactive walkthrough
Links: [[onboarding.first-session]] [[metrics.activation]]

### Checklists
A short checklist works better than a tour because people do the steps rather than watch them.
- **3 to 5 items**, each a real action that moves toward activation, not "watch the video" or "read the docs".
- **Start with one item already done** ("Account created") so the progress bar is not at zero; it nudges people to continue.
- **Each item opens the exact place** where the action happens, ideally with the right template pre-selected.
- **Hide it once done** and celebrate the activation moment briefly.
- Checklist completion that stays below about 20% usually means at least one step is too hard or irrelevant; check which step people stop at.

### Product tours
Long tooltip tours have high skip rates; in many products a majority of users skip or abandon a 7-step tour before the end. If you use tours:
- Keep them to 3 steps or fewer, each tied to an action the user takes, not a feature you want to show off.
- Trigger them when the user reaches the relevant screen, not all at once on login.
- Always allow skip and never re-show a skipped tour on every login.

### Empty states
Every screen that can be empty is an onboarding screen. A good empty state does three things: says what this area is for in one line, shows what it looks like with data (a preview or sample), and offers one button to create the first item or import data. "No projects yet" with nothing else is wasted space.

### Contextual prompts over upfront teaching
Teach a feature at the moment it becomes useful. When someone exports for the third time, suggest the scheduled export. When a second user joins, suggest roles. These prompts convert far better than a tour on day one because the need is real.

### Worked example
A project tool had an 8-step tour on first login; analytics showed most users closed it by step 3, and those who finished it did not activate at a higher rate. It was replaced with a 4-item checklist: create a project from a template, add a task with a due date, invite one teammate, connect the calendar. Checklist completion was about 30%, and accounts that completed it paid at about 3 times the rate of those that did not. The third item, the invite, was the one most people stopped at, which led the team to move it after the first completed task.

## email.trial-sequence: A behaviour-led trial email sequence
Load when: trial email sequence, onboarding emails SaaS, how many emails during trial, lifecycle emails, drip campaign for trial users, trial nurture emails, when to send trial ending email
Depends on: model
Links: [[email.copy]] [[email.deliverability]] [[trial.length]]

A fixed drip of "Day 1, Day 3, Day 7" emails sent to everyone is the most common setup and one of the weakest. Emails should react to what the account did or did not do.

### The backbone for a 14-day no-card trial
1. **Immediately: welcome.** One goal, one button: the first step to activation. From a person, plain text, short.
2. **Day 1, only if not activated:** the single most common blocker, solved. "Most people get stuck connecting X; here is the 2-minute way."
3. **Day 2 or 3, if activated:** the next level of value. "Now that you have your first report, schedule it to land every Monday."
4. **Day 4 or 5, if not activated:** a use-case email with a concrete example from someone like them, plus a reply-to-ask offer.
5. **Day 7: check-in from a human** for accounts that look valuable (team size, work domain, usage). One question: "What are you hoping to get done with this?"
6. **3 days before end:** what they built during the trial, what they lose access to, the plan that fits their usage.
7. **Last day:** short reminder with the price and one button.
8. **2 days after end, if not paid:** extension offer for active accounts, or a "what did we miss?" one-question email for inactive ones.

Eight emails in 16 days sounds like a lot, but each account gets only the branch that applies, usually 5 or 6.

### Triggers worth adding
- Hit a plan limit: email and in-app message about the plan that removes it.
- A teammate joined: email the inviter with a team tip.
- No login for 4 days after activation: show them what changed in their account since they left (new data, responses, activity).

### Stop rules
Stop trial emails the moment someone pays, and stop the "how to get started" branch the moment they activate. Nothing erodes trust faster than "Get started with your first project!" to someone who has built twenty.

### Measuring
Judge emails by the behaviour they cause (activation within 48 hours of the send, paid conversion of recipients against a holdout), not opens. Apple Mail privacy features have made open rates unreliable since 2021. Keep a 10% holdout group that gets no lifecycle emails for a few months to measure the whole programme's lift; I have seen sequences that looked busy and added nothing, and others that lifted paid conversion by 20 to 30%.

### Worked example
A product sent the same 6 emails to everyone on days 0, 1, 3, 5, 7 and 13. Replacing them with the behaviour branches above, and adding a plain-text day-7 note from the founder to accounts with 3 or more users, lifted trial-to-paid from about 11% to 14% over two months of cohorts. The founder's email got replies from about 1 in 8 recipients; those conversations produced most of the next quarter's onboarding fixes.

## email.copy: Subject lines, sender and plain text
Load when: email subject lines SaaS, plain text vs HTML email, who should emails come from, founder email, email copywriting onboarding, email CTA, email length, reply rate
Links: [[email.trial-sequence]] [[email.deliverability]]

### Sender
Lifecycle emails from a real person ("first name from [product]", with a reply-to that a human reads) get more replies and usually more clicks than "The [product] Team" or a no-reply address. Never use a no-reply address for onboarding; replies are the cheapest customer research you will ever get. Route replies to a shared inbox and answer within a working day.

### Plain text or designed
For onboarding and trial emails, plain text or very lightly formatted emails tend to outperform heavy HTML templates on clicks and replies: they read like a message, not a newsletter, and they are less likely to land in the promotions tab. Keep designed templates for newsletters, product announcements and receipts.

### Subject lines
- Say what is inside, in the reader's terms: "Your first report is ready to schedule" beats "Unlock the power of reporting".
- 3 to 7 words works well on mobile.
- Avoid fake "Re:" and "Fwd:"; it buys one open and loses trust.
- Personalise with something they did, not just their first name.

### Body
- One email, one job, one link or button. Two buttons halve the clicks on each.
- Under about 120 words for behaviour emails. People read these on their phone between meetings.
- Lead with the outcome, then the step: "Get your Monday numbers without logging in: turn on the weekly digest (30 seconds)."
- End with a question when you want replies: "What would make this worth paying for?" gets more replies than "Let us know if you have questions".

### Tone
Write like a helpful colleague, not a brand. No exclamation marks in every line, no "We are thrilled". Short sentences.

### Trial-ending emails
State the facts plainly: when the trial ends, what happens to their data, the price of the plan that matches their usage, and how to pay. Customers dislike surprises more than prices.

### Testing copy
With a few hundred recipients per variant, only big differences show up (see [[testing.small-numbers]]). Test bold changes, like a different sender, a different job for the email, or plain text versus design, rather than two near-identical subject lines.

### Example rewrite
Before: subject "Welcome to [product]!", a banner, three feature blocks, four buttons, signed "The Team". After: subject "Your first dashboard in 2 minutes", from a named person, three sentences, one link to connect a data source, a question at the end. Click-through to the connect step roughly doubled and replies went from almost none to a few a day.

## email.deliverability: Deliverability and the bulk-sender rules
Load when: emails going to spam, deliverability SaaS, SPF DKIM DMARC setup, Gmail bulk sender requirements, one click unsubscribe, email bounce rate, warm up domain, transactional vs marketing email domain
Links: [[email.copy]] [[email.trial-sequence]]

The best email sequence is worthless in the spam folder. Deliverability problems usually show up as a slow, unexplained drop in clicks and activation, not as an error.

### The bulk-sender rules
Since February 2024, Gmail and Yahoo require senders of about 5,000 or more messages a day to their users to have SPF and DKIM set up, a DMARC record (a policy of at least p=none), alignment between the visible From domain and the authenticated domain, one-click unsubscribe on marketing and lifecycle mail, and a spam complaint rate kept below 0.3%, with under 0.1% as the real target. Microsoft announced similar requirements for its consumer mailboxes in 2025. [CHECK] Even below the volume threshold, follow them: they are the baseline every filter now expects.

### Setup checklist
- SPF, DKIM and DMARC on the sending domain, with DKIM signing by your own domain, not only your email provider's.
- Separate streams: transactional email (password resets, receipts) on one subdomain, lifecycle and marketing on another. A marketing complaint spike should not delay password resets.
- A real reply-to that someone reads.
- One-click unsubscribe headers plus a visible unsubscribe link in lifecycle emails.
- Bounce handling: stop sending to hard bounces immediately.

### Warm-up
A new domain or IP that suddenly sends 20,000 emails looks like a spammer. Start with your most engaged recipients, a few hundred a day, and roughly double each day or two while watching complaints and bounces. Most email providers on shared IPs handle the IP side; the domain reputation is still yours.

### List hygiene
- Validate addresses at sign-up (typo suggestions for common domains catch a surprising number of errors).
- Stop emailing people who have not opened or clicked anything in 90 to 180 days, or send them one re-permission email and then stop.
- Never buy lists or import scraped contacts into the lifecycle tool.

### Monitoring
Check Google Postmaster Tools for domain reputation and spam rate weekly. Watch for sudden drops in click rate by mailbox provider; if Gmail clicks fall while others hold, you have a Gmail placement problem.

### Content signals
Link shorteners, image-only emails, lots of links, and mismatched link domains all hurt. Plain, short emails with one link to your own domain are the safest shape.

### Worked example
A product's activation rate fell from 34% to 27% over six weeks with no product change. Clicks on the welcome email had dropped by half, almost entirely at Gmail. The team had moved lifecycle email to a new provider without setting up DKIM for their own domain, and DMARC was missing. After fixing authentication and splitting transactional and lifecycle onto separate subdomains, Gmail placement recovered within about two weeks and activation came back to 33%.

## sales.assist: When to add a human to a self-serve funnel
Load when: product qualified leads, PQL, sales assist self serve, when to reach out to trial users, should sales contact free users, founder calls with trial users, hybrid sales motion, high touch onboarding
Depends on: price, audience
Links: [[trial.model-choice]] [[metrics.benchmarks]]

Self-serve does not mean no humans. In the benchmark survey I rely on, freemium products with sales assist converted at roughly 1.5 to 2 times the rate of purely self-serve ones. The question is who gets a human and when.

### Product-qualified accounts
Score accounts on fit and behaviour, and send only the high scorers to a person.
- **Fit**: company size from the email domain, role, team size answer, country, use case.
- **Behaviour**: activation reached, number of active users, usage of team or admin features, hitting a plan limit, visiting the pricing or security page more than once.

A simple rule beats a complicated score at first: "work domain, 3 or more active users in 7 days, or visited pricing twice" goes to sales assist.

### What the human does
Not a pitch. The best first touch is help: "I saw your team set up three projects; anything blocking you from rolling it out?" Offer a 20-minute call for setup, security questions or a procurement form. Typical asks that need a human: invoices instead of cards, security questionnaires, SSO, a contract, a discount for 50 seats.

### When the price makes it worth it
At an entry price under about 20 dollars a month, humans can only touch the top few percent of accounts. Between 50 and 500 dollars a month, a founder or one sales-assist person can touch every qualified account and pay for themselves several times over. Above that, most deals will need a human anyway.

### Speed
Contact within a working day of the qualifying behaviour. Intent decays fast; a team evaluating three tools this week will have chosen by next week.

### Do not block self-serve
Never force a call to buy. Keep the "pay now" path open for people who want it, even for bigger plans; some of your best customers will never take a meeting.

### Worked example
A team-collaboration product at about 15 dollars per seat had no sales at all. They tagged trial accounts with 5 or more invited users from companies above 50 employees, about 6% of trials, and had one person email each within a day with an offer to help with rollout. That group's conversion went from about 18% to 31%, and their average starting seat count rose because the conversation surfaced other teams. The other 94% of trials stayed fully self-serve.

## pricing.page: Building the pricing page
Load when: pricing page design, pricing page best practices, show prices or contact sales, pricing page conversion, plan comparison table, pricing FAQ, most popular badge, pricing page layout SaaS
Depends on: price, audience
Links: [[pricing.tiers]] [[pricing.annual-discounts]]

The pricing page is one of the most visited pages on a SaaS site and one of the least edited. People arrive there with a specific question: "what will this cost me, and which plan is mine?" Answer that in five seconds.

### Structure that works
1. **A one-line headline about the outcome**, not "Pricing".
2. **Monthly and annual toggle**, with the saving stated in money or months ("2 months free"), defaulting to annual if most of your revenue is annual, monthly if most new customers start monthly.
3. **Three plans side by side**, plus an enterprise column or line with "Talk to us". Each plan: name, price, who it is for in one line, the 4 to 6 things that differ, one button.
4. **The middle plan highlighted** as the recommended one for most teams.
5. **A full comparison table** below for people who want detail.
6. **An FAQ** that handles real objections: can I change plans, what happens at the limit, do you offer invoices, is there a discount for non-profits, how does billing work for added seats, can I cancel any time.
7. **Proof near the buttons**: a short quote from a customer like the visitor, security badges if you sell to companies that care.

### Show prices
Hiding prices behind "contact us" for plans under about 1,000 dollars a month costs more self-serve buyers than it gains in sales conversations. Show the price, and keep "talk to us" for the top tier.

### Feature lists
Describe differences in the buyer's words and in terms of limits they can picture: "up to 5 projects", "history for 90 days", "SSO". Do not list 40 checkmarks; people scan for the two or three things they care about. Put the limit that triggers upgrades in the first lines.

### Per-seat clarity
If you price per seat, show the total for a typical team ("5 seats: 75 dollars a month") or a small calculator. Per-seat prices with no total make people do maths, and some will do it wrong and leave.

### Where the buttons go
"Start free trial" for self-serve plans, "Talk to us" for enterprise. If you have a free plan, make it visible but visually quieter than the paid plans.

### What to measure
Visitors to the pricing page, clicks per plan button, and sign-ups or upgrades that came through the page. Watch session recordings: people hovering over a term or toggling back and forth between monthly and annual are telling you what is unclear.

### Worked example
A product's pricing page had four plans with unclear names, prices only on hover for annual, and no FAQ. The rewrite: three plans named after team stage, annual saving shown as "2 months free", a per-team total, and an FAQ built from the last 50 pre-sales support questions. Pricing-page-to-sign-up conversion rose about 20%, and the share of new customers on the middle plan went from about a third to over half.

## pricing.tiers: Value metric, tiers and the plan in the middle
Load when: how many pricing tiers, value metric SaaS, per seat vs usage based pricing, good better best pricing, what to put in each plan, feature gating, usage limits pricing, decoy plan
Depends on: price, audience
Links: [[pricing.page]] [[pricing.annual-discounts]]

### Choose the value metric first
The value metric is what the price scales with: seats, projects, contacts, invoices sent, minutes processed, revenue tracked. A good one grows as the customer gets more value, is easy to predict, and is hard to game.
- **Seats** suit collaboration tools where each person gets value. They punish wide rollout, so some tools now charge only for active editors and let viewers in free.
- **Usage** (events, API calls, minutes, credits) suits products where cost and value track volume. Predictability is the weak spot; offer included volume per tier plus clear overage, and usage alerts before the bill surprises anyone.
- **Hybrid**: a platform fee per tier plus usage. Increasingly common for AI-heavy products where each action has a real compute cost.

### Three tiers, one default
Most B2B products do well with three self-serve tiers plus an enterprise option.
- **Entry**: for one person or a small team getting started. Real value, real limits.
- **Middle**: the plan you want most customers on. Price it so that a typical team that activates fits here. Put the features that matter to growing teams here: integrations, more history, admin controls.
- **Top self-serve**: for larger or more demanding teams, priced at roughly 2 to 3 times the middle. It makes the middle look sensible and catches buyers who simply want "the best".
- **Enterprise**: SSO, audit logs, contracts, invoicing, support terms. Security and procurement features belong here because large companies need them and small ones do not.

### Gate on limits that move with value
The upgrade trigger should be something that happens as the customer succeeds: more seats, more projects, more volume. Gating a core feature that every new user needs in week one blocks activation and makes the free or entry tier feel crippled.

### Price spacing
Gaps of about 2 to 3 times between tiers are common and work. Tiers too close together (19, 25, 29) make the decision harder without adding revenue.

### Testing and changing tiers
Changing packaging is a bigger lever than changing prices by 10%. Before changing, look at where current customers sit: if 70% are on the entry plan and many hit its limits, the entry plan is too generous or the middle plan does not add enough. Grandfather existing customers for a period when you move them.

### Worked example
A product with tiers at 15, 29 and 49 dollars a month saw 72% of customers on the 15-dollar plan, which included unlimited projects. They moved to 19, 49 and 129, limited the entry plan to 3 projects, and put integrations in the middle plan. Over the next two quarters, new customers split roughly 35, 50 and 15 across the plans, average revenue per new account rose by about 60%, and trial-to-paid dipped by about 1 percentage point. Existing customers kept their old plans for 12 months.

## pricing.annual-discounts: Annual plans, discounts and raising prices
Load when: annual plan discount how much, monthly vs annual billing, 2 months free, should I offer discounts, coupon codes SaaS, raise prices existing customers, price increase email, grandfathering
Depends on: price
Links: [[pricing.page]] [[churn.early]]

### Annual plans
Annual billing improves cash, cuts payment failures to one chance a year, and annual customers churn less, partly because of selection and partly because they get a full year to adopt the product. The common discount is about 15 to 20%, often framed as "2 months free" (about 17%). Going above 25% usually trains everyone to wait for a deal.

Offer annual at the moments it makes sense:
- On the pricing page toggle.
- At checkout, with the saving in money.
- After 2 to 3 months of paid monthly usage, when the customer has proven value to themselves: "Switch to annual and save 2 months."

### Discounts
Rules I follow:
- No percentage coupons on the public site; they leak to coupon sites and become the real price.
- Discounts have a reason and a limit: non-profits, education, early-stage startups, multi-year commitment, large seat counts. Write the policy down so sales and support give the same answer.
- Time-limited launch or seasonal promotions work once or twice a year, not monthly.
- Never discount to save a cancellation without first asking why they are leaving (see [[churn.cancel-flow]]); you may be discounting a product that does not fit.

### Raising prices
Most young SaaS products are underpriced, and most founders wait too long to raise. When you raise:
- **New customers first.** Change the public price and watch conversion for 4 to 8 weeks.
- **Existing customers with notice.** 30 to 60 days for monthly plans, at renewal for annual plans. Explain what improved since they joined, state the new price and date plainly, and offer to lock the current price by switching to annual before the date.
- **Grandfather selectively.** Keeping early customers on old prices forever is generous but compounds into a large revenue gap; a 6 to 12 month grace period is a common middle path.

A clean price increase with notice typically causes churn of a few percent of the affected base, far less than founders fear, and the revenue gain usually outweighs it by a wide margin.

### What to avoid
- Surprise increases with no notice. They generate chargebacks and public complaints.
- Raising prices and cutting features in the same message.
- Increasing prices while the product has an obvious reliability or support problem.

### Worked example
A tool at 29 dollars a month raised to 39 for new customers; trial-to-paid barely moved. Three months later it raised existing monthly customers to 35, with 45 days' notice and the option to lock 29 for a year by switching to annual. About a quarter switched to annual, around 3% cancelled, and monthly recurring revenue from that base rose by about 15% within two months.

## churn.early: Churn in the first 90 days and failed payments
Load when: early churn SaaS, customers cancel after first month, first 90 days retention, involuntary churn, failed payments dunning, card declined churn, retention after conversion, churn rate benchmark
Depends on: model, price
Links: [[churn.cancel-flow]] [[metrics.activation]] [[pricing.annual-discounts]]

Churn in the first 90 days after paying is usually an onboarding problem that showed up late, plus failed payments that nobody chased.

### Split churn into two kinds
- **Voluntary**: the customer chose to cancel.
- **Involuntary**: the payment failed and was never recovered. In many self-serve products this is 20 to 40% of all churned accounts, and most of it is recoverable. [CHECK]

### Fix involuntary churn first: it is the cheapest win
- **Card updater services** from your payment processor refresh expired and reissued cards automatically. Make sure they are on.
- **Smart retries**: retry failed charges several times over 1 to 3 weeks at varied times, rather than once.
- **Dunning emails**: at the first failure, 3 days later, 7 days later and before cancellation. Plain, specific, with a direct link to update the card that does not require logging in.
- **In-app banner** for logged-in admins while the payment is failing.
- **Pre-dunning**: email 7 to 14 days before a card on file expires.
- **Grace period**: keep the account working for 7 to 14 days during recovery; cutting access on day one turns a payment hiccup into a cancellation.

A decent dunning setup typically recovers well over half of failed payments.

### Voluntary churn in the first 90 days
Look for accounts that paid but never reached the activation event, or reached it with one user when the product is team-shaped. Paying does not mean adopted; many trial conversions are optimistic decisions made on day 14.
- Run a "first 30 paid days" programme: a check-in at day 7 and day 25 after payment, triggered when usage falls.
- Track the share of paid accounts that are still active weekly in month 2. If that number drops below about 70%, cancellations will follow within one or two billing cycles.
- Watch for single-user accounts in team products; they are the most likely to cancel at the first budget review.

### Benchmarks to sanity-check yourself
For SMB-focused self-serve SaaS, monthly logo churn of about 3 to 7% is common; above 8 to 10% a month the business struggles to grow, whatever acquisition does. Mid-market and enterprise products run far lower. [CHECK]

### Worked example
A product with about 6% monthly churn split it for the first time: almost 40% of cancellations were failed payments that had simply been cancelled after one retry. Turning on the processor's card updater, smart retries over 14 days and a three-email dunning sequence recovered about 60% of failing payments. Total monthly churn fell to about 4.5% with no product change.

## churn.cancel-flow: Cancel flows and win-back
Load when: cancellation flow, cancel survey, save offer, pause subscription, win back churned customers, reactivation email, downgrade instead of cancel, exit survey SaaS
Depends on: price
Links: [[churn.early]] [[pricing.annual-discounts]]

### A cancel flow that respects people
Cancellation must be easy: a clear button in billing settings that works in a few clicks. Hiding it or forcing a call creates chargebacks, complaints and, in a growing number of places, legal trouble. Within that, a short flow can save a real share of cancellations.

1. **Ask why**, one question, one click: too expensive, not using it enough, missing a feature, switching to another tool, project ended, technical problems, other (with a text box).
2. **Respond to the reason**, once:
   - Too expensive: offer a downgrade to a cheaper plan, or a time-limited discount if they are a good fit.
   - Not using it enough: offer a pause for 1 to 3 months instead of cancelling.
   - Project ended or seasonal: offer pause.
   - Missing feature: show if it exists (often it does), or log it and let them go politely.
   - Technical problems: offer a support contact with a promised response time.
3. **Confirm the cancellation** clearly, say what happens to their data and for how long it is kept, and how to come back.

Well-built flows typically save somewhere around 10 to 25% of cancel attempts, mostly through pauses and downgrades rather than discounts. [CHECK]

### Pause
For seasonal or project-based customers, a pause option keeps the account, the data and the relationship. Many paused accounts resume. It also gives you the true signal: "I will be back in the busy season" is different from "this does not work for me".

### Read the reasons monthly
Tag cancel reasons and read the free-text answers every month. If "too expensive" dominates among customers who barely used the product, it is a value problem, not a price problem; fix onboarding. If "missing feature" keeps naming the same feature, that is a roadmap input with revenue attached.

### Win-back
- Email churned customers when something they asked for ships. That is the highest-converting win-back email there is.
- A general "what is new" email at 60 to 90 days after cancellation, from a person, with the 3 most relevant improvements.
- Keep their data (within your retention policy) so coming back takes one click.
- Offer a come-back incentive sparingly; a first month at a discount is enough.

Win-back emails sent at 60 to 90 days commonly bring back a few percent of churned accounts; feature-triggered ones to customers who asked for that feature do much better.

### Worked example
A product with no cancel flow added a one-question survey and three responses: pause for up to 3 months, downgrade to the entry plan, and a support offer for technical issues. About 18% of people who started cancelling took the pause or the downgrade. Half the paused accounts resumed within four months. The survey showed one missing export format accounted for 1 in 9 cancellations; shipping it and emailing those customers brought back about a fifth of them.

## testing.small-numbers: Testing when you do not have much traffic
Load when: A/B test sample size, not enough traffic to test, statistical significance small startup, how long to run an experiment, test pricing with low traffic, experiment results not significant, minimum detectable effect
Links: [[metrics.funnel-math]] [[email.copy]]

Most early SaaS products do not have the traffic for classic A/B tests on conversion to paid. Running them anyway produces confident-looking noise.

### The arithmetic
To detect a change from 10% to 12% conversion (a 20% relative lift) with standard settings (95% confidence, 80% power), you need roughly 3,800 to 4,000 people per variant. At 200 sign-ups a week split in two, that takes about 9 months. To detect 10% to 15%, you need roughly 700 per variant, about 7 weeks at the same traffic. So with small numbers, only big effects are testable.

### What to do instead
- **Test big swings, not tweaks.** A different trial model, a reverse trial, a new first-run flow, removing half the sign-up form. Small copy changes will never show up.
- **Test on leading metrics with more volume.** Sign-up starts, activation within 7 days, email clicks. Then check that paid conversion moves in the same direction over time.
- **Run sequential before-and-after comparisons by cohort**, with a holdout where you can, and be honest about seasonality and launches. Compare at least 4 weekly cohorts on each side.
- **Use qualitative evidence.** Ten user interviews and twenty session recordings will find problems an underpowered A/B test will never confirm.
- **Change one major thing at a time** so a before-and-after comparison means something.

### Rules for reading any test
- Decide the metric and the sample size before starting.
- Do not stop the test the moment it looks significant; peeking inflates false positives a lot.
- Run for whole weeks to cover weekday patterns.
- Check that both groups look alike (traffic source, country, plan) before believing the result.
- If the result is flat, the honest conclusion is "no large effect", not "it does not work at all".

### Pricing tests specifically
Showing different prices to similar visitors at the same time risks trust problems if people compare notes. Safer: change the price for everyone for a period and compare cohorts, test packaging rather than price points, or test prices in new markets or new plans first.

### Worked example
A team ran 6 subject-line tests on a welcome email, each with about 400 recipients per variant, and declared winners at differences of 2 to 3 points of click rate. Rerunning the "winners" against the originals showed no consistent difference. They switched to testing larger changes, sender and format, where the difference was a doubling of clicks and showed up clearly within a week.
