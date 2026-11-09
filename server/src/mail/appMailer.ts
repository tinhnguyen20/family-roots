import { env } from '../env.js'
import { selectMailer } from './mailer.js'

/**
 * The one mailer this instance sends with, picked from its settings when the
 * server starts. selectMailer throwing here stops the boot, which is how
 * production with email sign-in on and no SMTP_URL refuses to start.
 *
 * Kept apart from mailer.ts so that module stays free of env and unit-testable.
 */
export const mailer = selectMailer({
  isProduction: env.isProduction,
  emailOn: env.authMethods.email,
  smtpUrl: env.smtpUrl,
  from: env.mailFrom,
})
