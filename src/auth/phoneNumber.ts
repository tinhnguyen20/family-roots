/**
 * What the login field needs to know about a phone number.
 *
 * Pulled out of Login.tsx so the rules can be tested without rendering
 * anything: which characters survive a keystroke, how the digits are grouped
 * back to the reader, and what E.164 string finally goes on the wire.
 *
 * The server takes E.164 and nothing else — phoneSchema in
 * server/src/lib/validation.ts — so `validatePhone` is the only place allowed
 * to decide what a finished number looks like. Everything else here is for the
 * person typing.
 */

export interface Country {
  iso: string
  name: string
  /** Dial code without the '+'. */
  dialCode: string
  /** Read faster than the name at a glance, which is the whole job of the button. */
  flag: string
  /**
   * The national number plan, where we know it: one '#' per digit, with the
   * separators a local would write. Absent means we know only the E.164
   * ceiling — all a country nobody can pick ever needs.
   */
  format?: string
  /**
   * False greys the option out. Verification is provisioned for +1 only, so a
   * number from anywhere else would be typed, sent, and never arrive; the
   * countries are listed anyway so the field reads as the international one it
   * will become rather than a US-shaped box.
   */
  selectable: boolean
}

// The bounds in phoneSchema's /^\+[1-9]\d{6,14}$/, counted as whole numbers.
const E164_MIN_DIGITS = 7
const E164_MAX_DIGITS = 15

export const US: Country = {
  iso: 'US',
  name: 'United States',
  dialCode: '1',
  flag: '🇺🇸',
  format: '(###) ###-####',
  selectable: true,
}

/** Greyed out, for the reason on Country.selectable. Alphabetical after the US. */
const OTHER_COUNTRIES: readonly Country[] = [
  { iso: 'AR', name: 'Argentina', dialCode: '54', flag: '🇦🇷', selectable: false },
  { iso: 'AU', name: 'Australia', dialCode: '61', flag: '🇦🇺', selectable: false },
  { iso: 'AT', name: 'Austria', dialCode: '43', flag: '🇦🇹', selectable: false },
  { iso: 'BE', name: 'Belgium', dialCode: '32', flag: '🇧🇪', selectable: false },
  { iso: 'BR', name: 'Brazil', dialCode: '55', flag: '🇧🇷', selectable: false },
  { iso: 'KH', name: 'Cambodia', dialCode: '855', flag: '🇰🇭', selectable: false },
  { iso: 'CA', name: 'Canada', dialCode: '1', flag: '🇨🇦', selectable: false },
  { iso: 'CL', name: 'Chile', dialCode: '56', flag: '🇨🇱', selectable: false },
  { iso: 'CN', name: 'China', dialCode: '86', flag: '🇨🇳', selectable: false },
  { iso: 'CO', name: 'Colombia', dialCode: '57', flag: '🇨🇴', selectable: false },
  { iso: 'CZ', name: 'Czechia', dialCode: '420', flag: '🇨🇿', selectable: false },
  { iso: 'DK', name: 'Denmark', dialCode: '45', flag: '🇩🇰', selectable: false },
  { iso: 'EG', name: 'Egypt', dialCode: '20', flag: '🇪🇬', selectable: false },
  { iso: 'FI', name: 'Finland', dialCode: '358', flag: '🇫🇮', selectable: false },
  { iso: 'FR', name: 'France', dialCode: '33', flag: '🇫🇷', selectable: false },
  { iso: 'DE', name: 'Germany', dialCode: '49', flag: '🇩🇪', selectable: false },
  { iso: 'GR', name: 'Greece', dialCode: '30', flag: '🇬🇷', selectable: false },
  { iso: 'HK', name: 'Hong Kong', dialCode: '852', flag: '🇭🇰', selectable: false },
  { iso: 'IN', name: 'India', dialCode: '91', flag: '🇮🇳', selectable: false },
  { iso: 'ID', name: 'Indonesia', dialCode: '62', flag: '🇮🇩', selectable: false },
  { iso: 'IE', name: 'Ireland', dialCode: '353', flag: '🇮🇪', selectable: false },
  { iso: 'IL', name: 'Israel', dialCode: '972', flag: '🇮🇱', selectable: false },
  { iso: 'IT', name: 'Italy', dialCode: '39', flag: '🇮🇹', selectable: false },
  { iso: 'JP', name: 'Japan', dialCode: '81', flag: '🇯🇵', selectable: false },
  { iso: 'LA', name: 'Laos', dialCode: '856', flag: '🇱🇦', selectable: false },
  { iso: 'MY', name: 'Malaysia', dialCode: '60', flag: '🇲🇾', selectable: false },
  { iso: 'MX', name: 'Mexico', dialCode: '52', flag: '🇲🇽', selectable: false },
  { iso: 'NL', name: 'Netherlands', dialCode: '31', flag: '🇳🇱', selectable: false },
  { iso: 'NZ', name: 'New Zealand', dialCode: '64', flag: '🇳🇿', selectable: false },
  { iso: 'NG', name: 'Nigeria', dialCode: '234', flag: '🇳🇬', selectable: false },
  { iso: 'NO', name: 'Norway', dialCode: '47', flag: '🇳🇴', selectable: false },
  { iso: 'PK', name: 'Pakistan', dialCode: '92', flag: '🇵🇰', selectable: false },
  { iso: 'PE', name: 'Peru', dialCode: '51', flag: '🇵🇪', selectable: false },
  { iso: 'PH', name: 'Philippines', dialCode: '63', flag: '🇵🇭', selectable: false },
  { iso: 'PL', name: 'Poland', dialCode: '48', flag: '🇵🇱', selectable: false },
  { iso: 'PT', name: 'Portugal', dialCode: '351', flag: '🇵🇹', selectable: false },
  { iso: 'SA', name: 'Saudi Arabia', dialCode: '966', flag: '🇸🇦', selectable: false },
  { iso: 'SG', name: 'Singapore', dialCode: '65', flag: '🇸🇬', selectable: false },
  { iso: 'ZA', name: 'South Africa', dialCode: '27', flag: '🇿🇦', selectable: false },
  { iso: 'KR', name: 'South Korea', dialCode: '82', flag: '🇰🇷', selectable: false },
  { iso: 'ES', name: 'Spain', dialCode: '34', flag: '🇪🇸', selectable: false },
  { iso: 'SE', name: 'Sweden', dialCode: '46', flag: '🇸🇪', selectable: false },
  { iso: 'CH', name: 'Switzerland', dialCode: '41', flag: '🇨🇭', selectable: false },
  { iso: 'TW', name: 'Taiwan', dialCode: '886', flag: '🇹🇼', selectable: false },
  { iso: 'TH', name: 'Thailand', dialCode: '66', flag: '🇹🇭', selectable: false },
  { iso: 'TR', name: 'Türkiye', dialCode: '90', flag: '🇹🇷', selectable: false },
  { iso: 'AE', name: 'United Arab Emirates', dialCode: '971', flag: '🇦🇪', selectable: false },
  { iso: 'GB', name: 'United Kingdom', dialCode: '44', flag: '🇬🇧', selectable: false },
  { iso: 'VN', name: 'Vietnam', dialCode: '84', flag: '🇻🇳', selectable: false },
]

/** The US first: it is the default, and scrolling to find it would be absurd. */
export const COUNTRIES: readonly Country[] = [US, ...OTHER_COUNTRIES]

/**
 * The country an ISO code names, or the default when it names none.
 *
 * Total on purpose: the <select> hands back a bare string, and a stale one must
 * leave the field with a working dial code rather than no country at all.
 */
export function countryFor(iso: string): Country {
  return COUNTRIES.find((country) => country.iso === iso) ?? US
}

/** How many national digits this country's numbers can hold. */
function nationalDigitLimit(country: Country): number {
  const planned = country.format?.match(/#/g)?.length
  return planned ?? E164_MAX_DIGITS - country.dialCode.length
}

/** Everything that is not 0-9, gone. */
function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, '')
}

/**
 * Whether the leading digits are this country's dial code rather than the start
 * of the number itself.
 *
 * Nothing about the digits alone can settle this: `12345678905` is both a
 * pasted +1 number and a ten-digit number with a slipped finger on the end. So
 * the two things the digits do not carry are consulted — whether the number was
 * written internationally, and whether it grew out of what was already there.
 */
function wearsDialCode(raw: string, digits: string, country: Country, previous: string): boolean {
  if (!digits.startsWith(country.dialCode)) return false

  // Written with a '+', which is what the '+' is for. This is the only signal
  // for a country with no national plan recorded, where nothing ever overflows.
  if (raw.trimStart().startsWith('+')) return true

  // Otherwise only an overflow betrays a dial code — and not when the value
  // simply grew by a keystroke, where the extra digit is a typo to refuse.
  if (digits.length <= nationalDigitLimit(country)) return false
  return !(previous.length > 0 && digits.startsWith(previous))
}

/**
 * The national digits to keep out of whatever the field just received —
 * a keystroke, a paste, an autofill.
 *
 * `previous` is the digits the field held a moment ago. It is what separates a
 * typo from a pasted country code; see wearsDialCode.
 */
export function takeNationalDigits(raw: string, country: Country, previous = ''): string {
  const digits = digitsOnly(raw)
  const limit = nationalDigitLimit(country)
  if (wearsDialCode(raw, digits, country, previous)) {
    return digits.slice(country.dialCode.length, country.dialCode.length + limit)
  }
  return digits.slice(0, limit)
}

/**
 * The digits grouped the way the country writes them.
 *
 * Punctuation only appears once the caret has moved past it, so a half-typed
 * number never wears separators for digits that are not there yet. The brackets
 * around an opening group are the one thing that has to be decided up front —
 * they are shown only once the number has outgrown that group, which is why
 * `555` reads as three plain digits and `5551` snaps to `(555) 1`.
 */
export function formatNational(digits: string, country: Country): string {
  if (!country.format) return digits

  const firstGroup = /^[^#]*(#+)/.exec(country.format)?.[1].length ?? 0
  const showOpening = digits.length > firstGroup

  let out = ''
  let pending = ''
  let next = 0
  for (const char of country.format) {
    if (char !== '#') {
      pending += char
      continue
    }
    if (next >= digits.length) break
    if (next > 0 || showOpening) out += pending
    pending = ''
    out += digits[next]
    next += 1
  }
  return out
}

export type PhoneResult =
  | { ok: true; e164: string }
  | { ok: false; error: string }

/**
 * Checks a national number and, on success, hands back the only form the
 * server accepts.
 */
export function validatePhone(digits: string, country: Country): PhoneResult {
  if (digits.length === 0) return { ok: false, error: 'Enter your phone number' }

  const planned = country.format?.match(/#/g)?.length
  if (planned !== undefined && digits.length !== planned) {
    return { ok: false, error: `A ${country.name} number has ${planned} digits` }
  }

  const total = country.dialCode.length + digits.length
  if (total < E164_MIN_DIGITS || total > E164_MAX_DIGITS) {
    return { ok: false, error: "That doesn't look like a complete phone number" }
  }

  return { ok: true, e164: `+${country.dialCode}${digits}` }
}

/** The shape of a number for this country, for use as placeholder text. */
export function placeholderFor(country: Country): string {
  return country.format?.replace(/#/g, '0') ?? ''
}

/** How many digits appear in `text`. */
export function digitCount(text: string): number {
  return digitsOnly(text).length
}

/**
 * Where the caret belongs in formatted text, given how many digits should sit
 * to its left.
 *
 * The field rewrites its own value on every keystroke, which resets the caret
 * to the end unless it is put back. Digit counts are the one coordinate that
 * survives that rewrite: separators appear and disappear, digits do not move
 * relative to each other.
 */
export function caretAfterDigits(formatted: string, count: number): number {
  if (count <= 0) return 0
  let seen = 0
  for (let index = 0; index < formatted.length; index += 1) {
    if (formatted[index] >= '0' && formatted[index] <= '9') {
      seen += 1
      if (seen === count) return index + 1
    }
  }
  return formatted.length
}
