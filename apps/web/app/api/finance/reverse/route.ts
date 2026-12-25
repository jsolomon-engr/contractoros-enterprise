import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';
export const dynamic='force-dynamic';
const body=z.object({journalId:z.string().min(1),reason:z.string().trim().min(10).max(500),confirm:z.literal(true)}).strict();
class Invalid extends Error{}
function fail(s:string):never{throw new Invalid(s)}
export async function POST(request:Request){
 try{
  if(process.env.V51_TEST_REVERSALS!=='enabled'||new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').pathname!=='/contractoros_v45_test')return Response.json({error:'Reversals disabled outside isolated test database'},{status:403});
  const actor=await requireActor();
 await requireSubscriptionModule(actor.tenantId,'ledger');if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
  const parsed=body.safeParse(await request.json());if(!parsed.success)return Response.json({error:parsed.error.flatten()},{status:422});
  const {journalId,reason}=parsed.data,tenantId=actor.tenantId;
  const result=await prisma.$transaction(async tx=>{
   const key={tenantId,sourceType:'JOURNAL',sourceId:journalId,postingEvent:'REVERSAL'};
   const prior=await tx.accountingPosting.findUnique({where:{tenantId_sourceType_sourceId_postingEvent:key}});
   if(prior)return {journalId:prior.journalId,alreadyReversed:true};
   const original=await tx.journal.findFirst({where:{id:journalId,tenantId,postedAt:{not:null}},include:{lines:true}});
   if(!original||original.reference.startsWith('REV-'))fail('Posted original journal required');
   if(original.lines.length<2)fail('Original journal has insufficient lines');
   let debit=new Prisma.Decimal(0),credit=new Prisma.Decimal(0);
   for(const l of original.lines){if(l.debit.lt(0)||l.credit.lt(0)||l.debit.gt(0)&&l.credit.gt(0))fail('Invalid original journal line');debit=debit.plus(l.debit);credit=credit.plus(l.credit)}
   if(debit.lte(0)||!debit.eq(credit))fail('Original journal is not balanced');
   const now=new Date();
   const periods=await tx.accountingPeriod.findMany({where:{tenantId,startsAt:{lte:now},endsAt:{gte:now}}});
   if(periods.length!==1||periods[0].closedAt)fail('Exactly one open accounting period required');
   const reversal=await tx.journal.create({data:{tenantId,reference:`REV-${journalId}`,description:`Reversal of ${original.reference}: ${reason}`,postedAt:now}});
   await tx.journalLine.createMany({data:original.lines.map(l=>({journalId:reversal.id,accountId:l.accountId,debit:l.credit,credit:l.debit}))});
   await tx.accountingPosting.create({data:{...key,journalId:reversal.id}});
   await tx.auditLog.create({data:{tenantId,actorId:actor.id,action:'REVERSE',entity:'Journal',entityId:reversal.id,metadata:{originalJournalId:journalId,reason}}});
   return {journalId:reversal.id,alreadyReversed:false,originalJournalId:journalId};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable,maxWait:5000,timeout:10000});
  return Response.json(result);
 }catch(e){if(e instanceof Invalid)return Response.json({error:e.message},{status:422});if(e instanceof Prisma.PrismaClientKnownRequestError&&['P2002','P2034'].includes(e.code))return Response.json({error:'Concurrent reversal; refresh journal status'},{status:409});return errorResponse(e)}
}
