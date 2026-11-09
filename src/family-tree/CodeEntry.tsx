import { OtpKit } from 'react-otp-kit'
import 'react-otp-kit/dist/index.css'

interface CodeEntryProps {
  /**
   * A new number empties the boxes, e.g. after a wrong code. OtpKit keeps its
   * own digits and takes no value from outside, so starting it again is the
   * only way to clear them.
   */
  round: number
  /** Every change, the sixth digit included: the caller sends the code from here. */
  onChange: (value: string) => void
}

/**
 * The six boxes a texted code is typed into, focused as they appear. Signing in
 * and adding a number to an account both take the code through this.
 */
export function CodeEntry({ round, onChange }: CodeEntryProps) {
  return (
    <OtpKit
      key={round}
      // Its types ask for a value, and nothing in it reads one.
      value=""
      onChange={onChange}
      type="number"
      numOfInputs={6}
      autoFocus
      autoSubmit
      submitOtpButton={{ show: false }}
      clearOtpButton={{ show: true, text: 'Clear' }}
    />
  )
}
