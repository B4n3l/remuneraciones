export type TributacionValor = "TRIBUTABLE" | "NO_TRIBUTABLE";

export const TRIBUTACION_OPCIONES: { value: TributacionValor; label: string }[] = [
  { value: "TRIBUTABLE", label: "Tributable" },
  { value: "NO_TRIBUTABLE", label: "No tributable" },
];

export function tributacionLabel(value: TributacionValor): string {
  return TRIBUTACION_OPCIONES.find((o) => o.value === value)?.label ?? value;
}
