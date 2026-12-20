// Daily nutrition targets: grams per kg of body mass, scaled to the day's training.
// Ranges, not prescriptions; individual needs vary. Sources:
// - Protein: Morton et al. 2018, BJSM (meta-analysis, 49 RCTs): gains in muscle from resistance
//   training plateau around 1.6 g/kg/day; 2.2 g/kg covers the upper confidence bound. Spread over
//   3–4 meals (Schoenfeld & Aragon 2018, JISSN).
// - Carbohydrate: IOC consensus on sports nutrition 2011 (Burke et al.) and ACSM / Academy of
//   Nutrition and Dietetics / Dietitians of Canada position 2016: light days 3–5 g/kg, moderate
//   (~1 h) 5–7, endurance 1–3 h 6–10, carb loading 10–12 g/kg for 36–48 h before a race over 90 min.
//   During exercise over ~75–90 min: 30–60 g/h (Jeukendrup 2014, Sports Med).
// The day-type bands below are the lower part of each band: one session a day, not a pro's volume.

export type DayType = 'rest' | 'strength' | 'easyRun' | 'longRun' | 'carbLoad'

export interface NutritionConfig {
  proteinGPerKg: [number, number]
  /** Meals a day the protein is spread over. */
  proteinMeals: [number, number]
  carbsGPerKg: Record<DayType, [number, number]>
  /** A run or ride at least this long makes it a long-run day (and calls for carbs during it). */
  longRunMinutes: number
  fuelDuringGPerHour: [number, number]
  /** Days before race day that are carb-loading days. */
  carbLoadDaysBeforeRace: number
  /** For runs logged with distance only (6:30/km, an easy pace). */
  fallbackPaceSecPerKm: number
  /** Targets are rounded to this many grams. */
  roundToG: number
}

export const nutritionConfig: NutritionConfig = {
  proteinGPerKg: [1.6, 2.2],
  proteinMeals: [3, 4],
  carbsGPerKg: {
    rest: [3, 5],
    strength: [5, 7],
    easyRun: [5, 7],
    longRun: [6, 8],
    carbLoad: [10, 12],
  },
  longRunMinutes: 75,
  fuelDuringGPerHour: [30, 60],
  carbLoadDaysBeforeRace: 2,
  fallbackPaceSecPerKm: 390,
  roundToG: 5,
}

export type EvidenceLevel = 'strong' | 'moderate' | 'weak'

/** Shown in the "What the evidence says" box. */
export const nutritionEvidence: { level: EvidenceLevel; text: string }[] = [
  { level: 'strong', text: 'Enough carbohydrate for the running, more on long-run days, and 30–60 g per hour during runs over ~75 min (practise it before race day).' },
  { level: 'strong', text: 'Protein ~1.6 g per kg a day, spread over 3–4 meals: supports the leg strength that eases kneecap pain.' },
  { level: 'strong', text: 'Eat enough overall. Under-eating while running a lot is linked to bone stress injuries. Losing more than ~1 kg a month during the block means eat more, mostly carbs.' },
  { level: 'moderate', text: 'Vitamin D in winter if a blood test shows it is low (linked to stress fractures).' },
  { level: 'moderate', text: '~15 g gelatin or collagen with vitamin C about an hour before tendon work raised a collagen marker in a small study.' },
  { level: 'weak', text: 'Omega-3 (oily fish) and curcumin eased osteoarthritis pain a little in some trials; not studied for a cartilage fissure. No food repairs cartilage.' },
  { level: 'weak', text: 'Avoid routine ibuprofen before runs: it hides warning pain and may slow tissue adaptation.' },
]
