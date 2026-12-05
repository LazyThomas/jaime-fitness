import type { Food } from './store'
import { COMMON } from './commonFoods'

const r = (n: unknown) => Math.round((Number(n) || 0) * 10) / 10

/* ---------- Open Food Facts (packaged foods, barcodes) ---------- */

interface OffProduct {
  code?: string
  product_name?: string
  brands?: string | string[]
  serving_size?: string
  serving_quantity?: number | string
  nutriments?: Record<string, number | string>
}

function fromOff(p: OffProduct, code?: string): Food | null {
  const n = p.nutriments ?? {}
  const name = (p.product_name ?? '').trim()
  if (!name) return null
  const brand = Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0]?.trim()
  const sq = Number(p.serving_quantity)
  const hasServing = sq > 0 && n['energy-kcal_serving'] != null
  if (hasServing) {
    return {
      id: `off-${code ?? p.code}`,
      name,
      brand,
      serving: p.serving_size || `${sq} g`,
      grams: sq,
      kcal: Math.round(Number(n['energy-kcal_serving'])),
      p: r(n.proteins_serving),
      c: r(n.carbohydrates_serving),
      f: r(n.fat_serving),
      source: 'off',
      barcode: code ?? p.code,
    }
  }
  if (n['energy-kcal_100g'] == null) return null
  return {
    id: `off-${code ?? p.code}`,
    name,
    brand,
    serving: '100 g',
    grams: 100,
    kcal: Math.round(Number(n['energy-kcal_100g'])),
    p: r(n.proteins_100g),
    c: r(n.carbohydrates_100g),
    f: r(n.fat_100g),
    source: 'off',
    barcode: code ?? p.code,
  }
}

const OFF_FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments'

export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<Food | null> {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`, { signal })
  if (res.status === 404) return null
  if (!res.ok) throw new Error('lookup failed')
  const j = await res.json()
  return j.status === 1 && j.product ? fromOff(j.product, code) : null
}

async function searchOff(q: string, signal?: AbortSignal): Promise<Food[]> {
  try {
    const res = await fetch(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=15&langs=en&fields=${OFF_FIELDS}`,
      { signal },
    )
    if (!res.ok) throw new Error()
    const j = await res.json()
    return (j.hits ?? []).map((p: OffProduct) => fromOff(p)).filter(Boolean) as Food[]
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    // Fallback to the classic search endpoint.
    const res = await fetch(
      `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&json=1&page_size=15&fields=${OFF_FIELDS}`,
      { signal },
    )
    if (!res.ok) return []
    const j = await res.json()
    return (j.products ?? []).map((p: OffProduct) => fromOff(p)).filter(Boolean) as Food[]
  }
}

/* ---------- USDA FoodData Central (whole / generic foods) ---------- */

interface UsdaFood {
  fdcId: number
  description: string
  brandName?: string
  brandOwner?: string
  servingSize?: number
  servingSizeUnit?: string
  householdServingFullText?: string
  foodNutrients: { nutrientId?: number; nutrientNumber?: string; value?: number }[]
}

function nutrient(f: UsdaFood, ids: number[], nums: string[]) {
  const x = f.foodNutrients.find((n) => ids.includes(n.nutrientId ?? -1) || nums.includes(n.nutrientNumber ?? ''))
  return x?.value ?? 0
}

function tidy(s: string) {
  const t = s.toLowerCase().replace(/\s+/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function fromUsda(f: UsdaFood): Food {
  // Search results are per 100 g (or per 100 ml for some branded items).
  let kcal = nutrient(f, [1008, 2047, 2048], ['208', '957', '958'])
  if (!kcal) {
    const p = nutrient(f, [1003], ['203']), c = nutrient(f, [1005], ['205']), fat = nutrient(f, [1004], ['204'])
    kcal = p * 4 + c * 4 + fat * 9
  }
  const base = { p: nutrient(f, [1003], ['203']), c: nutrient(f, [1005], ['205']), f: nutrient(f, [1004], ['204']) }
  const size = f.servingSize && (f.servingSizeUnit ?? '').toLowerCase().startsWith('g') ? f.servingSize : 0
  const k = size ? size / 100 : 1
  return {
    id: `usda-${f.fdcId}`,
    name: tidy(f.description),
    brand: f.brandName || f.brandOwner || undefined,
    serving: size ? `${f.householdServingFullText ? f.householdServingFullText + ' ' : ''}(${Math.round(size)} g)` : '100 g',
    grams: size || 100,
    kcal: Math.round(kcal * k),
    p: r(base.p * k),
    c: r(base.c * k),
    f: r(base.f * k),
    source: 'usda',
  }
}

async function searchUsda(q: string, key: string, signal?: AbortSignal): Promise<Food[]> {
  const res = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key || 'DEMO_KEY')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: q, pageSize: 20, dataType: ['Foundation', 'SR Legacy', 'Survey (FNDDS)', 'Branded'] }),
    signal,
  })
  if (!res.ok) throw new Error(res.status === 429 ? 'rate' : 'usda')
  const j = await res.json()
  return (j.foods ?? []).map(fromUsda)
}

/* ---------- combined search ---------- */

export function searchLocal(q: string, custom: Food[]): Food[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hit = (f: Food) => words.every((w) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(w))
  return [...custom.filter(hit), ...COMMON.filter(hit)].slice(0, 12)
}

export interface SearchResult { foods: Food[]; note?: string }

export async function searchFoods(q: string, key: string, signal?: AbortSignal): Promise<SearchResult> {
  const [usda, off] = await Promise.allSettled([searchUsda(q, key, signal), searchOff(q, signal)])
  if (signal?.aborted) throw new DOMException('aborted', 'AbortError')
  const seen = new Set<string>()
  const out: Food[] = []
  const a = usda.status === 'fulfilled' ? usda.value : []
  const b = off.status === 'fulfilled' ? off.value : []
  // A few generic USDA foods first, then alternate with packaged products.
  const order = [...a.slice(0, 4)]
  for (let i = 0; i < Math.max(a.length - 4, b.length); i++) order.push(...[b[i], a[i + 4]].filter(Boolean))
  for (const f of order) {
    const key = `${f.name}|${f.brand ?? ''}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(f)
  }
  let note: string | undefined
  if (usda.status === 'rejected' && (usda.reason as Error)?.message === 'rate')
    note = 'The free food database is busy right now. Showing packaged foods only.'
  else if (usda.status === 'rejected' && off.status === 'rejected') note = "Couldn't reach the food database. Check your connection."
  return { foods: out, note }
}
