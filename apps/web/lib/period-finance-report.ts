import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/db';
const D=(v:Prisma.Decimal|null|undefined)=>new Prisma.Decimal(v??0);
export async function periodFinanceReport(tenantId:string,code?:string){
 const tenant=await prisma.tenant.findUniqueOrThrow({where:{id:tenantId},select:{name:true,currency:true}});
 if(tenant.currency!=='PHP')throw Error('PHP-only report');
 const periods=await prisma.accountingPeriod.findMany({where:{tenantId},orderBy:{startsAt:'desc'},select:{code:true,startsAt:true,endsAt:true,closedAt:true}});
 const selected=code?periods.find(p=>p.code===code):undefined;
 if(code&&!selected)throw Error('Period not found for this company');
 const asOf=selected?.endsAt;
 const periodFrom=selected?.startsAt;
 const accounts=await prisma.ledgerAccount.findMany({where:{tenantId},orderBy:{code:'asc'},select:{id:true,code:true,name:true,type:true}});
 const sum=async(from?:Date,to?:Date)=>prisma.journalLine.groupBy({by:['accountId'],where:{journal:{tenantId,postedAt:{not:null,...(from?{gte:from}:{}),...(to?{lte:to}:{})}},account:{tenantId}},_sum:{debit:true,credit:true}});
 const [cumulative,activity]=await Promise.all([sum(undefined,asOf),sum(periodFrom,asOf)]);
 const map=(arr:typeof cumulative)=>new Map(arr.map(r=>[r.accountId,r._sum]));
 const cm=map(cumulative),pm=map(activity);
 const make=(a:typeof accounts[number],m:typeof cm)=>{const s=m.get(a.id);const debit=D(s?.debit),credit=D(s?.credit);return {id:a.id,code:a.code,name:a.name,type:a.type,debit,credit,balance:['ASSET','EXPENSE'].includes(a.type)?debit.minus(credit):credit.minus(debit)}};
 const rows=accounts.map(a=>make(a,cm));
 const activityRows=accounts.map(a=>make(a,pm));
 const total=(list:typeof rows,type:string)=>list.filter(x=>x.type===type).reduce((s,x)=>s.plus(x.balance),new Prisma.Decimal(0));
 const debits=rows.reduce((s,x)=>s.plus(x.debit),new Prisma.Decimal(0));
 const credits=rows.reduce((s,x)=>s.plus(x.credit),new Prisma.Decimal(0));
 const assets=total(rows,'ASSET'),liabilities=total(rows,'LIABILITY'),equity=total(rows,'EQUITY');
 const cumulativeEarnings=total(rows,'REVENUE').minus(total(rows,'EXPENSE'));
 const periodRevenue=total(activityRows,'REVENUE'),periodExpenses=total(activityRows,'EXPENSE');
 return {tenant,periods,selected,rows,activityRows,debits,credits,difference:debits.minus(credits),assets,liabilities,equity,cumulativeEarnings,balanceSheetDifference:assets.minus(liabilities).minus(equity).minus(cumulativeEarnings),periodRevenue,periodExpenses,periodIncome:periodRevenue.minus(periodExpenses)};
}
