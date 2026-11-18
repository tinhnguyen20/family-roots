import type { KeyboardEvent, RefObject } from 'react'
import { PortraitSlot } from './PortraitSlot'

/**
 * The box you type a name into, and the people it turns out to mean.
 *
 * It is the one control on the canvas that is there before anything is selected
 * and stays there afterwards, so it has to be quiet: a field, and a list only
 * once there is something to list. Empty and focused, it offers the people this
 * viewer was just looking at — the answer to "take me back", which is what an
 * empty search box is usually being asked.
 *
 * Props are values rather than the graph or the search — rows, and which of them
 * is under the cursor. ./personSearch decides who matches, ./personSummary
 * decides what a row says about them, and the Editor asks both; this file only
 * has to draw the answer and carry the keyboard.
 *
 * It reads names and changes nothing, so a viewer gets it in full: finding
 * someone is a way of looking at a tree, not an edit to it.
 */

export interface SearchRow {
  id: string
  /** The name as the family wrote it. */
  name: string
  /** Where to mark the name, or null when there is nothing honest to mark. */
  match: readonly [number, number] | null
  /** The nickname the query matched, when it did not match `name` itself. */
  matchedNickname: string | null
  /** The line underneath: what they are to whoever is open, and when they lived. */
  detail: string
  /** True when the row is here by edit distance rather than by spelling. */
  approximate: boolean
  /** Their photo field, raw: the row's portrait slot decides whether it is a photo. */
  photoUrl: string
}

export interface SearchPanelProps {
  /** The tree being viewed, which a photo must belong to for a row to show it. */
  treeId: string
  query: string
  rows: SearchRow[]
  /** What the rows are, when they are not matches — 'recently viewed'. */
  heading: string | null
  /** How many people matched in all, so a capped list can say what it left out. */
  total: number
  /** Index into `rows`, or -1. Already clamped by the caller. */
  activeIndex: number
  /** For the placeholder, so the box says how much it is searching. */
  peopleCount: number
  focused: boolean
  onQueryChange: (query: string) => void
  onFocusChange: (focused: boolean) => void
  onActiveIndexChange: (index: number) => void
  onPick: (personId: string) => void
  inputRef?: RefObject<HTMLInputElement | null>
  /**
   * What the box is being asked when it is not being asked to find someone —
   * "who is Dan’s parent?" while a relative is being chosen. It replaces the
   * placeholder and the label, because for as long as it is set a pick does
   * something else: the caller records the person instead of opening them.
   */
  prompt?: string | null
  /**
   * Escape on an empty box. The box hands the keyboard back either way; this
   * is for a caller with something of its own to call off.
   */
  onDismiss?: () => void
  /**
   * Where it is standing. On the canvas it is a note over the paper with its own
   * list of answers; in the mobile sheet it is a field above the sheet's own
   * list of answers, so it brings none of its own.
   */
  placement?: 'canvas' | 'sheet'
}

export function SearchPanel({
  treeId,
  query,
  rows,
  heading,
  total,
  activeIndex,
  peopleCount,
  focused,
  onQueryChange,
  onFocusChange,
  onActiveIndexChange,
  onPick,
  inputRef,
  prompt = null,
  onDismiss,
  placement = 'canvas',
}: SearchPanelProps) {
  // The sheet's answers are the rows drawn below it; on the canvas there is
  // nowhere else for them to go. Nothing opens over an empty box with nothing
  // to offer — a blank panel on first focus is noise.
  const open = placement === 'canvas' && focused && (query.trim() !== '' || rows.length > 0)
  const active = activeIndex >= 0 && activeIndex < rows.length ? rows[activeIndex] : null

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      // Without this the caret jumps to one end of the query on every press.
      event.preventDefault()
      if (rows.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      const from = activeIndex < 0 ? (step === 1 ? -1 : 0) : activeIndex
      onActiveIndexChange((from + step + rows.length) % rows.length)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (active) onPick(active.id)
      return
    }
    if (event.key === 'Escape') {
      // Two steps, because Escape is asked two different things here: the first
      // undoes a query that found the wrong people, the second says done.
      event.stopPropagation()
      if (query) onQueryChange('')
      else {
        onDismiss?.()
        inputRef?.current?.blur()
      }
    }
    // Everything else — Backspace above all — is left alone. It is editing a
    // query, and the editor's delete shortcut already stands aside for an INPUT.
  }

  return (
    // The canvas is underneath: a pointerdown that reaches it starts a pan, and
    // React Flow reads the gesture as a drag of the background.
    <div
      className={placement === 'canvas' ? 'ft-search' : 'ft-search ft-search--sheet'}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="ft-search-field">
        <span className="ft-search-glyph" aria-hidden="true">
          ⌕
        </span>
        {/* An input and not a div with a role: the editor's delete shortcut
            stands aside for INPUT, TEXTAREA and SELECT by tag name, so anything
            else here would make Backspace mid-query delete the selected person. */}
        <input
          ref={inputRef}
          type="text"
          className="ft-input--script ft-search-input"
          value={query}
          placeholder={prompt ?? `search ${peopleCount} people`}
          aria-label={prompt ?? 'Search people in this tree'}
          role="combobox"
          aria-expanded={open}
          aria-controls="ft-search-results"
          aria-activedescendant={active ? `ft-search-row-${active.id}` : undefined}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => onFocusChange(true)}
          onBlur={() => onFocusChange(false)}
          onKeyDown={onKeyDown}
        />
        {query && (
          <span
            className="ft-search-clear"
            role="button"
            aria-label="Clear search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onQueryChange('')}
          >
            ✕
          </span>
        )}
      </div>

      {open && (
        <div className="ft-search-results" id="ft-search-results" role="listbox">
          {heading && <div className="ft-search-head">{heading}</div>}
          {/* While the box is asking for a relative, somebody by that name may
              well be here and simply not be a possible answer. */}
          {rows.length === 0 && (
            <div className="ft-search-empty">
              {prompt ? 'nobody by that name can be picked' : 'nobody here by that name'}
            </div>
          )}
          {rows.map((row, index) => (
            <div
              key={row.id}
              id={`ft-search-row-${row.id}`}
              className={`ft-search-row${index === activeIndex ? ' ft-search-row--active' : ''}`}
              data-search-result={row.id}
              role="option"
              aria-selected={index === activeIndex}
              onMouseEnter={() => onActiveIndexChange(index)}
              // Blur fires before click, and a blurred box closes this list out
              // from under the pointer. Refusing the focus change is what lets a
              // click land at all.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(row.id)}
            >
              <PortraitSlot
                className="ft-member-portrait"
                photoUrl={row.photoUrl}
                treeId={treeId}
                name={row.name}
                initial={false}
              />
              <div className="ft-search-lines">
                <span className="ft-search-name">{marked(row)}</span>
                {row.matchedNickname && (
                  <span className="ft-search-alias">also known as "{row.matchedNickname}"</span>
                )}
                {row.detail && <span className="ft-search-detail">{row.detail}</span>}
              </div>
              {row.approximate && (
                <span className="ft-search-approx" title="close match">
                  ≈
                </span>
              )}
            </div>
          ))}
          {total > rows.length && (
            <div className="ft-search-more">{total - rows.length} more · keep typing</div>
          )}
        </div>
      )}
    </div>
  )
}

/** The name, with the part the query found marked in it. */
function marked(row: SearchRow) {
  if (!row.match) return row.name
  const [from, to] = row.match
  return (
    <>
      {row.name.slice(0, from)}
      <span className="ft-search-hit">{row.name.slice(from, to)}</span>
      {row.name.slice(to)}
    </>
  )
}
