import { sexOf } from './sex'
import type { PersonNode } from './types'

/**
 * A person as either ingress point delivers them. The two fields that arrived
 * after the first release are optional here, because rows and Y.Doc entries
 * written before them carry no such key at all.
 */
export interface RawPerson {
  id: string
  name: string
  /** Absent from anything written before the column existed; none is right. */
  nicknames?: string[] | null
  birth: string
  death: string
  notes: string
  photoUrl: string
  /** Absent from anything written before the column existed; '' is unrecorded. */
  sex?: string | null
  x: number
  y: number
}

/**
 * The one place a wire person becomes a domain person.
 *
 * Both ingress points — the REST snapshot and the Yjs map — run through here, so
 * the rest of the app never sees a half-known person. The shape it repairs is a
 * missing `nicknames`: every person written before nicknames existed has no such
 * key, and persisted Y.Doc blobs still carry them by the dozen. `PersonNode`
 * types the field as a plain `string[]`, so every consumer is entitled to call
 * `.map` on it — which is exactly what used to throw mid-render, taking the whole
 * editor down to a white screen rather than failing anywhere near the cause.
 *
 * A blob person is never healed on the server: loadRoom fills from Postgres only
 * for ids the doc has never heard of, so the doc's own copy — key missing and all
 * — is what clients get for as long as that blob lives. Repairing on the way out
 * is what keeps that an invisible detail instead of a crash.
 */
export function normalizePerson(raw: RawPerson): PersonNode {
  return {
    id: raw.id,
    name: raw.name,
    nicknames: Array.isArray(raw.nicknames) ? raw.nicknames : [],
    birth: raw.birth,
    death: raw.death,
    notes: raw.notes,
    photoUrl: raw.photoUrl,
    sex: sexOf(raw.sex),
    x: raw.x,
    y: raw.y,
  }
}
