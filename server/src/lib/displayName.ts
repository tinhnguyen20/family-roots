/**
 * The name an account is given before anybody has chosen one.
 *
 * A signed-up account has a phone number and nothing else, and the phone number
 * is not something to show a collaborator. Without a name here, everyone in a
 * shared tree renders as "Anonymous" and two people editing together cannot tell
 * each other apart — so every account gets a readable one at first sign-in and
 * can change it later.
 *
 * Pure: the rng is a parameter so a test can pin a draw without a seed library.
 * Imports nothing, which is what keeps the test suite free of a database.
 */

/**
 * Single capitalised words, no pair of which reads as an insult — somebody is
 * going to be called this in front of their family.
 */
export const ADJECTIVES: readonly string[] = [
  'Amber', 'Brave', 'Bright', 'Calm', 'Cheerful', 'Clever',
  'Eager', 'Gentle', 'Golden', 'Happy', 'Jolly', 'Kind',
  'Lively', 'Lucky', 'Mellow', 'Merry', 'Nimble', 'Quiet',
  'Rapid', 'Sunny', 'Swift', 'Tidy', 'Warm', 'Wise',
]

export const ANIMALS: readonly string[] = [
  'Badger', 'Bison', 'Crane', 'Dolphin', 'Falcon', 'Finch',
  'Fox', 'Heron', 'Ibis', 'Kestrel', 'Lynx', 'Magpie',
  'Marten', 'Otter', 'Owl', 'Panda', 'Puffin', 'Quail',
  'Robin', 'Seal', 'Sparrow', 'Swallow', 'Walrus', 'Wren',
]

/**
 * Clamped, because `rng() === 1` is a legal return from a stub (and a legal
 * float from some generators) and an unclamped index reads past the end.
 */
function pick(words: readonly string[], rng: () => number): string {
  return words[Math.min(words.length - 1, Math.floor(rng() * words.length))]
}

/**
 * A name like "Brave Otter 42".
 *
 * The number is always there and always two digits: it is what keeps two people
 * in the same tree from both being "Brave Otter", and a ragged "Brave Otter 7"
 * next to "Brave Otter 42" reads like a bug. It buys cosmetic distinctness only
 * — a display name is never an identity, and nothing matches on it.
 */
export function randomDisplayName(rng: () => number = Math.random): string {
  const adjective = pick(ADJECTIVES, rng)
  const animal = pick(ANIMALS, rng)
  const number = 10 + Math.min(89, Math.floor(rng() * 90))
  return `${adjective} ${animal} ${number}`
}
