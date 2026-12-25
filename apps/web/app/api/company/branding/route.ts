import {NextRequest,NextResponse} from 'next/server';
import {prisma} from '@/lib/db';import {requireActor,errorResponse} from '@/lib/guard';
export async function GET(){try{const actor=await requireActor();const tenant=await prisma.tenant.findUnique({where:{id:actor.tenantId},select:{name:true,websiteTitle:true,logoUrl:true,primaryColor:true}});return NextResponse.json(tenant);}catch(error){return errorResponse(error)}}
