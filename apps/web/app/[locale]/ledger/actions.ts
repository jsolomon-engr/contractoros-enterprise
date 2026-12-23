'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';
import {prisma} from '@/lib/db';
import { requireActor } from '@/lib/guard';
import { canUseLedger } from '@/lib/ledger-access';

class LedgerInputError extends Error {}
const invalid = (message: string): never => { throw new LedgerInputError(message); };
const types = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'];
const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
function required(form: FormData, key: string, max: number) {
  const value = text(form, key);
  if (!value || value.length > max) invalid(`Enter ${key} (maximum ${max} characters).`);
  return value;
}
function cents(value: string) {
  if (!value) return BigInt(0);
  if (!/^\d{1,16}(?:\.\d{1,2})?$/.test(value)) invalid('Use nonnegative amounts with at most two decimal places.');
  const [whole, fraction = ''] = value.split('.');
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, '0'));
}
function amount(value: bigint) {
  return new Prisma.Decimal(`${value / BigInt(100)}.${String(value % BigInt(100)).padStart(2, '0')}`);
}
type Line = {accountId: string; debit: Prisma.Decimal; credit: Prisma.Decimal};
async function checkLines(tx: Prisma.TransactionClient, tenantId: string, lines: Line[]) {
  if (lines.length < 2) invalid('Enter at least two journal lines.');
  let debit = new Prisma.Decimal(0), credit = new Prisma.Decimal(0);
  for (const line of lines) {
    if (line.debit.lt(0) || line.credit.lt(0) || line.debit.gt(0) === line.credit.gt(0)) {
      invalid('Each line must have exactly one positive debit or credit.');
    }
    debit = debit.plus(line.debit);
    credit = credit.plus(line.credit);
  }
  if (!debit.eq(credit)) invalid('Total debits must equal total credits.');
  const ids = [...new Set(lines.map(line => line.accountId))];
  if (await tx.ledgerAccount.count({where: {tenantId, id: {in: ids}}}) !== ids.length) {
    invalid('Select accounts from this company only.');
  }
}

export async function ledgerAction(locale: string, form: FormData) {
  if (!/^[a-z]{2}(?:-[a-zA-Z]{2})?$/.test(locale)) throw new Error('Invalid locale');
  const actor = await requireActor();
  if (!canUseLedger(actor.role)) throw new Error('Access denied');
  const path = `/${locale}/ledger`;
  const operation = text(form, 'operation');
  let notice = '';
  let error = '';
  try {
    await prisma.$transaction(async tx => {
      const tenantId = actor.tenantId;
      const audit = (action: string, entity: string, entityId: string) => tx.auditLog.create({
        data: {tenantId, actorId: actor.id, action, entity, entityId},
      });
      if (operation === 'account') {
        const code = required(form, 'code', 32);
        const name = required(form, 'name', 120);
        const type = text(form, 'type');
        if (!types.includes(type)) invalid('Choose a valid account type.');
        const row = await tx.ledgerAccount.create({data: {tenantId, code, name, type}});
        await audit('CREATE', 'LedgerAccount', row.id);
        notice = 'Account created.';
      } else if (operation === 'draft') {
        const reference = required(form, 'reference', 64);
        const description = required(form, 'description', 240);
        const lines: Line[] = [];
        for (let i = 0; i < 6; i++) {
          const accountId = text(form, `account${i}`);
          const debit = text(form, `debit${i}`), credit = text(form, `credit${i}`);
          if (!accountId && !debit && !credit) continue;
          if (!accountId) invalid('Choose an account for every amount entered.');
          lines.push({accountId, debit: amount(cents(debit)), credit: amount(cents(credit))});
        }
        await checkLines(tx, tenantId, lines);
        const duplicate = await tx.journal.findFirst({where: {tenantId, reference}, select: {id: true}});
        if (duplicate) invalid('Journal reference already exists. Use a unique reference.');
        const journal = await tx.journal.create({data: {tenantId, reference, description}});
        await tx.journalLine.createMany({data: lines.map(line => ({...line, journalId: journal.id}))});
        await audit('CREATE', 'Journal', journal.id);
        notice = 'Draft journal saved. It does not affect the ledger until posted.';
      } else if (operation === 'post' || operation === 'reverse') {
        const id = required(form, 'journal', 128);
        const journal = await tx.journal.findFirst({where: {id, tenantId}, include: {lines: true}});
        if (!journal) return invalid('Journal not found.');
        await checkLines(tx, tenantId, journal.lines);
        if (operation === 'post') {
          const updated = await tx.journal.updateMany({where: {id, tenantId, postedAt: null}, data: {postedAt: new Date()}});
          if (updated.count !== 1) invalid('This journal is already posted.');
          await audit('POST', 'Journal', id);
          notice = 'Journal posted.';
        } else {
          if (!journal.postedAt || id.startsWith('reversal-')) invalid('Only original posted journals can be reversed.');
          const reversal = await tx.journal.create({data: {
            id: `reversal-${id}`, tenantId, reference: `REV-${journal.reference}`,
            description: `Reversal of ${journal.reference}`, postedAt: new Date(),
          }});
          await tx.journalLine.createMany({data: journal.lines.map(line => ({
            journalId: reversal.id, accountId: line.accountId, debit: line.credit, credit: line.debit,
          }))});
          await audit('REVERSE', 'Journal', reversal.id);
          notice = 'Reversal posted. The original journal was preserved.';
        }
      } else invalid('Unknown ledger action.');
    });
  } catch (e) {
    if (e instanceof LedgerInputError) error = e.message;
    else if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      error = operation === 'reverse' ? 'This journal already has a reversal.' : 'That account code already exists.';
    } else throw e;
  }
  revalidatePath(path);
  redirect(`${path}?${new URLSearchParams(error ? {error} : {notice})}`);
}
