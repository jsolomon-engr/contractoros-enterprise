import {requireSubscriptionModule} from '@/lib/subscription-module-access';
import {redirectForAuthError} from "@/lib/auth-redirect";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {requireActor} from '@/lib/guard';
import {canUseLedger} from '@/lib/ledger-access';
import {financeReconciliation} from '@/lib/finance-reconciliation';

export const dynamic = 'force-dynamic';

export default async function FinanceReconciliation({
  params:paramsPromise,
}: {
  params: Promise<{locale: string}>;
}) {
  const params = await paramsPromise;
  let actor;

  try {
    actor = await requireActor()
 await requireSubscriptionModule(actor.tenantId,'finance-reconciliation');;
  } catch (error) { redirectForAuthError(error); }

  if (!canUseLedger(actor.role)) {
    return (
      <section className="panel" role="alert">
        <h1>Access denied</h1>
        <p>Financial reconciliation is restricted to authorized users.</p>
      </section>
    );
  }

  const report = await financeReconciliation(actor.tenantId);

  const money = (value: {toFixed: (digits: number) => string}) =>
    `PHP ${value.toFixed(2)}`;

  return (
    <main className="space-y-6">
      <header>
        <Link
          href={`/${params.locale}/period-reports`}
          className="text-blue-600"
        >
          ← Period Reports
        </Link>

        <h1 className="text-3xl font-bold mt-3">
          Financial Reconciliation
        </h1>

        <p className="text-slate-500">
          Read-only accounting integrity checks
        </p>
      </header>

      <section className="panel">
        <h2 className="text-xl font-bold">Reconciliation Summary</h2>

        <p>Posted journals: {report.journalCount}</p>
        <p>Posting records: {report.postingCount}</p>
        <p>Accounting periods: {report.periodCount}</p>

        <p>Total debits: {money(report.totalDebits)}</p>
        <p>Total credits: {money(report.totalCredits)}</p>

        <p
          className={
            report.difference.isZero()
              ? 'text-green-700 font-bold'
              : 'text-red-700 font-bold'
          }
        >
          Difference: {money(report.difference)}
        </p>
      </section>

      <section className="panel">
        <h2 className="text-xl font-bold">
          Reconciliation Exceptions
        </h2>

        {report.exceptions.length === 0 ? (
          <p className="text-green-700">
            No exceptions detected by the implemented checks.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Reference</th>
                  <th>Details</th>
                </tr>
              </thead>

              <tbody>
                {report.exceptions.map((item, index) => (
                  <tr key={index} className="border-t">
                    <td className="py-2">{item.category}</td>
                    <td>{item.reference}</td>
                    <td>{item.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="text-sm text-slate-500">
        Development validation only. No accounting data is modified.
        These checks do not constitute a financial audit.
      </p>
    </main>
  );
}
