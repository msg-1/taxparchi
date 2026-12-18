// Personal document checklist and step-by-step filing guide, built from the answers and the computed result.
const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const has = (a, s) => a.sources.includes(s);

/** @returns {{id:string,title:string,why:string,where:string}[]} */
export function buildChecklist(result) {
  const a = result.answers;
  const old = result.recommended === 'old';
  const items = [
    { id: 'pan-aadhaar', title: 'PAN and Aadhaar, linked to each other', why: 'You log in with PAN and confirm the return with an Aadhaar OTP.', where: 'Check the link status on incometax.gov.in under "Link Aadhaar Status".' },
    { id: 'bank', title: 'Bank account number and IFSC', why: 'Any refund is paid only into a bank account that is pre-validated on the portal.', where: 'Your passbook or cheque book. Add it on the portal under "My Bank Account".' },
    { id: 'ais', title: 'AIS and Form 26AS', why: 'These show what the tax department already knows: your income and the tax already cut. Your return must match them.', where: 'incometax.gov.in, after login: "Annual Information Statement" and "View Form 26AS".' },
  ];
  if (has(a, 'salary')) items.push({ id: 'form16', title: 'Form 16 from your employer', why: 'It lists your salary for the year and the tax your employer cut.', where: 'Ask HR or payroll. Employers issue it by 15 June. Changed jobs? Collect one from each employer.' });
  if (has(a, 'pension')) items.push({ id: 'pension', title: 'Pension statement or Form 16 from the bank', why: 'Pension is taxed like salary.', where: 'The bank branch that pays your pension, or its net banking.' });
  if (has(a, 'interest')) items.push({ id: 'interest', title: 'Interest certificates from every bank and post office', why: 'All interest is taxable, even if the bank cut no tax on it.', where: 'Net banking ("interest certificate") or the branch. Form 16A shows any tax cut.' });
  if (has(a, 'rent')) items.push({ id: 'rent-income', title: 'Rent received, property tax receipts, home loan statement for the rented house', why: 'Rent is taxed after property tax, a flat 30% cut and loan interest.', where: 'Your rent agreement, municipal receipts and the bank\'s loan interest certificate.' });
  if (has(a, 'shares')) items.push({ id: 'gains', title: 'Capital gains statement', why: 'It splits your profit into short-term and long-term, which are taxed at different rates.', where: 'Your broker (tax P&L report), and CAMS or KFintech for mutual funds.' });
  if (has(a, 'freelance') || has(a, 'business')) items.push({ id: 'receipts', title: 'Total receipts for the year, split into bank/UPI and cash', why: 'Your profit is estimated as a percentage of receipts, so the total must be right.', where: 'Bank statements, UPI app reports and your invoices.' });
  if (old) {
    if (has(a, 'salary') && a.salary.rentPaid) items.push({ id: 'rent-paid', title: 'Rent receipts, and the landlord\'s PAN if rent is above ₹1 lakh a year', why: 'Needed to claim the HRA exemption.', where: 'From your landlord.' });
    if (a.house.homeLoanInterest) items.push({ id: 'home-loan', title: 'Home loan interest certificate', why: 'Shows the interest you paid, deductible up to ₹2 lakh.', where: 'Your bank or housing finance company.' });
    if (a.deductions.c80 || a.deductions.nps) items.push({ id: 'savings', title: 'Proof of tax-saving investments', why: 'PF, PPF, ELSS, LIC, tuition fees and NPS reduce your taxable income in the old regime.', where: 'Statements and receipts from each provider.' });
    if (a.deductions.healthSelf || a.deductions.healthParents) items.push({ id: 'health', title: 'Health insurance premium receipts', why: 'Deductible in the old regime.', where: 'Your insurer\'s 80D certificate.' });
    if (a.deductions.educationLoanInterest) items.push({ id: 'edu-loan', title: 'Education loan interest certificate', why: 'All interest paid in the year is deductible.', where: 'Your bank.' });
    if (has(a, 'freelance') || has(a, 'business')) items.push({ id: '10iea', title: 'Form 10-IEA', why: 'People with business or freelance income must file this form to choose the old regime.', where: 'incometax.gov.in, under e-File, Income Tax Forms. File it before the return.' });
  }
  return items;
}

/** Step-by-step guide for filing on the government portal, with this person's numbers. */
export function buildFilingGuide(result) {
  const a = result.answers;
  const r = result[result.recommended];
  const regimeName = result.recommended === 'new' ? 'new tax regime' : 'old tax regime';
  const enter = r.lines.map((l) => `${l.label}: ${l.amount < 0 ? '−' : ''}${inr(Math.abs(l.amount))}`);
  const steps = [
    { title: 'Log in to the income tax portal', text: 'Go to incometax.gov.in and log in with your PAN as the user ID. No account yet? Choose "Register" first; it takes about 5 minutes with your PAN and Aadhaar.' },
    { title: 'Start a new return', text: `Choose e-File, then Income Tax Returns, then File Income Tax Return. Pick ${result.assessmentYear}, mode "Online", then "Start New Filing" and "Individual".` },
    { title: `Choose ${result.form.form}`, text: result.form.why },
    { title: `Choose the ${regimeName}`, text: result.recommended === 'new' ? 'The new regime is already selected by default. Leave it as it is.' : 'Answer "Yes" to the question about opting out of the new regime.' },
    { title: 'Check the pre-filled details', text: 'Your name, PAN, address and bank account come pre-filled. Fix anything wrong and tick the bank account for your refund.' },
    { title: 'Check your income against these figures', text: 'The portal pre-fills income from your employer and banks. Compare each line with your plan below and correct what differs.', values: enter },
    { title: 'Check the tax already paid', text: `The "Tax Paid" page should show ${inr(result.alreadyPaid)} in total (TDS and advance tax). It must match your Form 26AS.` },
  ];
  if (result.outcome === 'pay') steps.push({ title: `Pay the balance of ${inr(result.amount)}`, text: `Choose "Pay Now" on the summary page and pay by net banking, UPI or debit card.${result.lateFee ? ` This includes the late fee of ${inr(result.lateFee)}.` : ''} The portal may add a small amount of interest for late payment.` });
  steps.push(
    { title: 'Preview and submit', text: result.outcome === 'refund' ? `The summary should show a refund of about ${inr(result.amount)}. Tick the declaration and submit.` : 'Read the summary once, tick the declaration and submit.' },
    { title: 'E-verify within 30 days', text: 'Choose "e-Verify Now" and enter the OTP sent to your Aadhaar-linked mobile. A return that is not verified is treated as not filed.' },
    { title: 'Save the acknowledgement', text: 'Download the ITR-V acknowledgement and keep it with your documents. Refunds usually arrive in the bank account within a few weeks.' },
  );
  if (has(a, 'freelance') || has(a, 'business')) steps.splice(5, 0, { title: 'Fill the presumptive income schedule', text: 'In "Schedule BP", enter your gross receipts split into bank/digital and cash. The portal computes the minimum profit; you can declare more.' });
  return steps;
}
