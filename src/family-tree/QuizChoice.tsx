import { useId } from 'react'
import type { Role } from './permissions'
import { pressable } from './pressable'
import { quizInviteLine } from './quizInvite'

interface QuizChoiceProps {
  /** The link being made is a quiz link. */
  on: boolean
  /** The role the link grants, which decides what the quiz asks. */
  inviteRole: Role
  onToggle: () => void
}

/**
 * "Quiz them when they join", under the link and its role, and the one line
 * saying what the quiz will ask. A toggle (`aria-pressed`) in the family view
 * toggles' manner: quiet until on, then the locked wash with an inset ink
 * outline. The small inked box is what says it can be pressed while it is off.
 * The share dialog and the share screen both draw this one.
 */
export function QuizChoice({ on, inviteRole, onToggle }: QuizChoiceProps) {
  const lineId = useId()
  return (
    <div className="ft-quiz-choice">
      <div className="ft-quiz-toggle" aria-pressed={on} aria-describedby={lineId} {...pressable(onToggle)}>
        <span className="ft-quiz-box" aria-hidden="true">
          {on ? '✓' : ''}
        </span>
        Quiz them when they join
      </div>
      <p className="ft-quiz-line" id={lineId}>
        {quizInviteLine(inviteRole)}
      </p>
    </div>
  )
}
