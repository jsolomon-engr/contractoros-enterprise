import {NextRequest,NextResponse} from 'next/server';
import {prisma} from '@/lib/db';
import {ownerAuthorized,sameOrigin} from '@/lib/platform-owner';
// Lifecycle operations require owner authorization and approval, for converted or directly provisioned paid tenants.
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!(await ownerAuthorized())||!(await sameOrigin()))return NextResponse.json({error:'Forbidden'},{status:403});
 const {id}=await params;
 let body:unknown;try{body=await req.json()}catch{return NextResponse.json({error:'Invalid JSON'},{status:400})}
 if(!body||typeof body!=='object'||Array.isArray(body))return NextResponse.json({error:'Invalid input'},{status:400});
 const {operation,confirmation,days,plan}=body as Record<string,unknown>;
 if(confirmation!==id)return NextResponse.json({error:'Confirm company ID'},{status:400});
 if(!['start','renew','reactivate','cancelEnd','cancelNow','changePlan'].includes(String(operation)))return NextResponse.json({error:'Invalid operation'},{status:400});
 if(['start','renew','reactivate'].includes(String(operation))&&(!Number.isInteger(days)||Number(days)<1||Number(days)>366))return NextResponse.json({error:'Days must be 1-366'},{status:400});
 if(operation==='changePlan'&&!['BASIC','PRO','ENTERPRISE'].includes(String(plan)))return NextResponse.json({error:'Invalid plan'},{status:400});
 try{
 const result=await prisma.$transaction(async tx=>{
  const tenant=await tx.tenant.findUnique({where:{id},include:{trial:true,subscriptionTerm:true}});
  if(!tenant||tenant.accountStatus!=='ACTIVE'||!['BASIC','PRO','ENTERPRISE'].includes(tenant.subscriptionPlan))throw Error('Not an active paid tenant');
  if(tenant.trial){if(tenant.trial.status!=='CONVERTED')throw Error('Trial not converted');}
  else {
   const provisioned=await tx.auditLog.findFirst({where:{tenantId:id,entity:'Tenant',entityId:id,action:'PLATFORM_COMPANY_CREATED'},orderBy:{id:'desc'},select:{metadata:true}});
   if(!['BASIC','PRO','ENTERPRISE'].includes(String((provisioned?.metadata as any)?.accountType||'')))throw Error('Direct paid provisioning audit missing');
  }
  const approval=await tx.auditLog.findFirst({where:{tenantId:id,entity:'Tenant',entityId:id,action:'PLATFORM_SUBSCRIPTION_APPROVED_'+tenant.subscriptionPlan},select:{id:true}});
  if(!approval)throw Error('Approval audit missing');
  const term=tenant.subscriptionTerm;const now=new Date();
  let updated;
  if(operation==='start'){
   if(term)throw Error('Paid term already exists');
   updated=await tx.subscriptionTerm.create({data:{tenantId:id,plan:tenant.subscriptionPlan,startsAt:now,expiresAt:new Date(now.getTime()+Number(days)*86400000)}});
  }else{
   if(!term)throw Error('Paid term not initialized');
   if(operation==='reactivate'){
    if(term.status!=='CANCELLED' &&
       !(term.status==='ACTIVE' && term.expiresAt<=now))
      throw Error('Term is not cancelled or expired');

    updated=await tx.subscriptionTerm.update({
      where:{tenantId:id},
      data:{
        status:'ACTIVE',
        plan:tenant.subscriptionPlan,
        startsAt:now,
        expiresAt:new Date(now.getTime()+Number(days)*86400000),
        cancelAtPeriodEnd:false
      }
    });
   }else if(operation==='reactivate'){
    if(term.status!=='CANCELLED' &&
       !(term.status==='ACTIVE' && term.expiresAt<=now))
      throw Error('Term is not cancelled or expired');

    updated=await tx.subscriptionTerm.update({
      where:{tenantId:id},
      data:{
        status:'ACTIVE',
        plan:tenant.subscriptionPlan,
        startsAt:now,
        expiresAt:new Date(now.getTime()+Number(days)*86400000),
        cancelAtPeriodEnd:false
      }
    });
   }else if(operation==='renew'){
    if(term.status!=='ACTIVE')throw Error('Cancelled term cannot be renewed');
    updated=await tx.subscriptionTerm.update({where:{tenantId:id},data:{expiresAt:new Date(Math.max(now.getTime(),term.expiresAt.getTime())+Number(days)*86400000),cancelAtPeriodEnd:false}});
   }else if(operation==='cancelEnd'){
    if(term.status!=='ACTIVE')throw Error('Term not active');
    updated=await tx.subscriptionTerm.update({where:{tenantId:id},data:{cancelAtPeriodEnd:true}});
   }else if(operation==='cancelNow'){
    if(term.status!=='ACTIVE')throw Error('Term already cancelled');
    updated=await tx.subscriptionTerm.update({where:{tenantId:id},data:{status:'CANCELLED',expiresAt:now,cancelAtPeriodEnd:false}});
   }else{
    if(term.status!=='ACTIVE'||term.expiresAt<=now)throw Error('Term inactive or expired');
    // This is an administrative plan change, not proof of payment.
    await tx.tenant.update({where:{id},data:{subscriptionPlan:String(plan)}});
    updated=await tx.subscriptionTerm.update({where:{tenantId:id},data:{plan:String(plan)}});
    await tx.auditLog.create({data:{tenantId:id,actorId:'PLATFORM_OWNER',action:'PLATFORM_SUBSCRIPTION_APPROVED_'+String(plan),entity:'Tenant',entityId:id,metadata:{mode:'PLATFORM_LIFECYCLE',paymentVerified:false,previousPlan:tenant.subscriptionPlan}}});
   }
  }
  await tx.auditLog.create({data:{tenantId:id,actorId:'PLATFORM_OWNER',action:'PLATFORM_SUBSCRIPTION_LIFECYCLE_'+String(operation).toUpperCase(),entity:'SubscriptionTerm',entityId:updated.id,metadata:{operation:String(operation),plan:updated.plan,expiresAt:updated.expiresAt.toISOString(),status:updated.status,cancelAtPeriodEnd:updated.cancelAtPeriodEnd,mode:'MANUAL_ADMIN',paymentVerified:false}}});
  return {plan:updated.plan,status:updated.status,startsAt:updated.startsAt,expiresAt:updated.expiresAt,cancelAtPeriodEnd:updated.cancelAtPeriodEnd};
 });return NextResponse.json(result);
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Operation failed'},{status:409})}
}

export async function GET(_req:NextRequest,{params}:{params:Promise<{id:string}>}){
 if(!(await ownerAuthorized()))return NextResponse.json({error:'Forbidden'},{status:403});
 const {id}=await params;
 const tenant=await prisma.tenant.findUnique({where:{id},select:{id:true,subscriptionPlan:true,trial:{select:{status:true}},subscriptionTerm:true}});
 if(!tenant)return NextResponse.json({error:'Not found'},{status:404});
 const history=await prisma.auditLog.findMany({where:{tenantId:id,action:{startsWith:'PLATFORM_SUBSCRIPTION_LIFECYCLE_'}},orderBy:{createdAt:'desc'},take:20,select:{id:true,action:true,createdAt:true,metadata:true}});
 const [approval,provisioned]=await Promise.all([
  prisma.auditLog.findFirst({where:{tenantId:id,entity:'Tenant',entityId:id,action:'PLATFORM_SUBSCRIPTION_APPROVED_'+tenant.subscriptionPlan},select:{id:true}}),
  prisma.auditLog.findFirst({where:{tenantId:id,entity:'Tenant',entityId:id,action:'PLATFORM_COMPANY_CREATED'},orderBy:{id:'desc'},select:{metadata:true}})
 ]);
 const eligible=!!approval && ['BASIC','PRO','ENTERPRISE'].includes(tenant.subscriptionPlan) &&
  (tenant.trial?.status==='CONVERTED'||(!tenant.trial && ['BASIC','PRO','ENTERPRISE'].includes(String((provisioned?.metadata as any)?.accountType||''))));
 return NextResponse.json({tenant,history,eligible});
}
