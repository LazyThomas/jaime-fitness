import { calorieGoal, macroGrams, stepsKcal, todayKey, addDays } from './calc'
import { totals, weightOn, useStore, emptyDay, type Day } from './store'

export const STEP_BASELINE = 5000

/** Everything the Today screen needs for one day. */
export function useDaySummary(k: string) {
  const profile = useStore((s) => s.profile)!
  const weights = useStore((s) => s.weights)
  const day = useStore((s) => s.days[k]) ?? emptyDay()
  return summarize(day, k, profile, weights)
}

export function summarize(day: Day, k: string, profile: NonNullable<ReturnType<typeof useStore.getState>['profile']>, weights: Record<string, number>) {
  const w = weightOn(k, weights, profile.startWeightKg)
  const goal = calorieGoal(profile, w)
  const food = totals(day.food)
  const cardio = day.cardio.reduce((a, c) => a + c.kcal, 0)
  const steps = stepsKcal(Math.max(0, day.steps - STEP_BASELINE), w)
  const exercise = profile.addBackExercise ? cardio + steps : 0
  const budget = goal + exercise
  const macros = macroGrams(budget, profile.macros)
  return { w, goal, food, cardio, steps, exercise, budget, remaining: budget - food.kcal, macros, day }
}

/** A day counts toward the streak when anything was logged (food, quick add, or exercise). */
export const logged = (d?: Day) => !!d && (d.food.length > 0 || d.cardio.length > 0)

export function streaks(days: Record<string, Day>) {
  const t = todayKey()
  // Current streak: today counts if logged, otherwise start from yesterday so it isn't "broken" before she logs.
  let k = logged(days[t]) ? t : addDays(t, -1)
  let current = 0
  while (logged(days[k])) {
    current++
    k = addDays(k, -1)
  }
  const keys = Object.keys(days).filter((d) => logged(days[d])).sort()
  let best = 0, run = 0, prev = ''
  for (const d of keys) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return { current, best, total: keys.length }
}
