import Link from 'next/link';

export default function StatusPage() {
  return (
    <main className="min-h-screen grid place-items-center bg-navy-950 p-6">
      <section className="panel w-full max-w-lg space-y-6">
        <h1 className="text-2xl font-bold">Subscription Cancelled</h1>
        <p>Your company&apos;s ContractorOS subscription has been cancelled.</p>
        <p className="text-slate-500">
          Please contact your company administrator or the ContractorOS Platform Owner to reactivate your subscription.
        </p>
        <Link className="btn inline-block" href="/login">
          Return to Sign In
        </Link>
      </section>
    </main>
  );
}
