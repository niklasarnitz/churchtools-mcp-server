export function tokenizeQuery(query: string): string[] {
  return normalizeText(query)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
}

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function scoreText(query: string, ...fields: Array<string | undefined>): number {
  const normalizedQuery = normalizeText(query).toLowerCase()
  const tokens = tokenizeQuery(query)
  const haystack = fields
    .filter((value): value is string => Boolean(value))
    .map((value) => value.toLowerCase())

  if (haystack.length === 0) {
    return 0
  }

  let score = 0

  for (const field of haystack) {
    if (field === normalizedQuery) {
      score += 200
    } else if (field.includes(normalizedQuery) && normalizedQuery.length > 0) {
      score += 60
    }

    for (const token of tokens) {
      if (field === token) {
        score += 40
      } else if (field.includes(token)) {
        score += 12
      }
    }
  }

  return score
}
