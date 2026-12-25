import { NextRequest, NextResponse } from 'next/server';
import {createOwnerCookie,ownerCookieName,ownerAuthorized,sameOrigin,safeCompare} from '@/lib/platform-owner';
export const runtime='nodejs';
export async function GET() {return NextResponse.json({authenticated:await ownerAuthorized()});}
export async function POST(req:NextRequest) {
  if (!(await sameOrigin())) return NextResponse.json({error:'Origin rejected'},{status:403});
  const expected=process.env.CONTRACTOROS_PLATFORM_OWNER_PASSWORD;
  if (!expected || expected.length<16 || !process.env.CONTRACTOROS_PLATFORM_SESSION_SECRET) return NextResponse.json({error:'Platform login disabled'},{status:503});
  let password=''; try { const body=await req.json(); password=typeof body.password==='string'?body.password:''; } catch {}
  if (!safeCompare(password,expected)) return NextResponse.json({error:'Invalid credentials'},{status:401});
  const r=NextResponse.json({ok:true});
  r.cookies.set(ownerCookieName,createOwnerCookie(),{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:3600});
  return r;
}
export async function DELETE() {if (!(await sameOrigin())) return NextResponse.json({error:'Origin rejected'},{status:403});const r=NextResponse.json({ok:true});r.cookies.set(ownerCookieName,'',{path:'/',maxAge:0});return r;}
