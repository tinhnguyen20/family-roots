/**
 * The person schemas' dates of birth and death (spec: docs/specs/birthday-calendar.md, Seam 2).
 *
 * No server, no database, no network: the schemas are plain zod, and a refusal is
 * handed to the real error handler over a stand-in response to see the 400 a
 * client would get.
 *
 * The client's dates module (src/family-tree/personDates.ts) applies the same
 * shapes, and these examples are its examples where the two overlap. Neither can
 * import the other, so each keeps its own list.
 *
 * Usage: npm test
 */

import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import type { Request, Response } from 'express'
import type { ZodType } from 'zod'
import { createPersonSchema, updatePersonSchema } from '../src/lib/validation.js'
import { errorHandler } from '../src/middleware/errorHandler.js'

/** What a client is answered when the route parses `body` with `schema` and it is refused. */
function refusal(schema: ZodType, body: unknown): { status: number; body: unknown } {
  let thrown: unknown
  try {
    schema.parse(body)
  } catch (err) {
    thrown = err
  }
  assert.ok(thrown, `expected ${JSON.stringify(body)} to be refused`)
  const answer = { status: 0, body: undefined as unknown }
  const res = {
    status(code: number) { answer.status = code; return res },
    json(payload: unknown) { answer.body = payload; return res },
  }
  errorHandler(thrown, {} as Request, res as unknown as Response, () => {})
  return answer
}

const schemas = [
  ['create', createPersonSchema],
  ['update', updatePersonSchema],
] as const

const fields = ['birth', 'death'] as const

describe('accepted dates', () => {
  const cases: Array<[string, string]> = [
    ['nothing recorded', ''],
    ['a year', '1952'],
    ['a year and month', '1952-03'],
    ['a whole date', '1952-03-14'],
    ['a month alone', '--03'],
    ['a day and month without the year', '--03-14'],
    ['the 29th of February in a leap year', '2024-02-29'],
    ['the 29th of February in a century leap year', '2000-02-29'],
    // With no year it may be a leap year, so the day is a real one.
    ['the 29th of February with no year', '--02-29'],
    ['the last day of a 31-day month', '--12-31'],
    ['the first four-digit year', '1000'],
  ]

  for (const [action, schema] of schemas) {
    for (const field of fields) {
      for (const [label, value] of cases) {
        it(`accepts ${label} (${JSON.stringify(value)}) as a ${field} on ${action}, kept as sent`, () => {
          const parsed = schema.parse({ [field]: value }) as Record<string, unknown>
          assert.equal(parsed[field], value)
        })
      }
    }
  }

  it('accepts an update carrying only one of the two dates, and leaves the other out', () => {
    // An update is one field from the entry. Filling in the other date, even as
    // empty, would erase whatever a relative recorded there.
    assert.deepEqual(updatePersonSchema.parse({ death: '2011-05-02' }), { death: '2011-05-02' })
    assert.deepEqual(updatePersonSchema.parse({ birth: '--03-14' }), { birth: '--03-14' })
  })

  it('records no date at all on a create that sends none', () => {
    const parsed = createPersonSchema.parse({ name: 'Ada Hoang' })
    assert.equal(parsed.birth, '')
    assert.equal(parsed.death, '')
  })
})

describe('refused dates', () => {
  const cases: Array<[string, string]> = [
    // What families typed before dates had fields. The server holds these where
    // they were already stored, but takes no new ones.
    ['legacy text', 'circa 1952'],
    ['legacy text', '3:4:1980'],
    ['legacy text', '1952-3-4'],
    ['legacy text', '14 March 1952'],
    ['a month or day missing its leading zero', '1952-3'],
    ['a month or day missing its leading zero', '1952-03-4'],
    ['a month or day missing its leading zero', '--3'],
    ['a month or day missing its leading zero', '--03-4'],
    ['a day without a month', '---14'],
    ['a day without a month', '1952--14'],
    ['month 13', '1952-13'],
    ['month 13', '--13'],
    ['month 13', '1952-13-01'],
    ['month 0', '--00-14'],
    ['the 31st of April', '1952-04-31'],
    ['the 31st of April', '--04-31'],
    ['the 29th of February in a common year', '2023-02-29'],
    ['the 29th of February in a century common year', '1900-02-29'],
    ['the 30th of February', '--02-30'],
    ['day 0', '1952-03-00'],
    ['day 32', '--01-32'],
    ['a three-digit year', '952'],
    ['a year before 1000', '0952'],
    ['a year before 1000', '0952-03-14'],
    ['a five-digit year', '19520'],
  ]

  for (const [action, schema] of schemas) {
    for (const field of fields) {
      for (const [label, value] of cases) {
        it(`refuses ${label} (${JSON.stringify(value)}) as a ${field} on ${action}, with a 400`, () => {
          const answer = refusal(schema, { [field]: value })
          assert.equal(answer.status, 400)
          const body = answer.body as { error: string; issues: Array<{ path: unknown[] }> }
          assert.equal(body.error, 'Validation failed')
          assert.deepEqual(body.issues.map((issue) => issue.path), [[field]])
        })
      }
    }
  }
})
