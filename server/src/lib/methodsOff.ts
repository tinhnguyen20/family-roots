import { prisma } from '../prisma.js'
import type { AuthMethod, AuthMethods } from './authMethods.js'

/**
 * At startup, for each sign-in method that is off, logs how many accounts can
 * sign in only by it. Before switching phone off, that is the number of people
 * it would lock out. Counts only: never an address or a number.
 */
export async function logMethodsOff(methods: AuthMethods): Promise<void> {
  // The CHECK constraint means an account with no email has a phone, and the reverse.
  if (!methods.phone) report('phone', await prisma.user.count({ where: { email: null } }))
  if (!methods.email) report('email', await prisma.user.count({ where: { phone: null } }))
}

function report(method: AuthMethod, count: number) {
  console.log(`[auth] ${method} sign-in is off: ${count} account${count === 1 ? '' : 's'} can sign in only by ${method}`)
}
