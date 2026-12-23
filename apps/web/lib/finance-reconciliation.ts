import {Prisma} from '@prisma/client';
import {prisma} from '@/lib/db';

const D = (v: Prisma.Decimal | number | string | null | undefined) =>
  new Prisma.Decimal(v ?? 0);

export async function financeReconciliation(tenantId: string) {
  const [journals, postings, periods] = await Promise.all([
    prisma.journal.findMany({
      where: {tenantId, postedAt: {not: null}},
      select: {
        id: true,
        reference: true,
        postedAt: true,
        lines: {
          select: {
            debit: true,
            credit: true,
            accountId: true,
          },
        },
      },
    }),
    prisma.accountingPosting.findMany({
      where: {tenantId},
      select: {
        sourceType: true,
        sourceId: true,
        postingEvent: true,
      },
    }),
    prisma.accountingPeriod.findMany({
      where: {tenantId},
      select: {
        code: true,
        startsAt: true,
        endsAt: true,
      },
    }),
  ]);

  const exceptions: {
    category: string;
    reference: string;
    detail: string;
  }[] = [];

  let totalDebits = D(0);
  let totalCredits = D(0);

  for (const journal of journals) {
    const debit = journal.lines.reduce(
      (sum, line) => sum.plus(D(line.debit)),
      D(0)
    );

    const credit = journal.lines.reduce(
      (sum, line) => sum.plus(D(line.credit)),
      D(0)
    );

    totalDebits = totalDebits.plus(debit);
    totalCredits = totalCredits.plus(credit);

    if (!debit.equals(credit) || journal.lines.length < 2) {
      exceptions.push({
        category: 'JOURNAL_INTEGRITY',
        reference: journal.reference,
        detail: `Debit ${debit.toFixed(2)}, Credit ${credit.toFixed(2)}, Lines ${journal.lines.length}`,
      });
    }

    if (
      journal.postedAt &&
      !periods.some(
        period =>
          journal.postedAt! >= period.startsAt &&
          journal.postedAt! <= period.endsAt
      )
    ) {
      exceptions.push({
        category: 'PERIOD_COVERAGE',
        reference: journal.reference,
        detail: 'Posted date is outside all configured accounting periods',
      });
    }
  }

  const postingCounts = new Map<string, number>();
  const reversalCounts = new Map<string, number>();

  for (const posting of postings) {
    const key = JSON.stringify([
      posting.sourceType,
      posting.sourceId,
      posting.postingEvent,
    ]);

    postingCounts.set(key, (postingCounts.get(key) ?? 0) + 1);

    if (posting.postingEvent === 'REVERSAL') {
      reversalCounts.set(
        posting.sourceId,
        (reversalCounts.get(posting.sourceId) ?? 0) + 1
      );
    }
  }

  for (const [key, count] of postingCounts) {
    if (count > 1) {
      exceptions.push({
        category: 'DUPLICATE_POSTING',
        reference: key,
        detail: `${count} posting identities found`,
      });
    }
  }

  for (const [sourceId, count] of reversalCounts) {
    if (count > 1) {
      exceptions.push({
        category: 'DUPLICATE_REVERSAL',
        reference: sourceId,
        detail: `${count} reversals found`,
      });
    }
  }

  return {
    journalCount: journals.length,
    postingCount: postings.length,
    periodCount: periods.length,
    totalDebits,
    totalCredits,
    difference: totalDebits.minus(totalCredits),
    exceptions,
  };
}
