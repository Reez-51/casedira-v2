/** Initials for an avatar, e.g. "Mwangi family" -> "MF". */
export const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

export const uid = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : Date.now() + '-' + Math.random().toString(16).slice(2)
