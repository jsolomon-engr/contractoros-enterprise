import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {prisma} from '@/lib/db';
import {requireActor,errorResponse} from '@/lib/guard';
import {postAccountingEvent,PostingError} from '@/lib/accounting/unified-posting';
export const dynamic='force-dynamic';
const input=z.discriminatedUnion('operation',[
 z.object({operation:z.literal('post-bill'),billId:z.string().min(1),expenseCode:z.string().regex(/^[0-9]{4}$/)}),
 z.object({operation:z.literal('post-bill-payment'),paymentId:z.string().min(1)})]);
export async function POST(req:Request){try{
 const actor=await requireActor();
 await requireSubscriptionModule(actor.tenantId,'ledger');if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
 const parsed=input.safeParse(await req.json());if(!parsed.success)return Response.json({error:parsed.error.flatten()},{status:422});
 // Legacy requests cannot safely specify both sides of the journal. Require the flexible API instead.
 return Response.json({error:'Legacy posting disabled. Use /api/finance/flexible-post with explicit accounts and confirmation.'},{status:410});
}catch(e){return errorResponse(e)}}
