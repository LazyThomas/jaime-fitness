// Date helpers, unit conversion and the calorie / macro math.

export const todayKey = () => dateKey(new Date())
export function dateKey(d: Date) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export function parseKey(k: string) {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function addDays(k: string, n: number) {
  const d = parseKey(k)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}
export function prettyDay(k: string) {
  const t = todayKey()
  if (k === t) return 'Today'
  if (k === addDays(t, -1)) return 'Yesterday'
  if (k === addDays(t, 1)) return 'Tomorrow'
  return parseKey(k).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

export const LB = 0.45359237
export const kgToLb = (kg: number) => kg / LB
export const lbToKg = (lb: number) => lb * LB

export type Sex = 'female' | 'male'
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very'
export type GoalMode = 'lose' | 'keep' | 'gain'

export const ACTIVITY: Record<Activity, { label: string; hint: string; factor: number }> = {
  sedentary: { label: 'Mostly sitting', hint: 'Desk job, little walking', factor: 1.2 },
  light: { label: 'Lightly active', hint: 'On your feet some of the day', factor: 1.375 },
  moderate: { label: 'Active', hint: 'On your feet most of the day', factor: 1.55 },
  active: { label: 'Very active', hint: 'Physical job or daily training', factor: 1.725 },
  very: { label: 'Athlete', hint: 'Hard training twice a day', factor: 1.9 },
}

export interface Profile {
  name: string
  sex: Sex
  age: number
  heightCm: number
  startWeightKg: number
  activity: Activity
  mode: GoalMode
  /** pounds per week for lose/gain */
  ratePerWeekLb: number
  goalWeightKg?: number
  macros: { p: number; c: number; f: number } // percent of calories
  waterGoalCups: number
  stepGoal: number
  addBackExercise: boolean
  units: 'imperial' | 'metric'
}

/** Mifflin-St Jeor resting energy. */
export function bmr(p: Pick<Profile, 'sex' | 'age' | 'heightCm'>, weightKg: number) {
  return 10 * weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161)
}

export function calorieGoal(p: Profile, weightKg: number) {
  const tdee = bmr(p, weightKg) * ACTIVITY[p.activity].factor
  // 1 lb of body weight is roughly 3500 kcal, so 1 lb/week is 500 kcal/day.
  const delta = p.mode === 'keep' ? 0 : (p.mode === 'lose' ? -1 : 1) * p.ratePerWeekLb * 500
  const floor = p.sex === 'female' ? 1200 : 1500
  return Math.round(Math.max(floor, tdee + delta) / 10) * 10
}

export function macroGrams(kcal: number, m: Profile['macros']) {
  return {
    p: Math.round((kcal * m.p) / 100 / 4),
    c: Math.round((kcal * m.c) / 100 / 4),
    f: Math.round((kcal * m.f) / 100 / 9),
  }
}

/** Cardio activities with MET values (Compendium of Physical Activities). */
export const CARDIO: { id: string; label: string; met: number }[] = [
  { id: 'walk', label: 'Walking, brisk', met: 4.3 },
  { id: 'walk-easy', label: 'Walking, easy', met: 3.0 },
  { id: 'run', label: 'Running', met: 9.8 },
  { id: 'jog', label: 'Jogging', met: 7.0 },
  { id: 'cycle', label: 'Cycling', met: 7.5 },
  { id: 'spin', label: 'Spin / indoor bike', met: 8.5 },
  { id: 'elliptical', label: 'Elliptical', met: 5.0 },
  { id: 'swim', label: 'Swimming', met: 6.0 },
  { id: 'hike', label: 'Hiking', met: 6.0 },
  { id: 'dance', label: 'Dance / Zumba', met: 6.5 },
  { id: 'hiit', label: 'HIIT class', met: 8.0 },
  { id: 'yoga', label: 'Yoga', met: 2.8 },
  { id: 'pilates', label: 'Pilates', met: 3.0 },
  { id: 'row', label: 'Rowing machine', met: 7.0 },
  { id: 'stairs', label: 'Stair climber', met: 9.0 },
]

export function cardioKcal(met: number, minutes: number, weightKg: number) {
  // Net of resting burn (MET - 1) so it isn't double-counted with the daily goal.
  return Math.round(((met - 1) * 3.5 * weightKg) / 200 * minutes)
}

/** Rough net calories from walking steps (about 0.04 kcal per step at 70 kg). */
export function stepsKcal(steps: number, weightKg: number) {
  return Math.round(steps * 0.00057 * weightKg)
}

export const r0 = (n: number) => Math.round(n)
export const r1 = (n: number) => Math.round(n * 10) / 10

export function fmtWeight(kg: number, units: Profile['units']) {
  return units === 'imperial' ? `${r1(kgToLb(kg))} lb` : `${r1(kg)} kg`
}
export function shownWeight(kg: number, units: Profile['units']) {
  return units === 'imperial' ? r1(kgToLb(kg)) : r1(kg)
}
export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}
