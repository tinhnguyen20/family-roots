// The refusals the sign-in screens show word for word, fixed in
// docs/specs/email-password-sign-in/README.md. Lowercase, as the interface shows them.

export const EMAIL_TAKEN = 'an account with this email already exists'
/** Every miss at password sign-in, whatever missed, so none tells an address that has an account from one that has not. */
export const WRONG_EMAIL_OR_PASSWORD = 'incorrect email or password'
export const PASSWORD_PAUSED = 'too many wrong passwords. wait 15 minutes or reset your password'
export const BAD_LINK = 'this link has expired or was already used'
/** 403 rather than 401: the client's apiFetch takes any 401 as an expired access token and retries. */
export const CURRENT_PASSWORD_WRONG = 'current password is incorrect'
export const CONFIRM_TO_INVITE = 'confirm your email to invite people'
export const PHONE_TAKEN = 'another account already uses this number'
export const ALREADY_HAS_EMAIL = 'this account already has an email address'
export const ALREADY_HAS_PHONE = 'this account already has a phone number'
/** The phone screen's wording, but a 400: the client's apiFetch takes any 401 as an expired access token. */
export const CODE_WRONG = 'incorrect or expired code'
