// Hash routes: #/, #/settings, #/share, #/fuel, #/knee, #/marathon, #/plans[/<plan>[/<day>]],
// #/join?p=…, #/w/<window>[/<exercise>]

export type Route =
  | { name: 'landing' }
  | { name: 'settings' }
  | { name: 'share' }
  | { name: 'fuel' }
  | { name: 'knee' }
  | { name: 'marathon' }
  | { name: 'plans'; planId?: string; dayId?: string }
  | { name: 'join'; payload: string }
  | { name: 'window'; windowId: string; exerciseId?: string }

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?')
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'settings') return { name: 'settings' }
  if (parts[0] === 'share') return { name: 'share' }
  if (parts[0] === 'fuel') return { name: 'fuel' }
  if (parts[0] === 'knee') return { name: 'knee' }
  if (parts[0] === 'marathon') return { name: 'marathon' }
  if (parts[0] === 'plans') return { name: 'plans', planId: parts[1], dayId: parts[2] }
  if (parts[0] === 'join') return { name: 'join', payload: new URLSearchParams(query).get('p') ?? '' }
  if (parts[0] === 'w' && parts[1]) return { name: 'window', windowId: parts[1], exerciseId: parts[2] }
  return { name: 'landing' }
}
