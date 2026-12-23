export function canUseLedger(role: string) {
  return role === 'ADMIN' || role === 'ACCOUNTANT';
}
