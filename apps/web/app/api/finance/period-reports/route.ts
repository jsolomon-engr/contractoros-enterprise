import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {requireActor,errorResponse} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {periodFinanceReport} from '@/lib/period-finance-report';
export const dynamic='force-dynamic';
const cell=(s:string)=>`"${(/^[=+@\-\t\r]/.test(s)?"'"+s:s).replace(/"/g,'""')}"`;
export async function GET(request:Request){try{
 const actor=await requireActor();
 await requireSubscriptionModule(actor.tenantId,'period-reports');if(!canUseLedger(actor.role))return Response.json({error:'Forbidden'},{status:403});
 const period=new URL(request.url).searchParams.get('period')||undefined;
 const r=await periodFinanceReport(actor.tenantId,period);
 const data=[['Period','Code','Account','Type','Debit PHP','Credit PHP','Balance PHP'],...r.rows.map(x=>[period||'ALL',x.code,x.name,x.type,x.debit.toFixed(2),x.credit.toFixed(2),x.balance.toFixed(2)])];
 return new Response('\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n',{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="contractoros-period-trial-balance.csv"','Cache-Control':'no-store'}});
}catch(e){return errorResponse(e)}}
