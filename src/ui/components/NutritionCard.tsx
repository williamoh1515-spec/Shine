import { useState } from 'react'
import { nutritionConfig, nutritionEvidence, type DayType } from '../../config/nutrition.config'
import { addMealNote, deleteMealNote, updateMealNote } from '../../data/repositories/meals'
import { dailyTargets, mealsShareText, type ShareDay } from '../../domain/nutrition'
import { dayTypeText, evidenceLevelText } from '../format'
import { localTime } from '../hooks/useToday'
import type { NutritionView } from '../state/nutritionView'
import { useSpeech } from '../hooks/useSpeech'

interface Props {
  view: NutritionView
  today: string
}

const DAY_TYPES: DayType[] = ['rest', 'strength', 'easyRun', 'longRun', 'carbLoad']

/** Today's protein/carb targets, quick meal notes, and sharing them with Claude for estimates. */
export function NutritionCard({ view, today }: Props) {
  const todayView = view.days.at(-1)
  const [chosen, setChosen] = useState<DayType>()
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string }>()
  const [message, setMessage] = useState('')
  const speech = useSpeech((heard) => setText((t) => (t.trim() === '' ? heard : `${t.trim()}, ${heard}`)))
  if (!todayView) return null

  const dayType = chosen ?? todayView.targets.dayType
  const t = dailyTargets(view.bodyMassKg, dayType, nutritionConfig)
  const unit = t.perKg ? 'g/kg' : 'g'

  const save = async () => {
    if (text.trim() === '') return
    await addMealNote({ date: today, time: localTime(), text })
    setText('')
    setMessage('')
  }

  const share = async (days: ShareDay[]) => {
    const withChoice = days.map((d) => (d.date === today ? { ...d, targets: t } : d))
    const body = mealsShareText(withChoice, view.bodyMassKg, (d) => dayTypeText[d], nutritionConfig)
    try {
      if (navigator.share) {
        await navigator.share({ text: body })
        return
      }
      await navigator.clipboard.writeText(body)
      setMessage('Copied. Paste it into Claude.')
    } catch (e) {
      // The share sheet was closed: nothing to do. Anything else: say so.
      if (e instanceof DOMException && e.name === 'AbortError') return
      setMessage('Could not share or copy here.')
    }
  }

  return (
    <section className="card nutrition" aria-label="Today's fuel">
      <h3>
        <span aria-hidden="true">🍽</span> Today's fuel
      </h3>

      <div className="chips" role="group" aria-label="Kind of day">
        {DAY_TYPES.map((d) => (
          <button key={d} aria-pressed={dayType === d} onClick={() => setChosen(d)}>
            {dayTypeText[d]}
          </button>
        ))}
      </div>

      <p className="nutrition-targets">
        Protein <strong className="tabular">{t.proteinG[0]}–{t.proteinG[1]} {unit}</strong>{' '}
        <span className="small muted">
          ({t.proteinPerMealG[0]}–{t.proteinPerMealG[1]} {unit} per meal)
        </span>
        <br />
        Carbs <strong className="tabular">{t.carbsG[0]}–{t.carbsG[1]} {unit}</strong>
      </p>
      {t.fuelDuringGPerHour && (
        <p className="small">
          🏃 On runs over {nutritionConfig.longRunMinutes} min, take {t.fuelDuringGPerHour[0]}–{t.fuelDuringGPerHour[1]} g carbs per hour
          (gels, a banana, sports drink); practise it before race day.
        </p>
      )}
      {dayType === 'carbLoad' && (
        <p className="small">🍝 Carb loading: mostly rice, pasta, bread, potatoes, juice; less fibre and fat than usual.</p>
      )}
      {t.perKg && <p className="small muted">Add your body weight in Settings to see grams.</p>}

      <h4>What I ate</h4>
      <textarea
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            void save()
          }
        }}
        placeholder="e.g. 2 eggs, toast, banana"
        aria-label="What I ate"
        enterKeyHint="done"
      />
      <div className="row">
        {speech.supported && (
          <button aria-pressed={speech.listening} aria-label={speech.listening ? 'Stop listening' : 'Speak'} onClick={speech.toggle}>
            🎤
          </button>
        )}
        <button className="primary grow" disabled={text.trim() === ''} onClick={() => void save()}>
          Save
        </button>
      </div>
      <p className="small muted">Tip: the 🎤 on the iPhone keyboard turns speech into text.</p>

      {todayView.meals.length > 0 && (
        <ul className="meal-notes">
          {todayView.meals.map((m) =>
            editing?.id === m.id ? (
              <li key={m.id} className="row">
                <input className="grow" value={editing.text} onChange={(e) => setEditing({ id: m.id, text: e.target.value })} aria-label="Edit meal" />
                <button
                  onClick={() => {
                    void updateMealNote(m.id, editing.text)
                    setEditing(undefined)
                  }}
                >
                  OK
                </button>
              </li>
            ) : (
              <li key={m.id} className="row">
                <span className="small muted tabular">{m.time}</span>
                <button className="ghost grow meal-text" onClick={() => setEditing({ id: m.id, text: m.text })}>
                  {m.text}
                </button>
                <button className="ghost" aria-label={`Delete ${m.text}`} onClick={() => void deleteMealNote(m.id)}>
                  ✕
                </button>
              </li>
            ),
          )}
        </ul>
      )}

      <div className="row wrap">
        <button className="grow" onClick={() => void share([todayView])}>
          Ask Claude: today
        </button>
        <button className="grow" onClick={() => void share(view.days)}>
          Ask Claude: 7 days
        </button>
      </div>
      <p className="small muted">Sends your notes and targets to the app you pick (e.g. Claude) for a rough protein and carb estimate.</p>
      {message && (
        <p className="small" role="status">
          {message}
        </p>
      )}

      <details>
        <summary className="small">ℹ What the evidence says</summary>
        <ul className="small">
          {nutritionEvidence.map((e) => (
            <li key={e.text}>
              <strong>{evidenceLevelText[e.level]}:</strong> {e.text}
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}
