/**
 * AUTH_METHODS parse tests.
 *
 * No server, no env file: parseAuthMethods is the pure half of the setting, and
 * env.ts only hands it process.env.AUTH_METHODS. A throw here is the server
 * refusing to start.
 *
 * Usage: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAuthMethods } from '../src/lib/authMethods.js'

test('unset means phone only, which is how every deployment signs in today', () => {
  assert.deepEqual(parseAuthMethods(undefined), { phone: true, email: false })
})

test('each method on its own, and both in either order', () => {
  assert.deepEqual(parseAuthMethods('phone'), { phone: true, email: false })
  assert.deepEqual(parseAuthMethods('email'), { phone: false, email: true })
  assert.deepEqual(parseAuthMethods('phone,email'), { phone: true, email: true })
  assert.deepEqual(parseAuthMethods('email,phone'), { phone: true, email: true })
})

test('spaces around the names are allowed', () => {
  assert.deepEqual(parseAuthMethods(' email , phone '), { phone: true, email: true })
})

test('set but empty refuses to start rather than falling back to the default', () => {
  // `AUTH_METHODS=` is someone switching everything off, and a server nobody
  // can sign in to is a mistake to stop at boot, not a setting.
  assert.throws(() => parseAuthMethods(''), /AUTH_METHODS/)
  assert.throws(() => parseAuthMethods(' , '), /AUTH_METHODS/)
})

test('an unknown name refuses to start and says which one', () => {
  assert.throws(() => parseAuthMethods('sms'), /"sms"/)
  assert.throws(() => parseAuthMethods('phone,passkey'), /"passkey"/)
})
