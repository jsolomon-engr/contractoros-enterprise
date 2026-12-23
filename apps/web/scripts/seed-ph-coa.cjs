// ContractorOS Philippine contractor chart of accounts. No journal entries created.
// Run from repository root: node --env-file=.env apps/web/scripts/seed-ph-coa.cjs --tenant demo-contractors --apply
const { PrismaClient } = require('@prisma/client');
const { argv, env } = process;
const args = argv.slice(2);
const get = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; };
const tenantId = get('--tenant');
const apply = args.includes('--apply');
const allowExisting = args.includes('--allow-existing-currency');
if (!tenantId || !/^[\w-]{1,100}$/.test(tenantId)) {
  console.error('Usage: --tenant <tenant-id> [--apply] [--allow-existing-currency]'); process.exit(2);
}
if (!env.DATABASE_URL || !/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
  console.error('DATABASE_URL missing or invalid.'); process.exit(2);
}
const url = new URL(env.DATABASE_URL);
if (!['localhost','127.0.0.1'].includes(url.hostname)) {
  console.error('Safety stop: this script only targets local Codespaces PostgreSQL.'); process.exit(2);
}
const accounts = [["1000", "Cash on Hand", "ASSET"], ["1010", "Cash in Bank - PHP", "ASSET"], ["1020", "Petty Cash", "ASSET"], ["1100", "Trade Accounts Receivable", "ASSET"], ["1110", "Retention Receivable", "ASSET"], ["1120", "Contract Assets - Unbilled Work", "ASSET"], ["1130", "Allowance for Expected Credit Losses", "ASSET"], ["1140", "Advances to Employees", "ASSET"], ["1150", "Creditable Withholding Tax", "ASSET"], ["1160", "Input VAT", "ASSET"], ["1170", "Prepaid Expenses", "ASSET"], ["1200", "Construction Materials Inventory", "ASSET"], ["1210", "Work in Progress - Contract Costs", "ASSET"], ["1300", "Construction Equipment", "ASSET"], ["1310", "Vehicles", "ASSET"], ["1320", "Office Equipment", "ASSET"], ["1390", "Accumulated Depreciation", "ASSET"], ["2000", "Trade Accounts Payable", "LIABILITY"], ["2010", "Subcontractor Payables", "LIABILITY"], ["2020", "Retention Payable to Subcontractors", "LIABILITY"], ["2030", "Accrued Expenses", "LIABILITY"], ["2040", "Customer Advances / Contract Liabilities", "LIABILITY"], ["2050", "Output VAT", "LIABILITY"], ["2060", "Expanded Withholding Tax Payable", "LIABILITY"], ["2070", "Withholding Tax on Compensation Payable", "LIABILITY"], ["2080", "SSS Contributions Payable", "LIABILITY"], ["2090", "PhilHealth Contributions Payable", "LIABILITY"], ["2100", "Pag-IBIG Contributions Payable", "LIABILITY"], ["2110", "Income Tax Payable", "LIABILITY"], ["2120", "Loans Payable", "LIABILITY"], ["2130", "Percentage Tax Payable - If Applicable", "LIABILITY"], ["3000", "Share Capital / Owner Capital", "EQUITY"], ["3010", "Additional Paid-In Capital", "EQUITY"], ["3020", "Retained Earnings", "EQUITY"], ["3030", "Current Year Earnings", "EQUITY"], ["4000", "Construction Contract Revenue", "REVENUE"], ["4010", "Engineering and Design Revenue", "REVENUE"], ["4020", "Variation / Change Order Revenue", "REVENUE"], ["4030", "Equipment Rental Revenue", "REVENUE"], ["4040", "Other Service Revenue", "REVENUE"], ["4090", "Other Income", "REVENUE"], ["5000", "Direct Materials - Projects", "EXPENSE"], ["5010", "Direct Labor - Projects", "EXPENSE"], ["5020", "Subcontractor Costs", "EXPENSE"], ["5030", "Equipment Usage / Rental - Projects", "EXPENSE"], ["5040", "Project Site Overheads", "EXPENSE"], ["5050", "Site Utilities and Logistics", "EXPENSE"], ["5060", "Project Safety and PPE", "EXPENSE"], ["5070", "Project Permits and Testing", "EXPENSE"], ["5080", "Project Depreciation", "EXPENSE"], ["6000", "Administrative Salaries and Wages", "EXPENSE"], ["6010", "13th Month Pay and Benefits", "EXPENSE"], ["6020", "Employer SSS / PhilHealth / Pag-IBIG", "EXPENSE"], ["6030", "Office Rent", "EXPENSE"], ["6040", "Office Utilities and Internet", "EXPENSE"], ["6050", "Professional Fees", "EXPENSE"], ["6060", "Travel and Transportation", "EXPENSE"], ["6070", "Insurance", "EXPENSE"], ["6080", "Repairs and Maintenance", "EXPENSE"], ["6090", "Depreciation - Administration", "EXPENSE"], ["6100", "Bank Charges", "EXPENSE"], ["6110", "Software and Subscriptions", "EXPENSE"], ["6120", "Bad Debt / Credit Loss Expense", "EXPENSE"], ["6130", "Interest Expense", "EXPENSE"], ["6140", "Income Tax Expense", "EXPENSE"]];
const prisma = new PrismaClient();
(async () => {
  const tenant = await prisma.tenant.findUnique({where:{id:tenantId},select:{id:true,currency:true,name:true}});
  if (!tenant) throw new Error('Tenant not found. Check --tenant.');
  const [journalCount, invoiceCount, payrollCount, existing] = await Promise.all([
    prisma.journal.count({where:{tenantId}}),
    prisma.invoice.count({where:{tenantId}}),
    prisma.payrollItem.count({where:{tenantId}}),
    prisma.ledgerAccount.findMany({where:{tenantId},select:{code:true,name:true,type:true}})
  ]);
  const byCode = new Map(existing.map(a=>[a.code,a]));
  const conflicts = accounts.filter(([code,name,type])=>byCode.has(code) &&
    (byCode.get(code).name !== name || byCode.get(code).type !== type));
  const missing = accounts.filter(([code])=>!byCode.has(code));
  console.log(JSON.stringify({tenant:tenant.name,tenantId,currencyBefore:tenant.currency,
    accountTemplate:accounts.length,missing:missing.length,matching:accounts.length-missing.length-conflicts.length,
    conflicts:conflicts.map(x=>x[0]),journalCount,invoiceCount,payrollCount,mode:apply?'APPLY':'DRY RUN'},null,2));
  if (conflicts.length) throw new Error('Account-code conflicts. No changes made. Review existing account codes.');
  if (tenant.currency !== 'PHP' && (journalCount || invoiceCount || payrollCount) && !allowExisting) {
    throw new Error('Existing financial records found. Currency change blocked to avoid relabeling historical amounts. Review and migrate manually.');
  }
  if (!apply) {console.log('Dry run only. Use --apply after reviewing.');return;}
  await prisma.$transaction(async tx => {
    for (const [code,name,type] of missing) {
      await tx.ledgerAccount.create({data:{tenantId,code,name,type}});
    }
    if (tenant.currency !== 'PHP') await tx.tenant.update({where:{id:tenantId},data:{currency:'PHP'}});
  });
  console.log(`Completed: created ${missing.length} accounts; base currency PHP. No journals or balances changed.`);
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>prisma.$disconnect());
