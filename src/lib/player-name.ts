export function normalizePlayerName(value: string): string | null {
  const name = value.trim().replace(/\s+/g, " ")
  if (name.length < 1 || name.length > 40) return null
  return name
}

export function isFourDigitPin(value: string): boolean {
  return /^\d{4}$/.test(value)
}
