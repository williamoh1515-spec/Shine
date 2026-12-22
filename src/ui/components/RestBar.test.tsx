// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RestBar } from './RestBar'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
const time = () => screen.getByRole('timer').textContent

function setup(sound: boolean) {
  const onBeep = vi.fn()
  const props = { seconds: 60, next: 'Box squat · set 2', onSound: vi.fn(), onBeep, onClose: vi.fn() }
  const view = render(<RestBar {...props} sound={sound} />)
  return { onBeep, setSound: (on: boolean) => view.rerender(<RestBar {...props} sound={on} />) }
}

describe('RestBar', () => {
  it('counts down, beeps once at zero, then shows the time over', () => {
    const { onBeep } = setup(true)
    expect(time()).toBe('01:00')
    advance(59_000)
    expect(time()).toBe('00:01')
    expect(onBeep).not.toHaveBeenCalled()
    advance(1_000)
    expect(onBeep).toHaveBeenCalledTimes(1)
    advance(12_000)
    expect(time()).toBe('+00:12')
    expect(onBeep).toHaveBeenCalledTimes(1)
  })

  it('stays silent when the sound is off, also if it is switched on afterwards', () => {
    const { onBeep, setSound } = setup(false)
    advance(61_000)
    setSound(true)
    advance(1_000)
    expect(onBeep).not.toHaveBeenCalled()
  })

  it('adds and removes 15 seconds, and beeps again after extra time', () => {
    const { onBeep } = setup(true)
    fireEvent.click(screen.getByText('−15 s'))
    expect(time()).toBe('00:45')
    advance(50_000)
    expect(onBeep).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('+15 s')) // from now, not from when the rest ended
    expect(time()).toBe('00:15')
    advance(15_000)
    expect(onBeep).toHaveBeenCalledTimes(2)
  })
})
