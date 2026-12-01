import { z } from 'zod'

export const phoneSchema = z
  .string()
  .regex(/^\+[1-9]\d{6,14}$/, 'Phone must be in E.164 format, e.g. +15551234567')

export const otpStartSchema = z.object({ phone: phoneSchema })

export const otpCheckSchema = z.object({
  phone: phoneSchema,
  code: z.string().regex(/^\d{4,8}$/, 'Invalid code'),
})

export const createTreeSchema = z.object({
  name: z.string().trim().min(1).max(200),
})

export const updateTreeSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
})

// A date of birth or death is a partial date in ISO 8601's order, so that every
// date in a tree means one thing: "3:4:1980" could be either of two days, and the
// calendar needs to know which month a birthday falls in. Exactly one of:
//
//   ''           nothing recorded
//   YYYY         a year
//   YYYY-MM      a year and month
//   YYYY-MM-DD   a whole date
//   --MM         a month alone
//   --MM-DD      a day and month without the year (ISO 8601:2000 and vCard)
//
// Months and days always take two digits and a year is four digits from 1000.
// Each group is captured so the month and day can then be held to the calendar.
const PERSON_DATE_SHAPE = /^(?:([1-9]\d{3})(?:-(\d{2})(?:-(\d{2}))?)?|--(\d{2})(?:-(\d{2}))?)$/

/** With no year, February has its 29th: the year it falls in may be a leap year. */
function daysInMonth(month: number, year: number | undefined): number {
  if (month === 2) {
    const leap = year === undefined || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))
    return leap ? 29 : 28
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** True when `value` is one of the shapes above and a day that exists. */
function isPersonDate(value: string): boolean {
  if (value === '') return true
  const match = PERSON_DATE_SHAPE.exec(value)
  if (!match) return false
  const [, yearText, monthWithYear, dayWithYear, monthAlone, dayWithoutYear] = match
  const year = yearText === undefined ? undefined : Number(yearText)
  const monthText = monthWithYear ?? monthAlone
  const dayText = dayWithYear ?? dayWithoutYear
  if (monthText === undefined) return true
  const month = Number(monthText)
  if (month < 1 || month > 12) return false
  if (dayText === undefined) return true
  const day = Number(dayText)
  return day >= 1 && day <= daysInMonth(month, year)
}

// The REST routes are the only way a date gets in (WebSocket clients cannot write
// to the document), so this one check covers every write. A date written before
// dates had fields is still stored and still shown as written; it is only a new
// one that has to take a shape.
//
// Two rules are deliberately left to the client: no date after today, and no
// death before birth. The server has no notion of the viewer's today, and an
// update carries one field, so it never sees the other date to compare with.
//
// Mirrored on the client by src/family-tree/personDates.ts, which shows the
// rule inline instead of spending a round trip on it. The server cannot import
// from src/, so the shapes are written out twice on purpose: change one, change
// the other, and keep the examples in tests/personDates.test.ts in step.
const personDateSchema = z
  .string()
  .refine(isPersonDate, 'A date must be YYYY, YYYY-MM, YYYY-MM-DD, --MM or --MM-DD, and a day that exists')

// A person's photo is '' or a photo address: a path relative to the API root
// naming one stored photo in one tree. Nothing else, so a person can no longer
// carry a URL that makes every relative's browser call a server of an editor's
// choosing (docs/specs/person-photos.md, "Closing the existing hole").
//
// The client accepts exactly this pattern too (docs/specs/person-photos/README.md), and refuses to
// load anything else whatever the server let through before this rule existed.
// That the address names the tree being written, and a photo that exists in it,
// is the route's check: it needs the database.
const PHOTO_ADDRESS = /^\/trees\/([A-Za-z0-9_-]{1,64})\/photos\/([A-Za-z0-9_-]{1,64})$/

/** The tree and photo an address names, or null for '' and for anything that is not one. */
export function parsePhotoAddress(value: string): { treeId: string; photoId: string } | null {
  const match = PHOTO_ADDRESS.exec(value)
  return match ? { treeId: match[1], photoId: match[2] } : null
}

const photoFieldSchema = z
  .string()
  .refine((value) => value === '' || parsePhotoAddress(value) !== null, 'A photo must be empty or a photo address in this tree')

const personFields = {
  name: z.string().trim().min(1).max(200),
  nicknames: z.array(z.string().trim().min(1).max(200)).max(20),
  birth: personDateSchema,
  death: personDateSchema,
  notes: z.string().max(5000),
  photoUrl: photoFieldSchema,
  // Bounded rather than free text, because the two values mean something to the
  // client — they name a child's maternal and paternal side — and an unknown
  // string would name neither. '' is the recorded answer for "nobody has said".
  sex: z.enum(['', 'female', 'male']),
  x: z.number().finite(),
  y: z.number().finite(),
}

export const createPersonSchema = z.object({
  name: personFields.name.default('New person'),
  nicknames: personFields.nicknames.default([]),
  birth: personFields.birth.default(''),
  death: personFields.death.default(''),
  notes: personFields.notes.default(''),
  photoUrl: personFields.photoUrl.default(''),
  sex: personFields.sex.default(''),
  x: personFields.x.default(0),
  y: personFields.y.default(0),
})

// Deliberately built from the undefaulted fields: `.partial()` makes keys
// optional but does not stop a `.default()` firing, so deriving this from
// createPersonSchema turned every PATCH into a full overwrite with defaults.
export const updatePersonSchema = z.object(personFields).partial()

// Auto-layout's batched position write: one row of {personId: {x,y}} per moved
// node, instead of the N separate PERSON_UPDATE patches this replaces.
export const positionsSchema = z.record(
  z.string().min(1),
  z.object({ x: personFields.x, y: personFields.y }),
)

// A union's kind is stored, not interpreted: the client owns which kinds exist
// and what they mean, so this is bounded rather than enumerated and adding a kind
// needs no deploy here.
const unionKindSchema = z.string().trim().min(1).max(40)
const unionDateSchema = z.string().trim().max(50)

export const createEdgeSchema = z.object({
  fromId: z.string().min(1),
  toId: z.string().min(1),
  // SPOUSE is still accepted: a client bundle from before unions sends it.
  kind: z.enum(['UNION', 'PARENT', 'SPOUSE']).transform((kind) => (kind === 'SPOUSE' ? 'UNION' : kind)),
  unionKind: unionKindSchema.optional(),
  since: unionDateSchema.optional(),
  until: unionDateSchema.optional(),
})

export const updateEdgeSchema = z.object({
  unionKind: unionKindSchema.optional(),
  since: unionDateSchema.optional(),
  until: unionDateSchema.optional(),
})

/** True when every character is one a browser will actually render. */
function hasNoControlCharacters(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0)!
    if (code < 0x20 || code === 0x7f) return false
  }
  return true
}

// What somebody may call themselves. Bounded rather than enumerated, like every
// other name in here: an allowlist of letters would reject the diacritics in a
// Vietnamese name, which is a real user of this app and not an edge case. The
// one exclusion is control characters — unlike a person's name on the canvas,
// this string is rendered into *other people's* chrome (the collaborator avatar
// tooltip), and a newline there is not a name anybody typed.
//
// Mirrored on the client by validateDisplayName in src/auth/displayName.ts,
// which shows the error inline instead of spending a round trip on it. There is
// no module shared between the two, so the rules are duplicated on purpose —
// change one, change the other.
export const updateMeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'A name cannot be blank')
    .max(40, 'That name is too long')
    .refine(hasNoControlCharacters, 'That name contains a character that cannot be displayed'),
})

export const roleSchema = z.enum(['VIEWER', 'COMMENTER', 'EDITOR', 'ADMIN'])

// A link is a bearer credential: whoever it reaches can join. A week and ten
// joins is room to post it in the family chat, and still means a link that leaks
// or that nobody revokes stops working on its own. There is no "never".
export const createInviteSchema = z.object({
  role: roleSchema,
  expiresInDays: z.number().int().positive().max(30).default(7),
  maxUses: z.number().int().positive().max(50).default(10),
  quiz: z.boolean().default(false),
})

// An admin changes a member's role, clears their mark, or both. Clearing only:
// an admin cannot say on someone's behalf which person they are.
export const updateMemberSchema = z
  .object({
    role: roleSchema.optional(),
    personId: z.null().optional(),
  })
  .refine((body) => body.role !== undefined || body.personId !== undefined, 'Nothing to change')

// "This is me" names a person; "This isn't me" names none. Person ids are
// cuids or nanoids, well inside 64 characters.
export const markSelfSchema = z.object({
  personId: z.string().min(1).max(64).nullable(),
})

// Which keys are valid lives in test-users.json, not here; the route looks the
// key up and 404s when it isn't a defined test user.
export const devLoginSchema = z.object({
  key: z.string().trim().min(1).max(64).optional(),
})

// Shapes only. What a person can get wrong (a malformed address, a password
// that breaks a rule) is checked after parsing and answered in interface copy;
// these catch a body no form would send. The caps are far past any real
// address or password and only bound what one request can make the server hash.
export const emailCredentialsSchema = z.object({
  email: z.string().max(1000),
  password: z.string().max(1000),
})

export const emailLinkSchema = z.object({
  token: z.string().min(1).max(200),
})

export const correctEmailSchema = z.object({
  email: z.string().max(1000),
})

export const forgotPasswordSchema = z.object({
  email: z.string().max(1000),
})

// The token is capped as loosely as the password: one that no link could have
// is a bad link, and the route answers it as one.
export const resetPasswordSchema = z.object({
  token: z.string().max(1000),
  password: z.string().max(1000),
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().max(1000),
  newPassword: z.string().max(1000),
})
