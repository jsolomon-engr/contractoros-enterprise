import { ownerAuthorized, sameOrigin } from '@/lib/platform-owner';
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
function authorized(req: NextRequest): boolean {
  const secret = process.env.CONTRACTOROS_PLATFORM_API_KEY;
  const supplied = req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
  if (!secret || secret.length < 32 || !supplied) return false;
  const a = Buffer.from(secret), b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}
function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}
export async function GET(req: NextRequest) {
  if (!(authorized(req) || await ownerAuthorized())) return error("Unauthorized", 401);
  const tenants = await prisma.tenant.findMany({
    select: { id: true, name: true, currency: true, createdAt: true, websiteTitle: true, logoUrl: true, primaryColor: true, accountStatus: true, subscriptionPlan: true,
      trial: { select: { status: true, expiresAt: true } },
      _count: { select: { users: true } } }, orderBy: { createdAt: "desc" }, take: 100
  });
  const approvals = await prisma.auditLog.findMany({
    where: {tenantId: {in: tenants.map(t => t.id)}, action: {in: [
      'PLATFORM_SUBSCRIPTION_APPROVED_BASIC',
      'PLATFORM_SUBSCRIPTION_APPROVED_PRO',
      'PLATFORM_SUBSCRIPTION_APPROVED_ENTERPRISE'
    ]}, entity: 'Tenant'},
    select: {tenantId: true, action: true, entityId: true}
  });
  const approved = new Set(approvals.filter(x => x.tenantId === x.entityId).map(x => x.tenantId + ':' + x.action));
  return NextResponse.json({tenants: tenants.map(t => ({...t,
    subscriptionApproved: ['BASIC','PRO','ENTERPRISE'].includes(t.subscriptionPlan) &&
      approved.has(t.id + ':PLATFORM_SUBSCRIPTION_APPROVED_' + t.subscriptionPlan)
  }))});
}
export async function POST(req: NextRequest) {
  if (!(authorized(req) || (await ownerAuthorized() && await sameOrigin()))) return error("Unauthorized", 401);
  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return error("Invalid JSON", 400); }
  const id = String(input.companyId ?? "").trim().toLowerCase();
  const name = String(input.companyName ?? "").trim();
  const email = String(input.adminEmail ?? "").trim().toLowerCase();
  const adminName = String(input.adminName ?? "").trim();
  const password = String(input.adminPassword ?? "");
  const currency = String(input.currency ?? "PHP").toUpperCase();
  const trialDays = Number(input.trialDays ?? 30);
  const accountType = String(input.accountType ?? 'TRIAL');
  if (!/^[a-z][a-z0-9-]{2,49}$/.test(id) || !name || name.length > 150 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !adminName || adminName.length > 150 ||
      password.length < 8 || !/^[A-Z]{3}$/.test(currency) ||
      !Number.isInteger(trialDays) || trialDays < 1 || trialDays > 90 || !['TRIAL','BASIC','PRO','ENTERPRISE'].includes(accountType))
    return error("Invalid company ID, administrator, currency, password or trial period", 400);
  const existing = await prisma.tenant.findUnique({ where: { id } });
  if (existing) return error("Company ID already exists", 409);
  const passwordHash = await bcrypt.hash(password, 12);
  const expiresAt = new Date(Date.now() + trialDays * 86400000);
  try {
    const created = await prisma.$transaction(async tx => {
      const tenant = await tx.tenant.create({ data: { id, name, currency, subscriptionPlan: accountType } });
      const admin = await tx.user.create({ data: { tenantId: id, email,
        name: adminName, role: "ADMIN", active: true, passwordHash } });
      if (accountType === 'TRIAL') await tx.trial.create({ data: { tenantId: id, expiresAt, status: "ACTIVE" } });
      await tx.auditLog.create({ data: { tenantId: id, actorId: admin.id,
        action: "PLATFORM_COMPANY_CREATED", entity: "Tenant", entityId: id,
        metadata: { trialDays: accountType === 'TRIAL' ? trialDays : null, accountType, approvalStatus: accountType === 'TRIAL' ? 'TRIAL' : 'PENDING', initiatedBy: "platform-api" } } });
      return tenant;
    });
    return NextResponse.json({ companyId: created.id, name: created.name,
      adminEmail: email, accountType, approvalStatus: accountType === 'TRIAL' ? 'TRIAL' : 'PENDING', trialExpiresAt: accountType === 'TRIAL' ? expiresAt.toISOString() : null }, { status: 201 });
  } catch (e) {
    if (typeof e === "object" && e !== null && "code" in e && e.code === "P2002")
      return error("Company or administrator already exists", 409);
    console.error("Company provisioning failed", e);
    return error("Provisioning failed", 500);
  }
}
