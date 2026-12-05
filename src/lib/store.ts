import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { todayKey, uid, type Profile } from './calc'

export interface Food {
  id: string
  name: string
  brand?: string
  /** e.g. "1 cup (245 g)" */
  serving: string
  kcal: number
  p: number
  c: number
  f: number
  source: 'usda' | 'off' | 'custom' | 'common'
  barcode?: string
  /** grams in one serving, when known, so people can log by weight */
  grams?: number
}

export interface Entry {
  id: string
  name: string
  brand?: string
  serving: string
  servings: number
  kcal: number
  p: number
  c: number
  f: number
  at: number
}

export interface Cardio { id: string; kind: string; label: string; minutes: number; kcal: number }

export interface Day {
  food: Entry[]
  water: number
  steps: number
  cardio: Cardio[]
}

export interface SavedMeal { id: string; name: string; items: Entry[] }
export interface Fast { start: number; end?: number; targetH: number }
export interface Grocery { id: string; text: string; done: boolean }

export const emptyDay = (): Day => ({ food: [], water: 0, steps: 0, cardio: [] })

interface State {
  profile: Profile | null
  theme: 'system' | 'light' | 'dark'
  days: Record<string, Day>
  weights: Record<string, number>
  customFoods: Food[]
  meals: SavedMeal[]
  plan: Record<string, Entry[]>
  grocery: Grocery[]
  fast: Fast | null
  fasts: Fast[]
  fastTargetH: number
  usdaKey: string

  setProfile: (p: Profile) => void
  setTheme: (t: State['theme']) => void
  patchDay: (k: string, fn: (d: Day) => Day) => void
  addEntries: (k: string, e: Omit<Entry, 'id' | 'at'>[]) => void
  removeEntry: (k: string, id: string) => void
  updateEntry: (k: string, id: string, servings: number) => void
  setWeight: (k: string, kg: number | null) => void
  saveFood: (f: Food) => void
  deleteFood: (id: string) => void
  saveMeal: (m: SavedMeal) => void
  deleteMeal: (id: string) => void
  addPlan: (k: string, e: Omit<Entry, 'id' | 'at'>[]) => void
  removePlan: (k: string, id: string) => void
  setGrocery: (g: Grocery[]) => void
  startFast: () => void
  endFast: () => void
  setFastTarget: (h: number) => void
  set: (p: Partial<State>) => void
}

const stamp = (e: Omit<Entry, 'id' | 'at'>[]): Entry[] => e.map((x) => ({ ...x, id: uid(), at: Date.now() }))

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      profile: null,
      theme: 'system',
      days: {},
      weights: {},
      customFoods: [],
      meals: [],
      plan: {},
      grocery: [],
      fast: null,
      fasts: [],
      fastTargetH: 16,
      usdaKey: '',

      setProfile: (profile) => set({ profile }),
      setTheme: (theme) => set({ theme }),
      patchDay: (k, fn) => set((s) => ({ days: { ...s.days, [k]: fn(s.days[k] ?? emptyDay()) } })),
      addEntries: (k, e) => get().patchDay(k, (d) => ({ ...d, food: [...d.food, ...stamp(e)] })),
      removeEntry: (k, id) => get().patchDay(k, (d) => ({ ...d, food: d.food.filter((x) => x.id !== id) })),
      updateEntry: (k, id, servings) =>
        get().patchDay(k, (d) => ({ ...d, food: d.food.map((x) => (x.id === id ? { ...x, servings } : x)) })),
      setWeight: (k, kg) =>
        set((s) => {
          const w = { ...s.weights }
          if (kg == null) delete w[k]
          else w[k] = kg
          return { weights: w }
        }),
      saveFood: (f) => set((s) => ({ customFoods: [f, ...s.customFoods.filter((x) => x.id !== f.id)] })),
      deleteFood: (id) => set((s) => ({ customFoods: s.customFoods.filter((x) => x.id !== id) })),
      saveMeal: (m) => set((s) => ({ meals: [m, ...s.meals.filter((x) => x.id !== m.id)] })),
      deleteMeal: (id) => set((s) => ({ meals: s.meals.filter((x) => x.id !== id) })),
      addPlan: (k, e) => set((s) => ({ plan: { ...s.plan, [k]: [...(s.plan[k] ?? []), ...stamp(e)] } })),
      removePlan: (k, id) => set((s) => ({ plan: { ...s.plan, [k]: (s.plan[k] ?? []).filter((x) => x.id !== id) } })),
      setGrocery: (grocery) => set({ grocery }),
      startFast: () => set((s) => ({ fast: { start: Date.now(), targetH: s.fastTargetH } })),
      endFast: () =>
        set((s) => (s.fast ? { fast: null, fasts: [{ ...s.fast, end: Date.now() }, ...s.fasts].slice(0, 200) } : {})),
      setFastTarget: (h) => set((s) => ({ fastTargetH: h, fast: s.fast ? { ...s.fast, targetH: h } : null })),
      set: (p) => set(p),
    }),
    { name: 'bloom-v1', version: 1 },
  ),
)

export const useDay = (k: string) => useStore((s) => s.days[k]) ?? EMPTY
const EMPTY = emptyDay()

/** Latest logged weight on or before a day, falling back to the starting weight. */
export function weightOn(k: string, weights: Record<string, number>, fallback: number) {
  let best: string | null = null
  for (const d in weights) if (d <= k && (!best || d > best)) best = d
  return best ? weights[best] : fallback
}

export function totals(items: Entry[]) {
  return items.reduce(
    (a, e) => ({ kcal: a.kcal + e.kcal * e.servings, p: a.p + e.p * e.servings, c: a.c + e.c * e.servings, f: a.f + e.f * e.servings }),
    { kcal: 0, p: 0, c: 0, f: 0 },
  )
}

export const isToday = (k: string) => k === todayKey()
