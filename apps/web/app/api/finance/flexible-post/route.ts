import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';
import {postAccountingEvent,PostingError} from '@/lib/accounting/unified-posting';
export const dynamic='force-dynamic';
const input=z.object({source:z.enum(['BILL','BILL_PAYMENT']),sourceId:z.string().min(1),debitAccountId:z.string().min(1),creditAccountId:z.string().min(1),confirm:z.literal(true)}).strict();
export async function POST(req:Request){try{
 if(process.env.V49_TEST_POSTING!=='enabled'||new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').pathname!=='/contractoros_v45_test')return Response.json({error:'Posting disabled outside isolated test database'},{status:403});
 const actor=await requireActor();
 await requireSubscriptionModule(actor.tenantId,'flexible-posting');if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
 const parsed=input.safeParse(await req.json());if(!parsed.success)return Response.json({error:parsed.error.flatten()},{status:422});
 const result=await postAccountingEvent({...parsed.data,tenantId:actor.tenantId,actorId:actor.id});return Response.json(result);
}catch(e){if(e instanceof PostingError)return Response.json({error:e.message},{status:422});if(e instanceof Prisma.PrismaClientKnownRequestError&&['P2002','P2034'].includes(e.code))return Response.json({error:'Concurrent posting; refresh status before retry'},{status:409});return errorResponse(e)}}
