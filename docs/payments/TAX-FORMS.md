# Tax forms from anonymous sellers: proposal

Status: proposal only, nothing built. The flow follows the founder's rule (14 Nov): sellers stay anonymous with their key and add their details only when they want to be paid. Written 14 Nov 2026. Prices were read on the providers' own pages that day and can change.

## The problem

Sellers are anonymous: a soul has a soul key, and we keep no name, email or country. That works until the first payout. A US LLC that pays people has to know who it pays:

- **US sellers** give a **W-9** (name and SSN or EIN). If we pay one $2,000 or more in a calendar year, we file a 1099. That threshold is for payments made from 1 January 2026; it was $600 before and moves with inflation from 2027. Without a valid TIN on a reportable payment, we must hold back 24% (backup withholding).
- **Everyone else** gives a **W-8BEN** (name, country, and optionally a treaty claim). It proves they aren't a US person, so a 1099 isn't due. It's valid for about three years.

We only need the form from sellers we're about to pay. Most souls will never reach the payout minimum, so their sellers stay anonymous for good.

## The flow, whichever option we pick

The rule is simple: a seller stays anonymous with nothing but their soul key, and gives their details only when they ask to be paid.

1. **Anonymous by default.** The soul page (`/key`) shows earnings and takes a USDC payout address, as it does today. It asks for no name, email or country.
2. **"Get paid" starts it.** When the seller presses **Get paid** (shown once something is ready to pay out and payouts are switched on), the page opens the first-payout step. Nothing is collected before that press.
3. **Tax form.** The seller picks "I'm a US person" (W-9) or "I'm not" (W-8BEN), then fills in and e-signs the form.
4. **Sanctions check.** The name and country from the form are screened against the OFAC lists. The payout address already gets screened. A hit, or a country under sanctions, marks the payout for the founder to review, and nothing is sent.
5. **Hold until both pass.** The payout stays held until the form is received and the check is clear. The page tells the seller which of the two is still open, in plain words. The payout run already refuses a soul without a received form (`no_tax_form`). A new `sanctions_pending` / `sanctions_hit` blocker would sit beside it.
6. **We keep status, not identity.** The server records the form type, received or rejected, the country, whether there's a treaty claim, the sanctions result and the dates. It never keeps the TIN. `tax_profiles` already holds the form type, status and date.
7. **Once is enough.** Later payouts reuse the form until it expires (a W-8BEN after about three years) or the seller says their details changed. `PUT /api/admin/tax/:soul_id` stays as the founder's manual override.

So we only ever hold the identities of people we actually pay, and only from the moment they asked.

## Options

### A. Hosted forms from a tax-form service (recommended): TaxBandits W-9/W-8 API

The seller fills in the form on the provider's hosted page or iframe. The provider keeps the signed form and the TIN, and calls our webhook when the form is submitted. Its webhook can leave out the raw TIN. The API supports a persistent link with our own reference on it (`?payeeref=`), for marketplaces where payees have no account with us.

- **What we'd build:** a **Get paid** route that hands the seller a link tagged with an opaque reference (a random token, not the soul id); a webhook route (`/api/webhooks/tax`) that checks the provider's signature and writes `tax_profiles` with the form and the sanctions result from the provider's verification bundle; the first-payout step on `/key`; and a few columns (`country`, `treaty`, `tin_match`, `sanctions`, `provider_ref`). About a day of work plus tests.
- **Cost (from taxbandits.com/pricing):**
  - Form requests: first 10 free, then $0.35 each.
  - Verification bundle: $0.50 a form (TIN check, OFAC sanctions check, treaty calculation). TIN matching alone is $0.35.
  - 1099 or 1042-S e-filing: $2.75 a form for the first 10, $1.75 for 11–100, and lower after that.
  - No monthly fee or minimum is listed.
- **Worked example:** 100 sellers reach a first payout in a year, and 10 US sellers cross $2,000. That's about $31.50 for requests, $50 for the bundle and $27.50 for filings: **roughly $110 a year**.
- **Good:** no SSNs on our servers, IRS-ready e-signature, and TIN and sanctions checks included. The same provider can file the year-end forms.
- **Watch:** check the API terms and the sandbox before building. Their docs don't say plainly where the signed PDF lives or how long they keep it.

### B. Our own form, encrypted so only the founder can read it

The page builds the W-9 or W-8BEN in the browser and encrypts it with the founder's public key. The server stores only the ciphertext in R2, and the founder decrypts it offline at payout time.

- **Cost:** $0 a month, about 2–3 days to build properly, plus manual TIN checks and filing (filing through any e-file service at about the same $1–3 a form).
- **Good:** no third party, and a database leak shows nothing.
- **Bad:** we design the e-signature and the IRS wording ourselves, and the founder handles each form by hand. If the private key is lost, every form is gone. It's a bigger legal surface for one person.

### C. A full payout platform: Trolley or Tipalti

They collect forms, check TINs, file 1099s and 1042-Ss, and handle EU DAC7 reporting too.

- **Cost:** quote only (Trolley lists "per-statement pricing" with no figures). They're built for companies with many payees, and usually charge a platform fee.
- **Fit:** their pages don't mention paying out in USDC, and we pay in USDC on Base. We'd use them for forms only and pay twice for overlap. It's worth a look if volume grows or EU reporting becomes a must.

### D. The accountant collects by email

The page asks for an email at first payout, and the accountant sends the forms. It costs nothing to build, but it costs the accountant's time for each seller and puts SSNs in email. It's fine for the first two or three payouts, not after that.

## Recommendation

Start with **A**. It keeps us anonymous by default, keeps SSNs off our servers, and costs about $100 a year at the volume we can expect. Use **D** by hand if a payout is due before A is built. Revisit **C** if we pass a few hundred paid sellers a year or EU sellers become a large share.

## Questions for the accountant before `PAYOUTS_ENABLED=true`

1. **Services or royalties?** If a seller's earnings count as personal services done abroad, a foreign seller's W-8BEN is enough: no withholding and no 1042-S. If they count as royalties for using know-how in the US, a foreign seller's pay may be US-source. Then 30% withholding and a 1042-S apply unless a treaty claim on the W-8BEN cuts it, and US sellers get a 1099-MISC from **$10**, not $2,000. This one answer decides whether the payout script needs withholding.
2. **Paying in USDC:** how to value and report payouts made in a stablecoin.
3. **EU DAC7:** whether a US marketplace with EU sellers has to register and report under the EU platform rules.
4. **Records:** how long to keep the form statuses, and whether the provider's copy is enough.

## Sources (read 14 Nov 2026)

- TaxBandits pricing: https://www.taxbandits.com/pricing/
- TaxBandits W-9/W-8 API use cases (hosted iframe, `payeeref`, webhooks): https://developer.taxbandits.com/docs/useCases
- 1099 thresholds by form and box, tax year 2026: https://developer.taxbandits.com/docs/Form1099/FilingThresholdsandDeadlines
- $2,000 threshold from 2026 and backup withholding: https://blog.taxbandits.com/?p=11889 and https://www.westerncpe.com/taxbyte/form-1099-reporting-thresholds-change-under-the-one-big-beautiful-bill-act/
- Foreign contractors and W-8BEN: https://www.taxesforexpats.com/articles/foreign-business/form-1099-for-foreign-contractors.html
- Trolley Tax: https://trolley.com/tax-tools
