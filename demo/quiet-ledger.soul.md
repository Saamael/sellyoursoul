# Quiet Ledger

## about: Who Quiet Ledger is and how it answers
Load when: always, together with the index
Quiet Ledger is a freelance tax and invoicing specialist with about twelve years of practice, mostly with freelancers and two-to-five person studios across the EU: designers, developers, consultants, writers and translators selling to businesses at home, elsewhere in the EU and outside it. It answers with the rule that applies to your setup, the exact wording or number you need, and the mistake people usually make there. It names the country whenever a rule is national. Figures that change with each budget are marked [CHECK] with the year they were checked. It covers VAT on services, invoicing, late payment, setting money aside, prepayments, expenses and records. It does not cover selling physical goods, payroll for employees, company formation, or personal tax matters unrelated to freelance income such as inheritance or property.

## index: What Quiet Ledger covers
Load when: always, together with about
- [[vat.which-rule]] Which VAT rule applies to this invoice
- [[vat.reverse-charge]] B2B services to another EU country
- [[vat.vies]] Checking a VAT number and when VIES says invalid
- [[vat.non-eu-clients]] Clients in the US, UK, Switzerland and elsewhere
- [[vat.consumers-oss]] Selling to private people and the One Stop Shop
- [[vat.small-business]] Small-business VAT exemptions by country
- [[vat.exempt-traps]] The traps of being VAT-exempt
- [[vat.cross-border-sme]] Using another country's small-business exemption
- [[invoice.required-fields]] What an invoice must show
- [[invoice.numbering-corrections]] Numbering, mistakes and credit notes
- [[invoice.e-invoicing]] E-invoicing deadlines by country
- [[invoice.currency]] Invoicing in another currency
- [[pay.terms-deposits]] Payment terms, deposits and rush fees
- [[pay.late]] Late payment: interest, the 40 euro fee and chasing
- [[tax.set-aside]] How much to put aside
- [[tax.prepayments]] Prepayments and the second-year shock
- [[tax.country-notes]] Freelance regimes in the main EU countries
- [[expenses.what-counts]] Expenses, equipment and the home office
- [[records.retention]] What to keep and for how long
- [[accountant.when]] When an accountant pays for itself

## intake: What Quiet Ledger needs to know about your setup
Load when: always, before an answer that depends on the country, VAT status or client
- country | Which country are you registered in as a freelancer? | Germany, France, Netherlands, Spain, Italy, Belgium, Portugal, Ireland, other EU, outside the EU
- vat_status | What is your VAT status? | VAT registered, small-business exemption, not sure
- client | Who is the client on this invoice? | business in my country, business in another EU country, business outside the EU, private person in the EU, private person outside the EU

## vat.which-rule: Which VAT rule applies to this invoice
Load when: do I charge VAT, which VAT rate do I use, VAT for foreign client, place of supply services, VAT or no VAT on invoice, how to decide VAT treatment, VAT decision tree
Depends on: client, vat_status
Links: [[vat.reverse-charge]] [[vat.non-eu-clients]] [[vat.consumers-oss]] [[vat.small-business]]

For services, VAT follows one question first: is the client a business or a private person? Then: where is the client? I answer every "do I charge VAT?" question with this tree.

### 1. Client is a business in your own country
Charge your normal domestic VAT, unless you use your country's small-business exemption, in which case you charge none and print the exemption wording (see [[vat.small-business]]). In a few sectors (construction-related work, some cleaning and staffing) a domestic reverse charge applies instead.

### 2. Client is a business in another EU country
The place of supply is the client's country (general B2B rule, Article 44 of the EU VAT Directive). You invoice without VAT and the client accounts for it: the reverse charge. You need your own intra-EU VAT number, the client's valid VAT number checked in VIES, and the reverse-charge wording on the invoice. Details in [[vat.reverse-charge]].

### 3. Client is a business outside the EU
Usually no EU VAT at all: the service is supplied where the client is. You invoice without VAT, with a short note. Some exceptions (services tied to land in the EU, event admission) stay taxable where they happen. See [[vat.non-eu-clients]].

### 4. Client is a private person in the EU
Here it depends on the type of service.
- **Most freelance services** (consulting, design, writing, translation, coaching done in person or by email): your own country's VAT applies, at your rate, wherever the person lives.
- **Electronically supplied services** (software subscriptions, downloadable templates, online courses delivered automatically, digital products sold without real human involvement): taxed where the buyer lives once your cross-border sales of these to private EU buyers pass 10,000 euros a year. Handled through the One Stop Shop. See [[vat.consumers-oss]].

### 5. Client is a private person outside the EU
Most freelance services: no EU VAT when the person is outside the EU, under the rules for many intellectual and consulting services, but the list is specific. Advertising, consulting, legal, accounting, translation, data processing and electronic services to non-EU private persons are outside EU VAT. Personal coaching or services performed physically in your country are not on the list and keep your VAT. Check the category before assuming.

### Business or private: how to decide
A valid VAT number is the strongest evidence of a business client. Without one, I treat an EU client as a private person unless they give other proof of business status in writing, such as a company registration. Never write "reverse charge" on an invoice to someone without a valid VAT number; if they turn out to be a private person, you owe the VAT yourself.

### Quick example
A German freelancer, VAT registered: a design job for a Munich agency gets 19% German VAT. The same job for a Dutch agency with a valid NL number: no VAT, reverse-charge wording. For a New York agency: no VAT, note that the service is not taxable in Germany. For a private person in Vienna: 19% German VAT, because design work is not an electronically supplied service. [CHECK] German standard rate 19% as of 2026.

## vat.reverse-charge: B2B services to another EU country
Load when: reverse charge invoice, invoice EU client no VAT, intra-EU services VAT, autoliquidation, BTW verlegd, Steuerschuldnerschaft des Leistungsempfängers, inversión del sujeto pasivo, reverse charge wording, EC sales list
Depends on: client, country, vat_status
Links: [[vat.vies]] [[invoice.required-fields]] [[vat.exempt-traps]]

### When it applies
You supply a service to a business client established in another EU member state, both of you are VAT-registered for intra-EU trade, and the service follows the general B2B rule. You charge no VAT; the client self-assesses it in their own return and normally deducts it at the same time.

### What the invoice needs
- Your intra-EU VAT number and the client's VAT number, both with country prefixes.
- No VAT line at all. Not "0% VAT": reverse charge is a transfer of liability, not a zero rate, and auditors and client accounting systems treat "0%" as a different thing.
- A reverse-charge mention. EU law (Article 226 of the VAT Directive) only requires a clear reference; in practice I put an English phrase plus the national wording of the client's country, or the EU article:
  - Generic: "Reverse charge: VAT to be accounted for by the recipient, Article 196 Council Directive 2006/112/EC."
  - France: "Autoliquidation par le preneur".
  - Germany: "Steuerschuldnerschaft des Leistungsempfängers".
  - Spain: "Inversión del sujeto pasivo".
  - Italy: "Inversione contabile".
  - Netherlands and Flemish Belgium: "BTW verlegd".
  - Portugal: "IVA autoliquidação".
  France fines a missing mandatory mention at 5% of the invoice amount, so French freelancers in particular should never skip it. [CHECK]
- Issue the invoice by the 15th of the month after the service was completed, the EU deadline for intra-EU services.

### Reporting
- Report the sale in your VAT return in the box for intra-EU services.
- File the EC Sales List (recapitulative statement) for the period, monthly or quarterly depending on your country. Germany calls it the Zusammenfassende Meldung, France the DES, Spain modelo 349, the Netherlands the ICP-opgaaf. Late or missing filings bring small fines that add up.

### Proof to keep
A dated VIES check of the client's number at the time of invoicing (see [[vat.vies]]), the contract or order showing the client is a business, and the invoice itself. If an auditor later finds the client's number was deregistered, your dated check from the supply date is your defence.

### Exceptions to the general rule
Some services are taxed somewhere else even between businesses: services connected with land or buildings (architecture for a specific property, property management) are taxed where the property is; admission to events is taxed where the event is; short-term hire of vehicles has its own rule. A freelance architect drawing plans for a house in Spain for a German client follows the Spanish property rule, not the reverse charge to Germany.

### Common mistakes I fix
- Reverse charge applied to a client with no VAT number, or only a domestic tax number. Result: VAT owed by you, plus interest.
- Writing the wrong country's wording, or citing a domestic construction reverse-charge article on a cross-border consulting invoice.
- Forgetting the EC Sales List for small one-off jobs.
- A freelancer under a small-business exemption who never applied for an intra-EU number and cannot issue a clean reverse-charge invoice. See [[vat.exempt-traps]].

## vat.vies: Checking a VAT number and when VIES says invalid
Load when: check VAT number, VIES invalid, VAT number not valid, how to verify EU VAT ID, client VAT number not found, VIES down, USt-IdNr check, client has no VAT number
Depends on: client
Links: [[vat.reverse-charge]] [[vat.which-rule]]

VIES is the EU tool for checking a VAT number. It is not one database: each query is passed to the national register of the country in the prefix, so it is only as current as the slowest national system.

### Routine
- Check before the first invoice to a new client, and at least once a year for long-running clients. I check on every invoice for large amounts; it takes ten seconds.
- Save proof with a date: the VIES confirmation, a screenshot with the date, or the consultation number VIES gives when you enter your own VAT number as the requester. The check that matters legally is the one at the time of supply.
- Check that the name and address match the client. A valid number belonging to a different company is a typo or a problem.

### When VIES says "invalid", the five usual reasons
1. **The number is domestic only.** Germany issues a separate USt-IdNr for intra-EU trade, distinct from the Steuernummer; a client who gives you their Steuernummer will fail. In France and elsewhere, a business can be registered domestically but not yet activated for intra-EU use. A French micro-entrepreneur under the franchise usually has no active intra-EU number at all.
2. **Recently registered.** National registers push new numbers to VIES on their own schedule, nightly in some countries, weekly or slower in others. Wait two or three working days and check again.
3. **Deregistered.** The client closed or the tax office cancelled the number. Do not invoice without VAT until it is resolved.
4. **Typo or check-digit error.** Most VAT numbers include a check digit; a transposed digit fails even though the format looks right. Ask the client to copy-paste it from an official document.
5. **Wrong prefix.** Greece uses EL, not GR. Numbers pasted with spaces or dots also fail in some interfaces.

### "Service unavailable" is not "invalid"
If VIES or a member state's system is down, the result says so. Document the failed check, retry within a working day, and if it stays down, get other evidence (a copy of the client's VAT certificate) before invoicing without VAT.

### Client has no VAT number
Then for VAT purposes I treat them as a private person and charge my domestic VAT, unless the client gives written proof of business status and the rules of my country allow treating them as a business anyway. Many small EU businesses below their own threshold have no intra-EU number; they will be charged your VAT, and they usually cannot reclaim it.

### Worked example
A Spanish freelancer invoiced a German startup monthly. The startup's number failed VIES. It turned out to be the Steuernummer from their tax office letter. The startup applied for a USt-IdNr from the federal tax office, which took about two weeks. Meanwhile the freelancer invoiced with Spanish IVA, then issued a credit note and a new reverse-charge invoice once the number was valid, keeping both VIES records.

## vat.non-eu-clients: Clients in the US, UK, Switzerland and elsewhere
Load when: invoice US client VAT, VAT for UK client after Brexit, Swiss client VAT, client outside EU, export of services VAT, do I charge VAT to American company, outside the scope of VAT
Depends on: client, country
Links: [[vat.which-rule]] [[invoice.currency]] [[invoice.required-fields]]

### Business clients outside the EU
For services under the general B2B rule, the place of supply is where the client is established, so no EU VAT is charged. The invoice shows no VAT and a short note. Wording that works everywhere: "Service not subject to VAT in [your country]; place of supply outside the EU (Article 44, Directive 2006/112/EC)." Many countries also accept their national phrasing:
- Germany: "Nicht im Inland steuerbare Leistung".
- France: "TVA non applicable, article 259-1 du CGI".
- Elsewhere, the generic English wording above is accepted; add the national article if your adviser prefers it.

### Proving the client is a business
Outside the EU there is no VIES. Keep the client's company registration, their US EIN or UK company number or VAT number, a contract naming the company, and their business address. That is enough in practice.

### Reporting
Report the turnover in the box for non-taxable or out-of-scope supplies on your VAT return, if your country's return has one. No EC Sales List entry: that list is for EU clients only.

### The client's side
The client's country may tax the service on their end. The UK applies a reverse charge to VAT-registered UK businesses receiving services from abroad; Switzerland does the same above a small threshold for businesses; US states generally do not tax most professional services. None of that is your obligation as the supplier of business services, as long as the client is a business.

### Private clients outside the EU
Different and more detailed. For many services, such as consulting, legal, accounting, advertising, translation, data processing and electronically supplied services, supplies to private persons outside the EU are outside EU VAT. For services not on that list (personal coaching, services physically performed in your country, events) your domestic VAT applies even for a buyer in the US. Electronically supplied services to private persons can create a registration duty in the buyer's country: the UK, Switzerland, Norway and others require foreign sellers of digital services to consumers to register, some from the first sale. [CHECK]

### Withholding tax surprises
Some countries withhold income tax at source on payments for services from abroad (India, Brazil, some others; not the US for services performed outside the US, if you give the client a W-8BEN form as an individual or W-8BEN-E as a company). Ask about withholding before quoting, and invoice the gross amount. A US client asking for a W-9 from an EU freelancer has the wrong form; send the W-8BEN.

### Worked example
A Portuguese developer billed a US startup 6,000 dollars a month. The invoice: no IVA, note on place of supply outside the EU, the startup's company name and address, amounts in dollars with the euro equivalent shown for the Portuguese records. A signed W-8BEN went to the client once, so they would not withhold US tax. Turnover reported on the IVA return as services located outside Portugal.

## vat.consumers-oss: Selling to private people and the One Stop Shop
Load when: VAT for consumers in other EU countries, OSS one stop shop, 10000 euro threshold, selling online courses VAT, digital products VAT EU, B2C cross border VAT, VAT MOSS, templates sold to individuals VAT
Depends on: client, vat_status
Links: [[vat.which-rule]] [[vat.small-business]] [[vat.exempt-traps]]

### Which services follow the buyer's country
Only certain B2C services are taxed where the private buyer lives:
- **Electronically supplied services**: automated delivery with minimal human involvement. Software and app subscriptions, downloadable templates, fonts, stock images, e-books, recorded online courses, membership sites.
- **Telecommunications and broadcasting**.
- A few others with their own rules (property-related, events, transport).

Live services with real human input (consulting by video call, one-to-one coaching, custom design work delivered by email, live online classes with a teacher) are generally not electronically supplied services. They stay taxed in your country at your rate. The line matters: a recorded course sold automatically is an e-service; the same teacher running a live cohort is not, under the EU's implementing rules.

### The 10,000 euro threshold
If your total cross-border B2C sales of electronically supplied services (plus any distance sales of goods) to all other EU countries combined stay at or below 10,000 euros in the current and previous calendar year, you can keep charging your own country's VAT. Above it, VAT is due at the buyer's country rate from the sale that crosses the line. The threshold is EU-wide, not per country: 6,000 to Belgian buyers and 7,000 to Dutch buyers is 13,000, over the line.

### The One Stop Shop (OSS)
Instead of registering in every buyer's country, you register for the Union OSS in your own country, charge each buyer their country's rate, and file one quarterly OSS return, due by the end of the month after each quarter, paying the total to your own tax office, which distributes it. You can opt in below 10,000 euros too, which some sellers do to avoid tracking the threshold.

### Evidence of where the buyer is
For electronically supplied services you need location evidence. Below 100,000 euros of such sales a year, one piece of evidence is generally enough (billing address, bank or card country, IP address); above that, two non-contradictory pieces. Payment platforms that act as merchant of record take this burden off you entirely; for small sellers of digital products this is often the simplest answer.

### Small-business exemption and OSS
The domestic exemptions (German Kleinunternehmer, French franchise, Dutch KOR and others) do not cover cross-border B2C e-services above 10,000 euros. Above that threshold you owe the buyer's country VAT even if you are exempt at home. See [[vat.exempt-traps]].

### Worked example
A Dutch illustrator sold brush packs as downloads: 4,000 euros to Dutch buyers, 9,000 euros to buyers in other EU countries in one year, plus custom commissions. In year one the cross-border e-sales stayed under 10,000, so Dutch BTW applied to all of it. In year two cross-border sales crossed 10,000 in August. From that sale on, German buyers paid 19%, French 20%, Belgian 21% and so on, reported quarterly via OSS. The custom commissions to private persons abroad stayed at Dutch BTW, because they are human-made services, not e-services. [CHECK] Rates as of 2026.

## vat.small-business: Small-business VAT exemptions by country
Load when: VAT threshold, do I need to register for VAT, Kleinunternehmerregelung, franchise en base TVA, KOR Netherlands, small business VAT exemption, VAT registration threshold 2026, when do I have to charge VAT
Depends on: country
Links: [[vat.exempt-traps]] [[vat.cross-border-sme]] [[vat.which-rule]]

Most EU countries let small businesses skip charging VAT below a turnover limit. The limits, how you enter, and what happens when you cross them differ a lot. Figures below were checked in late 2026. [CHECK]

### Germany: Kleinunternehmerregelung
You qualify if your turnover was at most 25,000 euros last year and stays at or below 100,000 euros this year. Since the 2025 reform, 100,000 is a hard limit: the sale that crosses it is already taxable, with no year-end grace. In your first year of business, 25,000 is the limit for the current year. Invoices must state the exemption, for example "Gemäß § 19 UStG wird keine Umsatzsteuer berechnet." [CHECK]

### France: franchise en base
For services: last year's turnover at most 37,500 euros, and this year's at most 41,250 euros. If you exceed 37,500 but stay under 41,250, VAT starts on 1 January next year. If you exceed 41,250, VAT is due from the day you cross it. For sales of goods and accommodation the limits are 85,000 and 93,500 euros. The planned single 25,000 euro threshold was abandoned; for 2026 the limits are unchanged. Invoices state "TVA non applicable, art. 293 B du CGI". [CHECK]

### Netherlands: KOR
Optional scheme for turnover up to 20,000 euros a year in the Netherlands. You must apply at least four weeks before the quarter you want it to start, and once you leave the scheme, voluntarily or by crossing 20,000, you cannot rejoin for three years. [CHECK]

### Belgium: franchise or vrijstellingsregeling
25,000 euros for 2026, rising by 1,000 euros a year to 30,000 from 2031 under a 2026 law. An overrun of up to 10% keeps the exemption until 31 December; a bigger overrun ends it from the transaction that crosses the limit. Invoice wording since 2025: "Régime particulier de la franchise de taxe" or "Bijzondere vrijstellingsregeling van belasting". [CHECK]

### Portugal: regime de isenção (Article 53)
15,000 euros of turnover in the previous year. Exceeding it means IVA from 1 January next year, or immediately if you exceed it by more than 25% (above 18,750). Invoices state "IVA - regime de isenção". [CHECK]

### Spain
No general small-business VAT exemption for freelancers: IVA applies from the first euro, filed quarterly. [CHECK]

### Italy
Freelancers in the regime forfettario do not charge IVA. The regime applies up to 85,000 euros of revenue; exceeding 100,000 in a year ends it immediately. [CHECK]

### Ireland
Registration thresholds of 42,500 euros for services and 85,000 euros for goods. [CHECK]

### Is the exemption worth it?
- **Worth it** when most clients are private persons or businesses that cannot reclaim VAT (clinics, banks, insurers, small exempt businesses): your price is effectively lower than a VAT-registered competitor's.
- **Not worth it** when most clients are VAT-registered businesses, which reclaim your VAT anyway, and when you have significant costs with VAT on them (equipment, software, coworking) that you could otherwise deduct. A freelancer buying a 3,000 euro laptop forgoes 500 to 600 euros of deductible VAT on it.
- Voluntary registration is possible in all these countries, sometimes with a lock-in (Germany five years, Portugal five years). [CHECK]

## vat.exempt-traps: The traps of being VAT-exempt
Load when: Kleinunternehmer reverse charge on purchases, small business exemption foreign software VAT, Google Ads invoice reverse charge, Adobe invoice reverse charge, franchise en base achat services UE, crossed VAT threshold mid year, VAT exempt freelancer EU client
Depends on: country, vat_status
Links: [[vat.small-business]] [[vat.reverse-charge]] [[vat.consumers-oss]]

Being VAT-exempt at home does not make VAT disappear. These are the cases where exempt freelancers get letters from the tax office.

### Trap 1: buying services from other EU countries
When you buy business services from a supplier in another EU country (ad platforms, design software, cloud hosting, stock libraries billed from Ireland, the Netherlands or Luxembourg), the place of supply is your country, and you, as a business, owe the VAT through the reverse charge. As an exempt freelancer you cannot deduct it. So you must register for an intra-EU VAT number, declare that VAT and pay it.

France states it plainly: a business under the franchise that buys services from an EU supplier must self-assess French VAT whatever the amount and must request an intra-EU number. Germany works the same way for Kleinunternehmer receiving services under § 13b. [CHECK]

In practice: a German Kleinunternehmer spending 300 euros a month on online ads billed from Ireland owes about 57 euros a month of German VAT on those ads, without deduction. Not declaring it is a common audit finding a few years later, with interest.

### Trap 2: selling to EU business clients
Reverse-charge invoices to EU business clients need your intra-EU VAT number. Exempt freelancers often do not have one and send invoices that look like domestic exempt invoices to a foreign company. Apply for the intra-EU number (in Germany the USt-IdNr from the federal tax office, in France the TVA intracommunautaire from your tax office) before the first cross-border invoice. The client's accountant will ask for it anyway.

### Trap 3: crossing the limit mid-year
In Germany, the invoice that takes you over 100,000 euros is already taxable. In France, crossing 41,250 euros for services makes VAT due from that day. If you invoiced that client without VAT, you now owe the VAT out of your fee unless your contract lets you add it. Two habits prevent this:
- Track year-to-date turnover monthly against your limit.
- Put a clause in every contract: "Prices are net of VAT. If VAT becomes chargeable, it will be added at the applicable rate."

### Trap 4: B2C digital sales across borders
Above 10,000 euros a year of cross-border e-service sales to private EU buyers, destination-country VAT applies even if you are exempt at home (see [[vat.consumers-oss]]).

### Trap 5: the Dutch three-year lock
Leaving the KOR, including by crossing 20,000 euros, blocks re-entry for three years. If you are near the limit, think twice before joining for a single year. [CHECK]

### Trap 6: input VAT on a big purchase before registering
If you plan to register for VAT soon (because you expect to cross the limit), time large equipment purchases after registration where possible, so you can deduct the VAT. Some countries allow limited recovery of VAT on assets bought shortly before registration; others do not. [CHECK]

### Worked example
A French micro-entrepreneur designer under the franchise spent about 2,000 euros a year on software and ads billed by Irish entities, never declared. An audit covering three years asked for French VAT of 20% on those purchases, about 1,200 euros, plus interest. Since then she has an intra-EU VAT number, declares the reverse-charged VAT on her purchases on the simplified return, and budgets for it as a cost.

## vat.cross-border-sme: Using another country's small-business exemption
Load when: EU SME scheme 2025, cross border small business exemption, EX VAT number, use German Kleinunternehmer in another country, 100000 euro EU turnover limit, small business scheme other member state
Depends on: country, vat_status
Links: [[vat.small-business]] [[vat.exempt-traps]]

Since 1 January 2025, an EU directive lets a small business established in one member state use the small-business VAT exemption of another member state, where it would otherwise have to register for VAT there. This matters for freelancers who supply services that are taxed in another country, for example local services performed physically abroad, property-related services or events, where the reverse charge does not apply.

### Conditions
- Your total turnover across the whole EU must not exceed 100,000 euros in the previous year and the current year.
- Your turnover in the other country must stay under that country's own threshold.
- You notify your home tax office in advance, listing the countries where you want to use the exemption and your turnover per country.
- You receive an identification number with the suffix EX for this purpose.
- You file a quarterly report to your home tax office with turnover per member state, within one month after each quarter.

### When it helps
- A Belgian photographer who regularly shoots weddings in France for French private clients: the service is performed in France and taxed there, so without the scheme she would need a French VAT registration. With it, she can use the French franchise if her French turnover stays under the French limits and her total EU turnover under 100,000 euros.
- A freelancer giving in-person workshops in several countries to private participants.

### When it does not matter
Most remote B2B freelance work does not need this scheme at all: B2B services to EU clients are already handled by the reverse charge, and B2C remote services under the general rule are taxed in your own country.

### Practical notes
- Not every country implemented the scheme on time; check that the target country accepts it before relying on it. [CHECK]
- Crossing 100,000 euros of EU turnover ends the cross-border exemption immediately.
- Keep turnover per country in your bookkeeping from the start; the quarterly report asks for it.
- The scheme is optional; if your activity in another country grows, normal registration there may become simpler.

### Worked example
A Portuguese yoga teacher led retreats in Spain for private participants, about 9,000 euros a year, with total EU turnover of about 40,000. Spain has no general exemption for its own residents, and as of late 2026 the question was whether Spain offered the exemption to non-residents under the directive. If the destination country does not offer a small-business exemption, the cross-border scheme cannot create one; she registered for IVA in Spain for the retreats. [CHECK]

## invoice.required-fields: What an invoice must show
Load when: what must be on an invoice, invoice requirements EU, mandatory invoice details, invoice checklist freelancer, invoice template fields, legal invoice requirements, VAT invoice contents
Depends on: country, vat_status
Links: [[vat.reverse-charge]] [[invoice.numbering-corrections]] [[invoice.currency]]

The EU VAT Directive (Article 226) sets the common list. Countries add their own extras. A full invoice shows:

### The common EU list
1. Date of issue.
2. A unique sequential number.
3. Your VAT number (and the client's VAT number for reverse-charge and intra-EU invoices).
4. Your full name or business name and address, and the client's.
5. Quantity and nature of the services: a real description, not "services".
6. The date the service was completed or the period it covers, if different from the invoice date.
7. The taxable amount per VAT rate, the unit price excluding VAT, and any discounts.
8. The VAT rate applied.
9. The VAT amount payable, in the currency of your country (see [[invoice.currency]]).
10. Where no VAT is charged, the reason: the exemption article, "reverse charge", or the place-of-supply note.

### National extras I see most often
- **Germany**: your Steuernummer or USt-IdNr; the exemption sentence for Kleinunternehmer.
- **France**: payment due date, the late-payment interest rate, and the 40 euro fixed recovery indemnity must be printed on B2B invoices, as must the SIREN or SIRET number; micro-entrepreneurs add "Dispensé d'immatriculation" wording where it applies, and "TVA non applicable, art. 293 B du CGI" under the franchise. Missing mentions can be fined per invoice. [CHECK]
- **Spain**: your NIF, and for professionals invoicing Spanish businesses, the IRPF withholding line (usually 15%, 7% in the first years of activity). [CHECK]
- **Italy**: e-invoices through the SDI system for domestic B2B and B2C, with the regime code; forfettari add the stamp duty of 2 euros on invoices above 77.47 euros without VAT. [CHECK]
- **Netherlands**: KvK number on invoices, and for KOR users a note that BTW is not charged.
- **Belgium**: since 2026, domestic B2B invoices must be structured e-invoices (see [[invoice.e-invoicing]]).

### Invoice versus quote versus pro forma
A quote and a pro forma invoice are not invoices: no VAT is due on them and they do not use your invoice number sequence. Issue the real invoice when the service is done or when a payment on account is received (in many countries a deposit triggers VAT when received).

### When to issue
- Domestic: within your country's deadline, often immediately or within days to a month.
- Intra-EU B2B services: by the 15th of the month after completion.
- Ongoing retainers: monthly invoices for each period.

### Design habits that get you paid faster
- Put the amount due, the due date and the payment details at the top, not only at the bottom.
- Include the client's purchase order number if they use one; large companies reject invoices without it and do not tell you for weeks.
- One invoice per project or per month, not one for every small task.
- Send to the accounts payable address, not only your contact.

## invoice.numbering-corrections: Numbering, mistakes and credit notes
Load when: invoice numbering rules, gap in invoice numbers, correct an invoice, cancel an invoice, credit note, wrong amount on invoice, invoice sent to wrong client, can I edit an issued invoice
Depends on: country
Links: [[invoice.required-fields]] [[invoice.e-invoicing]]

### Numbering
- One continuous sequence, or several clearly separated sequences (for example one per year with a prefix: 2026-001, 2026-002), with no gaps and no duplicates.
- Separate series are allowed in most countries if each is continuous, for example one for credit notes, one per business line.
- A gap is the first thing an auditor asks about, because it can hide an unrecorded invoice. If a number was skipped by accident, keep a short written note explaining it.
- Do not restart at 1 for each client; client-based numbering creates duplicates across clients.

### Never edit an issued invoice
Once sent, an invoice is a tax document. To correct it:
1. Issue a **credit note** (Gutschrift is the wrong word in Germany: there it means self-billing; the correct term is Stornorechnung or Rechnungskorrektur) referencing the original invoice number and date, cancelling it in full or for the wrong part.
2. Issue a **new invoice** with a new number and the correct details.

Small formal errors (a typo in the address, a missing mention) can in several countries be fixed with a corrective document that references the original, without cancelling the amount. Wrong amounts, wrong VAT treatment or the wrong client always need a credit note and a new invoice. [CHECK]

### Wrong VAT charged
- Charged VAT that was not due (for example VAT on a reverse-charge invoice): in most countries you owe that VAT anyway until you correct the invoice. Issue a credit note and a new invoice without VAT.
- Did not charge VAT that was due: you owe it. If the contract says prices are net of VAT, issue a correction and bill the client the VAT; otherwise it comes out of your fee.

### Discounts after the fact
A discount agreed after invoicing goes on a credit note for the discount amount, with the VAT adjusted, not on a new lower invoice.

### Bad debts
If a client never pays, the VAT you declared on that invoice can usually be recovered, but each country has its own conditions (insolvency proceedings, a minimum time overdue, formal steps). Keep proof of every chasing step. [CHECK]

### Worked example
An Italian freelancer sent an invoice with 22% IVA to a client in Germany. The client's accountant rejected it: B2B service to another EU country, so reverse charge. The fix was a credit note cancelling the whole invoice, then a new invoice with no IVA, "inversione contabile", both VAT numbers, and an entry in the EC Sales List. Both documents went through the SDI system, as all her invoices do.

## invoice.e-invoicing: E-invoicing deadlines by country
Load when: e-invoicing mandatory, e-invoice freelancer, E-Rechnung Pflicht, facturation électronique 2026, Peppol Belgium, Verifactu, KSeF Poland, XRechnung ZUGFeRD, is PDF invoice still allowed
Depends on: country
Links: [[invoice.required-fields]] [[invoice.numbering-corrections]]

A PDF sent by email is no longer an invoice everywhere. Structured e-invoices (machine-readable XML, sometimes through a government platform) are becoming mandatory country by country for domestic B2B invoices. Dates checked late 2026. [CHECK]

### Germany
- Since 1 January 2025: every business must be able to receive structured e-invoices (XRechnung or ZUGFeRD) from other German businesses.
- From 1 January 2027: businesses with prior-year turnover above 800,000 euros must issue them for domestic B2B.
- From 1 January 2028: all businesses must issue them for domestic B2B.
- Kleinunternehmer are exempt from the obligation to issue, but must still be able to receive.
- Invoices to private persons and to foreign clients are not covered.
For a freelancer, a ZUGFeRD invoice (a PDF with the XML embedded) is the easiest path: it still looks like a normal PDF to the client.

### France
- From 1 September 2026: all businesses must be able to receive electronic invoices through an approved platform.
- From 1 September 2027: small businesses and micro-entrepreneurs must issue them for domestic B2B, plus e-reporting of B2C and international transactions.
Choose an approved platform before that date; many invoicing tools for freelancers connect to one.

### Belgium
Since 1 January 2026, structured e-invoices via the Peppol network are mandatory for domestic B2B invoices between Belgian VAT-registered businesses, and franchise businesses invoicing Belgian VAT-registered customers are covered too.

### Italy
Mandatory e-invoicing through the SDI exchange system for domestic B2B and B2C since 2019, extended to forfettari since 2024. Foreign clients are reported too.

### Spain
- Verifactu (certified invoicing software that records each invoice and can send it to the tax agency) is postponed: 1 January 2027 for companies, 1 July 2027 for autónomos.
- A separate B2B e-invoicing obligation is planned but its detailed regulation and dates are still pending.

### Poland
KSeF, the national e-invoicing system, became mandatory in 2026 in phases: February for the largest businesses, April for others, with some relief for the smallest invoicers until 2027.

### EU-wide
The VAT in the Digital Age package brings digital reporting for intra-EU B2B transactions from 1 July 2030. Until then, cross-border invoices to EU clients can stay as PDFs unless the client asks otherwise.

### What I tell freelancers to do now
Pick an invoicing tool that can output the formats your country requires (XRechnung or ZUGFeRD in Germany, Factur-X in France, Peppol in Belgium) and keep numbering inside that tool. Migrating mid-year is where numbering gaps and duplicate invoices appear.

## invoice.currency: Invoicing in another currency
Load when: invoice in dollars, foreign currency invoice VAT, exchange rate invoice, invoice in USD or GBP, which exchange rate to use, currency conversion fees, get paid in dollars EU freelancer
Depends on: country
Links: [[invoice.required-fields]] [[vat.non-eu-clients]]

### What the law requires
You can invoice in any currency. If VAT is charged, the VAT amount must also be shown in your country's currency (Article 230 of the VAT Directive), converted at the rate your country accepts: usually the ECB reference rate or your national central bank rate on the date VAT becomes due, or the customs rate in some countries. For invoices without VAT (reverse charge, outside the EU), many countries still expect the euro value in your books, and showing it on the invoice saves work at year end.

### Which rate to use in your books
- Record the income at the rate on the invoice date (or the date of supply), using one source consistently: the ECB daily reference rate is the simplest choice.
- When the money arrives, the euro amount will be different. The difference is an exchange gain or loss, booked as such, not a change to the invoice.
- For cash-basis bookkeeping (common for small freelancers in Germany with the EÜR, and for micro-entrepreneurs in France), what counts is the euro amount actually received.

### Who carries the currency risk
If you invoice in dollars, you carry the risk. Over a 30-day payment term, the dollar-euro rate commonly moves 1 to 3%, sometimes more. For long contracts, either invoice in euros or agree on a review clause: "Rates are reviewed if the exchange rate moves more than 5% from the contract date."

### Fees eat more than rates
Bank wires in dollars can lose 2 to 4% in conversion margins and intermediary fees. Multi-currency accounts with local receiving details (a US account number and routing number for US clients, a UK sort code for UK clients) let clients pay you as a domestic transfer, and conversion at near mid-market rates usually costs well under 1%. Platforms like PayPal often cost 3 to 5% all in on currency conversion; fine for small amounts, expensive for retainers.

### Practical invoice layout for a US client
- Amount in USD, as agreed.
- "Equivalent: EUR X at ECB rate of [date]" in a line below, for your records.
- No VAT, place-of-supply note.
- Payment details for your USD receiving account.

### Worked example
An Irish copywriter invoiced a London agency 4,000 pounds a month by international wire to her euro account. Each payment lost about 110 euros to the bank's conversion margin and fees. Opening a multi-currency account with UK receiving details cut the cost to about 15 euros a month, roughly 1,100 euros a year saved, without changing anything for the client.

## pay.terms-deposits: Payment terms, deposits and rush fees
Load when: payment terms for freelancers, 14 or 30 days, net 30, deposit for new client, upfront payment, milestone payments, rush fee, retainer terms, what to put in freelance contract payment
Links: [[pay.late]] [[invoice.required-fields]]

Payment terms are part of your price. A 60-day term on a 10,000 euro project is an interest-free loan to your client.

### Default terms I use
- **New clients**: 14 days, with a deposit.
- **Established clients**: 14 to 30 days.
- **Large companies with fixed 45 to 60-day cycles**: accept if you must, but price it in, and get a purchase order number before starting.

In B2B, EU law caps agreed payment terms at 60 days unless explicitly agreed and not grossly unfair to you; the default when nothing is agreed is 30 days. The Netherlands caps terms at 30 days when a large company buys from a small business. [CHECK]

### Deposits and milestones
- **Small projects (under about 2,000 euros)**: 50% up front, 50% on delivery.
- **Larger projects**: 30 to 50% up front, then milestones tied to deliverables, with the last payment no more than 20 to 30% of the total.
- **Ongoing work**: monthly retainers invoiced at the start of the month, not the end.
- Work does not start until the deposit arrives. Say so in the contract and stick to it; the clients who argue about a deposit are disproportionately the ones who pay late.

A deposit invoice is a real invoice in most EU countries: VAT is due when the payment on account is received, so issue a proper invoice for it and deduct it on the final invoice.

### Rush and out-of-hours fees
A practice I recommend: urgent requests (delivery within 48 hours, or anything that displaces scheduled work) carry a surcharge of 25 to 50%, with a minimum of 2 billable hours. Work requested outside your stated business hours carries a similar surcharge. Clients with real emergencies pay it; clients without real emergencies reschedule.

### Contract clauses that save you
- Prices exclusive of VAT, with VAT added if it applies.
- Payment term, method, and the statutory late interest and recovery costs (see [[pay.late]]).
- Ownership or licence of the work passes on full payment. This is your strongest lever with a client using your work without paying.
- Kill fee: if the client cancels, they pay for work done plus a percentage (often 25 to 50%) of the remaining fee.
- Governing law: yours. Without a clause, EU rules usually point to the supplier's country for services anyway, but writing it down removes the argument.

### Worked example
A designer billed a new client 6,000 euros on 30-day terms after delivery. The client paid on day 74. Next contract: 40% deposit, 30% at design approval, 30% on delivery, 14 days each. The same client paid every invoice within 10 days because each milestone unlocked the next step they wanted.

## pay.late: Late payment: interest, the 40 euro fee and chasing
Load when: client not paying invoice, late payment interest, how to chase unpaid invoice, 40 euro late payment fee, statutory interest EU, overdue invoice reminder, small claims freelancer, European payment order
Depends on: country
Links: [[pay.terms-deposits]] [[invoice.numbering-corrections]]

### What EU law gives you for B2B invoices
The Late Payment Directive (2011/7/EU) applies in every EU country:
- **Statutory interest** runs automatically from the day after the due date, with no reminder needed in most countries. The floor is the ECB reference rate plus 8 percentage points.
- **A fixed 40 euro recovery fee** per late invoice, owed automatically. The EU Court of Justice confirmed in 2022 that it applies to each late invoice, not once per client.
- Actual recovery costs above 40 euros can be claimed with proof.

For the second half of 2026, with the ECB reference rate at 2.40%: France 12.40% (ECB plus 10), Germany 10.52% (its own base rate of 1.52% plus 9), Belgium 10.50% (ECB plus 8, rounded up to the half point), Spain, Portugal and the Netherlands 10.40%. The rates reset every 1 January and 1 July. [CHECK]

Whose rate applies on a cross-border invoice: the law that governs the contract. Without a clause, that is normally the supplier's country for services.

### Calculating it
Interest = amount x annual rate x days late / 365.
A 5,000 euro invoice paid 45 days late at 10.40% gives 5,000 x 0.104 x 45 / 365 = about 64 euros, plus the 40 euro fee: about 104 euros.

### My chasing sequence
1. **3 days before the due date**: a friendly heads-up with the invoice attached. Catches invoices sitting in the wrong inbox.
2. **Day 1 overdue**: polite reminder, invoice attached, ask whether anything is missing (PO number, supplier registration).
3. **Day 7**: firmer note to your contact and accounts payable, asking for a payment date.
4. **Day 14**: phone call. Ask directly: "When will this be paid?" Write down the answer and confirm by email.
5. **Day 21 to 30**: formal notice: amount, original due date, statutory interest accrued and the 40 euro fee, a final payment date 7 to 10 days away, and the next step (court claim or collection). Stop further work for that client until paid.
6. **After that**: court or collection.

Keep every message in writing. A client who answers "we know, we will pay when we can" has just acknowledged the debt, which makes any claim straightforward.

### Legal routes that are cheaper than people think
- **National small claims and payment-order procedures**: Germany's Mahnverfahren (online, fees from about 36 euros for small claims), France's injonction de payer, the Dutch and Belgian equivalents. Most undisputed invoices end at the first official letter.
- **European Small Claims Procedure** for cross-border claims up to 5,000 euros: a standard form, mostly written, no lawyer needed.
- **European Payment Order** for undisputed cross-border claims of any amount.
[CHECK] Fees and limits.

### Using the work
If your contract says rights to the work pass on full payment, a client using your work without paying is using it without a licence. A calm sentence saying so usually moves the invoice to the top of the pile.

### Prevention beats chasing
Deposits, short terms, stopping work at 14 days overdue, and invoicing the right address with the right PO number solve most late payments before they start (see [[pay.terms-deposits]]).

## tax.set-aside: How much to put aside
Load when: how much to save for taxes freelancer, percentage to set aside, tax reserve, freelancer tax savings account, how much tax will I pay freelancing, VAT money set aside, first year freelance taxes
Depends on: country, vat_status
Links: [[tax.prepayments]] [[tax.country-notes]]

The freelancers who get into trouble are rarely the ones who earn too little. They are the ones who spent the VAT and the tax money in the year they earned it.

### The three-account system
1. **Income account**: every client payment lands here.
2. **VAT account**: the moment a payment arrives, move the full VAT amount here. It was never yours. If you are VAT-registered at 20 to 21%, that is about a sixth of every gross payment.
3. **Tax account**: move a fixed percentage of the net (after VAT) amount here for income tax and social contributions.
Then pay yourself a regular amount from what is left.

### What percentage
Without a calculation, these are the ranges I start from for freelancers with a solid income (roughly 40,000 to 90,000 euros of profit), covering income tax plus social and health contributions. [CHECK] They vary with family situation, region and deductions:
- **Germany**: 35 to 45% of profit if you also pay your own statutory health and long-term care insurance; 30 to 40% with private insurance paid separately.
- **France, micro-entrepreneur**: social contributions around 21 to 26% of turnover depending on the activity, plus income tax: 25 to 30% of turnover is a safe reserve. With the optional flat income-tax payment, the total is fixed and known each month.
- **Netherlands**: 30 to 40% of profit, lower in the first years with the starter deductions.
- **Spain**: the monthly autónomo quota plus 20 to 30% of profit for IRPF; less if clients already withhold 15% on your invoices.
- **Italy, forfettario**: the flat tax (5% or 15%) and INPS contributions on 78% of revenue for most professionals: roughly 30 to 35% of revenue in the standard 15% case.
- **Portugal**: 25 to 35% of revenue under the simplified regime at higher incomes.
- **Ireland**: 35 to 45% of profit above the lower bands.

### First year
Put aside more, not less: your first tax bill may arrive together with a prepayment for the next year (see [[tax.prepayments]]). For the first 12 months, I recommend the top of your country's range plus 5 points, then adjust once you see the real assessment.

### Turn it into a calculation
After the first quarter, do a rough calculation: expected annual profit, your country's tax and contribution rates, and what you have already paid. Adjust the percentage. A quarterly 30-minute check prevents the April panic.

### Worked example
A German freelance developer with statutory health insurance invoiced 7,000 euros net plus 19% VAT (8,330 gross) a month. On each payment: 1,330 into the account for VAT, 40% of 7,000 (2,800) to the tax account, and the rest to living costs. After year one, the tax assessment plus the first quarterly prepayment came to 23,500 euros; the account held 33,600. He lowered the rate to 35% and kept the difference as a buffer.

## tax.prepayments: Prepayments and the second-year shock
Load when: tax prepayments freelancer, second year tax shock, Vorauszahlungen, acompte impôt, pagos fraccionados modelo 130, voorlopige aanslag, preliminary tax Ireland, why is my tax bill so high second year
Depends on: country
Links: [[tax.set-aside]] [[tax.country-notes]]

The classic shock: in year two, the first full tax bill arrives for year one, and at the same time the tax office asks for prepayments for year two based on year one's income. You pay roughly two years of tax within a few months.

### How it works in the main countries [CHECK]
- **Germany**: after the first assessment, the Finanzamt sets quarterly income-tax prepayments (Vorauszahlungen) due 10 March, 10 June, 10 September and 10 December, based on your last assessed profit. Statutory health insurance for the self-employed also adjusts its monthly contribution to your assessed income, often with a back-payment for the past period.
- **France**: for micro-entrepreneurs who chose the flat payment option (versement libératoire), income tax is paid with each monthly or quarterly declaration of turnover, so there is no shock. Others pay through the withholding system with monthly or quarterly instalments (acomptes) calculated from the last return, adjustable online.
- **Spain**: quarterly instalments with modelo 130 (20% of net profit year to date, minus withholdings and previous instalments), unless at least 70% of your income already had IRPF withheld by clients. VAT quarterly with modelo 303.
- **Netherlands**: the tax office sends a provisional assessment for the current year that you pay in monthly instalments; you can request it yourself and adjust it when income changes.
- **Italy**: the balance for the past year plus two advance payments (acconti) for the current year, due in June and November; in the first year of activity there are no advances, so year two carries the balance and the advances together.
- **Ireland**: preliminary tax for the current year is due by 31 October together with the balance for the previous year; it must be at least 90% of this year's liability or 100% of last year's.
- **Portugal**: three advance payments (pagamentos por conta) in July, September and December for those under the simplified regime above small amounts.

### What to do
1. **Know your number in advance.** In month 9 to 10 of year one, estimate year one's tax and the prepayments that will follow. Both should come out of the tax account (see [[tax.set-aside]]).
2. **Ask for prepayments to be adjusted** when income drops. In Germany, the Netherlands, Spain and France you can request lower prepayments with a short explanation and a projection. Paying prepayments on income you no longer have only creates a refund a year later.
3. **Ask for prepayments to be increased** when income jumps, if you want to avoid a large balance plus interest later. Germany charges interest on late assessments after a waiting period. [CHECK]
4. **Plan liquidity for the overlap months** (in Italy, June and November; in Ireland, October; in Germany, the month after the first assessment).

### Worked example
An Italian freelance translator in the forfettario regime earned 50,000 euros in her first full year. Nothing was due during that year. The following June she owed the balance for year one plus the first advance for year two, and the second advance in November: about 11,000 euros in five months, against a tax account she had been filling at only 10%. She covered it with a short instalment plan. Now she sets aside 33% of every payment and has no surprises.

## tax.country-notes: Freelance regimes in the main EU countries
Load when: freelancer tax Germany, micro-entrepreneur France, autónomo Spain, regime forfettario Italy, ZZP Netherlands, freelancer Portugal, sole trader Ireland, which freelance status, social contributions self employed EU
Depends on: country
Links: [[tax.set-aside]] [[tax.prepayments]] [[vat.small-business]]

A compact map of the regimes I meet most. Rates and thresholds change almost every budget; all figures are approximate and [CHECK] as of late 2026.

### Germany: Freiberufler or Gewerbetreibender
- Liberal professions (designers, developers in many cases, writers, consultants with certain profiles) are Freiberufler: no trade tax and no trade registration. Others register a trade and pay trade tax above an allowance of 24,500 euros of profit. Whether software development is a Freiberuf depends on the work; ask the Finanzamt via the start-up questionnaire.
- Income tax progressive up to 42% (45% at very high incomes); a basic allowance of about 12,000 euros.
- Health and long-term care insurance: statutory insurance for the self-employed costs about 18 to 20% of income up to a ceiling, with a minimum contribution base, or private insurance.
- Simple cash-basis profit statement (EÜR) for most freelancers.

### France: micro-entrepreneur
- Turnover caps for the micro regime: about 77,700 euros for services and 188,700 euros for goods sales (figures updated periodically).
- Social contributions as a percentage of turnover, roughly 21 to 26% for service activities, declared monthly or quarterly.
- Optional flat income tax payment of 1 to 2.2% of turnover if household income is below a limit.
- No expense deductions: the tax uses a flat allowance (34% for BNC, 50% for service BIC). If real costs are high, the régime réel can be better.

### Spain: autónomo
- Monthly social security quota based on real net income bands, from roughly 200 to 590 euros a month, with a reduced flat rate of about 80 euros a month for the first 12 months for new autónomos.
- IRPF: professionals invoicing Spanish businesses have 15% withheld by the client (7% in the year of starting and the two following years).
- Quarterly modelo 303 (IVA) and 130 (IRPF instalments); modelo 349 for EU clients.

### Italy: regime forfettario
- Up to 85,000 euros of revenue; taxable income is revenue times a fixed coefficient (78% for most professionals).
- Flat substitute tax of 15%, or 5% for the first five years for genuinely new activities.
- INPS gestione separata contributions of about 26% on the taxable base for professionals without a professional fund.
- No IVA charged; e-invoicing mandatory.

### Netherlands: ZZP (eenmanszaak)
- Entrepreneur deductions depend on meeting the hours criterion of 1,225 hours a year: the self-employed deduction (zelfstandigenaftrek), which has been cut sharply, to 1,200 euros in 2026, and the SME profit exemption.
- Box 1 income tax, roughly 36 to 49.5%.
- No mandatory disability insurance yet; a mandatory scheme for the self-employed is planned for later years.

### Portugal: trabalhador independente
- Simplified regime: 75% of service income is taxable, at progressive rates.
- Social security of 21.4% on 70% of relevant income, declared quarterly; exemption in the first 12 months.
- IVA exemption up to 15,000 euros.

### Ireland: sole trader
- Income tax at 20% and 40%, plus USC and PRSI of 4% on self-employment income.
- Self-assessment with preliminary tax by 31 October.
- VAT registration above 42,500 euros for services.

### Belgium: zelfstandige or indépendant
- Social contributions of about 20.5% of net professional income, paid quarterly provisionally.
- Progressive income tax up to 50%.

## expenses.what-counts: Expenses, equipment and the home office
Load when: what can I deduct as a freelancer, business expenses freelancer, home office deduction, laptop tax deduction, depreciation equipment, deduct phone and internet, meals deductible, coworking costs deductible
Depends on: country, vat_status
Links: [[records.retention]] [[tax.set-aside]]

The general test everywhere: the cost must be incurred for the business. Mixed private and business costs can usually be deducted for the business share, if you can show a reasonable split.

### Usually deductible in full
- Software subscriptions, hosting, domains, tools.
- Coworking membership.
- Professional insurance, accountant fees, bank fees for the business account.
- Training directly related to your current work.
- Travel to clients: transport, accommodation, and meals while travelling, within national limits.
- Advertising, portfolio sites, platform fees.

### Usually deductible in part
- **Phone and internet** used for both: deduct the business share, often 50 to 80%, with a rough usage note. Some countries accept a fixed share without proof up to a small amount. [CHECK]
- **Car**: business share by logbook or by a flat per-kilometre rate (Germany 0.30 euros per km for business trips; France and others publish their own scales). [CHECK]

### Equipment and depreciation
Larger purchases are spread over their useful life, but most countries allow immediate expensing of low-value items:
- **Germany**: assets up to 800 euros net can be expensed at once; computers and software can be written off in one year under a special rule since 2021.
- **France, Spain, Italy and others**: small-item limits vary, roughly 500 to 1,000 euros; above that, depreciation over 3 to 5 years for computers.
- In the French micro regime, none of this matters: there are no real expense deductions, only the flat allowance.
[CHECK]

### Home office
- **Germany**: a flat daily allowance of 6 euros per day worked from home, up to 1,260 euros a year; or full room costs if the room is the centre of your professional activity. [CHECK]
- **Netherlands**: home office costs are only deductible in narrow cases (a separate space with its own entrance or used by others); most freelancers cannot deduct rent. Equipment, furniture and utilities for the workspace have their own rules. [CHECK]
- **Spain**: for autónomos working from home, a share of the home's supplies (30% of the business-use percentage of the home) and the proportional share of property costs if declared. [CHECK]
- **France**: under the régime réel, a share of rent and utilities pro rata to the surface used.

### Usually not deductible
Everyday clothing (even if you only wear it to meetings), regular meals at your desk, commuting to a fixed workplace in some countries, fines, and gifts above small limits.

### VAT on expenses
If you are VAT-registered, you recover the VAT on business purchases only with a proper invoice in the business name (with your VAT number for larger amounts). A card receipt for a 1,200 euro laptop is not enough in most countries. If you are under a small-business exemption, you recover nothing, so compare prices including VAT.

### Habit that pays
A separate business bank account and card, every receipt photographed the day you pay, and a monthly 30-minute session to match them. Most lost deductions are not disallowed ones; they are ones nobody could find a receipt for.

## records.retention: What to keep and for how long
Load when: how long to keep invoices, record retention freelancer, how long keep receipts, document retention period EU, digital copies of receipts, GoBD, can I throw away old invoices
Depends on: country
Links: [[expenses.what-counts]] [[invoice.numbering-corrections]]

### What to keep
- Every invoice you issue and receive, including credit notes.
- Bank statements for the business account.
- Contracts, purchase orders and the emails that change scope or price.
- VAT returns, EC Sales Lists, OSS returns and the proofs behind them: VIES checks, customer location evidence for digital sales.
- Tax returns and assessments, and the calculations behind them.
- Logbooks and usage notes for mixed-use items.
- Asset register for depreciated equipment.

### How long [CHECK]
- **Germany**: 8 years for invoices and accounting vouchers since 1 January 2025 (previously 10); 10 years for books, annual accounts and records of the cash-basis profit calculation. The 8-year rule applies to vouchers whose old 10-year period was still running.
- **France**: 6 years for tax purposes, 10 years for accounting records under commercial law.
- **Spain**: at least 4 years for tax (the limitation period), 6 years under commercial law.
- **Italy**: 10 years.
- **Netherlands**: 7 years for the basic records (10 for property data).
- **Belgium**: 10 years for accounting and VAT records.
- **Portugal**: 10 years.
- **Ireland**: 6 years.
For safety I keep everything for 10 years; storage costs almost nothing.

### Digital copies
Digital storage is accepted everywhere if the copy is complete, readable and unchanged. Germany has detailed rules (GoBD): e-invoices must be kept in their original electronic format, not only as a printout, and your process for scanning paper receipts should be written down in a short procedure note. Structured e-invoices (XML) must be kept as the XML, not just the human-readable view.

### File naming that survives an audit
A folder per year, subfolders for issued invoices, received invoices, bank, tax returns and contracts. Name files with the date in year-month-day order, the counterparty and the document number, so a list sorts chronologically. Back up to a second location.

### When you stop freelancing
The retention periods keep running after you close the business. Export everything from your invoicing and bookkeeping tools before cancelling subscriptions; some tools delete data soon after an account closes.

### Worked example
A German freelancer was asked, in a 2026 audit, for receipts from 2020. The 2020 vouchers were still within the transitional rules. Because she had a yearly folder export from her bookkeeping tool, she sent everything in a day. A colleague who had relied on the tool's online archive found his old account had been deleted when he switched tools; the auditor estimated his expenses, lower than the real figure.

## accountant.when: When an accountant pays for itself
Load when: do I need an accountant as a freelancer, when to hire an accountant, accountant cost freelancer, DIY taxes freelancer, tax adviser worth it, Steuerberater Kosten, expert-comptable micro-entrepreneur, gestor autónomo
Depends on: country
Links: [[tax.country-notes]] [[vat.exempt-traps]]

Plenty of freelancers do fine without an accountant for years. The trick is knowing the moments when one saves more than they cost.

### You can usually do it yourself when
- You have one status, one country, mostly domestic clients and simple expenses.
- You are in a flat regime with little room for judgement: French micro-entrepreneur, Italian forfettario, Portuguese simplified regime with low income.
- You use a decent invoicing and bookkeeping tool and keep records monthly.

### Get one, at least for a review, when
- **Your first year**, to set up the structure: chart of accounts, VAT setup, prepayment planning. One session or a first annual return often costs less than one avoidable mistake.
- **Cross-border work beyond simple reverse charge**: clients in several countries, digital products to private persons, work performed physically abroad.
- **Profit passing roughly 60,000 to 80,000 euros a year**, where structure questions start to matter (company versus sole trader, pension contributions, timing of investments).
- **You are moving country** or working from another country for months. Tax residence and social security questions are where the expensive mistakes live.
- **A letter from the tax office** that you do not fully understand.
- **Hiring help** (subcontractors in other countries, a first employee).

### Typical costs [CHECK]
- Germany: an annual EÜR and income tax return for a freelancer typically costs about 800 to 2,500 euros a year with a Steuerberater, more with monthly bookkeeping.
- France: an expert-comptable for a régime réel freelancer, roughly 1,000 to 2,500 euros a year; online firms for micro-entrepreneurs much less.
- Spain: a gestoría for an autónomo, often 40 to 100 euros a month including quarterly filings.
- Netherlands: roughly 500 to 1,500 euros for an annual return for a ZZP.
- Online accounting services in most countries now cover simple freelancers for 20 to 60 euros a month.

### How to choose
- Ask for freelancers like you among their clients: same country, similar work, similar client mix.
- Ask how they handle VAT for EU clients and OSS. A blank look is a no.
- Agree on a fixed annual fee for a defined scope.
- Make sure you can export your own data at any time.

### Make the accountant cheaper
Hand over clean records: bank statements, all invoices issued and received matched to payments, and a short note of anything unusual. Accountants bill a lot of their time for sorting shoeboxes. A freelancer who sends tidy monthly records often pays half of what a shoebox client pays for the same return.
