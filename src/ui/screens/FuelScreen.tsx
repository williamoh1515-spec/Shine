import { NutritionCard } from '../components/NutritionCard'
import type { AppState } from '../state/derive'

interface Props {
  state: AppState
  today: string
  navigate: (hash: string) => void
}

/** Today's fuel: daily protein/carb targets and meal notes. Opened from the home header. */
export function FuelScreen({ state, today, navigate }: Props) {
  return (
    <div className="stack">
      <header className="topbar">
        <button className="ghost" aria-label="Back" onClick={() => navigate('#/')}>
          ←
        </button>
        <h1 className="grow">🍽 Today's fuel</h1>
      </header>
      <NutritionCard view={state.nutrition} today={today} />
    </div>
  )
}
