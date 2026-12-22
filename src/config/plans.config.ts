import type { Plan, TimeConfig } from '../domain/plans'
import type { RestConfig } from '../domain/rest'

// Ready-made plans. Exercises come from the catalog; a unit test checks every plan against the
// opposite-muscle balance pairs (balance.config.ts), so an edit can't unbalance it silently.
// Sets × reps follow the strength defaults: 1–3 RIR, 2–3 hard sets per exercise.

export const plans: Plan[] = [
  {
    id: 'knee-base',
    name: 'Knee-first base · 3 leg days',
    summary: '3 days a week, ~50–65 min each. Heavy, slow leg work in knee-friendly ranges, calves and hips; upper body kept at maintenance.',
    why: 'Built for kneecap (patellofemoral) pain before a running block. Quads and hips get most of the work, because for kneecap pain the guidelines point to quadriceps and hip strengthening (Crossley/Collins consensus statements). Tempo lifts follow the heavy slow resistance method used for tendons (Kongsgaard 2009). Knee ranges stay where the kneecap is under the least stress (Steinkamp 1993, a biomechanics study). Pain up to 3/10 during a set is fine if the knee is back to normal the next morning.',
    windowId: 'strength',
    kneeCheck: true,
    balanceExempt: {
      pairIds: ['hamstrings-quads'],
      reason:
        'Quad-focused on purpose: quad strength is what eases kneecap pain. Hamstrings get Romanian deadlifts and Nordic curls (~6 sets a week), enough for running; matching the quads set for set would add fatigue with no benefit to the knee.',
    },
    days: [
      {
        id: 'a',
        title: 'A · Squat and calves',
        items: [
          { exerciseId: 'spanish-squat', sets: 4, holdSec: [30, 45], kneeRangeDeg: [60, 70], note: 'Warm-up: often eases kneecap pain for an hour or two.', home: { exerciseId: 'spanish-squat', note: 'At home: loop the band (doubled) or a strap round a sturdy post or a closed door hinge side. Warm-up: often eases kneecap pain for an hour or two.' } },
          { exerciseId: 'box-squat', sets: 4, reps: [5, 6], main: true, tempo: '2-1-1', kneeRangeDeg: [0, 90], note: 'Box at a height where the knee bends no more than ~90° without pain. Lower it only after two good weeks.', home: { exerciseId: 'rear-foot-elevated-split-squat', sets: 3, reps: [6, 10], tempo: '3-1-1', kneeRangeDeg: [0, 90], note: 'Sets per leg. Cushion under the back knee to stop at ~90°. One leg with two dumbbells is about as hard as a heavy box squat.' } },
          { exerciseId: 'romanian-deadlift', sets: 3, reps: [6, 8], superset: 'C1', tempo: '3-0-1', home: { exerciseId: 'db-romanian-deadlift', sets: 3, reps: [8, 12], tempo: '3-0-1' } },
          { exerciseId: 'side-plank', sets: 3, holdSec: [20, 40], superset: 'C2', note: 'Lift the top leg slowly 6–8 times during each hold.' },
          { exerciseId: 'seated-calf-raise', sets: 3, reps: [12, 15], superset: 'D1', tempo: '2-0-1', home: { exerciseId: 'bent-knee-calf-raise', sets: 3, reps: [12, 15], tempo: '2-0-1', note: 'Sets per leg.' } },
          { exerciseId: 'tibialis-raise', sets: 2, reps: [15, 20], superset: 'D2' },
          { exerciseId: 'bench-press', sets: 3, reps: [5, 8], superset: 'E1', note: 'Maintenance.', home: { exerciseId: 'db-floor-press', sets: 3, reps: [6, 12], note: 'Maintenance.' } },
          { exerciseId: 'pull-up', sets: 3, reps: [5, 8], superset: 'E2', note: 'Maintenance: stop 2 reps before failure.' },
        ],
      },
      {
        id: 'b',
        title: 'B · Single leg and hips',
        items: [
          { exerciseId: 'split-squat-box', sets: 3, reps: [8, 10], main: true, tempo: '3-0-3', kneeRangeDeg: [0, 90], note: 'Heavy slow: count 3 s down and 3 s up. Raise the box if the front knee complains.', home: { exerciseId: 'split-squat-box', note: 'With a dumbbell in each hand; log the total of both. Heavy slow: 3 s down, 3 s up. Raise the box if the front knee complains.' } },
          { exerciseId: 'hip-thrust', sets: 3, reps: [8, 10], superset: 'B1', tempo: '1-2-2', note: 'Hold 2 s at the top.', home: { exerciseId: 'hip-thrust', reps: [10, 15], note: 'Back on the sofa edge, a dumbbell or kettlebell on the hips; one leg when two gets easy. Hold 2 s at the top.' } },
          { exerciseId: 'nordic-curl', sets: 3, reps: [3, 5], superset: 'B2', note: 'Lower over 3 s; stop where you lose control.', home: { exerciseId: 'nordic-curl', note: 'Heels hooked under the sofa, cushion under the knees. Lower over 3 s; stop where you lose control.' } },
          { exerciseId: 'step-down', sets: 3, reps: [8, 10], superset: 'C1', tempo: '3-0-1', kneeRangeDeg: [0, 75], note: 'From a 10–15 cm step. Knee over the second toe, hips level.' },
          { exerciseId: 'copenhagen-plank', sets: 3, holdSec: [15, 25], superset: 'C2', note: 'Short lever: knee on the bench.', home: { exerciseId: 'copenhagen-plank', note: 'Short lever: knee on the box or a chair seat.' } },
          { exerciseId: 'single-leg-calf-raise', sets: 3, reps: [10, 15], superset: 'D1', tempo: '2-0-1', note: 'Aim for 25 clean reps per leg before the long runs get long.' },
          { exerciseId: 'ab-wheel', sets: 2, reps: [6, 10], superset: 'D2' },
        ],
      },
      {
        id: 'c',
        title: 'C · Heavy and slow',
        items: [
          { exerciseId: 'trap-bar-deadlift', sets: 4, reps: [4, 6], main: true, kneeRangeDeg: [0, 90], note: 'High handles keep the knee bend moderate.', home: { exerciseId: 'single-leg-rdl', sets: 3, reps: [6, 10], tempo: '3-0-1', note: 'Sets per leg, a dumbbell or kettlebell in the opposite hand. Free hand on the wall if balance limits you.' } },
          { exerciseId: 'leg-press', sets: 4, reps: [8, 15], main: true, tempo: '3-0-3', kneeRangeDeg: [0, 80], note: 'Heavy slow: start around 15 reps, go a little heavier each week, ~8 reps by week 6.', home: { exerciseId: 'single-leg-box-squat', sets: 3, reps: [6, 12], tempo: '3-0-3', kneeRangeDeg: [0, 80], note: 'Sets per leg. Heavy slow: 3 s down, 3 s up. Box high enough that the knee stops at ~80°; heavier kettlebell, then a lower box.' } },
          { exerciseId: 'leg-extension', sets: 3, reps: [10, 12], superset: 'C1', tempo: '2-0-3', kneeRangeDeg: [45, 90], note: 'Only from 90° to 45°: the last part to a straight knee is the hardest on the kneecap cartilage.', home: { exerciseId: 'band-leg-extension', sets: 3, reps: [12, 20], tempo: '2-1-3', kneeRangeDeg: [45, 90], note: 'Sets per leg. Only from 90° to 45°.' } },
          { exerciseId: 'single-leg-balance', sets: 2, holdSec: [30, 45], superset: 'C2' },
          { exerciseId: 'db-overhead-press', sets: 3, reps: [6, 10], superset: 'D1', note: 'Maintenance.' },
          { exerciseId: 'barbell-row', sets: 3, reps: [6, 10], superset: 'D2', note: 'Maintenance.', home: { exerciseId: 'db-row', sets: 3, reps: [8, 12], note: 'Maintenance. Sets per arm.' } },
        ],
      },
    ],
  },
  {
    id: 'legs-push-pull',
    name: 'Strength & balance · Legs / Push / Pull',
    summary: '3 days a week, ~50–55 min each. Big lifts first, core in every session.',
    why: 'One day per area keeps sessions short. Hamstrings, rear shoulders and shoulder rotators get more work than usual to protect knees and shoulders; every exercise is paired with its opposite muscles.',
    windowId: 'strength',
    days: [
      {
        id: 'legs',
        title: 'Legs + core',
        items: [
          { exerciseId: 'back-squat', sets: 3, reps: [5, 8], superset: 'A1', main: true },
          { exerciseId: 'nordic-curl', sets: 3, reps: [3, 6], superset: 'A2' },
          { exerciseId: 'romanian-deadlift', sets: 3, reps: [6, 10], superset: 'B1' },
          { exerciseId: 'step-down', sets: 2, reps: [8, 12], superset: 'B2' },
          { exerciseId: 'lateral-band-walk', sets: 2, reps: [10, 20], superset: 'C1' },
          { exerciseId: 'copenhagen-plank', sets: 2, holdSec: [20, 30], superset: 'C2' },
          { exerciseId: 'single-leg-calf-raise', sets: 2, reps: [10, 15], superset: 'D1' },
          { exerciseId: 'tibialis-raise', sets: 2, reps: [15, 25], superset: 'D2' },
        ],
      },
      {
        id: 'push',
        title: 'Push (chest & shoulders) + core',
        items: [
          { exerciseId: 'bench-press', sets: 3, reps: [5, 8], superset: 'A1', main: true },
          { exerciseId: 'face-pull', sets: 2, reps: [12, 15], superset: 'A2' },
          { exerciseId: 'db-overhead-press', sets: 3, reps: [6, 10], superset: 'B1', main: true },
          { exerciseId: 'cable-external-rotation', sets: 2, reps: [10, 15], superset: 'B2' },
          { exerciseId: 'push-up', sets: 2, reps: [8, 20], superset: 'C1', note: 'Stop 2 reps before failure.' },
          { exerciseId: 'ab-wheel', sets: 3, reps: [6, 10], superset: 'C2' },
          { exerciseId: 'side-plank', sets: 2, holdSec: [20, 45] },
        ],
      },
      {
        id: 'pull',
        title: 'Pull + core',
        items: [
          { exerciseId: 'deadlift', sets: 3, reps: [3, 5], superset: 'A1', main: true },
          { exerciseId: 'hanging-knee-raise', sets: 3, reps: [8, 12], superset: 'A2' },
          { exerciseId: 'pull-up', sets: 3, reps: [4, 8], superset: 'B1', main: true, note: 'Add weight once 3 × 8 is easy.' },
          { exerciseId: 'barbell-row', sets: 3, reps: [6, 10], superset: 'B2' },
          { exerciseId: 'face-pull', sets: 2, reps: [12, 15], superset: 'C1' },
          { exerciseId: 'back-extension', sets: 2, reps: [8, 15], superset: 'C2' },
        ],
      },
    ],
  },
  {
    id: 'full-body-3',
    name: 'Full body ×3 · strength focus',
    summary: '3 days a week, ~55 min each. Squat, bench and pull-ups twice a week.',
    why: 'Training each main lift about twice a week tends to build strength faster than once. Choose this if lifting numbers matter most; the knee and shoulder work is spread over the three days.',
    windowId: 'strength',
    days: [
      {
        id: 'a',
        title: 'Full body A',
        items: [
          { exerciseId: 'back-squat', sets: 3, reps: [5, 8], main: true },
          { exerciseId: 'bench-press', sets: 3, reps: [5, 8], superset: 'B1', main: true },
          { exerciseId: 'face-pull', sets: 2, reps: [12, 15], superset: 'B2' },
          { exerciseId: 'pull-up', sets: 3, reps: [4, 8], superset: 'C1', main: true },
          { exerciseId: 'nordic-curl', sets: 2, reps: [3, 6], superset: 'C2' },
          { exerciseId: 'ab-wheel', sets: 2, reps: [6, 10] },
        ],
      },
      {
        id: 'b',
        title: 'Full body B',
        items: [
          { exerciseId: 'deadlift', sets: 3, reps: [3, 5], main: true },
          { exerciseId: 'db-overhead-press', sets: 3, reps: [6, 10], superset: 'B1', main: true },
          { exerciseId: 'barbell-row', sets: 3, reps: [6, 10], superset: 'B2' },
          { exerciseId: 'step-down', sets: 2, reps: [8, 12], superset: 'C1' },
          { exerciseId: 'back-extension', sets: 2, reps: [8, 15], superset: 'C2' },
          { exerciseId: 'lateral-band-walk', sets: 2, reps: [10, 20], superset: 'D1' },
          { exerciseId: 'copenhagen-plank', sets: 2, holdSec: [20, 30], superset: 'D2' },
          { exerciseId: 'cable-external-rotation', sets: 2, reps: [10, 15] },
        ],
      },
      {
        id: 'c',
        title: 'Full body C',
        items: [
          { exerciseId: 'back-squat', sets: 3, reps: [5, 8], main: true },
          { exerciseId: 'bench-press', sets: 3, reps: [5, 8], superset: 'B1', main: true },
          { exerciseId: 'single-leg-rdl', sets: 2, reps: [6, 10], superset: 'B2' },
          { exerciseId: 'pull-up', sets: 3, reps: [4, 8], superset: 'C1', main: true },
          { exerciseId: 'hanging-knee-raise', sets: 2, reps: [8, 12], superset: 'C2' },
          { exerciseId: 'single-leg-calf-raise', sets: 2, reps: [10, 15], superset: 'D1' },
          { exerciseId: 'tibialis-raise', sets: 2, reps: [15, 25], superset: 'D2' },
        ],
      },
    ],
  },
]

// Rough minutes per set including rest. Estimates for planning, not rules.
export const planTimeConfig: TimeConfig = {
  warmUpMin: 8,
  // Heavy compound lifts: ~2–3 min rest plus the set.
  mainSetMin: 4,
  setMin: 2.5,
  bodyweightSetMin: 2,
  supersetShare: 0.6,
}

export const plansById: Record<string, Plan> = Object.fromEntries(plans.map((p) => [p.id, p]))

// Rest between sets. Longer rest helps heavy lifts (Schoenfeld 2016: 3 min beat 1 min for strength
// and size; Grgic 2018 review: >2 min for strength in trained people). For size, resting more than
// ~60 s helps a little and more than ~90 s adds little (Singer 2024 meta-analysis). The exact
// seconds are a compromise with a ~1 h session; the changeover is a practical guess.
export const restConfig: RestConfig = {
  mainSec: 150,
  loadedSec: 90,
  lightSec: 60,
  supersetSec: 90,
  changeoverSec: 20,
}
