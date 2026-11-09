import type { NextFunction, Request, Response } from 'express'
import type { AuthMethod } from '../lib/authMethods.js'
import { env } from '../env.js'

/**
 * Shuts a route when its sign-in method is off in AUTH_METHODS. It answers 404,
 * as dev-login does in production: to a caller the route is simply not there.
 * Goes first on the route, ahead of its limiter and its body parse.
 */
export function requireMethod(method: AuthMethod) {
  return (_req: Request, res: Response, next: NextFunction) => {
    if (!env.authMethods[method]) return res.status(404).json({ error: 'Not found' })
    next()
  }
}
