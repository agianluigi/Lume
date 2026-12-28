// Fixed precision: 12 decimal places. Reject rather than silently round input.
export const SCALE = 1_000_000_000_000n;
export function dec(value: string): bigint {
  if (!/^-?\d+(\.\d{1,12})?$/.test(value)) throw new Error('Importo decimale non valido');
  const negative = value.startsWith('-');
  const [whole, fraction = ''] = value.replace('-', '').split('.');
  const n = BigInt(whole) * SCALE + BigInt(fraction.padEnd(12, '0'));
  return negative ? -n : n;
}
export function fmt(n: bigint): string {
  const sign = n < 0n ? '-' : ''; const a = n < 0n ? -n : n;
  const f = (a % SCALE).toString().padStart(12, '0').replace(/0+$/, '');
  return sign + (a / SCALE).toString() + (f ? '.' + f : '');
}
export const mul = (a: bigint, b: bigint) => a * b / SCALE;
export const div = (a: bigint, b: bigint) => a * SCALE / b;
export const bps = (a: bigint, rate: number) => a * BigInt(rate) / 10000n;
export const floorStep = (n: bigint, step: bigint) => n / step * step;
