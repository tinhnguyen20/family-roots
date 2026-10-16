/**
 * Phone-entry tests.
 *
 * No React, no network: everything the login field needs to decide is a pure
 * function here, which is the whole reason it is not written inline in Login.tsx.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COUNTRIES,
  US,
  countryFor,
  caretAfterDigits,
  digitCount,
  formatNational,
  placeholderFor,
  takeNationalDigits,
  validatePhone,
} from './phoneNumber'

// ── what reaches the field ────────────────────────────────────────

test('anything that is not a digit is dropped', () => {
  assert.equal(takeNationalDigits('(555) 123-4567', US), '5551234567')
})

test('a pasted number carrying its own country code does not double it up', () => {
  // Copying a number out of a contact card gets you the +1; typing it into a
  // field that already shows +1 would otherwise send +115551234567.
  assert.equal(takeNationalDigits('+1 (555) 123-4567', US), '5551234567')
  assert.equal(takeNationalDigits('1-555-123-4567', US), '5551234567')
})

test('a number that already fits keeps its first digit', () => {
  // Ten digits is a whole US number. Even though it opens with the dial code
  // digit, nothing here is a country code, and silently eating it would leave
  // the field showing nine digits the user did not delete.
  assert.equal(takeNationalDigits('1234567890', US), '1234567890')
})

test('digits past the end of the number are refused rather than stored', () => {
  // The field is as long as the number is; an 11th keystroke does nothing
  // instead of building a value that can only ever fail validation.
  assert.equal(takeNationalDigits('55512345670000', US), '5551234567')
})

// ── what the reader sees ──────────────────────────────────────────

test('digits are grouped into the national format as they are typed', () => {
  // Worked through a US number one keystroke at a time: the separators appear
  // under the caret as it passes them, and never ahead of it.
  assert.equal(formatNational('', US), '')
  assert.equal(formatNational('5', US), '5')
  assert.equal(formatNational('555', US), '555')
  assert.equal(formatNational('5551', US), '(555) 1')
  assert.equal(formatNational('555123', US), '(555) 123')
  assert.equal(formatNational('5551234', US), '(555) 123-4')
  assert.equal(formatNational('5551234567', US), '(555) 123-4567')
})

// ── what goes on the wire ─────────────────────────────────────────

test('a complete number is sent as E.164, not as it was displayed', () => {
  // The server takes E.164 only (phoneSchema in server/src/lib/validation.ts);
  // the brackets and dashes are for the reader and never leave the browser.
  assert.deepEqual(validatePhone('5551234567', US), { ok: true, e164: '+15551234567' })
})

test('an empty field is rejected before a round trip is spent on it', () => {
  const result = validatePhone('', US)
  assert.equal(result.ok, false)
  if (!result.ok) assert.ok(result.error.length > 0)
})

test('a half-typed number is rejected, and the error says how long it should be', () => {
  const result = validatePhone('55512', US)
  assert.equal(result.ok, false)
  if (!result.ok) assert.match(result.error, /10 digits/)
})

// ── the dropdown ──────────────────────────────────────────────────

test('the United States is the default and, for now, the only pickable country', () => {
  // Verification is only provisioned for +1. The rest are listed so the field
  // reads as a real international one, but greyed out so nobody picks a code
  // that cannot receive the text.
  assert.equal(COUNTRIES[0], US)
  assert.deepEqual(COUNTRIES.filter((country) => country.selectable), [US])
})

test('an unknown country code falls back to the default rather than throwing', () => {
  // The <select> hands back a string. A stale one — an option removed since the
  // page loaded — must leave the field usable, not blank the dial code.
  assert.equal(countryFor('GB')?.iso, 'GB')
  assert.equal(countryFor('ZZ'), US)
})

test('every listed country could produce a number the server would accept', () => {
  // The shape phoneSchema enforces, restated from the server rather than
  // imported: the two are separate builds, so this is the copy that catches a
  // typo in the table the day somebody ungreys a country.
  const seen = new Set<string>()
  for (const country of COUNTRIES) {
    assert.match(`+${country.dialCode}`, /^\+[1-9]\d{0,3}$/, `${country.iso} dial code`)
    assert.equal(seen.has(country.iso), false, `${country.iso} listed twice`)
    seen.add(country.iso)
  }
})

test('a full number for any listed country lands inside E.164 bounds', () => {
  for (const country of COUNTRIES) {
    const digits = '5'.repeat(15 - country.dialCode.length)
    const kept = takeNationalDigits(digits, country)
    const result = validatePhone(kept, country)
    assert.equal(result.ok, true, `${country.iso} rejected its own longest number`)
    if (result.ok) assert.match(result.e164, /^\+[1-9]\d{6,14}$/, `${country.iso} E.164`)
  }
})

test('the placeholder shows the shape of the number, not an example of one', () => {
  // Zeroes rather than a plausible 555 number: a placeholder that reads like a
  // real value gets typed over half-deleted or mistaken for prefilled text.
  assert.equal(placeholderFor(US), '(000) 000-0000')
})

// ── telling a pasted country code from a typo ─────────────────────

test('an extra keystroke on a full number is refused, not read as a country code', () => {
  // '1234567890' is ten digits that merely open with the dial code digit. An
  // 11th keystroke used to strip the '1' and shift everything left, turning a
  // typo into a different, entirely plausible number.
  assert.equal(takeNationalDigits('12345678905', US, '1234567890'), '1234567890')
})

test('a country code is still stripped when the paste replaces what was there', () => {
  // Same eleven digits, but they did not grow out of the old value, so this is
  // a pasted international number rather than a slipped finger.
  assert.equal(takeNationalDigits('+15551234567', US, '1234567890'), '5551234567')
})

test("a leading '+' is taken at its word, even when the digits would fit", () => {
  // The United Kingdom has no national plan recorded here, so nothing overflows
  // and only the '+' says where the country code ends. Without this, +44 20
  // 7946 0958 went out as +44442079460958.
  const gb = countryFor('GB')
  assert.equal(takeNationalDigits('+44 20 7946 0958', gb), '2079460958')
  const result = validatePhone(takeNationalDigits('+44 20 7946 0958', gb), gb)
  assert.deepEqual(result, { ok: true, e164: '+442079460958' })
})

// ── keeping the caret where the typist left it ────────────────────

test('the caret is counted in digits, so separators cannot displace it', () => {
  // The field's value is reformatted on every keystroke; the only thing that
  // survives the rewrite is how many digits sit to the left of the caret.
  assert.equal(digitCount('(555) 1'), 4)
  assert.equal(digitCount(''), 0)
})

test('a digit count maps back to an offset in the formatted text', () => {
  const formatted = '(555) 123-4567'
  assert.equal(caretAfterDigits(formatted, 0), 0)
  assert.equal(caretAfterDigits(formatted, 3), 4) // hard against the ')'
  assert.equal(caretAfterDigits(formatted, 4), 7) // past '(555) '
  assert.equal(caretAfterDigits(formatted, 10), formatted.length)
})

test('a count past the end of the text lands at the end rather than nowhere', () => {
  assert.equal(caretAfterDigits('(555) 1', 9), '(555) 1'.length)
})
