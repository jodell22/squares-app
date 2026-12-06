import { maybeAutoLockAndDraw } from "./auto-lock"
import { toBoardView, type BoardView } from "./board-view"
import { loadGridBundle, syncGridById } from "./game-sync"

export async function loadBoard(where: { id?: string; slug?: string }, opts?: { sync?: boolean }): Promise<BoardView | null> {
  const first = await loadGridBundle(where)
  if (!first) return null
  await maybeAutoLockAndDraw(first.grid.id)
  if (opts?.sync) await syncGridById(first.grid.id)
  const bundle = await loadGridBundle({ id: first.grid.id })
  if (!bundle) return null
  return toBoardView(bundle.grid, bundle.squareRows, bundle.playRows, bundle.quarterRows, bundle.payments, bundle.settlements, bundle.roster)
}
