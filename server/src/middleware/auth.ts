import type { NextFunction, Request, Response } from 'express'
import { verifyAccessToken } from '../lib/jwt.js'

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing access token' })
  }
  try {
    req.user = verifyAccessToken(header.slice('Bearer '.length))
    next()
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token' })
  }
}
