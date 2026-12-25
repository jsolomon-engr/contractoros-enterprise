import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {requireActor,errorResponse} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {financeReport} from '@/lib/finance-report';
export const dynamic='force-dynamic';
const csvCell=(v:string)=>{
  const safe=/^[=+@\-\t\r]/.test(v)?`'${v}`:v;
  return `"${safe.replace(/"/g,'""')}"`;
};
export async function GET(){
  let actor;
  try{actor=await requireActor()}catch(error){return errorResponse(error)}
  if(!canUseLedger(actor.role))return Response.json({error:'Forbidden'},{status:403});
  try{await requireSubscriptionModule(actor.tenantId,'finance-reports')}catch{return Response.json({error:'PLAN_UPGRADE_REQUIRED'},{status:403})}
  const r=await financeReport(actor.tenantId);
  const lines=[['Code','Account','Type','Debit PHP','Credit PHP','Balance PHP'],
    ...r.rows.map(row=>[row.code,row.name,row.type,row.debit.toFixed(2),row.credit.toFixed(2),row.balance.toFixed(2)])];
  const csv=lines.map(line=>line.map(csvCell).join(',')).join('\r\n')+'\r\n';
  return new Response('\uFEFF'+csv,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="contractoros-trial-balance-PHP.csv"','Cache-Control':'no-store'}});
}
