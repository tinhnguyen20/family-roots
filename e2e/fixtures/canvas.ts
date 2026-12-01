import { expect, type Page } from '@playwright/test'

/**
 * Reading the canvas as a person sees it, for the specs that frame a family
 * (family-browser, quiz): who is lit, where the people and the things floating
 * over the canvas stand, and whether a family is whole on screen. Offline: it
 * only reads the page it is given.
 */

/**
 * Whoever the canvas has lit, by the name each box carries in full (its title):
 * a long name is broken over two lines on the box itself.
 */
export const lit = (page: Page) =>
  page
    .locator('.ft-node:not(.ft-node--dimmed) .ft-node-name')
    .evaluateAll((tags) => tags.map((tag) => tag.getAttribute('title') ?? '').sort())

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

/**
 * Where the canvas, everything floating over it and the named people are
 * standing, and how far in the canvas is zoomed — read in one go, so nothing
 * can move between two measurements. The specs below compare these with each
 * other and never with a number of pixels.
 */
export function layout(page: Page, names: string[] = []) {
  return page.evaluate((people) => {
    const box = (el: Element | null | undefined) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
    }
    const tags = [...document.querySelectorAll('.ft-node-name')]
    const transform = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')!).transform)
    const group = (name: string) => document.querySelector(`[role="group"][aria-label="${name}"]`)
    return {
      canvas: box(document.querySelector('.ft-canvas'))!,
      // The bar as it is drawn: the arrows' group, and whatever stands in the bar beside it.
      bar: box(group('Browse families')?.parentElement),
      note: box(group('Whose children the parents are')),
      search: box(document.querySelector('.ft-search-field')),
      zoomControls: box(document.querySelector('.react-flow__controls'))!,
      people: people.map((name) => box(tags.find((el) => el.getAttribute('title') === name)?.closest('.react-flow__node'))!),
      viewport: { x: Math.round(transform.e), y: Math.round(transform.f), zoom: Number(transform.a.toFixed(3)) } }
  }, names)
}

/** The same, once it has stopped moving: a step glides, and a sidebar slides. */
export async function settledLayout(page: Page, names: string[] = []) {
  let last = await layout(page, names)
  for (let tries = 0; tries < 40; tries++) {
    // Apart in time, not just in order: two readings inside one frame agree
    // whether or not anything is moving. Longer than the canvas waits before
    // framing a family again after a resize.
    await page.waitForTimeout(200)
    const next = await layout(page, names)
    if (JSON.stringify(next) === JSON.stringify(last)) return next
    last = next
  }
  throw new Error('the canvas never stopped moving')
}

export const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

export function expectInside(inner: Box, outer: Box, what: string) {
  expect(inner.left, `${what}: left edge`).toBeGreaterThanOrEqual(outer.left)
  expect(inner.right, `${what}: right edge`).toBeLessThanOrEqual(outer.right)
  expect(inner.top, `${what}: top edge`).toBeGreaterThanOrEqual(outer.top)
  expect(inner.bottom, `${what}: bottom edge`).toBeLessThanOrEqual(outer.bottom)
}

/** Whole really means whole: inside the canvas, and under nothing that floats over it. */
export function expectWhole(seen: Awaited<ReturnType<typeof layout>>, names: string[]) {
  for (const [i, person] of seen.people.entries()) {
    expectInside(person, seen.canvas, `${names[i]} in the canvas`)
    for (const [what, cover] of Object.entries({ bar: seen.bar, note: seen.note, search: seen.search, 'zoom controls': seen.zoomControls })) {
      if (cover) expect(overlap(person, cover), `${names[i]} under the ${what}`).toBe(false)
    }
  }
}
