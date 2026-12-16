# Full-program installment contract proposal

December 15, 2026. Review only. The objective remains launch of the full program with all approved 4/6/8-payment options. No public copy, financial code, activation flag or production setting changed.

## Prices and proposed allocation

Preserve paid-in-full tuition of **$1,997 early bird / $2,197 regular** and installment totals of **$2,297 / $2,497**. No additional fee is proposed.

**NEW, requiring Kate's approval:** identify the $300 price difference as an installment finance charge; apply the entire initial payment against cash tuition; permit penalty-free early payoff with an actuarial credit for unearned finance charges. These are proposed contract/accounting terms, not previously approved policies. Calling the difference a cash discount does not settle its financing treatment.

Under that allocation, these figures use the repository's exact payment rounding and regular monthly intervals. Final implementation must independently verify them against the accepted obligation and actual billing schedule.

| Offer | Cash price | Initial payment | Amount financed | Finance charge | APR | Total future payments | Total sale price |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Early, 4 | $1,997 | $574.25 | $1,422.75 | $300 | 122.55% | $1,722.75 | $2,297 |
| Early, 6 | $1,997 | $382.83 | $1,614.17 | $300 | 71.58% | $1,914.17 | $2,297 |
| Early, 8 | $1,997 | $287.13 | $1,709.87 | $300 | 50.55% | $2,009.87 | $2,297 |
| Regular, 4 | $2,197 | $624.25 | $1,572.75 | $300 | 111.17% | $1,872.75 | $2,497 |
| Regular, 6 | $2,197 | $416.17 | $1,780.83 | $300 | 65.10% | $2,080.83 | $2,497 |
| Regular, 8 | $2,197 | $312.13 | $1,884.87 | $300 | 46.02% | $2,184.87 | $2,497 |

"Total future payments" excludes the initial downpayment. The high APR reflects a $300 charge over 3, 5 or 7 future months. It is not $300 divided by the total tuition and is not a rate-law clearance.

## Exact selected-plan copy

The following is the early bird six-payment example. Substitute only server-verified selected-plan values for other choices. Show the financial block separately from curriculum/refund text, with APR and finance charge prominent. Keep the itemization separate from that block.

> **Your payment agreement**
>
> Seller: Be The Lightness Inc., 98 Medford Ave, Patchogue, NY 11772
>
> Student: [full name and residence or business mailing address]
>
> Agreement date: [date]. Agreement version: [version].
>
> **ANNUAL PERCENTAGE RATE: 71.58%**
> The annualized cost of paying over time.
>
> **FINANCE CHARGE: $300**
> The additional cost of this installment plan.
>
> **Amount financed: $1,614.17**
> The cash tuition remaining after your initial payment.
>
> **Total of payments: $1,914.17**
> The total of your five future monthly payments.
>
> **Total sale price: $2,297, including your $382.83 initial payment.**
>
> **Payment schedule**
> Initial payment: $382.83 when you complete enrollment.
> Payments 2 through 5: $382.83 each, monthly.
> Payment 6: $382.85, five months after the initial payment.
> [List each future calendar due date and amount using the timing treatment below.]
>
> Late fee: $0.
> Early payoff: No prepayment penalty. If you pay the full remaining balance early, you receive a credit for unearned finance charges.
>
> See your enrollment agreement for missed-payment handling and the early-payoff process.

Separate itemization:

> Cash tuition: $1,997.
> Initial payment applied to cash tuition: $382.83.
> Amount financed: $1,614.17.
> The $300 finance charge is included in the future payments above. No additional installment fee, insurance charge or security interest is proposed.

Other schedules: early 4 = 4 × $574.25; early 8 = 7 × $287.13 + $287.09; regular 4 = 4 × $624.25; regular 6 = 5 × $416.17 + $416.15; regular 8 = 7 × $312.13 + $312.09. In each case the first payment is at enrollment and remaining payments are monthly.

### Calendar dates must match Stripe

Current code derives billing phases from the verified Stripe subscription/schedule timestamps, not the program start or application date. Exact future calendar dates are therefore not yet known on the prepayment form. Do not invent fixed dates or silently change the billing anchor.

Before acceptance, display dated estimates based on the expected initial-payment date, clearly label them **Estimated payment dates** and explain: "Your initial payment is due when you complete enrollment. Further payments are due monthly based on that payment date. If a month lacks that calendar day, the payment falls on that month's last day. Your confirmation will include your verified payment dates."

Use the best available information and validate the estimate/event-based treatment against the final obligation. If the known terms materially change before acceptance/payment, require fresh disclosure and acceptance. After payment, independently read the verified Stripe subscription/schedule anchor and phase amounts, retain the actual dated schedule as a linked confirmation record and send it with confirmation. Do not overwrite the accepted estimate or claim actual dates were accepted earlier. Test end-of-month and midnight boundaries; check Stripe's actual timestamps rather than assuming the rule.

## Exact early-payoff clause

> You may pay your full remaining installment balance early without a prepayment penalty. Your payoff amount will include a credit for the unearned portion of the $300 finance charge, calculated using an actuarial method. Email kate@bethelightness.com for a written payoff quote and payment instructions. An early-payoff request alone does not cancel scheduled payments. We will confirm how the payoff and remaining scheduled charges will be coordinated before you pay. Paying early does not cancel your program enrollment or educational access. Early payoff is separate from withdrawal, cancellation and tuition refunds.

Manual operation is sufficient initially: verify the student's retained agreement, paid invoices and current schedule; calculate earned/unearned finance charge as of a stated payoff date; provide a written quote; coordinate any imminent scheduled charge; confirm the actual payoff once; then cancel only the remaining billing obligation and reconcile its ledger. Preserve educational access and certification rules. A request must not automatically issue a refund or cancel billing. Any credit/refund owed under the approved terms must be honored, not treated as discretionary hardship relief.

## Retainable agreement and electronic delivery

Before the final acknowledgment, provide the complete selected agreement and financial disclosure as a downloadable PDF in a form the student can keep. Include the approved program promises and chosen benefits, not merely a link to mutable general terms. Display the seller's business address and collect the student's full mailing address before generating the final document.

Proposed electronic-record explanation and unchecked acknowledgment:

> Electronic delivery covers this enrollment's agreement, financial disclosures, payment schedules and confirmations. You need an email address, a browser and a PDF viewer that let you open, save or print these records. Open the PDF before continuing and retain a copy. You may request a paper copy at no charge, update your contact details or withdraw consent for future electronic delivery by emailing kate@bethelightness.com or writing to Be The Lightness Inc. at the address above. Withdrawing consent does not by itself cancel enrollment or your payment obligation.
>
> [ ] I opened the PDF and can save or print it. I consent to receive these records electronically and to sign this enrollment agreement electronically.

The final interaction must reasonably demonstrate access to the actual document format; a generic prechecked consent is insufficient. **NEW owner approval:** confirm that 98 Medford Ave accepts contract correspondence and paper-record requests and approve the proposed no-charge paper-copy practice. This note does not assert that the published studio address is already approved for those uses.

Retain the exact generated document before acceptance: agreement/disclosure version and hash, quote phase, cash/total prices, payment count and all cents, proposed allocation, amount financed, finance charge, unrounded calculation inputs and disclosed APR, estimated dates and timing rule, names/addresses, e-delivery explanation/version, consent and acceptance timestamps. Bind the existing hold and Checkout metadata to that snapshot. Store the verified paid schedule separately with its Stripe identifiers. Send the executed agreement and actual payment schedule after verified payment, using the existing secure welcome/attachment flow.

## Implementation tasks and boundaries

1. Approve only the new allocation, actuarial early-payoff and paper-record terms above; retain all already approved prices and program decisions.
2. Add a pure server-verified financial disclosure calculation, the selected-plan block, buyer address fields, document download and demonstrated electronic consent. Do not trust client totals or APR.
3. Version the new terms and immutable selected-plan snapshot through the existing reservation/agreement pipeline. Preserve deadline, capacity, idempotency and unknown-payment safeguards.
4. Add the actual dated schedule to confirmation and the retained record. Prepare an owner-managed payoff procedure without enabling public cancellation or automatic refunds in the card-update portal.
5. Test all six price/plan combinations, exact final cents, schedule dates, snapshot immutability, accessible retainable documents, consent enforcement and payoff arithmetic. Then include the reviewed proposal in the existing final approval process. No activation is authorized by this note.

Applicability remains conditional: consumer-versus-business purpose and aggregate qualifying credit contracts across the business are not established. Federal regular-creditor counting considers 2025/2026 for this December launch, then 2026/2027. Conservative disclosures do not require claiming that every transaction is covered. NY consumer-service definitions and institutional exclusions are separate from that federal count. No school-license or lawyer-approval gate is created.

Primary sources: [NY PPL §401](https://www.nysenate.gov/legislation/laws/PEP/401), [§402](https://www.nysenate.gov/legislation/laws/PEP/402), [§404](https://www.nysenate.gov/legislation/laws/PEP/404), [§405](https://www.nysenate.gov/legislation/laws/PEP/405) and [§408](https://www.nysenate.gov/legislation/laws/PEP/408); [Regulation Z §1026.2](https://www.consumerfinance.gov/rules-policy/regulations/1026/2/), [§1026.17](https://www.consumerfinance.gov/rules-policy/regulations/1026/17/), [§1026.18](https://www.consumerfinance.gov/rules-policy/regulations/1026/18/), [§1026.24](https://www.consumerfinance.gov/rules-policy/regulations/1026/24/) and [Appendix J](https://www.consumerfinance.gov/rules-policy/regulations/1026/j/).

No universal installment heading or §402(2) referral notice is claimed: no referral-compensation promise exists here. Refund/correspondence-class questions remain separate; this document does not impose a new cancellation policy or declare them resolved.
