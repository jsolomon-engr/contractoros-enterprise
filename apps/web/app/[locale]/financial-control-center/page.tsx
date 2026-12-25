import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {financeReport} from '@/lib/finance-report';
import {financeReconciliation} from '@/lib/finance-reconciliation';
import {documentLedgerReconciliation} from '@/lib/document-ledger-reconciliation';
import {accountingControls} from '@/lib/accounting-controls';
export const dynamic='force-dynamic';
export default async function FinancialControlCenter({params:paramsPromise}:{params:Promise<{locale:string}>}){
 const params = await paramsPromise;
 let actor;try{actor=await requireActor()
 await requireSubscriptionModule(actor.tenantId,'financial-control-center');}catch (error) { redirectForAuthError(error); }
 if(!canUseLedger(actor.role))return <section className="panel" role="alert"><h1>Access denied</h1></section>;
 const [finance,journals,documents,controls]=await Promise.all([
  financeReport(actor.tenantId),financeReconciliation(actor.tenantId),
  documentLedgerReconciliation(actor.tenantId),accountingControls(actor.tenantId)
 ]);
 const money=(v:{toFixed:(n:number)=>string})=>'PHP '+v.toFixed(2);
 const exceptions=journals.exceptions.length+documents.issues.length+controls.issues.length;
 const card=(title:string,value:string,good:boolean)=><div className="panel"><h2 className="text-sm font-semibold text-slate-600">{title}</h2><p className={'text-2xl font-bold '+(good?'text-green-700':'text-red-700')}>{value}</p></div>;
 const links=[
  ['Period-aware Reports','period-reports','Trial Balance, Balance Sheet, Income Statement and period CSV'],
  ['Financial Reports','finance-reports','All-history financial statements'],
  ['General Ledger','ledger','Posted journal entries'],
  ['Journal Reconciliation','finance-reconciliation','Journal balance and posting integrity'],
  ['Document Reconciliation','document-reconciliation','Bill, payment and reversal matching'],
  ['Accounting Exception Controls','accounting-controls','Unposted approved bills, payment totals and currencies']
 ];
 return <main className="space-y-6"><header><h1 className="text-3xl font-bold">Financial Control Center</h1><p className="text-slate-600">{finance.tenant.name} · {finance.tenant.currency} · Read-only controls · All posted dates</p></header>
 <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
  {card('Trial Balance difference',money(finance.difference),finance.difference.isZero())}
  {card('Balance Sheet difference',money(finance.balanceSheetDifference),finance.balanceSheetDifference.isZero())}
  {card('Posted journals',String(journals.journalCount),true)}
  {card('Control exceptions',String(exceptions),exceptions===0)}
 </section>
 <section className="panel"><h2 className="text-xl font-bold">Accounting snapshot</h2><p>Debits: {money(finance.debits)} · Credits: {money(finance.credits)}</p><p>Assets: {money(finance.assets)} · Liabilities: {money(finance.liabilities)} · Equity: {money(finance.equity)}</p><p>Revenue: {money(finance.revenue)} · Expenses: {money(finance.expenses)} · Net income: {money(finance.netIncome)}</p></section>
 <section className="panel"><h2 className="text-xl font-bold">Exception overview</h2><p>Journal checks: {journals.exceptions.length}</p><p>Document checks: {documents.issues.length}</p><p>Accounting controls: {controls.issues.length}</p><p className="text-sm text-slate-500">Totals may include overlapping findings. Zero means only the implemented checks found no exceptions.</p></section>
 <section className="panel"><h2 className="text-xl font-bold">Reports and controls</h2><div className="grid gap-3 md:grid-cols-2">{links.map(([title,slug,description])=><Link key={slug} href={`/${params.locale}/${slug}`} className="rounded border p-4 hover:bg-slate-50"><span className="font-semibold">{title} →</span><p className="text-sm text-slate-600">{description}</p></Link>)}</div></section>
 <p className="text-sm text-amber-700">Development-only financial controls. No fiscal close, tax or FX adjustment, statutory certification, or automated posting.</p></main>;
}
