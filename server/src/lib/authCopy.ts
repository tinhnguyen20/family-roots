// The refusals the sign-in screens show word for word, fixed in
// docs/specs/email-password-sign-in/README.md. Lowercase, as the interface shows them.

export const EMAIL_TAKEN = 'an account with this email already exists'
/** Every miss at password sign-in, whatever missed, so none tells an address that has an account from one that has not. */
export const WRONG_EMAIL_OR_PASSWORD = 'incorrect email or password'
export const PASSWORD_PAUSED = 'too many wrong passwords. wait 15 minutes or reset your password'
export const BAD_LINK = 'this link has expired or was already used'
export const CONFIRM_TO_INVITE = 'confirm your email to invite people'
export const PHONE_TAKEN = 'another account already uses this number'
