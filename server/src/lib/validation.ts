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

const personFields = {
  name: z.string().trim().min(1).max(200),
  nicknames: z.array(z.string().trim().min(1).max(200)).max(20),
  birth: z.string().max(50),
  death: z.string().max(50),
  notes: z.string().max(5000),
  photoUrl: z.string().max(2000),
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
})

export const updateMemberSchema = z.object({
  role: roleSchema,
})

// Which keys are valid lives in test-users.json, not here; the route looks the
// key up and 404s when it isn't a defined test user.
export const devLoginSchema = z.object({
  key: z.string().trim().min(1).max(64).optional(),
})
