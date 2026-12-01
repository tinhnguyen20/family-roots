import { displayName } from './personName'

/** A name as the quiz shows it: in the softer ink when nobody has named the person yet. */
export function QuizName({ name }: { name: string }) {
  const named = name.trim() !== ''
  return <span className={named ? 'ft-quiz-name' : 'ft-quiz-name ft-quiz-name--unnamed'}>{displayName(name)}</span>
}
