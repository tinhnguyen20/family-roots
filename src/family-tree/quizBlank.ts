import type { DateChange } from './personDates'

/**
 * What one MM, DD or YYYY blank on the quiz holds as it is typed in: the
 * digits, two at most for a month or a day and four for a year. Whether they
 * are a date is the quiz module's to say (`typeInBlank`), once they are whole.
 */
export function blankDigits(field: DateChange['field'], typed: string): string {
  return typed.replace(/\D/g, '').slice(0, field === 'year' ? 4 : 2)
}
