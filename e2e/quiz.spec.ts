import { test, expect, type Page } from '@playwright/test'
import { expectWhole, lit, settledLayout } from './fixtures/canvas'
import { pictureBytes } from './fixtures/pictures'

/**
 * The quiz a quiz link asks, walked through once against the real <Editor>.
 *
 * `?clan` has the shape the walk needs: Lena has two parents (Hana and Hugo),
 * grandparents on Hana's side (Gus and Greta) and a child (Olga, with Leo).
 * `?quiz` is the join having said the link was a quiz link, and `?apply` makes
 * the mark, the photo and the date writes land, as the session would. The photo
 * read is this spec's to answer, with a few bytes of JPEG.
 *
 * Wording, ordering, the viewer's quiz and the cousins are the quiz module's
 * unit tests (src/family-tree/quiz.test.ts). Harness only: nothing here reaches
 * the server (CLAUDE.md).
 */

/** The quiz, by the question it is asking: the dialog is named by it. */
const asking = (page: Page, question: string) => page.getByRole('dialog', { name: question })

test('a relative says who they are, checks their family’s birthdays, and lands on their own family', async ({ page }) => {
  await page.goto('/editor-harness.html?clan&quiz&apply')
  const jpeg = await pictureBytes(page, { width: 8, height: 8 })
  await page.route('**/api/trees/t-harness/photos/*', (route) =>
    route.fulfill({ status: 200, contentType: 'image/jpeg', body: jpeg }),
  )

  // Page 1: found by name, and marked.
  const name = asking(page, "What's your name?")
  await expect(name).toContainText('1 of 3')
  await name.getByRole('combobox', { name: 'Your name' }).fill('lena')
  await name.getByRole('option', { name: /Lena/ }).click()
  await name.getByRole('button', { name: "That's me" }).click()

  // Still page 1: a photo of herself, chosen and cropped in the crop that opens
  // over the quiz. Escape closes the crop and nothing else; "use photo" saves
  // it at once, and "Next" then takes the place of "Skip".
  const photo = asking(page, 'Want to add a photo of yourself?')
  await expect(photo).toContainText('1 of 3')
  await expect(photo).toContainText('Everyone in this tree will see it.')
  await expect(photo.getByText('Skip', { exact: true })).toBeVisible()
  const picture = { name: 'lena.jpg', mimeType: 'image/jpeg', buffer: await pictureBytes(page, { width: 400, height: 300 }) }
  const crop = page.getByTestId('photo-crop')
  await photo.getByTestId('photo-file').setInputFiles(picture)
  await expect(crop).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(crop).toHaveCount(0)
  await expect(photo).toBeVisible()
  await expect(photo.getByTestId('photo-control')).toBeFocused()
  await expect(page.getByTestId('actions')).not.toContainText('setPhoto')
  await photo.getByTestId('photo-file').setInputFiles(picture)
  await page.getByTestId('use-photo').click()
  await expect(crop).toHaveCount(0)
  await expect(page.getByTestId('actions')).toContainText('setPhoto lena image/jpeg')
  await expect(photo.getByText('Skip', { exact: true })).toHaveCount(0)
  await photo.getByRole('button', { name: 'Next' }).click()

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
  const FAMILY = ['Leo', 'Lena', 'Olga']
  expectWhole(await settledLayout(page, FAMILY), FAMILY)
  await expect(page.locator('.ft-edit-panel [data-entry="name"]')).toHaveValue('Lena')
  await expect(page.getByTestId('self-mark')).toContainText('this is you')
  // Gus's new dates, as his box now shows them, and Lena's own box, wearing her new photo.
  await expect(page.getByRole('button', { name: 'Gus, born 1898, died 1975' })).toBeVisible()
  const lena = page.locator('.react-flow__node').filter({ has: page.locator('.ft-node-name[title="Lena"]') })
  await expect(lena.locator('.ft-node-portrait')).toHaveAttribute('data-portrait', 'photo')
})
