import jwt from 'jsonwebtoken'
import { randomBytes, createHash } from 'node:crypto'
import { env } from '../env.js'

/**
 * The account id and nothing else. Tokens issued before the phone claim was
 * dropped still verify, and nothing reads that claim, so they simply run out.
 */
export interface AccessTokenPayload {
  sub: string
}

/**
 * An access token for `payload`, good for an hour, or until `sessionEnd` when
 * that comes first, so no access token outlives the session it came from.
 */
export function signAccessToken(payload: AccessTokenPayload, sessionEnd?: Date): string {
  const left = sessionEnd ? Math.floor((sessionEnd.getTime() - Date.now()) / 1000) : Infinity
  const expiresIn = Math.max(1, Math.min(env.accessTokenTtlSeconds, left))
  return jwt.sign(payload, env.jwtAccessSecret, { expiresIn })
}

/** A verified token: the payload, plus the expiry jsonwebtoken stamped on it when it was signed. */
export type VerifiedAccessToken = AccessTokenPayload & { exp: number }

export function verifyAccessToken(token: string): VerifiedAccessToken {
  return jwt.verify(token, env.jwtAccessSecret) as VerifiedAccessToken
}

/** A random refresh token and the hash the server keeps. Its session decides when it ends. */
export function generateRefreshToken(): { raw: string; hash: string } {
  const raw = randomBytes(48).toString('base64url')
  return { raw, hash: hashRefreshToken(raw) }
}

export function hashRefreshToken(raw: string): string {
  return hashToken(raw)
}

/** For any random bearer secret the server keeps only to compare against. */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}
