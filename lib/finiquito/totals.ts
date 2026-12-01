export function calcularTotalFiniquito(items: readonly { monto: number }[]): number {
  return items.reduce((acc, item) => acc + item.monto, 0);
}
