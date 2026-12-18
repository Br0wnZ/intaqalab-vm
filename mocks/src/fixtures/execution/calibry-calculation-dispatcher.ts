export type CalibryCalculationStatus = 'NO_DATA' | 'PENDING' | 'CALCULATING' | 'UP_TO_DATE' | 'ERROR';

export interface CalibryCalculation {
  status: CalibryCalculationStatus;
  calculatedAt: string | null;
  error: { code: string; message: string } | null;
}

export type CalibryProcedure = 'CET_SEG_VEL' | 'CET_MAO' | 'CET_PRES_MAN' | 'CET_ACON_MUNI';

export interface CalibryProcedureCalculation extends CalibryCalculation {
  procedure: CalibryProcedure;
}

export class CalibryCalculationConflict extends Error {
  constructor() {
    super('Calibry calculation already in progress');
  }
}

const calculationsByTrial = new Map<string, Map<CalibryProcedure, CalibryCalculation>>();

export function invalidateCalibryCalculation(fireTrialId: string, procedure: CalibryProcedure): void {
  let calculations = calculationsByTrial.get(fireTrialId);
  if (!calculations) {
    calculations = new Map();
    calculationsByTrial.set(fireTrialId, calculations);
  }
  const previous = calculations.get(procedure);
  calculations.set(procedure, { status: 'PENDING', calculatedAt: previous?.calculatedAt ?? null, error: null });
}

export function getCalibryCalculation(
  fireTrialId: string,
  fallback: CalibryCalculation,
  procedure: CalibryProcedure = 'CET_SEG_VEL',
): CalibryCalculation {
  const calculation = calculationsByTrial.get(fireTrialId)?.get(procedure) ?? fallback;
  return structuredClone(calculation);
}

export function recalculateCalibryCalculation(
  fireTrialId: string,
  procedure?: CalibryProcedure,
  options: { force?: boolean; simulateError?: boolean } = {},
): Promise<CalibryProcedureCalculation[]> {
  let calculations = calculationsByTrial.get(fireTrialId);
  if (!calculations) {
    calculations = new Map();
    calculationsByTrial.set(fireTrialId, calculations);
  }
  const trialCalculations = calculations;
  if (procedure && trialCalculations.get(procedure)?.status === 'CALCULATING') {
    return Promise.reject(new CalibryCalculationConflict());
  }
  const procedures: CalibryProcedure[] = procedure
    ? [procedure]
    : ['CET_SEG_VEL', 'CET_MAO', 'CET_PRES_MAN', 'CET_ACON_MUNI'];
  return Promise.all(
    procedures.map(async (selectedProcedure): Promise<CalibryProcedureCalculation> => {
      const previous = trialCalculations.get(selectedProcedure);
      if (previous?.status === 'CALCULATING' || (previous?.status === 'UP_TO_DATE' && !options.force)) {
        return { procedure: selectedProcedure, ...structuredClone(previous) };
      }
      trialCalculations.set(selectedProcedure, {
        status: 'CALCULATING',
        calculatedAt: previous?.calculatedAt ?? null,
        error: null,
      });
      await new Promise<void>((resolve) => setTimeout(resolve, 300));
      const calculation: CalibryCalculation = options.simulateError
        ? {
            status: 'ERROR',
            calculatedAt: previous?.calculatedAt ?? null,
            error: { code: 'CALIBRY_UNAVAILABLE', message: 'Calibry is temporarily unavailable' },
          }
        : { status: 'UP_TO_DATE', calculatedAt: new Date().toISOString(), error: null };
      trialCalculations.set(selectedProcedure, calculation);
      return { procedure: selectedProcedure, ...structuredClone(calculation) };
    }),
  );
}
