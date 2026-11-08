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

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(payload, env.jwtAccessSecret, { expiresIn: env.accessTokenTtlSeconds })
}

/** A verified token: the payload, plus the expiry jsonwebtoken stamped on it when it was signed. */
export type VerifiedAccessToken = AccessTokenPayload & { exp: number }

export function verifyAccessToken(token: string): VerifiedAccessToken {
  return jwt.verify(token, env.jwtAccessSecret) as VerifiedAccessToken
}

export function generateRefreshToken(): { raw: string; hash: string; expiresAt: Date } {
  const raw = randomBytes(48).toString('base64url')
  const hash = hashRefreshToken(raw)
  const expiresAt = new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000)
  return { raw, hash, expiresAt }
}

export function hashRefreshToken(raw: string): string {
  return hashToken(raw)
}

/** For any random bearer secret the server keeps only to compare against. */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}
