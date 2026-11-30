import { test, expect, type Page } from '@playwright/test'

/**
 * The quiz a quiz link asks, walked through once against the real <Editor>.
 *
 * `?clan` has the shape the walk needs: Lena has two parents (Hana and Hugo),
 * grandparents on Hana's side (Gus and Greta) and a child (Olga, with Leo).
 * `?quiz` is the join having said the link was a quiz link, and `?apply` makes
 * the mark and the date writes land, as the session would.
 *
 * Wording, ordering, the viewer's quiz and the cousins are the quiz module's
 * unit tests (src/family-tree/quiz.test.ts). Harness only: nothing here reaches
 * the server (CLAUDE.md).
 */

/** The quiz, by the question it is asking: the dialog is named by it. */
const asking = (page: Page, question: string) => page.getByRole('dialog', { name: question })

/** Whoever the canvas has lit, by name. */
const lit = (page: Page) =>
  page
    .locator('.ft-node:not(.ft-node--dimmed) .ft-node-name')
    .evaluateAll((tags) => tags.map((tag) => tag.getAttribute('title') ?? '').sort())

/** These people's boxes and the canvas, once the canvas has stopped gliding. */
async function settled(page: Page, names: string[]) {
  const read = () =>
    page.evaluate((people) => {
      const box = (el: Element | null | undefined) => {
        const r = el!.getBoundingClientRect()
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }
      }
      const tags = [...document.querySelectorAll('.ft-node-name')]
      return {
        canvas: box(document.querySelector('.ft-canvas')),
        people: people.map((name) => box(tags.find((el) => el.getAttribute('title') === name)?.closest('.react-flow__node'))),
      }
    }, names)
  let last = await read()
  for (let tries = 0; tries < 40; tries++) {
    await page.waitForTimeout(200)
    const next = await read()
    if (JSON.stringify(next) === JSON.stringify(last)) return next
    last = next
  }
  throw new Error('the canvas never stopped moving')
}

test('a relative says who they are, checks their family’s birthdays, and lands on their own family', async ({ page }) => {
  await page.goto('/editor-harness.html?clan&quiz&apply')

  // Page 1: found by name, and marked.
  const name = asking(page, "What's your name?")
  await expect(name).toContainText('1 of 3')
  await name.getByRole('combobox', { name: 'Your name' }).fill('lena')
  await name.getByRole('option', { name: /Lena/ }).click()
  await name.getByRole('button', { name: "That's me" }).click()

  // Page 2: her parents, then her grandparents' dates.
  const parents = asking(page, 'Are these your parents?')
  await expect(parents).toContainText('2 of 3')
  await expect(parents).toContainText('Hana')
  await expect(parents).toContainText('Hugo')
  await parents.getByRole('button', { name: 'Yes', exact: true }).click()

  const grandparents = asking(page, "Are these your grandparents' birthdays?")
  await expect(grandparents).toContainText("Hana's parents")
  const gus = grandparents.getByRole('group', { name: 'Gus' })
  await expect(gus.getByRole('textbox', { name: 'Year of birth' })).toHaveValue('1900')
  await gus.getByRole('textbox', { name: 'Month of birth' }).fill('03')
  await gus.getByRole('textbox', { name: 'Day of birth' }).fill('14')
  await gus.getByRole('textbox', { name: 'Year of birth' }).fill('1898')
  const died = gus.getByRole('button', { name: 'Has died' })
  await expect(died).toHaveAttribute('aria-pressed', 'false')
  await died.click()
  await expect(died).toHaveAttribute('aria-pressed', 'true')
  await gus.getByRole('textbox', { name: 'Year of death' }).fill('1975')
  await grandparents.getByRole('button', { name: "Yes, that's right" }).click()

  // Page 3a: her child's birthday, as it is.
  const children = asking(page, "Are these your children's birthdays?")
  await expect(children).toContainText('3 of 3')
  await expect(children.getByRole('group', { name: 'Olga' })).toBeVisible()
  await children.getByRole('button', { name: "Yes, that's right" }).click()

  // The tree, framed on Leo, Lena and Olga, with Lena's entry open on her.
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(() => lit(page)).toEqual(['Lena', 'Leo', 'Olga'])
  const family = await settled(page, ['Leo', 'Lena', 'Olga'])
  for (const person of family.people) {
    expect(person.left).toBeGreaterThanOrEqual(family.canvas.left)
    expect(person.right).toBeLessThanOrEqual(family.canvas.right)
    expect(person.top).toBeGreaterThanOrEqual(family.canvas.top)
    expect(person.bottom).toBeLessThanOrEqual(family.canvas.bottom)
  }
  await expect(page.locator('.ft-edit-panel [data-entry="name"]')).toHaveValue('Lena')
  await expect(page.getByTestId('self-mark')).toContainText('this is you')
  // Gus's new dates, as his box now shows them.
  await expect(page.getByRole('button', { name: 'Gus, born 1898, died 1975' })).toBeVisible()
})
