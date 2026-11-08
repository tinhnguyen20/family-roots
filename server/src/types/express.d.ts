import type { VerifiedAccessToken } from '../lib/jwt.js'

declare global {
  namespace Express {
    interface Request {
      user?: VerifiedAccessToken
    }
  }
}

export {}
