import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { PersonResultRow } from './PersonResultRow'
import { pickerRows, stepActive, type PersonChoices } from './personChoices'

export interface PersonPickerProps {
  choices: PersonChoices
  /** Whoever has been chosen, or null for "a new person" (or, without `newPerson`, for nobody yet). */
  value: string | null
  onChange: (personId: string | null) => void
  /**
   * Enter with nothing left to pick from the list: the clause's Add. So the
   * keyboard goes type, Enter to choose, Enter to add.
   */
  onSubmit: () => void
  /** What the box is asking, for whoever cannot see the clause around it. */
  label: string
  /** What the empty box says. A clause's picker says "a new person, or search 24 people". */
  placeholder?: string
  /**
   * Whether nobody chosen means a new person, as in a clause, where Add makes
   * one. False where there is no new person to be had (the quiz's "What's your
   * name?"): ✕ then only clears the box.
   */
  newPerson?: boolean
}

/**
 * The box a relative is chosen in: type part of a name, and the people it could
 * mean come up underneath, each with a line that says who they are to whoever is
 * open. Choosing one fills the box with their name; ✕, or typing over it, goes
 * back to the default, which is a new person — what Add has always made when
 * nobody was chosen.
 *
 * It stands in a clause of the entry, not over the canvas, so the list is laid
 * out in the clause and pushes what is under it down rather than floating:
 * in a sidebar or a sheet that scrolls, a floating list is one that gets cut off.
 *
 * The quiz asks "What's your name?" in the same box, worded by its caller and
 * with no new person to fall back to (`placeholder`, `newPerson`).
 *
 * Controlled for the choice and not for the query. The clause owns who was
 * chosen, because Add submits it and a collaborator can take that person away;
 * what is half-typed is nobody's business but the box's, and goes with it when
 * the clause closes.
 */
export function PersonPicker({
  choices,
  value,
  onChange,
  onSubmit,
  label,
  placeholder,
  newPerson = true,
}: PersonPickerProps) {
  const { treeId, people, describe } = choices
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  // Escape puts the list away without leaving the box; typing brings it back.
  const [listHidden, setListHidden] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const listId = useId()

  // Looked up rather than trusted: a chosen person a collaborator removed, or
  // who stopped being a possible answer, is not in `people` any more, and the
  // box goes back to the query as if nobody had been chosen.
  const chosen = value === null ? null : (people.find((person) => person.id === value) ?? null)

  const list = useMemo(() => pickerRows(people, query), [people, query])
  const rows = useMemo(
    () =>
      list.rows.map((row) => ({
        ...row,
        detail: describe(row.id),
        photoUrl: people.find((person) => person.id === row.id)?.photoUrl ?? '',
      })),
    [list, describe, people],
  )

  // A new query is a new list, and the cursor belongs at its top. At render
  // rather than in an effect, the way SearchPanel's caller does it.
  const [prevQuery, setPrevQuery] = useState(query)
  if (query !== prevQuery) {
    setPrevQuery(query)
    setActiveIndex(0)
  }
  const active = rows.length > 0 ? Math.min(activeIndex, rows.length - 1) : -1

  // Nobody is offered while someone is chosen — the box is showing an answer,
  // not asking a question — and nothing opens with nobody to offer at all.
  const open = focused && !listHidden && chosen === null && (query.trim() !== '' || rows.length > 0)

  const pick = (personId: string) => {
    onChange(personId)
    setQuery('')
    setListHidden(true)
  }

  const clear = () => {
    onChange(null)
    setQuery('')
    setListHidden(false)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      // Without this the caret jumps to one end of the query on every press.
      event.preventDefault()
      if (!open) {
        setListHidden(false)
        return
      }
      setActiveIndex(stepActive(active, rows.length, event.key === 'ArrowDown' ? 1 : -1))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (open && active >= 0) pick(rows[active].id)
      else onSubmit()
      return
    }
    if (event.key === 'Escape') {
      // Three steps, each undoing the last thing done: the open list, then the
      // choice or the query, then the box itself. Stopped either way, so an
      // Escape meant for the box never reaches the canvas behind the entry.
      event.stopPropagation()
      if (open) setListHidden(true)
      else if (chosen || query) clear()
      else event.currentTarget.blur()
    }
  }

  const named = (name: string) => name.trim() || 'someone unnamed'

  return (
    <div className="ft-picker">
      <div className={`ft-search-field ft-picker-field${chosen ? ' ft-picker-field--chosen' : ''}`}>
        <span className="ft-search-glyph" aria-hidden="true">
          ⌕
        </span>
        {/* An input, not a div with a role: the editor's delete shortcut stands
            aside for INPUT by tag name, so Backspace in here edits the query
            instead of removing whoever is open. */}
        <input
          type="text"
          className="ft-input--script ft-search-input ft-picker-input"
          value={chosen ? named(chosen.name) : query}
          placeholder={placeholder ?? `a new person, or search ${people.length} people`}
          aria-label={label}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${listId}-${rows[active].id}` : undefined}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => {
            // Typing over a chosen name starts a new search from what is left.
            if (chosen) onChange(null)
            setQuery(e.target.value)
            setListHidden(false)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            setListHidden(false)
          }}
          onKeyDown={onKeyDown}
        />
        {(chosen || query) && (
          <span
            className="ft-search-clear"
            role="button"
            aria-label={chosen ? `Not ${named(chosen.name)}${newPerson ? ': a new person' : ''}` : 'Clear search'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={clear}
          >
            ✕
          </span>
        )}
      </div>

      {open && (
        <div className="ft-search-results ft-picker-results" id={listId} role="listbox">
          {rows.length === 0 && <div className="ft-search-empty">nobody by that name can be picked</div>}
          {rows.map((row, index) => (
            <PersonResultRow
              key={row.id}
              row={row}
              treeId={treeId}
              domId={`${listId}-${row.id}`}
              active={index === active}
              marker="data-pick-result"
              onHover={() => setActiveIndex(index)}
              onPick={() => pick(row.id)}
            />
          ))}
          {list.total > rows.length && (
            <div className="ft-search-more">{list.total - rows.length} more · keep typing</div>
          )}
        </div>
      )}
    </div>
  )
}
