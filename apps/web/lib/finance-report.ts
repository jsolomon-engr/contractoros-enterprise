import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/db';
const D = (value:Prisma.Decimal|number|string|null|undefined) => new Prisma.Decimal(value ?? 0);
export async function financeReport(tenantId:string){
  const [tenant,accounts,sums] = await Promise.all([
    prisma.tenant.findUniqueOrThrow({where:{id:tenantId},select:{id:true,name:true,currency:true}}),
    prisma.ledgerAccount.findMany({where:{tenantId},orderBy:{code:'asc'},select:{id:true,code:true,name:true,type:true}}),
    prisma.journalLine.groupBy({by:['accountId'],where:{journal:{tenantId,postedAt:{not:null}},account:{tenantId}},_sum:{debit:true,credit:true}}),
  ]);
  const byId=new Map(sums.map(s=>[s.accountId,s._sum]));
  const rows=accounts.map(a=>{
    const sum=byId.get(a.id);const debit=D(sum?.debit);const credit=D(sum?.credit);
    const balance=['ASSET','EXPENSE'].includes(a.type)?debit.minus(credit):credit.minus(debit);
    return {...a,debit,credit,balance};
  });
  const total=(type:string)=>rows.filter(r=>r.type===type).reduce((v,r)=>v.plus(r.balance),D(0));
  const debits=rows.reduce((v,r)=>v.plus(r.debit),D(0));
  const credits=rows.reduce((v,r)=>v.plus(r.credit),D(0));
  const assets=total('ASSET'),liabilities=total('LIABILITY'),equity=total('EQUITY');
  const revenue=total('REVENUE'),expenses=total('EXPENSE'),netIncome=revenue.minus(expenses);
  return {tenant,rows,debits,credits,difference:debits.minus(credits),assets,liabilities,equity,revenue,expenses,netIncome,
    balanceSheetDifference:assets.minus(liabilities).minus(equity).minus(netIncome)};
}
