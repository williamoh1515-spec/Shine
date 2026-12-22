import type { ReactElement } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { KneeTrend } from '../../domain/knee'
import { formatDate } from '../format'

const axisProps = { stroke: 'var(--axis)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false } as const
const margin = { top: 8, right: 8, bottom: 0, left: -16 }
const tooltip = {
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text)' },
  itemStyle: { color: 'var(--text)' },
  labelStyle: { color: 'var(--text-2)' },
} as const
const round1 = (v?: number) => (v === undefined ? undefined : Math.round(v * 10) / 10)

const line = (color: string) =>
  ({
    type: 'linear', stroke: color, strokeWidth: 2, connectNulls: true, isAnimationActive: false,
    dot: { r: 4, fill: color, stroke: 'var(--surface)', strokeWidth: 2, strokeDasharray: '0' }, activeDot: { r: 6 },
  }) as const

function Panel({ title, note, height, children }: { title: string; note: string; height: number; children: ReactElement }) {
  return (
    <div>
      <h3>{title}</h3>
      <p className="small muted">{note}</p>
      <div style={{ height }}>
        <ResponsiveContainer>{children}</ResponsiveContainer>
      </div>
    </div>
  )
}

/** Knee pain, long run and leg strength under each other, week by week on the same time axis. */
export function KneeTrendCharts({ trend, legName }: { trend: KneeTrend; legName?: string }) {
  const data = trend.weeks.map((w) => ({
    label: formatDate(w.week), during: w.during, morning: w.morning, km: round1(w.longRunKm), leg: round1(w.legKg),
  }))
  const has = (key: 'during' | 'morning' | 'km' | 'leg') => data.some((d) => d[key] !== undefined)
  if (!has('during') && !has('morning')) {
    return <p className="small muted">Your trend appears here after the first scores.</p>
  }
  const x = <XAxis dataKey="label" {...axisProps} minTickGap={24} />
  const grid = <CartesianGrid vertical={false} stroke="var(--grid)" />
  return (
    <>
      <Panel title="Knee pain" note="Worst score of each week, 0–10" height={190}>
        <LineChart data={data} margin={margin}>
          {grid}
          {x}
          <YAxis {...axisProps} domain={[0, 10]} ticks={[0, 3, 5, 10]} />
          <Tooltip {...tooltip} formatter={(v, name) => [`${String(v)}/10`, name]} />
          <Legend formatter={(name: string) => <span style={{ color: 'var(--text)' }}>{name}</span>} />
          <Line name="During sessions" dataKey="during" {...line('var(--series-1)')} />
          <Line name="Next morning" dataKey="morning" {...line('var(--series-2)')} strokeDasharray="5 4" />
        </LineChart>
      </Panel>
      {has('km') && (
        <Panel title="Longest run" note="km, each week" height={130}>
          <BarChart data={data} margin={margin}>
            {grid}
            {x}
            <YAxis {...axisProps} />
            <Tooltip {...tooltip} cursor={{ fill: 'var(--surface-2)' }} formatter={(v) => [`${String(v)} km`, 'Longest run']} />
            <Bar dataKey="km" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </Panel>
      )}
      {has('leg') && legName && (
        <Panel title={`Leg strength: ${legName}`} note="Best estimated one-rep max of each week, kg" height={130}>
          <LineChart data={data} margin={margin}>
            {grid}
            {x}
            <YAxis {...axisProps} domain={['auto', 'auto']} />
            <Tooltip {...tooltip} formatter={(v) => [`${String(v)} kg`, 'Estimated 1RM']} />
            <Line dataKey="leg" {...line('var(--series-1)')} />
          </LineChart>
        </Panel>
      )}
      <details>
        <summary className="small muted">Show as table</summary>
        <table className="small tabular data-table">
          <thead>
            <tr>
              {['Week of', 'During', 'Morning', 'Run km', 'Leg kg'].map((h) => (
                <th key={h} scope="col">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.label}>
                <td>{d.label}</td>
                <td>{d.during ?? '–'}</td>
                <td>{d.morning ?? '–'}</td>
                <td>{d.km ?? '–'}</td>
                <td>{d.leg ?? '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
