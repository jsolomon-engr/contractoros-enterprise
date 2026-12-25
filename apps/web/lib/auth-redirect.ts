
import {redirect} from 'next/navigation';

export function redirectForAuthError(error: unknown): never {
  const message =
    error instanceof Error ? error.message : 'UNAUTHORIZED';

  if (message === 'TENANT_SUSPENDED') {
    redirect('/account-suspended');
  }

  if (message === 'TRIAL_EXPIRED') {
    redirect('/trial-expired');
  }

  if (message === 'PLAN_UPGRADE_REQUIRED') {
    redirect('/plan-upgrade-required');
  }

  if (message === 'SUBSCRIPTION_CANCELLED') {
    redirect('/subscription-cancelled');
  }

  if (message === 'SUBSCRIPTION_EXPIRED') {
    redirect('/subscription-expired');
  }

  if (message === 'SUBSCRIPTION_INACTIVE') {
    redirect('/subscription-inactive');
  }

  redirect('/login');
}
