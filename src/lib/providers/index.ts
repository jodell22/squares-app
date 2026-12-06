import { espnProvider } from "./espn"
import type { GameDataProvider } from "./types"

export function getGameDataProvider(): GameDataProvider {
  const id = process.env.GAME_DATA_PROVIDER || "espn"
  if (id === "espn") return espnProvider
  throw new Error(`Unknown GAME_DATA_PROVIDER "${id}". The built-in provider is "espn".`)
}

export type { GameDataProvider, ProviderGame, ScheduleGame } from "./types"
