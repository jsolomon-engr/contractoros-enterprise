import {getServerSession} from 'next-auth';
import {authOptions} from './auth';
import {prisma} from './db';
import {Role} from '@prisma/client';
export async function requireActor(roles?:Role[]){const session=await getServerSession(authOptions);const user=(session as any)?.user;if(!user?.id||!user.tenantId)throw new Error('UNAUTHORIZED');const row=await prisma.user.findFirst({where:{id:user.id,tenantId:user.tenantId,active:true},select:{id:true,tenantId:true,role:true}});if(!row)throw new Error('UNAUTHORIZED');if(roles&&!roles.includes(row.role))throw new Error('FORBIDDEN');const trial=await prisma.trial.findUnique({where:{tenantId:row.tenantId}});if(trial&&(trial.status!=='ACTIVE'||trial.expiresAt<=new Date()))throw new Error('TRIAL_EXPIRED');return row;}
export function errorResponse(e:unknown){const message=e instanceof Error?e.message:'SERVER_ERROR';const status=message==='UNAUTHORIZED'?401:message==='FORBIDDEN'||message==='TRIAL_EXPIRED'?403:400;return Response.json({error:message},{status});}
