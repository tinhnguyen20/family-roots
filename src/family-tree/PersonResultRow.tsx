import { PortraitSlot } from './PortraitSlot'

/**
 * One person offered as the answer to a typed name: their portrait, the name
 * with what was typed marked in it, the nickname that matched when it was a
 * nickname, and the line that tells two people of the same name apart.
 *
 * Drawn the same wherever a name is looked up — the canvas search, and the
 * pickers that choose a parent, a partner or a child — so a person reads the
 * same in every list they turn up in.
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

export function PersonResultRow({
  row,
  treeId,
  domId,
  active,
  marker,
  onHover,
  onPick,
}: {
  row: SearchRow
  /** The tree being viewed, which a photo must belong to for the row to show it. */
  treeId: string
  /** The option's element id, for the box's aria-activedescendant. */
  domId: string
  active: boolean
  /** The data attribute a spec finds the row by; one per list, so lists are not confused. */
  marker: 'data-search-result' | 'data-pick-result'
  onHover: () => void
  onPick: () => void
}) {
  return (
    <div
      id={domId}
      className={`ft-search-row${active ? ' ft-search-row--active' : ''}`}
      {...{ [marker]: row.id }}
      role="option"
      aria-selected={active}
      onMouseEnter={onHover}
      // Blur fires before click, and a blurred box closes its list out from
      // under the pointer. Refusing the focus change is what lets a click land.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
    >
      <PortraitSlot className="ft-member-portrait" photoUrl={row.photoUrl} treeId={treeId} name={row.name} initial={false} />
      <div className="ft-search-lines">
        <span className="ft-search-name">{marked(row)}</span>
        {row.matchedNickname && <span className="ft-search-alias">also known as "{row.matchedNickname}"</span>}
        {row.detail && <span className="ft-search-detail">{row.detail}</span>}
      </div>
      {row.approximate && (
        <span className="ft-search-approx" title="close match">
          ≈
        </span>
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
