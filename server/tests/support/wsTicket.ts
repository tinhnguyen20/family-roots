/**
 * The one-time ticket a socket opens with, got the way the app gets it: by
 * spending an access token on POST /api/trees/:id/ws-ticket. The upgrade itself
 * no longer accepts the token (see server/src/lib/wsTickets.ts).
 */
export async function wsTicket(apiBase: string, token: string, treeId: string): Promise<string> {
  const res = await fetch(`${apiBase}/trees/${treeId}/ws-ticket`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`ws-ticket for ${treeId} answered ${res.status}: ${await res.text()}`)
  return ((await res.json()) as { ticket: string }).ticket
}

/** The url to open a tree's socket at, with a fresh ticket on it. */
export async function wsUrl(port: number, token: string, treeId: string): Promise<string> {
  const ticket = await wsTicket(`http://localhost:${port}/api`, token, treeId)
  return `ws://localhost:${port}/yjs/${treeId}?ticket=${ticket}`
}
