import { useAppData } from './app-data';

export type Unit = 'kg' | 'lb';

const LB_PER_KG = 2.20462262185;

export function kgToUnit(kg: number, unit: Unit): number {
  return unit === 'kg' ? kg : kg * LB_PER_KG;
}

export function unitToKg(value: number, unit: Unit): number {
  return unit === 'kg' ? value : value / LB_PER_KG;
}

/** One decimal at most, with no trailing ".0". */
function tidy(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Weights are always stored in kg; these helpers convert to and from what the user sees. */
export function useUnit() {
  const { profile } = useAppData();
  const unit = profile.unit;
  return {
    unit,
    /** kg -> number in the user's unit, rounded for display and editing. */
    toDisplay: (kg: number) => tidy(kgToUnit(kg, unit)),
    /** number typed in the user's unit -> kg for storage. */
    fromDisplay: (value: number) => unitToKg(value, unit),
    /** "62.5 kg" or "137.8 lb". */
    format: (kg: number) => `${tidy(kgToUnit(kg, unit))} ${unit}`,
  };
}
