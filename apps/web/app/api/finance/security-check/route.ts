import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {requireActor,errorResponse} from '@/lib/guard';
export const dynamic='force-dynamic';
export async function GET(){
 try{
  const actor=await requireActor();
  if(!['ADMIN','ACCOUNTANT'].includes(actor.role))return Response.json({error:'Forbidden'},{status:403});
  await requireSubscriptionModule(actor.tenantId,'financial-control-center');
  const testDb=new URL(process.env.DATABASE_URL||'postgresql://invalid/invalid').pathname==='/contractoros_v45_test';
  return Response.json({authenticated:true,role:actor.role,tenantId:actor.tenantId,postingGate:testDb&&process.env.V49_TEST_POSTING==='enabled'?'TEST_ONLY':'LOCKED',message:'Diagnostic only; no posting performed'});
 }catch(e){return errorResponse(e)}
}
