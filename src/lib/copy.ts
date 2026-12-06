export const DEFAULT_RULES = `Each square is one entry. Claim it with your name before the host locks the board.

After the board is locked, the host draws the ten kinds of score at random. Home runs across the top. Away runs down the side. Nobody knows the headers until the draw.

At the end of the 1st quarter, halftime, the 3rd quarter, and the final (overtime included), look at each team's most recent kind of score. The square where those two meet wins that period. If a team has not scored yet, they are on None. A score from an earlier quarter still counts until that team scores again.

A kicked extra point never changes the square. A missed two-point try doesn't either. A successful two-point play does: that team moves to the special square.

Payouts follow the split on this page and are based on the squares the host has marked paid.`

export const PLAYER_ICONS = [
  "🏈",
  "🏆",
  "🔥",
  "⭐",
  "🍀",
  "🍺",
  "👑",
  "🐺",
  "🦅",
  "🐴",
  "🦁",
  "🐻",
  "🦬",
  "💀",
  "🌶️",
  "⚡",
  "🎲",
  "🧊",
  "🎯",
  "🧤",
] as const
