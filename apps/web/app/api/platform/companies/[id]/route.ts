import {NextRequest,NextResponse} from 'next/server';
import {prisma} from '@/lib/db';
import {ownerAuthorized,sameOrigin} from '@/lib/platform-owner';
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){
 if (!(await ownerAuthorized()) || !(await sameOrigin())) return NextResponse.json({error:'Forbidden'},{status:403});
 const {id}=await params;
 let body:Record<string,unknown>;try{body=await req.json();}catch{return NextResponse.json({error:'Invalid JSON'},{status:400});}
 const data: {name?:string;websiteTitle?:string;primaryColor?:string;logoUrl?:string;accountStatus?:string;subscriptionPlan?:string}={};
 if (typeof body.name==='string' && body.name.trim().length>0 && body.name.length<=150)data.name=body.name.trim();
 if (typeof body.websiteTitle==='string' && body.websiteTitle.length<=100)data.websiteTitle=body.websiteTitle.trim();
 if (typeof body.primaryColor==='string' && /^#[0-9a-fA-F]{6}$/.test(body.primaryColor))data.primaryColor=body.primaryColor;
 if (typeof body.logoUrl==='string' && (body.logoUrl==='' || (body.logoUrl.length<=500 && /^https:\/\//.test(body.logoUrl))))data.logoUrl=body.logoUrl;
 if (typeof body.accountStatus==='string' && ['ACTIVE','SUSPENDED'].includes(body.accountStatus))data.accountStatus=body.accountStatus;

 if (!Object.keys(data).length)return NextResponse.json({error:'No valid changes'},{status:400});
 const tenant=await prisma.tenant.findUnique({where:{id},select:{id:true}});if(!tenant)return NextResponse.json({error:'Not found'},{status:404});
 const updated=await prisma.$transaction(async tx=>{const result=await tx.tenant.update({where:{id},data});await tx.auditLog.create({data:{tenantId:id,actorId:'PLATFORM_OWNER',action:'PLATFORM_COMPANY_UPDATED',entity:'Tenant',entityId:id,metadata:{fields:Object.keys(data)}}});return result;});
 return NextResponse.json({id:updated.id,name:updated.name,websiteTitle:updated.websiteTitle,accountStatus:updated.accountStatus,subscriptionPlan:updated.subscriptionPlan});
}
