---
title: Quiz links that find a new relative in the tree
labels: [ready-for-agent]
created: 2026-11-17
depends-on: person-photos (the mark: "This is me", your person)
---

## Problem Statement

When I invite a relative, they arrive on a canvas of dozens of boxes and have no idea where they
are on it. Most of them are already in the tree, because someone added them before they were
invited, but nothing tells them which box is theirs. They pan around and squint at names on a
phone. Either they give up, or they add themselves a second time.

The person-photos spec gives a member a way to say "This is me" on a person. To use it, the
relative first has to find themselves, which is the hard part. I know where they sit in the tree,
and so do they if someone asks the right questions: who do you know, and how are they related to
you.

## Solution

An invite link can ask who the visitor is. A **quiz link** is an ordinary invite link (same role,
expiry, join limit and revocation) that also records the person who made it, as **the inviter**.
A relative who opens one signs in and joins the tree as they do today. Before the canvas opens,
they answer up to four short questions:

1. **"Are you related to ‹inviter› in any way?"** Yes or No.
   - No: the tree opens on the inviter and their immediate family, and the quiz is over.
   - Yes: go on.
2. **"Which of these people do you know best?"** Four people: the inviter first, then three of
   the inviter's relatives. A refresh button swaps the three for three more.
3. **"How is ‹that person› related to you?"** First cousin, distant cousin, uncle or aunt, nephew
   or niece. The closer relations (parent, child, brother or sister, grandparent, grandchild,
   partner) are offered too.
4. **"Which of these is you?"** Every person in the tree who stands in that relation to the
   person picked in question 2 and is not yet marked by another account, with enough detail to
   tell them apart. Choosing one marks it as the visitor's person and opens the tree on it.
   "None of these is me" opens the tree on the person they know best.

Every question has Back and "Skip to the tree". Nobody sees a name before they have signed in
and joined, so the tree is no less private than it is today.

## User Stories

### Making a quiz link

1. As someone who can invite, I want to choose that a new invite link asks who the visitor is, so
   that the relatives I invite find themselves without my help.
2. As someone who can invite, I want the choice offered wherever I make an invite link today (when
   starting a tree, and in the sharing panel), so that I do not have to look for it.
3. As someone who can invite and has a person in the tree, I want the choice on by default, so
   that the better arrival is the one relatives get unless I turn it off.
4. As someone who can invite but has not marked anyone as myself, I want to be told I need to mark
   myself before I can make a quiz link, and be given a way to do it, so that the quiz has
   someone to ask about.
5. As someone who can invite, I want a quiz link to keep the role, expiry and join limit I chose,
   so that asking who someone is changes nothing about what they may do.
6. As someone who shares a tree, I want quiz links labelled as such in the list of active links,
   so that I can tell them from plain ones.
7. As someone who shares a tree, I want to revoke a quiz link the same way as any other, so that
   one leaked link can be shut off.
8. As the person who starts a tree, I want my first link to be a quiz link about me, since I am
   marked as the person the tree starts with, so that the first relatives I invite get the quiz.
9. As someone who made a quiz link, I want it to keep asking about the person I was when I made
   it, even if I move my mark later, so that the links I already sent stay true.
10. As someone who made a quiz link, I want it to stop asking questions and work as a plain invite
    link if my person is removed from the tree, so that no relative is asked about someone who
    is not there.

### Arriving by a quiz link

11. As a relative opening a quiz link without an account, I want to sign in first and then go
    straight to the questions, so that I arrive in the same way as with any invite link.
12. As a relative opening a quiz link, I want the questions to appear before the canvas, so that
    I am not dropped into a sea of boxes.
13. As a relative on a phone, I want each question to fill the screen with large choices, so that
    I can answer with a thumb.
14. As a relative who is already a member of the tree and already has a person, I want the link
    to open the tree without asking anything, so that I am not quizzed about what is known.
15. As a relative who is already a member but has no person, I want to be asked the questions, so
    that the link still helps me find myself.
16. As a relative, I want "Skip to the tree" on every question, so that I can leave the quiz
    whenever I like.
17. As a relative who skips, I want the tree to open on the inviter, so that I start somewhere
    familiar.
18. As a relative, I want Back on every question after the first, so that a wrong tap costs one
    more tap.
19. As a relative, I want the questions to name people as the tree names them, so that I
    recognise them.
20. As a relative, I want to see each person's portrait slot (photo, or the hatched placeholder
    and initial), so that I can recognise faces as well as names.

### Question 1: related to the inviter

21. As a relative, I want the first question to name the inviter and show their portrait, so that
    I know who sent me.
22. As a relative who is not related to the inviter (a friend, or a partner's family), I want "No"
    to take me to the tree, so that I am not asked questions that do not fit me.
23. As a relative who answered No, I want the tree to open framed on the inviter and their
    immediate family, with that family lit, so that I see where the person I know sits.
24. As a relative related to the inviter only by marriage, I want to be free to answer Yes, so
    that the quiz can still find me through the family I married into.

### Question 2: the person I know best

25. As a relative, I want the inviter offered first, so that the person I most likely know is one
    tap away.
26. As a relative, I want three more people beside the inviter, chosen from the inviter's own
    family, so that the people offered are likely ones I know.
27. As a relative, I want the nearest relatives of the inviter offered first, so that the first
    four are the most likely.
28. As a relative, I want living people offered before people who have died, at the same
    closeness, so that I am shown people I could actually know.
29. As a relative, I want each option to say how that person is related to the inviter ("‹inviter›'s
    aunt"), so that I can place them even if the name is unfamiliar.
30. As a relative, I want a refresh button that replaces the three non-inviter options with the
    next three, so that I can look further without scrolling a long list.
31. As a relative who has refreshed past the last of the inviter's relatives, I want the options
    to start again from the nearest, so that refresh never runs dry.
32. As a relative, I want the inviter to stay first through every refresh, so that I never lose
    the safest choice.
33. As a relative invited to a tree with fewer than four people near the inviter, I want only
    those that exist offered and no refresh button, so that I am not shown blanks.
34. As a relative, I want the options to keep their order while I am looking, even if someone
    edits the tree, so that a choice does not move under my thumb. (A person removed in the
    meantime disappears from the options.)

### Question 3: how they are related to me

35. As a relative, I want the question to name the person I picked, so that I know whose relation
    I am describing.
36. As a relative, I want "First cousin" offered, so that I can say we share grandparents.
37. As a relative, I want "Distant cousin" offered, so that I can say we are cousins further out,
    or a generation apart, without working out "second cousin once removed".
38. As a relative, I want "Uncle or aunt" offered, so that I can say they are my parent's
    brother or sister, or married to one.
39. As a relative, I want "Nephew or niece" offered, so that I can say they are my brother's or
    sister's child, or my partner's.
40. As a relative, I want the uncle/aunt and nephew/niece options worded for the person's recorded
    sex ("Uncle", "Niece") and both words when it is not recorded, so that the question reads
    naturally.
41. As a relative whose picked person is my parent, child, brother or sister, grandparent,
    grandchild or partner, I want those offered too, so that the quiz still works when I picked
    the inviter and the inviter is my mother.
42. As a relative, I want the choices ordered from closest to furthest, so that I find my answer
    quickly.

### Question 4: which one is me

43. As a relative, I want to see everyone in the tree who stands in the relation I chose to the
    person I picked, so that I can find myself among them.
44. As a relative, I want each candidate shown with their portrait slot, name, nicknames, dates,
    and whose child they are ("child of Mona and Bao"), so that I can tell two people with the same
    name apart.
45. As a relative, I want people already marked by another account left out, so that I am never
    offered someone who is taken.
46. As a relative, I want half-relations counted (a half-cousin is a cousin), so that a
    remarriage in the family does not hide me.
47. As a relative whose aunt or uncle is one by marriage, I want myself found through their
    partner, so that I am not lost because the blood line runs through the other half of the
    couple.
48. As a relative, I want the candidates in the order they stand on the canvas, left to right, so
    that the order is stable and matches the tree.
49. As a relative, I want to press "This is me" on a candidate and be marked as that person, so
    that the tree knows who I am from then on.
50. As a relative who pressed "This is me" at the same moment another account marked that person,
    I want to be told they were just taken and see the list refreshed, so that I am not left
    believing it worked.
51. As a relative who has been marked, I want the tree to open framed on my person and their
    immediate family, with my entry open saying this is me, so that I see where I am at once.
52. As a relative who finds nobody right, I want "None of these is me", so that I am not forced
    into a wrong answer.
53. As a relative who answered "None of these is me", I want the tree to open framed on the
    person I know best, so that I start beside the family I belong to.
54. As a relative for whom the list is empty, I want to be told that nobody in the tree is that
    person's ‹relation› yet, with Back and "Go to the tree", so that I can try another answer or
    move on.
55. As a relative who can edit, I want to land beside the person I know best when I am not in the
    tree, so that adding myself with the existing relative chips is a tap away.

### Trust and privacy

56. As someone who started a tree, I want nobody to see any name in it before they have signed in
    and joined, so that a quiz link reveals no more than an invite link does today.
57. As someone who started a tree, I want the quiz to reveal nothing a member of the tree cannot
    already see on the canvas, so that a viewer learns nothing new by taking it.
58. As someone who started a tree, I want the quiz to change nothing in the tree except the
    visitor's own mark, so that a stranger's guesses cannot alter the genealogy.
59. As a relative, I want my answers to be forgotten once the quiz ends, so that "how I am
    related" is not stored about me anywhere.
60. As anyone in the tree, I want a mark made through the quiz to be the same mark "This is me"
    makes, so that it can be moved or taken back in the same way.

## Implementation Decisions

### Vocabulary

- **Quiz link**: an invite link that records an inviter person and asks the visitor who they are
  on arrival. Interface copy for the choice when making a link: "Ask who they are when they join".
- **Inviter**: the person a quiz link asks about, recorded from its maker's mark when the link is
  made. It is a person in the tree, not an account.
- **Person they know best**: the answer to question 2.
- **Relation**: the answer to question 3, always read as "‹person they know best› is my ‹relation›".
- **Candidates**: the answer list of question 4.
- Uses **mark** and **your person** exactly as the person-photos spec defines them. Interface
  copy says "sign in" and "account", never "log in" or "user".

### Dependency on the mark

- This spec needs the mark from person-photos: the membership's optional unique person, the PUT
  to the tree's "me" (409 when taken), and the open-tree response carrying the caller's person
  and the bare list of people other members have marked. If person-photos has not landed, build
  that slice of it first, as person-photos specifies it, and nothing else of photos.
- The quiz marks through that same route. It adds no second way to mark.

### Schema

- **The invite table gains an optional inviter person**, a reference to a person in the same
  tree, set to null when that person is deleted. A null inviter means a plain invite link, which
  every existing row already is. No other column changes.

### API

- **Create an invite** accepts an optional flag asking for a quiz link. With it, the server
  records the caller's current person as the inviter. A caller with no person gets a 409 with a
  sentence saying to mark themselves first. Everything else about creating an invite (who may,
  the role ceiling, expiry, join limit, unconfirmed accounts refused) is unchanged.
- **List invites** carries, per link, whether it is a quiz link and the inviter's person id.
- **Join by token** returns, beside what it returns today, the inviter's person id, or none for a
  plain link or one whose inviter has been removed. A member re-using a link gets the same, so
  the client can decide whether to run the quiz.
- The server never computes kinship, never sees an answer, and stores nothing from the quiz.
  Questions 1 to 3 are pure client state; question 4's only write is the existing mark.

### The quiz module (new, client, pure)

The one new seam. It is a deep module in the style of the delete-tree flow and families: plain
functions over a FamilyGraph, with no React, no network and no clock.

- **Input**: a FamilyGraph snapshot, the inviter's person id, the set of people marked by other
  accounts, and the visitor's answers so far.
- **It decides** which screen comes next, what it offers, and how the quiz ends. A sketch of the
  shape (not a working implementation):

  ```ts
  type Relation =
    | 'firstCousin' | 'distantCousin' | 'auntUncle' | 'nieceNephew'
    | 'parent' | 'child' | 'sibling' | 'grandparent' | 'grandchild' | 'partner'

  type QuizScreen =
    | { step: 'related'; inviter: string }
    | { step: 'familiar'; options: string[]; canRefresh: boolean }   // options[0] is the inviter
    | { step: 'relation'; familiar: string; relations: Relation[] }
    | { step: 'candidates'; familiar: string; relation: Relation; candidates: string[] }

  type QuizEnd =
    | { end: 'mark'; personId: string }            // caller PUTs the mark, then frames it
    | { end: 'frame'; personId: string }           // No / Skip / None of these
  ```

- **Familiar options**: the inviter, then everyone related to the inviter by blood or by union,
  ordered by the number of parent, child and union steps between them, living (no death recorded)
  before dead at the same distance, then canvas order. Refresh pages through the non-inviter
  people three at a time and wraps around. A list is fixed for the screen it was drawn for;
  re-drawing happens on refresh or on returning to the step, never on a tree change, except that
  a person no longer in the graph is dropped.
- **Candidates** are found from the visitor's side. Each relation names what the *visitor* is to
  the person they know best, and the candidates are every person who stands in that converse
  relation, using FamilyGraph's existing kinship:
  - first cousin → cousins of degree 1, removed 0;
  - distant cousin → any other cousin (degree 2 or more, or removed 1 or more);
  - uncle or aunt (they are my uncle) → their nieces and nephews of one generation, plus the
    children of their partners' siblings;
  - nephew or niece (they are my nephew) → their uncles and aunts of one generation, plus those
    uncles' and aunts' partners;
  - parent → their children; child → their parents; sibling → their full and half siblings;
    grandparent → their grandchildren; grandchild → their grandparents; partner → their partners.
  - Always excluded: the person they know best, and everyone in the marked set.
  - Ordered by canvas position, left to right, then top to bottom, as the family browser orders
    families.
- **Endings**: No on question 1, and Skip anywhere, end with framing the inviter. "None of these
  is me" ends with framing the person they know best. "This is me" ends with a mark.
- **An inviter missing from the graph** (removed after the link was made, or not yet in the
  snapshot) means no quiz: the module says so and the editor opens as for a plain link.
- **Relation labels** for the person's recorded sex live in the module beside the relation list,
  so the wording rules are unit-tested, not left to the component.

### The quiz screen (client component)

- Rendered by the editor, over the canvas, once the tree's first snapshot has arrived, when the
  join said there is an inviter and the caller has no person. On a phone it is a full-screen
  sheet; on a wide screen a centred card. One question at a time, with large choices.
- Holds only the answers. Everything it shows comes from the quiz module.
- On "This is me" it calls the mark route. On a 409 it says the person was just taken and asks
  the module again with the updated marked set.
- On any ending it hands the editor a person to frame. The editor frames that person's immediate
  family through the existing framing and lights it through the existing immediate-family
  highlight; on a mark it also opens the person's entry.
- The quiz is not resumable. A reload mid-quiz opens the tree normally. "This is me" in any
  entry remains the way to mark yourself later.

### Making the link (client)

- The "Ask who they are when they join" choice joins the role picker wherever an invite link is
  made: the new-tree box and the sharing panel. It is on by default when the maker has a person,
  and, when they have none, it is off with a line saying to mark yourself first that opens their
  choice of person.
- The list of active links labels a quiz link "asks who they are", next to the role and the join
  count it shows today.

## Testing Decisions

- A good test drives the behaviour a person sees through the public interface of the highest
  seam that shows it: the answers given and the screens and endings that come back, not which
  helper computed them. A test should still pass if the module's internals are rewritten.
- **The quiz module is the main seam, and most of the testing lives there**, as unit tests beside
  it in the same style as the FamilyGraph, families and delete-tree-flow tests:
  - No ends by framing the inviter; Skip from each step does the same.
  - The familiar options put the inviter first and keep them first through refresh; nearer before
    further, living before dead; refresh wraps; fewer than four people means no refresh.
  - A person removed mid-quiz drops out of the options without reordering the rest.
  - Each relation's candidates over a fixture family that has first cousins, a cousin once
    removed, a second cousin, a half-cousin, an aunt by marriage, a nephew through a partner's
    sibling, and two people with the same name.
  - Marked people never appear as candidates; the person they know best never does.
  - An empty candidate list; "None of these is me" ends by framing the person they know best.
  - A missing inviter means no quiz.
  - Relation wording for female, male, and unrecorded sex.
- **Server**: extend the existing access integration script (prior art: its invite expiry,
  join-limit and revocation steps). It covers: a quiz link without a person is a 409; a quiz link
  records the maker's person and keeps it after the maker moves their mark; join returns the
  inviter; deleting the inviter's person makes join return none; a quiz link obeys expiry, join
  limit and revocation like any other.
- **Browser**: one spec on the editor harness, no server, in the default projects. It gains a
  `quiz` query parameter that seeds an inviter over the `family` fixture. One test walks Yes,
  picks the inviter, chooses a relation, presses "This is me", and checks the canvas is framed on
  that person with their entry saying this is me. A second walks No and checks the canvas is
  framed on the inviter. Nothing else goes in the browser suite; ordering and wording live in the
  unit tests.
- No spec here reaches the real stack. If one is ever needed, it follows CLAUDE.md: its own tree
  via the API, cleaned up before the assertions, in the `stack` project.

## Out of Scope

- Adding the visitor as a new person from inside the quiz. They land beside the person they know
  best; an editor adds themselves with the existing relative chips, and a viewer asks someone.
- Searching the whole tree on question 2. Refresh is the only way to look further.
- Relations beyond those listed: in-laws other than aunts and uncles by marriage, step-relations,
  great-uncles and great-aunts, and "I'm not sure".
- Resuming an unfinished quiz after a reload, or retaking it later from the dashboard.
- Telling the inviter who joined and whom they marked. The access list already shows each
  member's person, per person-photos.
- Approving a mark before it counts. A mark from the quiz is as unchecked as "This is me" is.
- Showing anything from the tree before sign-in.
- Changing plain invite links.

## Further Notes

- The owner listed the relations for question 3 as first cousin, distant cousin, uncle/aunt,
  nephew, niece. This spec folds nephew and niece into one choice worded by the person's recorded
  sex, as uncle/aunt already was, and adds parent, child, brother or sister, grandparent,
  grandchild and partner. Without them the quiz fails for the most common case: the inviter is
  the person the visitor knows best, and the inviter is their parent or sibling. Drop them if the
  owner disagrees; the module's relation list is the only place they live.
- "Distant cousin" deliberately includes first cousins once removed. Most people call a parent's
  first cousin a distant cousin, and nobody should have to know the word "removed".
- Question 1's No path lights the inviter's immediate family and does not mark anything. A friend
  of the family arriving by a quiz link is a normal case and should land without fuss.
- The default-on choice when making a link is a product decision taken in this spec, not one the
  owner has made. Flip it if they prefer plain links by default.
