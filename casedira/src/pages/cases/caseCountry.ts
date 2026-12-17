/**
 * Countries are stored as two-letter ISO 3166-1 codes (`NG`). The browser knows their names.
 * Pure (Intl only, no React), so the unit tests run it as is.
 */

/** "NG" -> "Nigeria". `undefined` when it is not a two-letter code the browser knows. */
export function countryName(code: string | null | undefined): string | undefined {
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return undefined
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase())
    // An unknown code comes back as itself (`XX`) or as "Unknown Region" (`ZZ`): neither is a name.
    return name && name.toUpperCase() !== code.toUpperCase() && !/^unknown region$/i.test(name) ? name : undefined
  } catch {
    return undefined
  }
}

/** "Ikeja, Lagos, Nigeria": the parts that are filled in, smallest first. The country falls back to its code. */
export function placeText(city: string | null, state: string | null, country: string | null): string {
  return [city, state, countryName(country) ?? country].filter((part): part is string => !!part && part.trim() !== '').join(', ')
}
