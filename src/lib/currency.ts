export const CURRENCY_CODE = 'NGN';
export const CURRENCY_SYMBOL = '₦';

function toNumber(amount: number | string | null | undefined): number {
  if (amount === null || amount === undefined) return 0;
  const n = typeof amount === 'string' ? parseFloat(amount) : amount;
  return Number.isFinite(n) ? n : 0;
}

export function formatNaira(amount: number | string | null | undefined): string {
  return CURRENCY_SYMBOL + toNumber(amount).toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatNairaShort(amount: number | string | null | undefined): string {
  const n = toNumber(amount);
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return CURRENCY_SYMBOL + (n / 1_000_000_000).toFixed(1) + 'B';
  if (abs >= 1_000_000) return CURRENCY_SYMBOL + (n / 1_000_000).toFixed(1) + 'M';
  if (abs >= 10_000) return CURRENCY_SYMBOL + (n / 1_000).toFixed(1) + 'k';
  return formatNaira(n);
}

export function nairaCsvHeader(): string {
  return `Amount (${CURRENCY_CODE})`;
}
