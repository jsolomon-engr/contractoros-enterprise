
import Link from 'next/link';

export default function PlanUpgradeRequired() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-20">
      <section className="rounded-2xl border bg-white p-10 shadow-sm">
        <p className="mb-3 text-sm font-semibold text-blue-600">
          CONTRACTOROS SUBSCRIPTION
        </p>

        <h1 className="mb-4 text-3xl font-bold text-slate-900">
          Subscription Upgrade Required
        </h1>

        <p className="mb-6 text-slate-600">
          This feature is not included in your current
          subscription plan.
        </p>

        <p className="mb-8 text-slate-600">
          Contact your company administrator or the
          ContractorOS Platform Owner to request access.
        </p>

        <Link
          href="/en/dashboard"
          className="inline-block rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white"
        >
          Return to Dashboard
        </Link>
      </section>
    </main>
  );
}
