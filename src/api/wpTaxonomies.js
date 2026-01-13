const API = window.WP_REACT.api
const NONCE = window.WP_REACT.nonce

async function getOrCreateTerm(taxonomy, name) {
  const search = await fetch(
    `${API}wp/v2/${taxonomy}?search=${encodeURIComponent(name)}`,
    {   headers: {
        "X-WP-Nonce": NONCE
      }, }
  )

  const found = await search.json()
  if (found.length) return found[0].id

  const create = await fetch(
    `${API}wp/v2/${taxonomy}`,
    {
      method: "POST",
      credentials: "include",
        headers: {
        "X-WP-Nonce": NONCE,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name }),
    }
  )

  const created = await create.json()
  return created.id
}

export async function resolveTerms(taxonomy, input) {
  if (!input) return []
  const names = input.split(",").map(t => t.trim()).filter(Boolean)

  const ids = []
  for (const name of names) {
    ids.push(await getOrCreateTerm(taxonomy, name))
  }
  return ids
}
