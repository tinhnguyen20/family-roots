/**
 * Signing in, over HTTP, against server instances this script starts itself
 *
 * A runner: each section is a file under tests/auth/ and gets the harness in
 * tests/support/authHarness.ts. Every account it uses is one it made, and
 * cleanup runs before the results are reported, so a failing run still tidies
 * up. Exits 1 on any failure.
 *
 * Prerequisites:
 *   - Postgres and Redis reachable at the URLs in server/.env
 *   - Ten ports free from AUTH_IT_PORT_BASE (default 4020)
 *
 * Usage:
 *   npm run test:auth
 *   AUTH_IT_PORT_BASE=47010 npm run test:auth
 */

import 'dotenv/config'
import { prisma } from '../src/prisma.js'
import { bold, createAuthHarness, green, red, type AuthSection } from './support/authHarness.js'

// One line per section, so tickets adding their own do not collide.
const SECTIONS = [
  './auth/methods.js',
  './auth/email.js',
  './auth/password.js',
  './auth/addMethod.js',
  './auth/purge.js',
  './auth/sessions.js',
  './auth/proxy.js',
]

async function run() {
  const h = createAuthHarness()
  try {
    // Whatever a run that died before cleaning up left behind.
    await h.cleanup()
    for (const file of SECTIONS) {
      const { default: section } = (await import(file)) as { default: AuthSection }
      console.log(bold(`\n── ${section.title} ${'─'.repeat(Math.max(0, 50 - section.title.length))}`))
      try {
        await section.run(h)
      } catch (e) {
        h.fail(`${section.title}: unhandled error`, e instanceof Error ? (e.stack ?? e.message) : String(e))
      }
    }
  } finally {
    await h.stopAll()
    await h.cleanup()
    await prisma.$disconnect()
  }

  const { passed, failed } = h.results()
  console.log(bold('\n────────────────────────────────────────'))
  if (failed === 0) console.log(green(bold(`✅  PASS  ${passed} checks passed`)))
  else { console.log(red(bold(`❌  FAIL  ${failed} check(s) failed, ${passed} passed`))); process.exit(1) }
  console.log('────────────────────────────────────────\n')
  // A section may load server modules that hold connections open for the life
  // of a server (the purge section's Redis relay), so the run ends here rather
  // than waiting on them.
  process.exit(0)
}

run().catch((e) => {
  console.error(red('Unhandled error:'), e)
  process.exit(1)
})
