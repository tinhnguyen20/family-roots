import { useState } from 'react'
import { pressable } from './pressable'

interface PasswordFieldProps {
  /** The input's id, for the label above it, which the caller draws. */
  id: string
  testId: string
  name: string
  /** What a password manager should do: fill a saved one, or offer to make one. */
  autoComplete: 'current-password' | 'new-password'
  value: string
  onChange: (value: string) => void
  /** The rule the box is short of, drawn under it while there is one. */
  hint?: string | null
  /** The toggle's accessible name, which must differ when a form has two boxes. */
  showLabel?: string
  autoFocus?: boolean
  disabled?: boolean
}

/**
 * A password box with "show" inside its frame, and the line under it that says
 * which rule a new password is short of. The frame is on the wrapper, like the
 * phone number's, so "show" sits inside the box it belongs to and the two turn
 * gold together. Every password the app asks for is typed here.
 */
export function PasswordField({
  id,
  testId,
  name,
  autoComplete,
  value,
  onChange,
  hint = null,
  showLabel = 'show password',
  autoFocus,
  disabled,
}: PasswordFieldProps) {
  const [shown, setShown] = useState(false)
  const hintId = `${id}-hint`

  return (
    <>
      <div className="ft-password-field">
        <input
          id={id}
          className="ft-password-input ft-input--mono ft-auth-input"
          data-testid={testId}
          name={name}
          type={shown ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={hint ? hintId : undefined}
        />
        {/* A toggle, so its name stays put and aria-pressed says which way it is. */}
        <div className="ft-password-show" aria-pressed={shown} aria-label={showLabel} {...pressable(() => setShown(!shown))}>
          show
        </div>
      </div>
      {hint && (
        <p id={hintId} className="ft-sub ft-password-hint">
          {hint}
        </p>
      )}
    </>
  )
}
