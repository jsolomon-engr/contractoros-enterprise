import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {Prisma} from '@prisma/client';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {financeReport} from '@/lib/finance-report';

export const dynamic = 'force-dynamic';
const php = (n: Prisma.Decimal) => new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n.toNumber());
export default async function FinanceReports({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
  let actor;
  try { actor = await requireActor()
 await requireSubscriptionModule(actor.tenantId,'finance-reports');; } catch (error) { redirectForAuthError(error); }
  if (!canUseLedger(actor.role)) return <section className="panel" role="alert"><h1>Access denied</h1><p>Finance reports are restricted to Admin and Accountant.</p></section>;
  const report = await financeReport(actor.tenantId);
  const section = (title:string, rows: typeof report.rows, total:Prisma.Decimal) => <section className="panel space-y-3">
    <h2 className="text-xl font-bold">{title}</h2>
    <div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr><th>Code</th><th>Account</th><th>Debit</th><th>Credit</th><th>Balance</th></tr></thead><tbody>
      {rows.map(row=><tr className="border-t" key={row.id}><td>{row.code}</td><td className="py-2">{row.name}</td><td>{php(row.debit)}</td><td>{php(row.credit)}</td><td>{php(row.balance)}</td></tr>)}
    </tbody></table></div><p className="font-semibold">Total: {php(total)}</p>
  </section>;
  const filter=(...types:string[])=>report.rows.filter(row=>types.includes(row.type));
  return <div className="space-y-6">
    <header><Link className="text-brand-600" href={`/${params.locale}/ledger`}>← General Ledger</Link><h1 className="text-3xl font-bold mt-3">Financial Reports</h1><p className="text-slate-500">{report.tenant.name} · PHP · Posted journal entries only · All dates</p>
    <a className="inline-block mt-3 rounded bg-slate-900 text-white px-4 py-2" href="/api/finance/reports?format=csv">Export trial balance CSV</a></header>
    <section className="panel"><h2 className="text-xl font-bold">Trial Balance</h2><p>Total debits: {php(report.debits)} · Total credits: {php(report.credits)}</p><p className={report.difference.isZero()?'text-green-700':'text-red-700'}>Difference: {php(report.difference)}</p></section>
    {section('Assets',filter('ASSET'),report.assets)}
    {section('Liabilities',filter('LIABILITY'),report.liabilities)}
    {section('Equity',filter('EQUITY'),report.equity)}
    <section className="panel"><h2 className="text-xl font-bold">Balance Sheet Check</h2><p>Assets: {php(report.assets)}</p><p>Liabilities + Equity + Current Earnings: {php(report.liabilities.plus(report.equity).plus(report.netIncome))}</p><p>Difference: {php(report.balanceSheetDifference)}</p></section>
    {section('Revenue',filter('REVENUE'),report.revenue)}
    {section('Expenses (including direct costs)',filter('EXPENSE'),report.expenses)}
    <section className="panel"><h2 className="text-xl font-bold">Income Statement</h2><p>Revenue: {php(report.revenue)}</p><p>Expenses: {php(report.expenses)}</p><p className="font-bold">Net income: {php(report.netIncome)}</p></section>
    <p className="text-sm text-slate-500">Development report, not statutory financial statements. No FX conversion, fiscal-period close, tax adjustments, or invoice auto-posting.</p>
  </div>;
}
