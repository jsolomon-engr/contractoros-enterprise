import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {periodFinanceReport} from '@/lib/period-finance-report';
export const dynamic='force-dynamic';
export default async function PeriodReports({params:paramsPromise,searchParams:searchParamsPromise}:{params:Promise<{locale:string}>,searchParams:Promise<{period?:string}>}){
 const params = await paramsPromise;
 const searchParams = await searchParamsPromise;
 let actor;try{actor=await requireActor()
 await requireSubscriptionModule(actor.tenantId,'period-reports');}catch (error) { redirectForAuthError(error); }
 if(!canUseLedger(actor.role))return <p>Access denied</p>;
 const code=searchParams.period||undefined;
 let r;try{r=await periodFinanceReport(actor.tenantId,code)}catch{return <p>Invalid reporting period.</p>}
 const fmt=(v:{toFixed:(n:number)=>string})=>`PHP ${v.toFixed(2)}`;
 const url=`/api/finance/period-reports${code?'?period='+encodeURIComponent(code):''}`;
 return <main className="space-y-6"><Link href={`/${params.locale}/finance-reports`} className="text-blue-600">← Financial reports</Link><h1 className="text-3xl font-bold">Period-aware financial reports</h1>
 <form method="get" className="panel flex gap-3 items-end"><label>Accounting period<select name="period" defaultValue={code||''} className="block border rounded p-2"><option value="">All history</option>{r.periods.map(p=><option key={p.code} value={p.code}>{p.code} ({p.closedAt?'Closed':'Open'})</option>)}</select></label><button className="bg-slate-900 text-white rounded px-4 py-2">Apply</button></form>
 <p>Trial Balance and Balance Sheet: cumulative through {r.selected?r.selected.endsAt.toISOString().slice(0,10):'all dates'}. Income Statement: {r.selected?'selected period':'all dates'}.</p>
 <a className="inline-block bg-slate-900 text-white rounded px-4 py-2" href={url}>Export as-of Trial Balance CSV</a>
 <section className="panel"><h2 className="text-xl font-bold">Trial Balance</h2><p>Debits {fmt(r.debits)} · Credits {fmt(r.credits)} · Difference {fmt(r.difference)}</p><div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Code</th><th>Account</th><th>Debit</th><th>Credit</th><th>Balance</th></tr></thead><tbody>{r.rows.map(a=><tr className="border-t" key={a.id}><td>{a.code}</td><td>{a.name}</td><td>{fmt(a.debit)}</td><td>{fmt(a.credit)}</td><td>{fmt(a.balance)}</td></tr>)}</tbody></table></div></section>
 <section className="panel"><h2 className="text-xl font-bold">Balance Sheet check (as of date)</h2><p>Assets {fmt(r.assets)} · Liabilities {fmt(r.liabilities)} · Equity {fmt(r.equity)} · Cumulative earnings {fmt(r.cumulativeEarnings)}</p><p>Difference {fmt(r.balanceSheetDifference)}</p></section>
 <section className="panel"><h2 className="text-xl font-bold">Income Statement (period activity)</h2><p>Revenue {fmt(r.periodRevenue)} · Expenses {fmt(r.periodExpenses)} · Net income {fmt(r.periodIncome)}</p><div className="overflow-x-auto"><table className="w-full text-left"><thead><tr><th>Code</th><th>Account</th><th>Period balance</th></tr></thead><tbody>{r.activityRows.filter(x=>['REVENUE','EXPENSE'].includes(x.type)).map(x=><tr className="border-t" key={x.id}><td>{x.code}</td><td>{x.name}</td><td>{fmt(x.balance)}</td></tr>)}</tbody></table></div></section>
 <p className="text-amber-700">Development reports only. Uses journal postedAt (UTC), not document accounting dates; no FX, tax adjustments or year-end closing entries.</p></main>
}
