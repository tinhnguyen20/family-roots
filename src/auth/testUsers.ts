/**
 * The DEV-only login buttons, read from the same `test-users.json` the server
 * seeds and authenticates against.
 *
 * The `import.meta.env.DEV` ternary below is load-bearing, not decoration:
 * Vite inlines an imported JSON module into the bundle, and guarding only the
 * JSX that renders the buttons still shipped every fixture - seed tree
 * included - to production. Folding the export to `[]` leaves the import
 * unreferenced so the fixture is dropped instead. `npm run build` followed by
 * `grep` over `dist/assets/*.js` is the check.
 */

import fixtures from '../../test-users.json'

export interface TestUser {
  key: string
  phone: string
  name: string
  label: string
}

export const testUsers: readonly TestUser[] = import.meta.env.DEV ? fixtures.users : []
