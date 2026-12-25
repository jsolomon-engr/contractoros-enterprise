import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {documentLedgerReconciliation} from '@/lib/document-ledger-reconciliation';

export const dynamic = 'force-dynamic';

const csvCell = (value: string): string => {
  const safe = /^[=+@\-\t\r]/.test(value)
    ? "'" + value
    : value;

  return '"' + safe.replace(/"/g, '""') + '"';
};

export async function GET() {
  let actor;

  try {
    actor = await requireActor();
  } catch {
    return Response.json(
      {error: 'Unauthenticated'},
      {status: 401}
    );
  }

  if (!canUseLedger(actor.role)) {
    return Response.json(
      {error: 'Forbidden'},
      {status: 403}
    );
  }

  try{await requireSubscriptionModule(actor.tenantId,'document-reconciliation')}catch{return Response.json({error:'PLAN_UPGRADE_REQUIRED'},{status:403})}
  const report = await documentLedgerReconciliation(
    actor.tenantId
  );

  const lines = [
    ['Category', 'Reference', 'Detail'],
    ...report.issues.map(issue => [
      issue.category,
      issue.reference,
      issue.detail,
    ]),
  ];

  const csv =
    lines.map(line => line.map(csvCell).join(',')).join('\r\n') +
    '\r\n';

  return new Response('\uFEFF' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition':
        'attachment; filename="contractoros-document-reconciliation-exceptions.csv"',
      'Cache-Control': 'no-store',
    },
  });
}
