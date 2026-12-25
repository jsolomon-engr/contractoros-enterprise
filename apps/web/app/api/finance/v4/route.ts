import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {Prisma} from '@prisma/client';
import {requireActor,errorResponse} from '@/lib/guard';
import {prisma} from '@/lib/db';
import {canUseLedger} from '@/lib/ledger-access';
export const dynamic='force-dynamic';
export async function GET(){
  let actor;
  try { actor=await requireActor(); } catch(error){return errorResponse(error)}
  if(!canUseLedger(actor.role))return Response.json({error:'Forbidden'},{status:403});
  try{await requireSubscriptionModule(actor.tenantId,'financial-control-center')}catch{return Response.json({error:'PLAN_UPGRADE_REQUIRED'},{status:403})}
  const tenantId=actor.tenantId;
  const [invoices,bills,projects,periods]=await Promise.all([
    prisma.invoice.findMany({where:{tenantId},select:{id:true,number:true,currency:true,amount:true,paid:true,dueDate:true,status:true}}),
    prisma.vendorBill.findMany({where:{tenantId},select:{id:true,reference:true,currency:true,amount:true,paid:true,dueAt:true,status:true}}),
    prisma.project.findMany({where:{tenantId},select:{id:true,code:true,name:true,currency:true,budget:true,v4Costs:{select:{amount:true,currency:true}}}}),
    prisma.accountingPeriod.findMany({where:{tenantId},orderBy:{startsAt:'desc'},take:24})
  ]);
  const asText=(v:unknown)=>String(v);
  const receivables=invoices.map(i=>({...i,amount:asText(i.amount),paid:asText(i.paid),outstanding:i.amount.minus(i.paid).toFixed(2)}));
  const payables=bills.map(b=>({...b,amount:asText(b.amount),paid:asText(b.paid),outstanding:b.amount.minus(b.paid).toFixed(2)}));
  const projectCosts=projects.map(p=>({id:p.id,code:p.code,name:p.name,currency:p.currency,budget:p.budget.toFixed(2),costs:p.v4Costs.filter(c=>c.currency===p.currency).reduce((sum,c)=>sum.plus(c.amount),new Prisma.Decimal(0)).toFixed(2),hasOtherCurrencies:p.v4Costs.some(c=>c.currency!==p.currency)}));
  return Response.json({receivables,payables,projectCosts,periods},{headers:{'Cache-Control':'no-store'}});
}
