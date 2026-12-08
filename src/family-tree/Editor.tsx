import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type FocusEvent } from 'react'
import { applyNodeChanges, ControlButton, Controls, Panel, ReactFlow, ReactFlowProvider, useReactFlow, type DefaultEdgeOptions, type Edge, type NodeChange } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { CalendarView } from './CalendarView'
import { EditPanel, type EntryPhoto } from './EditPanel'
import { RemovePersonDialog } from './RemovePersonDialog'
import { ShareDialog } from './ShareDialog'
import { partnerIn, type FamilyGraph } from './familyGraph'
import type { ChildRow, CoParentOption, DescendantsEditorProps } from './DescendantsEditor'
import type { ParentRow, ParentsEditorProps } from './ParentsEditor'
import type { PartnerEditorProps, PartnerRow } from './PartnerEditor'
import type { PersonChoices } from './personChoices'
import type { SiblingRow, SiblingsEditorProps } from './SiblingsEditor'
import { FamilyBar } from './FamilyBar'
import { GenerationGuideLines } from './GenerationGuideLines'
import { SearchPanel, type SearchRow } from './SearchPanel'
import { ParentsNote } from './ParentsNote'
import { PersonNode, type ChipChoice } from './PersonNode'
import { PickingNote } from './PickingNote'
import { QuizScreen } from './QuizScreen'
import {
  canAddParent,
  candidacyOf,
  candidatesFor,
  describeRefusal,
  nameInSentence,
  type ChoiceOption,
  type PickedRelative,
} from './candidacy'
import { UnionJunctionNode } from './UnionJunctionNode'
import { junctionsOf } from './anchors'
import {
  bottomFamiliesOf,
  describeFamily,
  familyById,
  homeFamilyOf,
  parentsNoteOf,
  placeInWords,
  type Family,
} from './families'
import { toFlowEdges, withEdgeHighlight } from './flowEdges'
import {
  repositionJunctions,
  syncFlowNodes,
  toJunctionNodes,
  toFlowNode,
  type FlowNode,
  type NodeHandlers,
  type NodeView,
} from './flowNodes'
import { StackedEdge } from './StackedEdge'
import { READABLE_ZOOM, standsInView, viewportShowing, type Covered } from './framing'
import { SNAP_THRESHOLD, generationsOf, guideLinesOf } from './generationGuides'
import { snapToConnections } from './connectionSnap'
import { localGuidesVisibilityStore } from './guidesVisibility'
import { familyViewOf, leftOutOf, switchedInWords, type ViewSwitches } from './familyView'
import { localFamilyViewSwitchesStore } from './familyViewSwitches'
import { listYears } from './personDates'
import { SEARCH_LIMIT, searchPeople } from './personSearch'
import { personSummary } from './personSummary'
import { DEFAULT_ROLE, mayChangePhoto } from './permissions'
import { photoAddressFor } from './photoAddress'
import { selfMarkOffer } from './selfMark'
import { PhotoLoaderProvider, PortraitSlot } from './PortraitSlot'
import { useLoadedPhotos } from './usePhotos'
import { pressable } from './pressable'
import { localRecentStore } from './recentPeople'
import { NODE_H, NODE_W, type PersonNode as PersonNodeData } from './types'
import type { UseFamilyTree } from './useFamilyTree'
import { ViewSwitch, type EditorView } from './ViewSwitch'

/**
 * One store for the session. It holds no state of its own — the list lives in
 * the browser's storage and in the canvas's own state — so a module-level
 * instance is a name for the storage, not a cache to keep in step.
 */
const recentPeople = localRecentStore()

/** One store for the session, the same reasoning as `recentPeople` above. */
const guidesVisibility = localGuidesVisibilityStore()

/** One store for the session, the same reasoning again. */
const familyViewSwitches = localFamilyViewSwitchesStore()

/** How long the canvas takes to travel to a family: long enough to see which way it went. */
const FRAME_MS = 250

/** How far out a pinch, the wheel and the zoom buttons go, until a family is framed further out. */
const MIN_ZOOM = 0.4

/**
 * How long the canvas has to hold one size before a family is framed in it
 * again. The sidebar slides open over 0.18s and the sheet reflows as it rises,
 * and each frame of that is a resize: framing on every one is a chase, so the
 * canvas waits for the last.
 */
const RESIZE_SETTLE_MS = 120

/** How far inside the canvas's edges people are kept when the sidebar opens, in screen pixels. */
const SIDEBAR_CLEARANCE = 24
/** A person's box before React Flow has measured it; see DESIGN.md, Person Box. */
const PERSON_WIDTH = 140

/** What stands along the top of the canvas: search, the hint, or both. */
const TOP_LINE = '.ft-search-field, .ft-hint'

/**
 * How much of the canvas is under something floating over it, for ./framing.
 * Measured rather than known: the note is as tall as it has lines, the top line
 * wraps on a narrow canvas, and the zoom controls gain a button for an editor.
 */
function coveredOf(canvas: HTMLElement): Covered {
  const frame = canvas.getBoundingClientRect()
  let top = 0
  for (const el of canvas.querySelectorAll(TOP_LINE)) top = Math.max(top, el.getBoundingClientRect().bottom - frame.top)
  const dock = canvas.querySelector('.ft-dock')?.getBoundingClientRect()
  const controls = canvas.querySelector('.react-flow__controls')?.getBoundingClientRect()
  return {
    top,
    bottom: dock ? frame.bottom - dock.top : 0,
    corner: controls ? { width: frame.right - controls.left, height: frame.bottom - controls.top } : null,
  }
}

const nodeTypes = { person: PersonNode, junction: UnionJunctionNode }
const edgeTypes = { stacked: StackedEdge }

/** Every line on the canvas is ink. It says nothing to a screen reader; see the edge layer's effect. */
const EDGE_DEFAULTS: DefaultEdgeOptions = { style: { stroke: '#2b2b2b', strokeWidth: 2 } }

const nameOf = (graph: FamilyGraph, personId: string) => graph.person(personId)?.name ?? 'Unknown'

/**
 * The question ＋ parent and ＋ child ask before they add anyone — is this
 * relative new, or somebody already in the tree — and how far through it the
 * viewer is: the two answers on offer, or "existing" pressed and the canvas
 * waiting for somebody to be picked.
 *
 * It names the person it was opened for so it can be checked against the tree on
 * every render, rather than trusted to still mean something.
 */
interface RelativeChoice {
  personId: string
  relative: PickedRelative
  picking: boolean
  /** Why the last pick recorded nothing, for the note to say. */
  refusal: string | null
}

/**
 * The editor's body, and which of its two views is shown over it. The Editor
 * holds the view, because the switch is in the top bar; the body holds whether
 * a relative is being picked, and says so, because the switch waits for that.
 */
type FlowCanvasProps = UseFamilyTree & {
  /** The Calendar view is shown, and the canvas is put away under it. */
  calendarShown: boolean
  /** A name in the Calendar view was pressed: show the canvas again. */
  onShowTree: () => void
  onPickingChange: (picking: boolean) => void
}

function FlowCanvas(ft: FlowCanvasProps) {
  const { state, isMobile, calendarShown, onShowTree, onPickingChange } = ft
  const { nodes: personNodes, edges: relationEdges, selectedId } = state
  const instance = useReactFlow()
  const canvasRef = useRef<HTMLDivElement | null>(null)
  // Set once the user has moved the viewport by hand; see the ResizeObserver below.
  const userMovedViewport = useRef(false)

  const { addRelative, removeNode, can } = ft

  // Whom the remove dialog is asking about, or nobody. Every way of removing a
  // person — the bin by their box, the bin in their entry, the Delete key —
  // sets this and nothing more; removeNode is called by the dialog alone, once
  // their name has been typed back.
  const [removingId, setRemovingId] = useState<string | null>(null)

  // Whether a photo is being cropped. The crop is a modal of the entry's own;
  // while it is open the canvas's document-level keys stand down (keysAway
  // below), so Delete pressed for the crop can never ask to remove a person.
  const [cropOpen, setCropOpen] = useState(false)

  // Two questions, asked once per render and answered only by ./permissions:
  // may this person change who is in the tree, and may they change how those
  // people are related. Every control below is gated on one of them.
  const canEditPeople = can('editPerson')
  const canEditRelationships = can('editRelationships')

  // The chip strip beside a selected node mixes both concerns — ＋ parent and
  // friends are relationships, ⌫ removes the person — so it appears only for
  // someone who may do both. Every role today grants them together.
  const canUseChips = canEditPeople && canEditRelationships

  // Canvas-local chrome, the same category as the query and the sidebar further
  // down, and kept out of UiState for the reason given there.
  const [choice, setChoice] = useState<RelativeChoice | null>(null)

  const openChoice = useCallback(
    (personId: string, relative: PickedRelative) => setChoice({ personId, relative, picking: false, refusal: null }),
    [],
  )

  const choose = useCallback(
    (personId: string, relative: PickedRelative, option: ChoiceOption) => {
      if (option === 'new') {
        setChoice(null)
        void addRelative(relative)
        return
      }
      // Pressing "existing" a second time calls the picking off and leaves the
      // two answers standing: the control that started it is the one that stops it.
      setChoice((prev) =>
        prev?.personId === personId && prev.relative === relative && prev.picking
          ? { ...prev, picking: false, refusal: null }
          : { personId, relative, picking: true, refusal: null },
      )
    },
    [addRelative],
  )

  const handlers = useMemo<NodeHandlers>(
    () => ({
      // ＋ partner and ＋ sibling add someone; ＋ parent and ＋ child first ask
      // whether that someone is already here.
      onChip: (id, kind) => {
        if (kind === 'parent' || kind === 'child') openChoice(id, kind)
        else void addRelative(kind)
      },
      onChoice: choose,
      onRemove: setRemovingId,
    }),
    [addRelative, openChoice, choose],
  )

  const offerParent = selectedId !== null && canAddParent(ft.graph, selectedId)

  // Whether the question that was opened is still one this tree can be asked.
  // The selection can move, a collaborator can remove the person or record
  // their second parent, and a role can change — all between two renders.
  //
  // Gated on relationships alone, not on the chips: the sheet's grid asks the
  // same question and needs only that, and both answers are relationship
  // commands as far as the session is concerned.
  const choiceStands =
    choice !== null &&
    choice.personId === selectedId &&
    canEditRelationships &&
    ft.graph.person(choice.personId) !== undefined &&
    (choice.relative !== 'parent' || offerParent)
  const openFor = choiceStands ? choice.personId : null
  const openRelative = choiceStands ? choice.relative : null

  // Everyone who could be the answer to "existing" — ./candidacy's rule, which
  // is the session's own, so nobody is offered here whom it would then decline.
  const pickable = useMemo(
    () => (openFor && openRelative ? candidatesFor(ft.graph, openFor, openRelative) : null),
    [ft.graph, openFor, openRelative],
  )
  const existingLocked = pickable === null || pickable.size === 0
  const picking = choiceStands && choice.picking && !existingLocked ? choice : null
  const isPicking = picking !== null

  // The view switch in the top bar waits while a relative is being picked, so
  // the canvas asks one thing at a time. Before paint, so the switch is never
  // drawn pressable for a frame after "existing" was tapped.
  useLayoutEffect(() => onPickingChange(isPicking), [isPicking, onPickingChange])

  // While the Calendar view is shown the canvas is not there to act on, so none
  // of its document-level keys below may reach it: Backspace on a row of the
  // list must not remove whoever is still selected underneath, and "/" must not
  // put the caret in a search box nobody can see. The canvas is kept exactly as
  // it was, so they come back with it.
  //
  // Likewise while a photo is being cropped: the arrows, + and − and Escape are
  // the crop's, and Delete and Backspace are nobody's. And while the share
  // dialog is up: Escape closes it, and nothing typed there is about a person.
  // And while the quiz is being asked, over everything.
  //
  // The quiz is asked once the tree's first snapshot is in, so it has the
  // people and the marks to ask about, and never over a tree that is gone.
  const quizShown = state.quizPending && !state.loading && !state.treeGone
  const keysAway = calendarShown || cropOpen || state.sharing || quizShown

  // Put away at render rather than in an effect, the way the sidebar answers a
  // new selection further down: a question that no longer stands must not be
  // left in state to reopen by itself when the tree changes back.
  if (choice !== null && !choiceStands) setChoice(null)
  else if (choice?.picking && !isPicking) setChoice({ ...choice, picking: false, refusal: null })

  const chipChoice = useMemo<ChipChoice | null>(
    () => (openRelative ? { relative: openRelative, picking: isPicking, existingLocked } : null),
    [openRelative, isPicking, existingLocked],
  )

  // Browsing the families at the bottom of the tree: which of them the arrows
  // are standing on (the place), and which family the canvas is framed on and
  // lighting (the focus). Usually the same family; after going up, the focus is
  // a family above the place.
  //
  // Canvas-local chrome like the question above, and held the same way: as the
  // identity of a family, matched back against the tree on every render and
  // never trusted. Neither is sent, saved or shown to anyone else.
  const [placeId, setPlaceId] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)
  // Counts the focus moves, so that pressing the position frames the family
  // the canvas is already on: the same focus, asked for again.
  const [frameRequest, setFrameRequest] = useState(0)
  // What the last focus move landed on, for whoever cannot see the boxes light up.
  const [announcement, setAnnouncement] = useState('')
  // Whether a resize should frame the family in focus again: set by a focus
  // move, and ended by the next thing that takes the canvas somewhere else.
  // See the second observer below.
  const [familyFollowsResize, setFamilyFollowsResize] = useState(false)
  // How far out a gesture goes: MIN_ZOOM, or as far out as a family has been
  // framed if that is further. A pinch or the wheel clamps the zoom to this
  // before it moves it, so a family framed past it was thrown back in by the
  // first touch, its outer children off the edges again. It only ever goes
  // further out: put back when the family is let go, it would make the same
  // jump from wherever the canvas had been left.
  const [minZoom, setMinZoom] = useState(MIN_ZOOM)
  // The family view's two switches: bring the parents' parents and the
  // children's partners in with the family. A display preference remembered on
  // this device, like the grid, and kept through every step and every climb.
  const [switches, setSwitches] = useState<ViewSwitches>(() => familyViewSwitches.read())

  /**
   * The canvas has been taken somewhere other than the family in focus, so a
   * resize must not bring it back. A pan or a pinch does that, and so does
   * everything the user presses to move the canvas: the zoom buttons, Fit,
   * auto-layout, a search result. The family stays lit; it is only no longer
   * what the canvas is following.
   */
  const leaveFraming = useCallback(() => setFamilyFollowsResize(false), [])

  /**
   * The user has moved the canvas themselves: a pan, a pinch, or the zoom
   * buttons. Neither thing that follows a resize may take that back — the
   * phone's re-centring on whoever is selected, nor the framing of a family.
   * The re-centring would undo a zoom out as well as a pan, since it brings
   * the canvas back in to READABLE_ZOOM.
   */
  const movedByUser = useCallback(() => {
    userMovedViewport.current = true
    leaveFraming()
  }, [leaveFraming])

  const bottomFamilies = useMemo(() => bottomFamiliesOf(ft.graph), [ft.graph])
  const focus = useMemo(() => (focusId ? familyById(ft.graph, focusId) : null), [ft.graph, focusId])

  // A focus that is no longer a family ends, and everyone comes back. Put away
  // at render, like the question above: a collaborator unlinking a family's
  // only child must not leave a fade in state to come back by itself.
  if (focusId !== null && focus === null) setFocusId(null)

  // A place that is no longer a bottom family is no place: the bar goes back
  // to the count and next starts from the left. It is left in state, because
  // unlike a fade it shows nothing until the tree agrees with it again.
  const placeIndex = placeId ? bottomFamilies.findIndex((family) => family.id === placeId) : -1
  // The place as the bar says it, counted from one.
  const place = placeIndex >= 0 ? placeIndex + 1 : null
  const above = focus !== null && place !== null && focus.id !== placeId

  // Who is left at full strength. One owner of the fade at a time, most
  // specific first: picking a relative (the people who can be picked, and the
  // person they are being picked for), then the family in focus. Picking takes
  // over without clearing the focus, so the family is back the moment it ends.
  //
  // Whoever is selected is never faded by the family: the person being read
  // about stays legible, from inside it or not.
  // The family in focus as the canvas shows it: the family, and whoever the
  // switches bring in beside it (see ./familyView).
  const familyView = useMemo(
    () => (focus ? familyViewOf(ft.graph, focus, switches, { narrow: isMobile }) : null),
    [ft.graph, focus, switches, isMobile],
  )
  // Where it borrows a position or puts somebody out of sight, only while the
  // family is what the canvas is showing: a relative is picked from the tree as
  // it really stands, and the view comes back when picking ends.
  const shownView = familyView && !isPicking ? familyView : null

  const familyLit = useMemo(() => {
    if (!familyView) return null
    const members = new Set(familyView.lit)
    if (selectedId) members.add(selectedId)
    return members
  }, [familyView, selectedId])

  const lit = useMemo(
    () => (isPicking && pickable && openFor ? new Set([...pickable, openFor]) : familyLit),
    [isPicking, pickable, openFor, familyLit],
  )

  // Every face on the canvas, asked of the editor's photo loader here rather
  // than by the boxes: a person box is handed its photo and fetches nothing.
  // Only fields that are a photo in this tree are ever asked for.
  const treeId = state.treeId
  const photoAddresses = useMemo(
    () => [...new Set(personNodes.map((p) => photoAddressFor(p.photoUrl, treeId)).filter((a) => a !== null))],
    [personNodes, treeId],
  )
  const photos = useLoadedPhotos(photoAddresses)
  const photoOf = useCallback(
    (person: PersonNodeData) => {
      const address = photoAddressFor(person.photoUrl, treeId)
      return address ? (photos.get(address) ?? null) : null
    },
    [photos, treeId],
  )

  // One marker per sibling group, so two parents draw one line down to their
  // children rather than two overlapping ones. Derived, never stored: junctions
  // reach neither the Tree nor the server.
  const junctions = useMemo(() => junctionsOf(ft.graph), [ft.graph])

  // The people as they are drawn on this screen: where they stand, but for
  // anyone the family view has drawn up into the row above. Everything the
  // canvas draws is built from this; nothing that commits ever reads it — a
  // drop, auto-layout and the session all go by personNodes.
  const drawnPeople = useMemo(() => {
    if (!shownView || shownView.drawnAt.size === 0) return personNodes
    return personNodes.map((p) => {
      const at = shownView.drawnAt.get(p.id)
      return at ? { ...p, x: at.x, y: at.y } : p
    })
  }, [personNodes, shownView])

  // The lines, as the relationships make them, off the people as drawn.
  const builtEdges = useMemo(
    () => toFlowEdges(relationEdges, junctions, drawnPeople),
    [relationEdges, junctions, drawnPeople],
  )
  // What the view leaves off the canvas while it lasts: lines that would stretch
  // from a drawn-up box to somewhere off it, and the markers on them.
  const leftOut = useMemo(
    () => (shownView ? leftOutOf(shownView, junctions, builtEdges) : null),
    [shownView, junctions, builtEdges],
  )
  const drawnUp = useMemo(() => (shownView ? new Set(shownView.drawnAt.keys()) : undefined), [shownView])
  const hiddenOnCanvas = useMemo(
    () => (shownView && leftOut ? new Set([...shownView.hidden, ...leftOut.markers]) : undefined),
    [shownView, leftOut],
  )

  const view = useMemo<NodeView>(
    () => ({
      selectedId,
      canEdit: canUseChips,
      offerParent,
      choice: chipChoice,
      highlighted: lit,
      photoOf,
      drawnUp,
      hidden: hiddenOnCanvas,
    }),
    [selectedId, canUseChips, offerParent, chipChoice, lit, photoOf, drawnUp, hiddenOnCanvas],
  )

  // Whether the generation grid is on. A personal display preference, not tree data —
  // the same category as sidebarOpen/query further down, but declared here because
  // onNodesChange (below) needs it to decide whether a drag snaps.
  const [showGuides, setShowGuides] = useState(() => guidesVisibility.read())
  const toggleGuides = useCallback(() => {
    setShowGuides((prev) => {
      const next = !prev
      guidesVisibility.write(next)
      return next
    })
  }, [])

  // A phone has no toggle, so its guides are always on, whatever a wide screen chose.
  const guidesOn = isMobile || showGuides

  // Off the tree's own people, not React Flow's live node list: a generation and its
  // grid line must stay put through a drag rather than chase the node being dragged
  // toward it, and personNodes only changes when a move commits (see moveNode).
  const generations = useMemo(() => generationsOf(ft.graph), [ft.graph])
  const guideLines = useMemo(() => guideLinesOf(personNodes, generations), [personNodes, generations])

  // React Flow owns this list: `onNodesChange` is what lets it write a live drag
  // position into it on every pointer move, so the node tracks the cursor instead of
  // waiting for the drop. The tree stays the source of truth — syncFlowNodes folds it
  // back in whenever the people change (load, undo, auto-layout, a remote edit).
  const [nodes, setNodes] = useState<FlowNode[]>(() => {
    const people = drawnPeople.map((n) => toFlowNode(n, view, handlers))
    return [...people, ...toJunctionNodes(people, junctions)]
  })

  // The junctions are in this gate, not just the snapshot they came out of. The
  // edges below are built from the junction list, and React Flow drops an edge
  // whose node is not in its list — so a junction that reaches the edges without
  // reaching the nodes takes the couple's line, and their children's, off the
  // canvas. One list, one gate. Safe to run during render because everything
  // here is memoized per snapshot: there is no new junction list to loop on.
  const [syncedFrom, setSyncedFrom] = useState({ drawnPeople, relationEdges, junctions, view, handlers })
  if (
    syncedFrom.drawnPeople !== drawnPeople ||
    syncedFrom.relationEdges !== relationEdges ||
    syncedFrom.junctions !== junctions ||
    syncedFrom.view !== view ||
    syncedFrom.handlers !== handlers
  ) {
    setSyncedFrom({ drawnPeople, relationEdges, junctions, view, handlers })
    setNodes((prev) => syncFlowNodes(prev, drawnPeople, junctions, view, handlers))
  }

  // A marker is positioned from the two people it sits between, so it has to be put
  // back after every change React Flow makes to them — a drag frame included.
  //
  // The snaps land here too, on the person whose position just changed: onto a line
  // that would run straight (a lone parent over their child, a child under their
  // parents' marker, a partner's row) and onto the generation grid while it is shown.
  // This runs on every pointer move, the same frame the live position already tracks
  // the cursor on, so the node visually jumps into line as it nears one, live, rather
  // than only on drop. The authoritative snap — the one `moveNode` commits — is
  // applied again in `onNodeDragStop` below: React Flow's own end-of-drag position can
  // be a render ahead of this list, so this copy is a visual best-effort, not the
  // thing depended on for correctness.
  //
  // Only a lone person snaps. With several dragged together, each would pull towards
  // where the others were a frame ago, and the group would shear apart.
  const gridYs = useMemo(() => (guidesOn ? guideLines.map((line) => line.y) : []), [guidesOn, guideLines])
  //
  // A snap is committed, so it is taken against the tree as it really stands:
  // anyone the family view has drawn up is put back first, and the markers
  // between them with them, or a parent dropped near their drawn-up parents
  // would be saved under a place nobody stands.
  const snapped = useCallback(
    (id: string, position: { x: number; y: number }, boxes: FlowNode[]) => {
      const real = drawnUp
        ? repositionJunctions(
            boxes.map((box) => {
              const saved = box.type === 'person' && drawnUp.has(box.id) ? ft.graph.person(box.id) : undefined
              return saved ? { ...box, position: { x: saved.x, y: saved.y } } : box
            }),
          )
        : boxes
      return snapToConnections(id, position, real, relationEdges, junctions, SNAP_THRESHOLD, gridYs)
    },
    [relationEdges, junctions, gridYs, drawnUp, ft.graph],
  )
  const onNodesChange = useCallback(
    (changes: NodeChange<FlowNode>[]) =>
      setNodes((ns) => {
        const next = applyNodeChanges(changes, ns)
        const moved = new Set(changes.filter((c) => c.type === 'position').map((c) => c.id))
        if (moved.size !== 1) return repositionJunctions(next)
        const [id] = moved
        return repositionJunctions(
          next.map((node) =>
            node.type === 'person' && node.id === id ? { ...node, position: snapped(id, node.position, next) } : node,
          ),
        )
      }),
    [snapped],
  )

  // Two steps, and the order is the point: what the lines are comes off the
  // relationships, and the highlight is a reading laid over the result.
  // A third, while the family view lasts: lines it leaves out are hidden.
  const edges = useMemo<Edge[]>(() => {
    const highlighted = withEdgeHighlight(builtEdges, junctions, lit)
    const shown =
      leftOut && leftOut.lines.size > 0
        ? highlighted.map((edge) => (leftOut.lines.has(edge.id) ? { ...edge, hidden: true } : edge))
        : highlighted
    const stacked = shownView?.stacked
    return stacked?.size
      ? shown.map((edge) => (stacked.has(edge.target) ? { ...edge, type: 'stacked' } : edge))
      : shown
  }, [builtEdges, junctions, lit, leftOut, shownView])

  const sel = personNodes.find((n) => n.id === selectedId) ?? null

  // The entry's photo control and "This is me", for whoever is open. Who may
  // change a photo is ./permissions' question, asked with the member's own
  // person: an editor on anyone, anyone else on themselves alone.
  const { setPhotoFromPicture, removePhoto, markSelf } = ft
  const entryPhoto: EntryPhoto | null = sel && {
    mayChange: !state.treeGone && state.role !== null && mayChangePhoto(state.role, sel.id, state.marks.mine),
    onSet: (picture) => setPhotoFromPicture(sel.id, picture),
    onRemove: () => removePhoto(sel.id),
    onCropChange: setCropOpen,
  }
  const entrySelfMark = sel && {
    offer: selfMarkOffer({
      personId: sel.id,
      marks: state.marks,
      mayMark: can('markSelf'),
    }),
    onMark: (mine: boolean) => markSelf(mine ? sel.id : null),
  }

  const { graph, setUnionKind, addUnionWith, removeUnion, addChildToUnion, addChildToPerson } = ft
  const { addParent, removeParent, addExistingChild } = ft

  /**
   * Who a clause's picker may offer: the people `allowed` admits, in tree order,
   * each described against whoever is open — the same line the canvas search
   * puts under a name, so the Mai who is a cousin and the Mai who is a
   * grandmother are told apart the same way in both places.
   */
  const choicesOf = useCallback(
    (allowed: (personId: string) => boolean): PersonChoices => ({
      treeId: state.treeId,
      people: graph.people().filter((person) => allowed(person.id)),
      describe: (personId) => personSummary(graph, personId, sel?.id ?? null),
    }),
    [graph, sel, state.treeId],
  )

  const parents = useMemo<ParentsEditorProps>(() => {
    const rows: ParentRow[] = []
    // The same answer the canvas gives when a parent is picked there: anyone
    // already recorded, and anyone at or below this person, is not offered.
    const allowed = sel ? candidatesFor(graph, sel.id, 'parent') : new Set<string>()

    if (sel) {
      for (const parentId of graph.parentsOf(sel.id)) rows.push({ id: parentId, name: nameOf(graph, parentId) })
    }

    return {
      rows,
      candidates: choicesOf((id) => allowed.has(id)),
      readOnly: !canEditRelationships,
      onAdd: (parentId) => {
        if (parentId) addParent(parentId)
        else void addRelative('parent')
      },
      onRemove: removeParent,
      onSelect: ft.selectNode,
    }
  }, [graph, sel, choicesOf, canEditRelationships, addParent, removeParent, addRelative, ft.selectNode])

  const partners = useMemo<PartnerEditorProps>(() => {
    const rows: PartnerRow[] = []
    // Anyone already partnered with this person is not offered again; the
    // session would decline a duplicate anyway.
    const partnered = new Set<string>(sel ? [sel.id] : [])

    if (sel) {
      for (const union of graph.unionsOf(sel.id)) {
        const partnerId = partnerIn(union, sel.id)
        partnered.add(partnerId)
        rows.push({ id: union.id, partnerId, partnerName: nameOf(graph, partnerId), kind: union.kind })
      }
    }

    return {
      rows,
      candidates: choicesOf((id) => sel !== null && !partnered.has(id)),
      readOnly: !canEditRelationships,
      onSetKind: setUnionKind,
      onAdd: (partnerId, kind) => {
        if (partnerId) addUnionWith(partnerId, kind)
        else void addRelative('partner', kind)
      },
      onRemove: removeUnion,
      onSelect: ft.selectNode,
    }
  }, [graph, sel, choicesOf, canEditRelationships, setUnionKind, addUnionWith, removeUnion, addRelative, ft.selectNode])

  const siblings = useMemo<SiblingsEditorProps>(() => {
    const rows: SiblingRow[] = []

    if (sel) {
      for (const siblingId of graph.siblingsOf(sel.id)) rows.push({ id: siblingId, name: nameOf(graph, siblingId) })
    }

    return {
      rows,
      readOnly: !canEditRelationships,
      // A sibling is a new person under the same parents. With no parent
      // recorded there is nothing to share: the session would add someone
      // joined to nobody, and the entry would go on saying they have no siblings.
      canAdd: sel !== null && graph.parentsOf(sel.id).length > 0,
      onAdd: () => void addRelative('sibling'),
      onSelect: ft.selectNode,
    }
  }, [graph, sel, canEditRelationships, addRelative, ft.selectNode])

  const descendants = useMemo<DescendantsEditorProps>(() => {
    const rows: ChildRow[] = []
    const coParents: CoParentOption[] = []

    if (sel) {
      for (const childId of graph.childrenOf(sel.id)) {
        const other = graph.parentsOf(childId).find((parentId) => parentId !== sel.id)
        rows.push({
          id: childId,
          name: nameOf(graph, childId),
          otherParentId: other ?? null,
          otherParentName: other ? nameOf(graph, other) : null,
        })
      }
      for (const union of graph.unionsOf(sel.id)) {
        coParents.push({ unionId: union.id, partnerName: nameOf(graph, partnerIn(union, sel.id)) })
      }
    }

    // ./candidacy's rule, as for a parent: nobody at or above this person, and
    // nobody who already has two parents.
    const allowed = sel ? candidatesFor(graph, sel.id, 'child') : new Set<string>()

    return {
      rows,
      coParents,
      candidates: choicesOf((id) => allowed.has(id)),
      readOnly: !canEditRelationships,
      // A union when the couple is known, the person alone when it is not: the
      // session is never asked to guess a second parent.
      onAddChild: (unionId) => {
        if (unionId) void addChildToUnion(unionId)
        else if (sel) void addChildToPerson(sel.id)
      },
      onAddExisting: addExistingChild,
      onSelect: ft.selectNode,
    }
  }, [graph, sel, choicesOf, canEditRelationships, addChildToUnion, addChildToPerson, addExistingChild, ft.selectNode])

  // Canvas-local chrome, the same category as the sidebar below it. Deliberately
  // not in UiState: `state` there is memoized on the whole of it, so a query
  // living up there would hand every consumer a new object on every keystroke —
  // and the offline harness fakes that object wholesale, so it would have to
  // grow a field and a setter to be testable at all.
  const [query, setQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [recentIds, setRecentIds] = useState(() => recentPeople.read(state.treeId))
  const [activeIndex, setActiveIndex] = useState(0)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  // One search serves both shells: the canvas takes the first SEARCH_LIMIT of
  // it, the sheet's list of answers takes all of it.
  const searching = query.trim() !== ''
  const matches = useMemo(
    () => (searching ? searchPeople(personNodes, query, Number.MAX_SAFE_INTEGER) : null),
    [searching, personNodes, query],
  )

  // While a relative is being picked the box answers a narrower question, so it
  // offers only the people who could be the answer. Narrowed here, after the
  // ranking and before the cap, so "N more" counts people who can be picked.
  const offered = isPicking ? pickable : null
  const found = useMemo(
    () => (matches && offered ? matches.results.filter((result) => offered.has(result.id)) : (matches?.results ?? null)),
    [matches, offered],
  )

  /**
   * What the box offers: the matches while there is a query, and the people this
   * viewer was last looking at while there is not.
   *
   * Recents are resolved through the graph every render rather than stored as
   * names — a stored name goes stale the moment somebody corrects a spelling,
   * and a person a collaborator has removed drops out of the list on her own.
   *
   * personSummary is asked only of the rows that will be drawn. It walks both
   * people's ancestors, so asking it of everyone who matched would put a pair of
   * traversals per person on the keystroke.
   */
  const searchRows = useMemo<SearchRow[]>(() => {
    const rows = found
      ? found.slice(0, SEARCH_LIMIT).map((result) => ({
          id: result.id,
          name: result.name,
          match: result.match,
          matchedNickname: result.matchedNickname,
          approximate: result.tier === 'typo',
        }))
      : recentIds
          .map((id) => graph.person(id))
          // Still in the tree, and still named. Remembering skips the unnamed,
          // but a name can be cleared after the fact, and a blank row that
          // selects somebody is worse than no row at all.
          .filter((person): person is PersonNodeData => person !== undefined && person.name.trim() !== '')
          .filter((person) => !offered || offered.has(person.id))
          .map((person) => ({ id: person.id, name: person.name, match: null, matchedNickname: null, approximate: false }))
    return rows.map((row) => ({
      ...row,
      detail: personSummary(graph, row.id, selectedId),
      photoUrl: graph.person(row.id)?.photoUrl ?? '',
    }))
  }, [found, offered, recentIds, graph, selectedId])

  /**
   * The sheet's rows. They are the phone's answer list — the same ranking,
   * uncapped, because it is a list the thumb can scroll and not a note laid over
   * the canvas — and, while a relative is being picked with nothing typed yet,
   * everyone who could be picked.
   */
  const sheetMembers = useMemo(() => {
    if (!found) return offered ? personNodes.filter((person) => offered.has(person.id)) : personNodes
    const ranked = new Map(personNodes.map((person) => [person.id, person]))
    return found.map((result) => ranked.get(result.id)).filter((person) => person !== undefined)
  }, [found, offered, personNodes])

  // A new query is a new list, and the cursor belongs at its top. At render
  // rather than in an effect, the way the sidebar answers a new selection below.
  const [prevQuery, setPrevQuery] = useState(query)
  if (query !== prevQuery) {
    setPrevQuery(query)
    setActiveIndex(0)
  }
  // A query typed to answer "who is their parent?" is not a search to be left
  // standing once that has been answered, called off, or overtaken by the tree.
  // Every way the picking ends comes through here, which is why it is noticed
  // at render and not cleared by each of them.
  const [wasPicking, setWasPicking] = useState(isPicking)
  if (isPicking !== wasPicking) {
    setWasPicking(isPicking)
    if (!isPicking) setQuery('')
  }

  // Never trusted as stored: a collaborator removing someone shortens this list
  // between one render and the next, and Enter on a row that is no longer there
  // would read an undefined id.
  const activeSearchIndex = searchRows.length > 0 ? Math.min(activeIndex, searchRows.length - 1) : -1

  /**
   * The recently-viewed list is re-read when the box is opened, rather than kept
   * in step with every view as it happens: it is written as a side effect of
   * selecting someone (see the effect below), and nothing is looking at it until
   * the box has the focus. Reading it here means the render that first shows the
   * list is always the render that read it.
   */
  const onSearchFocusChange = useCallback(
    (focused: boolean) => {
      setSearchFocused(focused)
      if (focused) setRecentIds(recentPeople.read(state.treeId))
    },
    [state.treeId],
  )

  // The sidebar follows the selection: a person picked opens it on them, another
  // person picked keeps it open on the new one, and letting go of everybody (a
  // click on the paper, ✕, a family arrow, the person being removed) folds it
  // away. The toggle still opens it by hand.
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [prevSelectedId, setPrevSelectedId] = useState(selectedId)
  if (selectedId !== prevSelectedId) {
    setPrevSelectedId(selectedId)
    setSidebarOpen(selectedId !== null)
  }

  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  const handleSelChange = (patch: Partial<Pick<PersonNodeData, 'name' | 'birth' | 'death' | 'notes' | 'photoUrl'>>) => {
    if (sel) ft.updateNode(sel.id, patch)
  }

  const handleAddPerson = () => {
    const point = instance.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    ft.addPerson(point)
  }

  /**
   * Bring a person to the middle of the canvas, close enough to read: in to
   * READABLE_ZOOM if the canvas is further out than that, and never out, so
   * someone reading notes at 1.8 stays there.
   *
   * The floor is applied on every call, not only by whoever asked first. On a
   * phone the sheet rising re-centres on the same person a frame into this
   * glide, and the zoom it reads then is the one the glide started from — so a
   * floor only the first call had would be undone by the second.
   *
   * Memoized on `instance` and nothing else, which is load-bearing: the
   * ResizeObserver below depends on it, and rebuilding that observer is what
   * clears `userMovedViewport` — so a per-render dependency here would silently
   * un-retire the auto-recentering the user retired by panning.
   */
  const centerOnPerson = useCallback(
    (personId: string) => {
      // React Flow's node list can be a render behind the tree — someone a
      // collaborator has just added, or just removed. The selection still lands;
      // only the move is skipped, which beats throwing the viewport away.
      const node = instance.getNode(personId)
      if (!node) return
      const x = node.position.x + NODE_W / 2
      const y = node.position.y + NODE_H / 2
      instance.setCenter(x, y, { zoom: Math.max(instance.getZoom(), READABLE_ZOOM), duration: 200 })
    },
    [instance],
  )

  /**
   * Bring the person the keyboard has just landed on into view.
   *
   * React Flow pans to a box Tab reaches, but only with the keyboard handling
   * this canvas switches off (see disableKeyboardA11y), so without this Tab
   * walks on through people off the edge of the screen, or under the search
   * line, the bar or the zoom controls, with nothing to show where it went.
   *
   * Only for the keyboard's focus (:focus-visible): a click focuses the box too,
   * and a click already centres whoever it selects. And only when the box is
   * not already whole in sight, so Tab across a tree on screen moves nothing.
   *
   * Where the box stands is worked out from the viewport, not measured off the
   * DOM: the browser scrolls the canvas to show what has just taken the focus,
   * before this hears of it, and React Flow scrolls it straight back. Measured
   * in that moment, every box looks in view.
   */
  const revealFocus = (e: FocusEvent<HTMLDivElement>) => {
    const face = e.target
    const canvas = canvasRef.current
    if (!canvas || !(face instanceof HTMLElement) || !face.matches('.ft-node-face:focus-visible')) return
    const personId = face.closest<HTMLElement>('.react-flow__node')?.dataset.id
    const node = personId ? instance.getNode(personId) : undefined
    if (!personId || !node) return
    const { x, y, zoom } = instance.getViewport()
    const onCanvas = {
      left: node.position.x * zoom + x,
      top: node.position.y * zoom + y,
      right: (node.position.x + NODE_W) * zoom + x,
      bottom: (node.position.y + NODE_H) * zoom + y,
    }
    if (standsInView(onCanvas, { width: canvas.clientWidth, height: canvas.clientHeight }, coveredOf(canvas))) return
    centerOnPerson(personId)
  }

  // The lines between people are ink and nothing else, so the layer they are
  // drawn on is hidden from screen readers whole. Each line is its own <svg>,
  // which a screen reader announces as an unnamed image, and React Flow takes
  // no attribute for it; the layer it draws them in is the one element that
  // holds them all. Set on every render, since it costs one lookup and the
  // layer is React Flow's to replace.
  useEffect(() => {
    canvasRef.current?.querySelector('.react-flow__edges')?.setAttribute('aria-hidden', 'true')
  })

  /**
   * Move and zoom the canvas so the family in focus is whole on screen, however
   * far out that takes it (see ./framing).
   *
   * An effect event, so it reads this render's focus and tree without either
   * being a reason to run: a change to the tree never moves the viewport. Only
   * a focus move and a resize do.
   */
  const frameFocus = useEffectEvent(() => {
    const canvas = canvasRef.current
    if (!familyView || !canvas) return
    const viewport = viewportShowing(
      // Everyone the family view lights, where it draws them: off the tree's
      // committed positions but for anyone drawn up.
      familyView.box,
      { width: canvas.clientWidth, height: canvas.clientHeight },
      coveredOf(canvas),
    )
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setMinZoom((floor) => Math.min(floor, viewport.zoom))
    // setViewport and not fitView: fitView frames the box against the whole
    // canvas, and does not know what is floating over it. It also stops at
    // minZoom, which a family wider than a phone has to go past.
    void instance.setViewport(viewport, { duration: still ? 0 : FRAME_MS })
  })

  // After the render that drew the focus, not inside the press that asked for
  // it: what covers the canvas is measured, and the note for this family, the
  // hint that comes back when the selection is let go, and the sheet without
  // its entry are all only there once that render has landed.
  useEffect(() => {
    if (frameRequest > 0) frameFocus()
  }, [frameRequest])

  /**
   * Every way of moving the focus ends here: an arrow, the position, a name in
   * the note, the Left and Right keys.
   *
   * It lets go of whoever is selected first, and their reading with them, so
   * the entry on screen is never about someone who has just left the view. On a
   * phone that takes the sheet back down to the search box.
   */
  const focusOn = (family: Family, where: string) => {
    if (selectedId) ft.selectNode(null)
    setFocusId(family.id)
    setFrameRequest((n) => n + 1)
    setFamilyFollowsResize(true)
    setAnnouncement(`${where}. ${describeFamily(graph, family)}`)
  }

  /** Stand on a bottom family, by its place in the row, and focus it. */
  const stepTo = (index: number) => {
    const family = bottomFamilies[index]
    if (!family) return
    setPlaceId(family.id)
    focusOn(family, placeInWords(bottomFamilies.length, index + 1, false))
  }

  // The arrows wrap: next from the last lands on the first, previous from the
  // first on the last. With no place yet, next lands on the leftmost family and
  // previous on the rightmost.
  const familyCount = bottomFamilies.length
  const previousFamily = () => stepTo(placeIndex <= 0 ? familyCount - 1 : placeIndex - 1)
  const nextFamily = () => stepTo((placeIndex + 1) % familyCount)

  /** Up to the family a parent is a child of. The place stays where it is. */
  const goUp = (familyId: string) => {
    const family = familyById(graph, familyId)
    if (!family) return
    focusOn(family, placeInWords(bottomFamilies.length, place, place !== null && family.id !== placeId))
  }

  const endFocus = useCallback(() => setFocusId(null), [])

  /**
   * Open the canvas on someone's own family (./families' homeFamilyOf), focused
   * the way a step or a climb focuses one: lit, framed, the switches applied,
   * and the arrows standing on it when it is a family at the bottom of the
   * tree. Someone with no family is centred on instead, close enough to read.
   *
   * With `openEntry`, their entry opens as well. A tree opens this way for a
   * member who has marked themselves (below), and the quiz ends this way.
   */
  const openOnFamily = (personId: string, openEntry: boolean) => {
    const family = homeFamilyOf(graph, personId)
    if (family) {
      setPlaceId(bottomFamilies.some((bottom) => bottom.id === family.id) ? family.id : null)
      focusOn(family, 'Your family')
    } else {
      centerOnPerson(personId)
    }
    if (openEntry) ft.selectNode(personId)
  }

  // A member who has marked themselves starts on their family. Once per tree
  // opened, as its first snapshot comes in, and never again while it stays
  // open: not on a reconnect or a later snapshot, and not when the mark moves,
  // so the canvas never pulls anyone back from where they have taken it. A
  // quiz still to be asked has the opening instead, and its ending calls
  // openOnFamily itself.
  const openedOn = useRef<string | null>(null)
  const openOnOwnFamily = useEffectEvent(() => {
    const mine = state.marks.mine
    if (state.quizPending) return
    if (mine !== null && graph.person(mine)) openOnFamily(mine, false)
    // A phone shows too little of a tree to open on a corner of it, so with
    // nobody marked it opens on the first family. A viewport already kept wins.
    else if (isMobile && !state.viewport) stepTo(0)
  })
  useEffect(() => {
    if (state.loading || openedOn.current === state.treeId) return
    openedOn.current = state.treeId
    openOnOwnFamily()
  }, [state.loading, state.treeId])

  /**
   * The quiz is over. With someone to frame, the tree opens on their family
   * the way it opens for any marked member, with their entry open if the quiz
   * says so; with nobody, it is left as it opens today. Then the quiz is no
   * longer pending, and is not asked again until a quiz link is used again.
   */
  const { endQuiz } = ft
  const endQuizOn = (personId: string | null, openEntry: boolean) => {
    if (personId !== null && graph.person(personId)) openOnFamily(personId, openEntry)
    endQuiz()
  }

  /**
   * Turn one of the family view's switches. Remembered on this device, and the
   * canvas frames the family again round whoever it now lights, and follows it
   * through a resize as a step does.
   */
  const flipSwitch = (which: keyof ViewSwitches) => {
    const next = { ...switches, [which]: !switches[which] }
    setSwitches(next)
    familyViewSwitches.write(next)
    if (!focus) return
    setFrameRequest((n) => n + 1)
    setFamilyFollowsResize(true)
    setAnnouncement(switchedInWords(graph, familyViewOf(graph, focus, next), which, next[which]))
  }

  /**
   * Somebody was pointed at — a search result, a row in the sheet's list, a box
   * on the canvas. While a relative is being picked that is the answer, and it
   * is recorded instead of the person being opened; the three ways of pointing
   * all ask here, so they cannot come to mean different things.
   *
   * Answers whether the pointing was taken as a pick. It is taken as one even
   * when nothing is recorded: someone who cannot be the answer is refused with
   * the reason, and the canvas goes on waiting, so one wrong click does not
   * cost the whole question.
   */
  const recordPick = useCallback(
    (candidateId: string): boolean => {
      if (!picking) return false

      // Asked of this render's graph, and the session has the last word after
      // that: a pick that stopped being possible a moment ago is declined there
      // and nothing is drawn.
      const verdict = candidacyOf(graph, picking.personId, picking.relative, candidateId)
      if (!verdict.ok) {
        const names = {
          person: nameInSentence(nameOf(graph, picking.personId)),
          candidate: nameInSentence(nameOf(graph, candidateId)),
        }
        setChoice({ ...picking, refusal: describeRefusal(verdict.reason, picking.relative, names) })
        return true
      }

      if (picking.relative === 'parent') addParent(candidateId)
      else addExistingChild(candidateId)
      // The selection and the viewport stay where they are: the person a
      // relative was being chosen for is still the one being worked on.
      setChoice(null)
      return true
    },
    [graph, picking, addParent, addExistingChild],
  )

  const pickPerson = useCallback(
    (personId: string) => {
      // Re-validated against this render's graph rather than trusted from the
      // row that was drawn: a collaborator can remove someone between the render
      // that listed them and the Enter that picks them, and selecting an id the
      // tree no longer carries would open the sidebar on nobody. Doing nothing
      // is right — the next render drops the row on its own.
      if (!graph.person(personId)) return
      if (recordPick(personId)) return
      ft.selectNode(personId)
      centerOnPerson(personId)
      // Whoever was looked for is where the canvas is now: the sidebar opening
      // on them must not frame the family in focus again and leave them behind.
      leaveFraming()
      setQuery('')
      // Blurred rather than only marked unfocused. The rows refuse the focus
      // change so a click can land at all, and Enter never moved it either — so
      // without this the box keeps the caret while the panel believes it does
      // not, and no focus event can ever arrive to put the two back in step.
      // The panel would stay shut for the rest of the session.
      searchInputRef.current?.blur()
      setSearchFocused(false)
    },
    [graph, ft, centerOnPerson, recordPick, leaveFraming],
  )

  /**
   * A name pressed in the Calendar view opens that person the way a search
   * answer does: selected, brought into view, and on a phone the sheet opened
   * on their entry. The canvas is shown again in the same press. It was laid
   * out the whole time under the list, so there is nothing to wait for before
   * moving it.
   */
  const openFromCalendar = useCallback(
    (personId: string) => {
      onShowTree()
      pickPerson(personId)
    },
    [onShowTree, pickPerson],
  )

  /**
   * Remembering is a side effect of *viewing* someone, not of searching for
   * them: what the empty box is asked is "take me back to whoever I had open",
   * and they were as likely reached by clicking the canvas as by typing.
   *
   * Keyed on whether the selected person has a name rather than on the graph:
   * nobody has named some people, and a blank row in a list of names says
   * nothing. A `graph` dependency would re-run this once per snapshot — which is
   * once per frame while a collaborator drags a node.
   */
  const selectedIsNamed = Boolean(sel?.name.trim())
  useEffect(() => {
    if (!selectedId || !selectedIsNamed) return
    recentPeople.remember(state.treeId, selectedId)
  }, [state.treeId, selectedId, selectedIsNamed])

  // Desktop only, and it is the one key allowed to ask to remove a person: React Flow's
  // own delete key is off (see deleteKeyCode below), so in the narrow layout the
  // key does nothing rather than taking a person off the canvas the Tree still has.
  //
  // Off altogether while a relative is being picked, wherever the focus is: the
  // keyboard belongs to the search box then, and a click on the canvas takes the
  // focus out of it without the user having stopped typing a name.
  //
  // And off while the Calendar view is shown (see keysAway): the person is still
  // selected on the canvas under it, and a key pressed on the list is not about them.
  useEffect(() => {
    if (keysAway || isMobile || !selectedId || !canEditPeople || isPicking) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return
      // Every field in the edit panel, pickers included: Backspace inside one is
      // editing a value, not asking for the person to be deleted.
      const target = e.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      setRemovingId(selectedId)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [keysAway, isMobile, selectedId, canEditPeople, isPicking, ft])

  // Escape puts the chip back. A listener on the document because nothing in
  // particular has the focus once a chip has been clicked. The search box keeps
  // its own two-step Escape and stops the key before it gets here, so a query is
  // cleared first and the picking called off second (see SearchPanel's onDismiss).
  const choiceOpen = openRelative !== null
  useEffect(() => {
    if (keysAway || !choiceOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChoice(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [keysAway, choiceOpen])

  // Escape puts everyone back, once there is no question for it to close first:
  // the listener above takes the key while one is open. Wide screens only. The
  // search box stops its own Escape before it gets here, and whoever is
  // selected is left alone, as is the place.
  const familyInFocus = focus !== null
  useEffect(() => {
    if (keysAway || isMobile || !familyInFocus || choiceOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') endFocus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [keysAway, isMobile, familyInFocus, choiceOpen, endFocus])

  // Left and Right do what the arrows do. Wide screens only, and listened for
  // on the document like the shortcuts above, because nothing in particular
  // has the focus once the canvas has been clicked.
  //
  // Off altogether while a relative is being picked, for the reason the delete
  // shortcut is: the keyboard belongs to the search box then.
  const stepByKey = useEffectEvent((key: string) => {
    if (key === 'ArrowRight') nextFamily()
    if (key === 'ArrowLeft') previousFamily()
  })
  useEffect(() => {
    if (keysAway || isMobile || isPicking) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      // With a modifier it is somebody else's shortcut: back a page, a word
      // along, a selection grown.
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      // Inside a field the keys move the caret, and nothing else.
      const target = e.target as HTMLElement | null
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return
      stepByKey(e.key)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [keysAway, isMobile, isPicking])

  // "Existing" hands the keyboard to the search box, and takes it back when the
  // picking ends however it ends. A layout effect, so on a phone the focus lands
  // inside the tap that asked for it — which is what brings the keyboard up —
  // and because in the sheet the box does not exist until this render drew it.
  //
  // The blur is in the body and not in a cleanup on purpose. A cleanup runs in
  // the middle of React's commit, which notes what had the focus beforehand and
  // puts it back afterwards: a blur from there is silently undone, and the box
  // keeps the caret while every piece of state says the picking is over.
  useLayoutEffect(() => {
    const input = searchInputRef.current
    if (!isPicking) {
      input?.blur()
      return
    }
    input?.focus()
    input?.select()
  }, [isPicking])

  // Reaching the search box without reaching for the mouse. Desktop only: there
  // is no box in the sheet's shell to focus, and no keyboard to press it from.
  useEffect(() => {
    if (keysAway || isMobile) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = target !== null && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      // Cmd+K reaches the box from anywhere, a name field included: it is a
      // chord that means nothing inside a text field. A bare / is a character,
      // so it only counts where nothing has the caret — the same guard the
      // delete shortcut above makes, for the same reason.
      const chord = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K')
      const slash = e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey
      if (!chord && !slash) return
      // Or the browser takes it: / opens Firefox's quick-find and Cmd+K opens
      // Chrome's omnibox, and / would land in the box as a character besides.
      e.preventDefault()
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [keysAway, isMobile])

  // Re-center the selected node when the visible canvas resizes — the bottom
  // sheet opening over whoever was just tapped is the case this exists for.
  //
  // It stops the moment the user pans or zooms themselves, and does not start
  // again until they select someone else. A phone resizes this canvas for
  // reasons of its own all the time — the URL bar collapsing, a webfont
  // landing, the keyboard, the sheet reflowing — and re-centering on every one
  // of those pulls the view back onto the selected person however far the user
  // has dragged away from them, which reads as a viewport that cannot be moved
  // at all.
  useEffect(() => {
    if (!isMobile) return
    const el = canvasRef.current
    if (!el) return
    userMovedViewport.current = false
    const observer = new ResizeObserver(() => {
      if (!selectedId || userMovedViewport.current) return
      centerOnPerson(selectedId)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isMobile, selectedId, centerOnPerson])

  // On a wide screen the sidebar sits beside the canvas, so opening and folding
  // it moves the canvas's left edge by nearly 300px. Left alone, everyone on it
  // would slide that far with every person picked and every click away, out
  // from under the pointer. So the view moves the other way as the edge does,
  // frame by frame through the sidebar's slide, and people stay put on the
  // screen. Folding never moves anyone.
  //
  // Opening may cover someone at the left. Then the tree is carried along at
  // the sidebar's edge, but only as far as there is room on the right, so it
  // never pushes someone off that side to uncover someone on this one. The
  // person just opened is always kept in sight beside their entry. Once the
  // first opening has made room this way, the next one finds it already made,
  // and from then on nobody moves at all.
  const keepPeopleStill = useEffectEvent((shift: number, canvasWidth: number) => {
    const viewport = instance.getViewport()
    let x = viewport.x - shift
    if (shift > 0) {
      const screenLeft = (n: { position: { x: number } }) => n.position.x * viewport.zoom + x
      const people = instance.getNodes().filter((n) => n.type === 'person')
      if (people.length > 0) {
        const left = Math.min(...people.map(screenLeft))
        const right = Math.max(...people.map((n) => screenLeft(n) + (n.measured?.width ?? PERSON_WIDTH) * viewport.zoom))
        const covered = SIDEBAR_CLEARANCE - left
        const room = canvasWidth - SIDEBAR_CLEARANCE - right
        if (covered > 0 && room > 0) x += Math.min(covered, room)
      }
      const open = selectedId ? instance.getNode(selectedId) : undefined
      if (open && screenLeft(open) < SIDEBAR_CLEARANCE) x += SIDEBAR_CLEARANCE - screenLeft(open)
    }
    if (x !== viewport.x) void instance.setViewport({ ...viewport, x })
  })
  useEffect(() => {
    if (isMobile) return
    const el = canvasRef.current
    if (!el) return
    let edge = el.getBoundingClientRect().left
    const observer = new ResizeObserver(() => {
      const now = el.getBoundingClientRect().left
      const shift = now - edge
      edge = now
      if (shift !== 0) keepPeopleStill(shift, el.clientWidth)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isMobile])

  // Frame the family again when the visible canvas changes size: the sheet
  // rising round an entry or falling back to the box, the sidebar opening, the
  // window resizing. Both shells, and it stops the moment the user takes the
  // canvas somewhere else (see leaveFraming), for the reason given above — the
  // canvas is theirs to move.
  //
  // On a phone with someone selected, the observer above governs: the canvas
  // follows the person, and the family is not framed over them.
  const reframeAfterResize = useEffectEvent(() => {
    if (!familyFollowsResize) return
    if (isMobile && selectedId) return
    frameFocus()
  })
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    let settled: number | undefined
    const observer = new ResizeObserver(() => {
      // Once, when the canvas has stopped changing size; see RESIZE_SETTLE_MS.
      window.clearTimeout(settled)
      settled = window.setTimeout(reframeAfterResize, RESIZE_SETTLE_MS)
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      window.clearTimeout(settled)
    }
  }, [])

  const dismissChoice = useCallback(() => setChoice(null), [])

  // The foot of the canvas. The arrows are for everyone and in both shells;
  // ＋ Person is the wide screen's, and an editor's. While a relative is being
  // picked the arrows and the note are away, so the canvas asks one thing at a
  // time — the focus is not cleared, and the family is lit again afterwards.
  const showAddPerson = !isMobile && canEditPeople
  const showFamilyBar = bottomFamilies.length > 0 && !isPicking
  // Away while someone is selected, too: their entry is what says whose child
  // they are, and on a phone the canvas has no room for both.
  const noteLines = useMemo(
    () => (focus && !selectedId && !isPicking ? parentsNoteOf(graph, focus) : []),
    [graph, focus, selectedId, isPicking],
  )

  // Whose relative is being picked, as a sentence would name them — and the
  // question the search box is asked for as long as that lasts.
  const pickingFor = picking ? nameInSentence(nameOf(graph, picking.personId)) : null
  const searchPrompt = picking ? `who is ${pickingFor}’s ${picking.relative}?` : null

  /** What the canvas is waiting for, and the way out; see PickingNote. */
  const pickingNote = (placement: 'canvas' | 'sheet') =>
    picking &&
    pickingFor && (
      <PickingNote
        personName={pickingFor}
        relative={picking.relative}
        refusal={picking.refusal}
        onCancel={dismissChoice}
        touch={isMobile}
        placement={placement}
      />
    )

  /**
   * The sheet's two halves of "who is in this tree": the box you name somebody
   * in, and the list that answers.
   *
   * It carries the same ref the canvas's box does. Only one of the two shells is
   * ever mounted, and "existing" has to be able to put the keyboard in whichever
   * box that shell has.
   */
  const sheetSearch = (
    <SearchPanel
      treeId={state.treeId}
      query={query}
      rows={[]}
      heading={null}
      total={0}
      activeIndex={-1}
      peopleCount={personNodes.length}
      focused={searchFocused}
      onQueryChange={setQuery}
      onFocusChange={onSearchFocusChange}
      onActiveIndexChange={setActiveIndex}
      onPick={pickPerson}
      inputRef={searchInputRef}
      prompt={searchPrompt}
      onDismiss={dismissChoice}
      placement="sheet"
    />
  )

  // The sheet's rows answer a question, so they are there only while one is
  // being asked: a query being typed, or a relative being picked, when they are
  // the people who could be picked. With neither, the sheet lists nobody. It
  // used to have a button for a list of everyone in the tree, which named them
  // and said nothing about them; the Calendar view is that list now, reached
  // from the top bar like everywhere else.
  const sheetMemberList = (searching || isPicking) && (
    <div className="ft-member-list">
      {sheetMembers.map((m) => (
        <div
          key={m.id}
          className="ft-member-row"
          // Spelled out rather than spread from pressable(): picking someone
          // reads the search box's ref, and a function that does may not be
          // handed to another one during render.
          role="button"
          tabIndex={0}
          onClick={() => pickPerson(m.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              pickPerson(m.id)
            }
          }}
        >
          <PortraitSlot
            className="ft-member-portrait"
            photoUrl={m.photoUrl}
            treeId={state.treeId}
            name={m.name}
            initial={false}
          />
          <span className="ft-member-name">{m.name}</span>
          <span className="ft-member-dates">{listYears(m)}</span>
        </div>
      ))}
    </div>
  )

  // A person's entry is the one thing in the sheet held to under half the
  // screen (see .ft-sheet--entry): the canvas above it is where that person is.
  const sheetHoldsEntry = !sheetMemberList && !!sel

  // The person the remove dialog is asking about, as the tree has them now.
  // Removed by somebody else while their name was being typed, or no longer this
  // person's to remove, and the question goes with them.
  const removing = canEditPeople ? (personNodes.find((n) => n.id === removingId) ?? null) : null
  if (removingId && !removing) setRemovingId(null)
  // Only ever the selected person (the bin by a box is drawn round the selected
  // one alone), whose relatives the entry has already gathered.
  const removingRelationships =
    removing && sel?.id === removing.id ? parents.rows.length + partners.rows.length + descendants.rows.length : 0

  // The tree view stays mounted under the Calendar view, laid out at its full
  // size and only covered and made inert. Hiding it with display: none would
  // shrink the canvas to nothing and back: React Flow would measure its pane at
  // zero, and the two observers above would read the resize as the sheet moving
  // and pull the viewport onto the selected person or the family in focus. So
  // nothing about it changes while the list is up — viewport, selection,
  // family focus and place, the sidebar or sheet — and it is all there again,
  // as it was, the moment the list goes.
  return (
    <div className="ft-views">
    <div className="ft-flow-layout" style={{ flexDirection: isMobile ? 'column' : 'row' }} inert={calendarShown}>
      {!isMobile && (
        <div className={`ft-sidebar ${sidebarOpen ? 'ft-sidebar--open' : 'ft-sidebar--collapsed'}`}>
          <div
            className="ft-sidebar-toggle"
            aria-label={sidebarOpen ? 'Collapse the details panel' : 'Open the details panel'}
            aria-expanded={sidebarOpen}
            {...pressable(() => setSidebarOpen((o) => !o))}
          >
            {sidebarOpen ? '‹' : '›'}
          </div>
          {sidebarOpen && (
            <div className="ft-sidebar-content">
              {sel ? (
                <EditPanel
                  sel={sel}
                  treeId={state.treeId}
                  readOnly={!canEditPeople}
                  parents={parents}
                  siblings={siblings}
                  partners={partners}
                  descendants={descendants}
                  photo={entryPhoto!}
                  selfMark={entrySelfMark!}
                  failure={state.error}
                  onChange={handleSelChange}
                  onRemove={() => setRemovingId(sel.id)}
                  onClose={() => ft.selectNode(null)}
                />
              ) : (
                <div className="ft-sidebar-empty">click a person to view &amp; edit their details</div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="ft-canvas" ref={canvasRef} onFocus={revealFocus}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        // Only people are selected and moved. A junction is scaffolding between two
        // of them: React Flow still reports clicks on it, and letting one through
        // would leave selectedId pointing at something the Tree has never heard of.
        //
        // While a relative is being picked a click is the answer, not a selection.
        onNodeClick={(_, n) => {
          if (n.type !== 'person') return
          if (!recordPick(n.id)) ft.selectNode(n.id)
        }}
        onNodeDragStop={(_, n, dragged) => {
          if (n.type !== 'person') return
          // React Flow's own drag-end position, not the (possibly already-snapped)
          // entry in `nodes` above: the two can be a render apart, and this is the
          // one commit that has to be right regardless of that timing. Everyone
          // else's place is read from `nodes`, where nobody else has moved.
          const { x, y } = dragged.length === 1 ? snapped(n.id, n.position, nodes) : n.position
          ft.moveNode(n.id, x, y)
        }}
        // One thing per click, like Escape in the search box, so nobody loses
        // two things at once: the first click on the paper puts away whatever
        // question is open, the next lets go of the person, and the one after
        // that puts everyone back.
        onPaneClick={() => {
          if (choiceOpen) dismissChoice()
          else if (selectedId) ft.selectNode(null)
          else endFocus()
        }}
        // `event` is null when the app moved the viewport itself (setCenter,
        // fitView, framing a family) — and when the zoom buttons did, which is
        // why they say so for themselves below.
        onMoveStart={(event) => {
          if (event) movedByUser()
        }}
        onMoveEnd={(_, viewport) => ft.setViewport(viewport)}
        // React Flow deletes on Backspace by default, and it does it to its own
        // node list rather than to the Tree: the person vanishes from the canvas
        // while app state still has them, and the next sync puts them back. The
        // keydown handler below is the only thing allowed to remove a person.
        deleteKeyCode={null}
        // The same goes for its arrow keys. With a person clicked they nudge
        // that person's box on screen, and the nudge never reaches the Tree, so
        // the next sync puts the box back. Left and Right are the family
        // arrows' here, and none of the four may move anyone.
        //
        // The library has no switch for the nudge alone. This one also takes
        // its Enter, Space and Escape on a focused box — which only ever
        // changed its own idea of who is selected, never the Tree's — its pan
        // to a box that Tab lands on, and the description it reads out, which
        // is of the nudge.
        //
        // So the keyboard is the canvas's own. React Flow's wrapper round a
        // node is no tab stop: the face of each person's box is a button
        // (PersonNode), which Tab reaches and Enter or Space presses into the
        // same click a pointer makes, and revealFocus brings it into
        // view. A line between two people is no tab stop either, and is
        // silent: it was read out by its internal ids, "Edge from gus to
        // j:union:u-gg", and who a person is related to is the entry's to say.
        disableKeyboardA11y
        nodesFocusable={false}
        edgesFocusable={false}
        nodesDraggable={canEditPeople}
        defaultViewport={state.viewport ?? { x: 60, y: 40, zoom: 1 }}
        minZoom={minZoom}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        defaultEdgeOptions={EDGE_DEFAULTS}
      >
        {/* On a phone two fingers zoom and the guides are always on, so the
            stack holds neither: the room is the canvas's. */}
        <Controls
          position="bottom-right"
          showZoom={!isMobile}
          showInteractive={canEditPeople}
          onZoomIn={movedByUser}
          onZoomOut={movedByUser}
          onFitView={movedByUser}
        >
          {canEditPeople && (
          <ControlButton
            title="Auto-layout"
            onClick={() => {
              void ft.layoutNodes()
              leaveFraming()
              // Asked for a layout, not for the whole tree at once: a tree too big
              // to read whole shows its middle. Fit, beside this, is the overview.
              setTimeout(() => instance.fitView({ padding: 0.25, minZoom: READABLE_ZOOM, duration: 400 }), 50)
            }}
          >
            <svg viewBox="0 0 16 16" fill="currentColor">
              <rect x="4" y="0" width="8" height="4" rx="1" />
              <rect x="0" y="11" width="6" height="4" rx="1" />
              <rect x="10" y="11" width="6" height="4" rx="1" />
              <path d="M8 4v3M4 7h8M4 7v4M12 7v4" stroke="currentColor" strokeWidth="1.2" fill="none" strokeLinecap="round" />
            </svg>
          </ControlButton>
          )}
          {!isMobile && <ControlButton
            title="Generation guides"
            aria-pressed={showGuides}
            className={showGuides ? 'ft-controls-button--active' : undefined}
            onClick={toggleGuides}
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
              <path d="M1 4h14M1 8h14M1 12h14" />
            </svg>
          </ControlButton>}
        </Controls>
        <GenerationGuideLines lines={guideLines} visible={guidesOn} />
        {(showAddPerson || showFamilyBar) && (
          // One panel for the note and the bar, so the note stands directly
          // above the bar and moves with it, and neither moves with the paper.
          //
          // Slimmer on a phone, and nearer the edge. With the sheet open on
          // someone the canvas is barely taller than they are, and a bar at
          // its full height stands on their ＋ child chip.
          <Panel position="bottom-center" className={isMobile ? 'ft-dock ft-dock--phone' : 'ft-dock'}>
            {showFamilyBar && <ParentsNote lines={noteLines} onGoUp={goUp} />}
            <div className="ft-command-bar" onPointerDown={stop}>
              {showAddPerson && (
                <div className="ft-command-item ft-command-item--primary" {...pressable(handleAddPerson)}>
                  ＋ Person
                </div>
              )}
              {showAddPerson && showFamilyBar && <div className="ft-command-divider" />}
              {showFamilyBar && (
                <FamilyBar
                  count={bottomFamilies.length}
                  place={place}
                  above={above}
                  onPrevious={previousFamily}
                  onNext={nextFamily}
                  onReturn={() => stepTo(placeIndex)}
                  switches={focus ? switches : null}
                  onSwitch={flipSwitch}
                />
              )}
            </div>
          </Panel>
        )}
      </ReactFlow>

      {!isMobile && (
        <SearchPanel
          treeId={state.treeId}
          query={query}
          rows={searchRows}
          heading={searching ? null : 'recently viewed'}
          // Of the people on offer: while a relative is being picked that is
          // fewer than matched, and "N more" must not count the ones left out.
          total={offered ? (found?.length ?? 0) : (matches?.total ?? 0)}
          activeIndex={activeSearchIndex}
          peopleCount={personNodes.length}
          focused={searchFocused}
          onQueryChange={setQuery}
          onFocusChange={onSearchFocusChange}
          onActiveIndexChange={setActiveIndex}
          onPick={pickPerson}
          inputRef={searchInputRef}
          prompt={searchPrompt}
          onDismiss={dismissChoice}
        />
      )}

      {!isMobile && pickingNote('canvas')}

      {/* Where the last focus move landed, said once and politely: the position
          and the family. Nothing is drawn. */}
      <div className="ft-visually-hidden" role="status" aria-live="polite">
        {/* Keyed on the move, so the same family asked for again is said
            again: a region whose words did not change is not read twice. */}
        <span key={frameRequest}>{announcement}</span>
      </div>

      {/* One corner, two tenants, one at a time: how to use the canvas while
          nobody is selected, and — above — what the canvas is waiting for while
          a relative is picked. */}
      {!isMobile && !sel && (
        <div className="ft-hint">
          {canEditPeople
            ? 'click a person → add relatives around them · drag to move'
            : 'read-only · click a person to see their details'}
        </div>
      )}
      </div>

      {isMobile && (
        <div className={sheetHoldsEntry ? 'ft-sheet ft-sheet--entry' : 'ft-sheet'} onPointerDown={stop}>
          {/* The box leads the sheet whatever else is in it, and stays put while
              the rest scrolls. The sheet cannot be put away, so nothing ever
              stands between a thumb and a name. While a relative is being
              picked, the question stands above the box that answers it. */}
          <div className="ft-sheet-head">
            {pickingNote('sheet')}
            {sheetSearch}
          </div>
          {/* Under the box, its answers while it has a question — a name typed,
              or a relative to pick — and otherwise whoever is open. */}
          <div className="ft-sheet-body">
            {sheetMemberList ||
              (sel && (
                <EditPanel
                  sel={sel}
                  treeId={state.treeId}
                  readOnly={!canEditPeople}
                  parents={parents}
                  siblings={siblings}
                  partners={partners}
                  descendants={descendants}
                  photo={entryPhoto!}
                  selfMark={entrySelfMark!}
                  failure={state.error}
                  onChange={handleSelChange}
                  onRemove={() => setRemovingId(sel.id)}
                  onClose={() => ft.selectNode(null)}
                />
              ))}
          </div>
        </div>
      )}

      {removing && (
        <RemovePersonDialog
          key={removing.id}
          name={removing.name}
          relationships={removingRelationships}
          onConfirm={() => {
            setRemovingId(null)
            void removeNode(removing.id)
          }}
          onCancel={() => setRemovingId(null)}
        />
      )}
    </div>

      {/* Outside the layout the Calendar view makes inert; a modal, so it
          stands over everything wherever it is mounted. */}
      {quizShown && (
        <QuizScreen
          treeId={state.treeId}
          graph={graph}
          marks={state.marks}
          role={state.role ?? DEFAULT_ROLE}
          phone={isMobile}
          markSelf={markSelf}
          failure={state.error}
          onWrite={ft.updateNode}
          onSetPhoto={setPhotoFromPicture}
          onRemovePhoto={removePhoto}
          onCropChange={setCropOpen}
          onEnd={endQuizOn}
        />
      )}

      {calendarShown && (
        <CalendarView
          treeId={state.treeId}
          people={personNodes}
          canEditPeople={canEditPeople}
          phone={isMobile}
          onOpen={openFromCalendar}
        />
      )}
    </div>
  )
}

export function Editor(ft: UseFamilyTree) {
  const { state, isMobile } = ft

  // Which view is under the top bar. Held here and nowhere else: a tree always
  // opens on the canvas, and the view is not remembered, sent or saved.
  const [view, setView] = useState<EditorView>('tree')
  const showTree = useCallback(() => setView('tree'), [])
  // Reported up by the canvas, which owns the question being asked.
  const [picking, setPicking] = useState(false)
  const viewSwitch = <ViewSwitch view={view} locked={picking} onChange={setView} />

  // The same three things in both bars — which tree, who else is here, and the
  // way to invite more of them. Built once so the phone cannot drift from the
  // desktop again: its bar used to show a painted-on clock and a head count of
  // two whoever was actually in the room.
  const home = (
    <div
      className="ft-mark ft-mark--home"
      title="Back to your trees"
      aria-label="Back to your trees"
      {...pressable(() => ft.go('dashboard'))}
    />
  )

  const presence = ft.activeUsers.length > 0 && (
    <div className="ft-presence">
      {ft.activeUsers.map((u) => (
        <div key={u.clientId} className="ft-avatar" style={{ background: u.color }} title={u.name}>
          {u.name.charAt(0).toUpperCase()}
        </div>
      ))}
    </div>
  )

  // Leaving and deleting a tree are done from the list of trees, not from in
  // here: someone who may not share has nothing in this corner. Share opens a
  // dialog over the canvas rather than leaving it; who has access, and taking
  // it back, are one link further on, on the share screen.
  const mayShare = ft.can('invite')
  const share = mayShare && (
    <div className="ft-share-btn" aria-haspopup="dialog" {...pressable(ft.openShareDialog)}>
      Share
    </div>
  )

  return (
    <div className="ft-editor">
      {/* The switch stands between the tree's name and the people present, in
          the middle of the screen on a desktop. The name is the one thing in
          either bar that gives way: it trails off before the switch, the
          people or Share is pushed out. */}
      {!isMobile && (
        <header className="ft-topbar">
          <div className="ft-topbar-tree">
            {home}
            <span className="ft-tree-name" title={state.treeName}>
              {state.treeName}
            </span>
            <span className="ft-tree-id">{state.treeId}</span>
          </div>
          {viewSwitch}
          <div className="ft-topbar-side">
            {presence}
            {share}
          </div>
        </header>
      )}

      {isMobile && (
        <header className="ft-mobile-topbar">
          <div className="ft-topbar-tree">
            {home}
            <span className="ft-tree-name">{state.treeName}</span>
          </div>
          {viewSwitch}
          <div className="ft-topbar-side">
            {presence}
            {share}
          </div>
        </header>
      )}

      {/* Above the canvas, not over it: a deleted tree cannot be brought back, so
          what is on the canvas may be the last copy of it anyone can read. */}
      {state.treeGone && (
        <div className="ft-gone-note" role="alert">
          <span>
            {state.treeGone === 'removed'
              ? 'You no longer have access to this tree. Nothing more can be saved here.'
              : 'This tree was deleted. Nothing more can be saved here.'}
          </span>
          <span className="ft-gone-back" {...pressable(() => ft.go('dashboard'))}>
            Back to your trees
          </span>
        </div>
      )}

      {/* One photo loader for as long as the editor is open, shared by every
          portrait slot in it; closing the editor lets its photos go. */}
      <PhotoLoaderProvider>
        <ReactFlowProvider>
          <FlowCanvas {...ft} calendarShown={view === 'calendar'} onShowTree={showTree} onPickingChange={setPicking} />
        </ReactFlowProvider>
      </PhotoLoaderProvider>

      {/* Drawn only while this person may still share: a tree deleted, or their
          access taken away, under the open dialog closes it. */}
      {state.sharing && mayShare && (
        <ShareDialog
          treeName={state.treeName}
          link={ft.treeLink}
          inviteRole={state.inviteRole}
          inviteRoles={ft.inviteRoles}
          inviteQuiz={state.inviteQuiz}
          linkCopied={ft.linkCopied}
          inviteFailed={ft.inviteFailed}
          mustConfirmEmail={ft.mustConfirmEmail}
          canSend={isMobile && typeof navigator !== 'undefined' && typeof navigator.share === 'function'}
          onCycleRole={ft.cycleRole}
          onToggleQuiz={ft.toggleInviteQuiz}
          onCopy={ft.copyLink}
          onSend={() => void ft.sendLink()}
          onRetry={ft.retryInvite}
          onManageAccess={() => ft.openSharing(state.treeId)}
          onClose={ft.closeShareDialog}
        />
      )}
    </div>
  )
}
