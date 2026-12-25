import {tenantEntitled} from "./entitlement";
import type {NextAuthOptions} from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import {compare} from 'bcryptjs';
import {prisma} from './db';
import {z} from 'zod';
const login=z.object({email:z.string().email(),password:z.string().min(1),tenantId:z.string().min(1)});
export const authOptions:NextAuthOptions={session:{strategy:'jwt',maxAge:8*60*60},providers:[CredentialsProvider({name:'Company account',credentials:{tenantId:{label:'Company ID',type:'text'},email:{label:'Email',type:'email'},password:{label:'Password',type:'password'}},async authorize(credentials){const parsed=login.safeParse(credentials);if(!parsed.success)return null;const {tenantId,email,password}=parsed.data;const user=await prisma.user.findUnique({where:{tenantId_email:{tenantId,email}}});if(!user?.active||!(await compare(password,user.passwordHash)))return null;const tenant=await prisma.tenant.findUnique({where:{id:tenantId},select:{accountStatus:true}});if(!tenant||tenant.accountStatus!=='ACTIVE')return null;if(!(await tenantEntitled(tenantId)))return null;return {id:user.id,email:user.email,name:user.name,role:user.role,tenantId} as any;}})],callbacks:{async jwt({token,user}){if(user){token.role=(user as any).role;token.tenantId=(user as any).tenantId;}return token;},async session({session,token}){(session as any).user.id=token.sub;(session as any).user.role=token.role;(session as any).user.tenantId=token.tenantId;return session;}} ,pages:{signIn:'/login'},secret:process.env.NEXTAUTH_SECRET};
