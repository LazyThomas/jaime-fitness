import { useStore, weightOn } from './store'
import { streaks } from './derived'
import { kgToLb, todayKey } from './calc'

export interface Milestone { id: string; emoji: string; label: string; hint: string; got: boolean }

export function useMilestones(): Milestone[] {
  const s = useStore()
  const p = s.profile!
  const st = streaks(s.days)
  const dayList = Object.values(s.days)
  const waterDays = dayList.filter((d) => d.water >= p.waterGoalCups && p.waterGoalCups > 0).length
  const stepDays = dayList.filter((d) => d.steps >= p.stepGoal && p.stepGoal > 0).length
  const cardio = dayList.reduce((a, d) => a + d.cardio.length, 0)
  const fasts = s.fasts.filter((f) => f.end && f.end - f.start >= f.targetH * 3600000).length
  const first = Object.keys(s.weights).sort()[0]
  const start = first ? s.weights[first] : p.startWeightKg
  const now = weightOn(todayKey(), s.weights, p.startWeightKg)
  const dir = p.mode === 'gain' ? 1 : -1
  const moved = kgToLb((now - start) * dir) // pounds in the goal direction
  const word = p.mode === 'gain' ? 'gained' : 'down'
  const reached = p.goalWeightKg != null && (p.mode === 'gain' ? now >= p.goalWeightKg : now <= p.goalWeightKg) && !!first

  return [
    { id: 'first', emoji: '🌱', label: 'First log', hint: 'Log anything', got: st.total > 0 },
    { id: 's3', emoji: '🔥', label: '3-day streak', hint: '3 days in a row', got: st.best >= 3 },
    { id: 's7', emoji: '⭐', label: '7-day streak', hint: 'A full week', got: st.best >= 7 },
    { id: 's30', emoji: '🏆', label: '30-day streak', hint: 'A month straight', got: st.best >= 30 },
    { id: 'w5', emoji: '🎯', label: `5 lb ${word}`, hint: `5 lb ${word}`, got: p.mode !== 'keep' && moved >= 5 },
    { id: 'w10', emoji: '💪', label: `10 lb ${word}`, hint: `10 lb ${word}`, got: p.mode !== 'keep' && moved >= 10 },
    { id: 'water', emoji: '💧', label: 'Hydrated', hint: 'Water goal 7 days', got: waterDays >= 7 },
    { id: 'steps', emoji: '👟', label: 'Step it up', hint: 'Step goal 10 days', got: stepDays >= 10 },
    { id: 'cardio', emoji: '🚴', label: 'Mover', hint: '20 cardio sessions', got: cardio >= 20 },
    { id: 'fast', emoji: '⏳', label: 'Patient', hint: '10 fasts at goal', got: fasts >= 10 },
    { id: 'goal', emoji: '🌸', label: 'Goal weight', hint: 'Reach your goal', got: reached },
    { id: 'days100', emoji: '💯', label: '100 days', hint: '100 days logged', got: st.total >= 100 },
  ]
}
