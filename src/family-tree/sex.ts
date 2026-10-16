/**
 * A person's sex, and the one thing a Tree records it for.
 *
 * It exists so a child's two parents can be told apart by name: which side is
 * Mom's and which is Dad's. Nothing else branches on it — not the layout, not
 * the ordering on the canvas, not who may partner whom — and a tree where
 * nobody has it recorded loses those two labels and nothing more.
 *
 * `''` is a real value, not a missing one: "nobody has said". It is the default
 * for every person, it is what the picker offers first, and the side labels fall
 * back to the parent's name when they meet it. A Tree is a record of what the
 * family knows, so declining to answer has to be spellable.
 *
 * Two entries, because two is what the question is for. This is not a
 * vocabulary for how someone identifies — the notes field is where a person's
 * own account of themselves belongs, and it is free text on purpose.
 *
 * `mark` is the sign a person's entry draws beside their name. It shows what
 * was recorded and decides nothing. The U+FE0E after each asks for the plain
 * glyph: without it a phone is free to draw the sign as a coloured emoji.
 */
export const SEXES = {
  '': { label: 'not recorded', parent: '', mark: '' },
  female: { label: 'Female', parent: 'Mom', mark: '♀︎' },
  male: { label: 'Male', parent: 'Dad', mark: '♂︎' },
} as const

export type Sex = keyof typeof SEXES

export const DEFAULT_SEX: Sex = ''

/** Every value, in the order the picker offers them. */
export const SEX_LIST = Object.keys(SEXES) as Sex[]

/**
 * A value this client does not know reads as unrecorded rather than being
 * rejected — the same bargain unionKindOf makes, and for the same two reasons: a
 * newer client may have written something this bundle has not heard of, and the
 * server stores the string without interpreting it.
 */
export function sexOf(raw: string | null | undefined): Sex {
  // hasOwnProperty, not `in`: `in` walks the prototype chain, so 'toString'
  // would pass the guard and be carried around as a Sex.
  return raw !== null && raw !== undefined && Object.hasOwn(SEXES, raw) ? (raw as Sex) : DEFAULT_SEX
}
