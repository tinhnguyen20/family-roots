import { useLayoutEffect, useRef } from 'react'
import {
  COUNTRIES,
  caretAfterDigits,
  countryFor,
  digitCount,
  formatNational,
  placeholderFor,
  takeNationalDigits,
  type Country,
} from '../auth/phoneNumber'

interface PhoneFieldProps {
  /** The digits' id, for the label above, which the caller draws. */
  id: string
  testId: string
  country: Country
  /** The bare national digits, never the string on screen. */
  digits: string
  onCountry: (country: Country) => void
  onDigits: (digits: string) => void
  /** Enter in the digits: send the code. */
  onEnter: () => void
  /** A code is on its way: Backspace over a separator waits too. */
  pending?: boolean
}

/**
 * A phone number: the country picker and the digits inside one frame, the
 * digits formatted as they are typed. Signing in and adding a number to an
 * account both ask through this.
 *
 * The number is held as the country plus its bare national digits, never as
 * the string on screen: what is displayed carries brackets and dashes, and
 * what the server takes is E.164. validatePhone owns the conversion.
 */
export function PhoneField({ id, testId, country, digits, onCountry, onDigits, onEnter, pending = false }: PhoneFieldProps) {
  // The field rewrites its own value on every keystroke — that is what
  // formatting as you type means — and a rewritten value drops the caret at the
  // end. These two carry the caret across the rewrite, measured in digits,
  // which is the only coordinate the separators cannot shift.
  const phoneRef = useRef<HTMLInputElement>(null)
  const caretDigitsRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    const wanted = caretDigitsRef.current
    caretDigitsRef.current = null
    const input = phoneRef.current
    if (wanted === null || !input) return
    const at = caretAfterDigits(input.value, wanted)
    input.setSelectionRange(at, at)
  })

  const phoneChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const caret = input.selectionStart ?? input.value.length
    caretDigitsRef.current = digitCount(input.value.slice(0, caret))
    onDigits(takeNationalDigits(input.value, country, digits))
  }

  /**
   * Backspace and Delete over a separator.
   *
   * The browser would take out the bracket or the dash, which formatNational
   * puts straight back — the value never changes, so React never re-renders,
   * and the caret is left stranded on the wrong side of the punctuation. Taking
   * out the digit the separator is attached to is what the keypress meant.
   */
  const phoneKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      // A form around the field would submit as well.
      event.preventDefault()
      onEnter()
      return
    }
    const back = event.key === 'Backspace'
    if ((!back && event.key !== 'Delete') || pending) return

    const input = event.currentTarget
    const from = input.selectionStart
    const to = input.selectionEnd
    // A selection deletes exactly what is highlighted; only a bare caret has to
    // guess which digit was meant.
    if (from === null || to === null || from !== to) return

    const side = back ? input.value.slice(0, from) : input.value.slice(from)
    if (side.length === 0 || /\d/.test(back ? side.slice(-1) : side.slice(0, 1))) return

    event.preventDefault()
    const before = digitCount(input.value.slice(0, from))
    const cut = back ? before - 1 : before
    if (cut < 0 || cut >= digits.length) return
    caretDigitsRef.current = cut
    onDigits(digits.slice(0, cut) + digits.slice(cut + 1))
  }

  return (
    // The frame is on the wrapper, like .ft-search-field, so the country button
    // and the digits sit inside one box instead of reading as two unrelated
    // fields.
    <div className="ft-phone-field">
      <div className="ft-phone-country">
        {/* A real <select>, made transparent and laid over the compact
            flag-and-code label. That keeps the native dropdown — the
            iOS/Android wheel, type-ahead, arrow keys, `disabled` — while the
            closed state stays two glyphs wide instead of showing "United
            States" inside the number field. */}
        <select
          className="ft-phone-select"
          aria-label="Country calling code"
          value={country.iso}
          onChange={(e) => {
            const next = countryFor(e.target.value)
            onCountry(next)
            // Re-clip rather than keep: the new country's plan may be shorter,
            // and carrying extra digits over would leave the field holding a
            // number it will not accept.
            onDigits(takeNationalDigits(digits, next))
          }}
        >
          {COUNTRIES.map((option) => (
            <option key={option.iso} value={option.iso} disabled={!option.selectable}>
              {option.flag} {option.name} +{option.dialCode}
            </option>
          ))}
        </select>
        <span className="ft-phone-code" aria-hidden="true">
          {country.flag} +{country.dialCode}
        </span>
        <span className="ft-phone-caret" aria-hidden="true">
          ▾
        </span>
      </div>
      <input
        id={id}
        className="ft-phone-input ft-input--mono"
        data-testid={testId}
        placeholder={placeholderFor(country)}
        type="tel"
        // numeric, not tel: the phone keypad without the * and # keys that
        // cannot survive takeNationalDigits anyway.
        inputMode="numeric"
        autoComplete="tel-national"
        ref={phoneRef}
        value={formatNational(digits, country)}
        onChange={phoneChange}
        onKeyDown={phoneKeyDown}
      />
    </div>
  )
}
