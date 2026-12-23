import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/db';
const D=(v:Prisma.Decimal|number|string|null|undefined)=>new Prisma.Decimal(v??0);
type Issue={category:string;reference:string;detail:string};
export async function documentLedgerReconciliation(tenantId:string){
 const [postings,bills,payments,journals]=await Promise.all([
  prisma.accountingPosting.findMany({where:{tenantId},orderBy:{createdAt:'asc'}}),
  prisma.vendorBill.findMany({where:{tenantId},select:{id:true,reference:true,amount:true,currency:true}}),
  prisma.vendorBillPayment.findMany({where:{bill:{tenantId}},select:{id:true,billId:true,reference:true,amount:true,bill:{select:{tenantId:true,currency:true}}}}),
  prisma.journal.findMany({where:{tenantId},select:{id:true,reference:true,postedAt:true,lines:{select:{accountId:true,debit:true,credit:true,account:{select:{tenantId:true}}}}}})
 ]);
 const issues:Issue[]=[];const billById=new Map(bills.map(x=>[x.id,x]));const payById=new Map(payments.map(x=>[x.id,x]));const journalById=new Map(journals.map(x=>[x.id,x]));
 const keyCount=new Map<string,number>();const usedJournal=new Map<string,number>();
 let matched=0;let totalDebits=D(0);let totalCredits=D(0);
 for(const p of postings){
  const label=`${p.sourceType}:${p.sourceId}:${p.postingEvent}`;
  const key=JSON.stringify([p.sourceType,p.sourceId,p.postingEvent]);keyCount.set(key,(keyCount.get(key)??0)+1);
  usedJournal.set(p.journalId,(usedJournal.get(p.journalId)??0)+1);
  const j=journalById.get(p.journalId);
  if(!j){issues.push({category:'MISSING_OR_CROSS_TENANT_JOURNAL',reference:label,detail:p.journalId});continue;}
  if(!j.postedAt){issues.push({category:'UNPOSTED_JOURNAL',reference:label,detail:j.reference});continue;}
  const debit=j.lines.reduce((s,l)=>s.plus(l.debit),D(0));const credit=j.lines.reduce((s,l)=>s.plus(l.credit),D(0));
  totalDebits=totalDebits.plus(debit);totalCredits=totalCredits.plus(credit);
  if(j.lines.length<2||!debit.eq(credit))issues.push({category:'UNBALANCED_JOURNAL',reference:label,detail:j.reference});
  if(j.lines.some(l=>l.account.tenantId!==tenantId))issues.push({category:'CROSS_TENANT_ACCOUNT',reference:label,detail:j.reference});
  let amount:Prisma.Decimal|undefined;
  if(p.sourceType==='VENDOR_BILL'&&p.postingEvent==='RECOGNITION'){
   const b=billById.get(p.sourceId);if(!b)issues.push({category:'MISSING_OR_CROSS_TENANT_BILL',reference:label,detail:'Bill not found for tenant'});else amount=b.amount;
  }else if(p.sourceType==='VENDOR_BILL_PAYMENT'&&p.postingEvent==='PAYMENT'){
   const pay=payById.get(p.sourceId);if(!pay)issues.push({category:'MISSING_OR_CROSS_TENANT_PAYMENT',reference:label,detail:'Payment not found under tenant bill'});else amount=pay.amount;
  }else if(p.sourceType==='JOURNAL'&&p.postingEvent==='REVERSAL'){
   const original=journalById.get(p.sourceId);
   if(!original)issues.push({category:'MISSING_OR_CROSS_TENANT_ORIGINAL',reference:label,detail:'Original journal not found for tenant'});
   else if(original.id===j.id)issues.push({category:'SELF_REVERSAL',reference:label,detail:'Original and reversal identical'});
   else{
    const aggregate=(lines:typeof j.lines)=>{const m=new Map<string,{debit:Prisma.Decimal;credit:Prisma.Decimal}>();for(const l of lines){const old=m.get(l.accountId)??{debit:D(0),credit:D(0)};m.set(l.accountId,{debit:old.debit.plus(l.debit),credit:old.credit.plus(l.credit)});}return m;};
    const before=aggregate(original.lines),after=aggregate(j.lines);
    if(before.size!==after.size||[...before].some(([id,x])=>{const y=after.get(id);return !y||!x.debit.eq(y.credit)||!x.credit.eq(y.debit);}))issues.push({category:'REVERSAL_LINE_MISMATCH',reference:label,detail:'Account-level debit/credit swap mismatch'});
   }
  }else issues.push({category:'UNSUPPORTED_POSTING_EVENT',reference:label,detail:'Unrecognized source type and event'});
  if(amount!==undefined&&(!amount.eq(debit)||!amount.eq(credit)))issues.push({category:'AMOUNT_MISMATCH',reference:label,detail:`Document ${amount.toFixed(2)} vs debit ${debit.toFixed(2)} credit ${credit.toFixed(2)}`});
  matched++;
 }
 for(const [key,count] of keyCount)if(count>1)issues.push({category:'DUPLICATE_IDENTITY',reference:key,detail:`${count} records`});
 for(const [id,count] of usedJournal)if(count>1)issues.push({category:'REUSED_JOURNAL',reference:id,detail:`${count} postings`});
 return {postings:postings.length,checked:matched,totalDebits,totalCredits,difference:totalDebits.minus(totalCredits),issues};
}
