export const CAUSALES_FINIQUITO = [
  "Art. 159 Num. 1 - Mutuo acuerdo de las partes.",
  "Art. 159 Num. 2 - Renuncia del trabajador.",
  "Art. 159 Num. 3 - Muerte del trabajador.",
  "Art. 159 Num. 4 - Vencimiento del plazo convenido en el contrato.",
  "Art. 159 Num. 5 - Conclusión del trabajo o servicio que dio origen al contrato.",
  "Art. 159 Num. 6 - Caso fortuito o fuerza mayor.",
  "Art. 160 Num. 1 a) - Falta de probidad del trabajador en el desempeño de sus funciones.",
  "Art. 160 Num. 1 b) - Conductas de acoso sexual.",
  "Art. 160 Num. 1 c) - Vías de hecho ejercidas por el trabajador en contra del empleador o de cualquier trabajador que se desempeñe en la misma empresa.",
  "Art. 160 Num. 1 d) - Injurias proferidas por el trabajador al empleador.",
  "Art. 160 Num. 1 e) - Conducta inmoral del trabajador que afecte a la empresa donde se desempeña.",
  "Art. 160 Num. 1 f) - Conductas de acoso laboral.",
  "Art. 160 Num. 2 - Negociaciones que ejecute el trabajador dentro del giro del negocio y que hubieren sido prohibidas por escrito en el respectivo contrato por el empleador.",
  "Art. 160 Num. 3 - No concurrencia del trabajador a sus labores sin causa justificada durante dos días seguidos, dos lunes en el mes o un total de tres días durante igual período de tiempo; asimismo, la falta injustificada, o sin aviso previo de parte del trabajador que tuviere a su cargo una actividad, faena o máquina cuyo abandono o paralización signifique una perturbación grave en la marcha de la obra.",
  "Art. 160 Num. 4 a) - Abandono del trabajo por parte del trabajador, entendiéndose por tal la salida intempestiva e injustificada del trabajador del sitio de la faena y durante las horas de trabajo, sin permiso del empleador o de quien lo represente.",
  "Art. 160 Num. 4 b) - Abandono del trabajo por parte del trabajador, entendiéndose por tal la negativa a trabajar sin causa justificada en las faenas convenidas en el contrato.",
  "Art. 160 Num. 5 - Actos, omisiones o imprudencias temerarias que afecten a la seguridad o al funcionamiento del establecimiento, a la seguridad o a la actividad de los trabajadores, o a la salud de éstos.",
  "Art. 160 Num. 6 - El perjuicio material causado intencionalmente en las instalaciones, maquinarias, herramientas, útiles de trabajo, productos o mercaderías.",
  "Art. 160 Num. 7 - Incumplimiento grave de las obligaciones que impone el contrato.",
  "Art. 161 Num. 1 - Necesidades de la empresa.",
  "Art. 161 Bis - Procedimiento concursal de liquidación de bienes del Empleador.",
  "Art. 161 Num. 2 - Desahucio escrito del empleador",
  "Art. 171 Num. 1 - Auto despido",
] as const;

// Surfaced first in the causal select (most frequent in practice).
export const CAUSALES_FRECUENTES = [
  "Art. 159 Num. 2 - Renuncia del trabajador.",
  "Art. 159 Num. 1 - Mutuo acuerdo de las partes.",
  "Art. 161 Num. 1 - Necesidades de la empresa.",
  "Art. 159 Num. 4 - Vencimiento del plazo convenido en el contrato.",
  "Art. 159 Num. 5 - Conclusión del trabajo o servicio que dio origen al contrato.",
] as const;

// Ordered for the <select>: frequent first, then the remaining catalog order.
export function causalOptionsOrdenadas(): string[] {
  const frecuentes = CAUSALES_FRECUENTES as readonly string[];
  return [
    ...CAUSALES_FRECUENTES,
    ...CAUSALES_FINIQUITO.filter((c) => !frecuentes.includes(c)),
  ];
}
