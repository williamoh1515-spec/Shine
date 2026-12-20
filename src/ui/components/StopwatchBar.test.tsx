// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatClock } from '../format'
import { emptyRow, withSeconds } from './setRows'
import { StopwatchBar } from './StopwatchBar'

afterEach(cleanup)

function clock(start = 1_000_000) {
  let t = start
  return { now: () => t, advance: (ms: number) => (t += ms) }
}

describe('StopwatchBar', () => {
  it('times from start to stop and reports whole seconds', () => {
    const c = clock()
    const onStop = vi.fn()
    render(<StopwatchBar now={c.now} onStop={onStop} target="set 1" />)
    fireEvent.click(screen.getByText('Start'))
    act(() => void c.advance(45_400))
    fireEvent.click(screen.getByText('Stop → set 1'))
    expect(onStop).toHaveBeenCalledWith(45)
    expect(screen.getByLabelText('Stopwatch 00:45')).toBeTruthy()
  })

  it('pauses and resumes, then resets', () => {
    const c = clock()
    render(<StopwatchBar now={c.now} />)
    fireEvent.click(screen.getByText('Start'))
    act(() => void c.advance(10_000))
    fireEvent.click(screen.getByText('Stop'))
    act(() => void c.advance(60_000)) // paused: does not count
    fireEvent.click(screen.getByText('Resume'))
    act(() => void c.advance(5_000))
    fireEvent.click(screen.getByText('Stop'))
    expect(screen.getByLabelText('Stopwatch 00:15')).toBeTruthy()
    fireEvent.click(screen.getByText('Reset'))
    expect(screen.getByLabelText('Stopwatch 00:00')).toBeTruthy()
    expect(screen.getByText('Start')).toBeTruthy()
  })

  it('starts from zero after each stop when timing holds', () => {
    const c = clock()
    const onStop = vi.fn()
    render(<StopwatchBar now={c.now} onStop={onStop} resetOnStop />)
    fireEvent.click(screen.getByText('Start'))
    act(() => void c.advance(30_000))
    fireEvent.click(screen.getByText('Stop'))
    expect(onStop).toHaveBeenLastCalledWith(30)
    expect(screen.getByLabelText('Stopwatch 00:00')).toBeTruthy()
  })
})

describe('stopwatch helpers', () => {
  it('formats the clock', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(65_400)).toBe('01:05')
    expect(formatClock(3_725_000)).toBe('1:02:05')
  })

  it('writes seconds into one set only', () => {
    const rows = [emptyRow('x', { seconds: 45 }), emptyRow('x', { seconds: 45 })]
    const out = withSeconds(rows, 1, 38)
    expect(out.map((r) => r.seconds)).toEqual(['45', '38'])
  })
})
