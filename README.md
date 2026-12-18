# TaxParchi: income tax, explained the way a friend would

## What it is

TaxParchi is a web app that guides a person through their Indian income tax return. It asks simple questions, works out the tax under both regimes, lists the papers to collect, answers questions without guessing, and gives a step-by-step guide for filing on the government portal.

## Who it is for

- **First-time filers**, such as someone in their first job who has never seen a tax form.
- **Salaried people** deciding between the old and new regime.
- **Pensioners and senior citizens** whose bank has cut tax on their deposits.
- **Freelancers and small shop owners** who have no Form 16 and no accountant.
- **Chartered Accountants** who want to answer the public's questions and have those answers reused: the CA desk is built in.

It is not for complex cases (foreign income, crypto, trading, income above ₹50 lakh). Those are detected and sent to a CA.

**Watch the scenarios (4 min 33 s):** [docs/demo.mp4](docs/demo.mp4)

## What a person gets

- **A guided interview.** One small question at a time, in plain words, with "Where do I find this?" on every screen. Only the questions that apply are asked.
- **A live tax slip.** A receipt-style working of the tax that fills in as they answer, stamped with the outcome: refund, to pay, or nothing to pay.
- **Both regimes compared.** Old and new regime are both worked out, and the better one is named with the saving.
- **What to do next.** Whether they must file, which ITR form, the due date and days left, and a late-filing fee when it applies.
- **A personal checklist** of documents: what each one is and where to get it.
- **A question assistant that never guesses.** It answers from a written guide for the chosen year and from the person's own numbers, and shows the source. Anything else goes to a Chartered Accountant.
- **Ask a CA.** The CA sees the question with the person's situation, answers it, and can add the answer to the guide so the assistant knows it for everyone.
- **A step-by-step filing guide** (paid) for the government portal, with the person's own figures on each step.
- **"What changed this year"**, in plain words, with the same salary compared across years.

## Rules change every year

All rules live in one file, [`server/src/tax/rules.js`](server/src/tax/rules.js), one block per year: slabs, rebate, standard deduction, limits, due dates and the plain-language list of changes. Adding next year means copying the latest block and editing it.

The figures are typed in by hand from the Finance Acts and the Income Tax Department's published slabs; nothing is fetched live. Each year records its legal basis, the date it was last checked and which CA reviewed it (`provenance`), and the app shows that to users. `reviewedBy` is empty until a CA signs off. Included now:

| Year | Use |
| --- | --- |
| FY 2024-25 | Comparison only |
| FY 2025-26 (AY 2026-27) | The return people file now |
| Tax Year 2026-27 | Planning the running year under the Income-tax Act, 2025 |

### Updating the rules by uploading a file

An admin can update the rules without touching code. In the Admin page: download the latest year as a JSON file, change the numbers and the "what changed" notes after the Budget, and upload it. The file is validated (slabs in order, rates between 0 and 1, dates in order, no unknown fields), a preview shows the tax on sample salaries next to the previous year, and nothing goes live until "Publish" is pressed. The calculator, the assistant and the "What's new" page all read the published year at once.

The app does not read a Budget PDF or the Finance Act by itself. A person, ideally a CA, turns the law into the numbers in the file. That step is deliberate: a wrong slab would give every user a wrong tax figure.

## What it covers, and what it hands to a CA

Covered: resident individuals with salary, pension, bank interest, one rented-out property, a home loan, listed share and equity mutual fund gains, freelance income (44ADA) and small business income (44AD), with the common deductions (80C, NPS, 80D, 80E, 80TTA/80TTB, HRA).

Handed to a CA, with no numbers shown: income above ₹50 lakh, foreign income or assets, NRIs, crypto, futures and options, property or gold sales, company directors, unlisted shares, lottery winnings, and receipts above the presumptive limits.

## Honest limits

- **TaxParchi does not submit returns.** Only registered e-Return Intermediaries can file on someone's behalf. It prepares everything and the person submits on incometax.gov.in themselves.
- **A practising CA must review the rules and the guide text before launch.** The calculations are tested against hand-worked figures from the published slabs, but tax advice needs a professional's sign-off.
- Interest for late payment (sections 234A/B/C) is not calculated; the portal adds it.
- Documents are not uploaded or read. The person types the figures, guided to where each one is.
- English only for now.

## Run it

```bash
docker compose -f docker-compose.dev.yml up -d          # MongoDB on localhost
cd server && cp .env.example .env && npm install && npm run dev
cd ../client && npm install && npm run dev               # http://localhost:5173
```

To make someone a CA: sign in with an `ADMIN_EMAILS` address, open Admin, or `PATCH /api/admin/users/:id {"role":"ca"}`. Production: see [SECURITY.md](SECURITY.md).

## Tests

```bash
cd server && npm test     # 70 tests (needs MongoDB at MONGO_URI)
cd client && npm test     # 14 UI tests
```

- **Tax engine (36):** every figure hand-worked: slabs, rebate and marginal relief, HRA, deduction caps, senior citizens, presumptive income, share gains, rented property, late fees, the old-regime cut-off, year-to-year differences, bad input, and the question assistant including its refusal to guess.
- **API (9) and platform (25):** uploading a new year's rules as a file, guest estimates, saved plans private to their owner, the paid guide, CA questions and the CA desk, published CA answers reaching other users, accounts, sessions and payments.
- **End to end:** seven customer scenarios run in real Chrome against the real API and database with 19 checks. That run is the demo video.

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE).
