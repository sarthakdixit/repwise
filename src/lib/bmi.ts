export type BmiCategory = { label: string; color: string };

/** Plausible ranges; anything outside is treated as "not entered yet". */
export const HEIGHT_RANGE_CM = { min: 50, max: 272 };
export const WEIGHT_RANGE_KG = { min: 10, max: 500 };

/** Scale shown on the BMI bar. */
export const BMI_SCALE = { min: 15, max: 40 };

// WHO adult categories.
const CATEGORIES: { upTo: number; label: string; color: string }[] = [
  { upTo: 18.5, label: 'Underweight', color: '#5BB8FF' },
  { upTo: 25, label: 'Healthy weight', color: '#3DDC84' },
  { upTo: 30, label: 'Overweight', color: '#FFB84D' },
  { upTo: Infinity, label: 'Obese', color: '#FF5C5C' },
];

/** Colored bar segments for the BMI scale, cut at the category boundaries. */
export const BMI_SEGMENTS = CATEGORIES.map((c, i) => ({
  from: i === 0 ? BMI_SCALE.min : CATEGORIES[i - 1].upTo,
  to: Math.min(c.upTo, BMI_SCALE.max),
  color: c.color,
}));

export function calculateBmi(heightCm: number, weightKg: number): number | null {
  const validHeight = heightCm >= HEIGHT_RANGE_CM.min && heightCm <= HEIGHT_RANGE_CM.max;
  const validWeight = weightKg >= WEIGHT_RANGE_KG.min && weightKg <= WEIGHT_RANGE_KG.max;
  if (!validHeight || !validWeight) return null;
  const m = heightCm / 100;
  return weightKg / (m * m);
}

export function bmiCategory(bmi: number): BmiCategory {
  const match = CATEGORIES.find((c) => bmi < c.upTo) ?? CATEGORIES[CATEGORIES.length - 1];
  return { label: match.label, color: match.color };
}

/** Position of a BMI on the bar, 0 to 1. */
export function bmiPosition(bmi: number): number {
  return Math.min(1, Math.max(0, (bmi - BMI_SCALE.min) / (BMI_SCALE.max - BMI_SCALE.min)));
}
