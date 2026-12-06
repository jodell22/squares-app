import { ActionError } from "./grid-actions"

export async function run(action: () => Promise<unknown>) {
  try {
    const result = await action()
    return Response.json(result ?? { ok: true })
  } catch (error) {
    if (error instanceof ActionError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    console.error(error)
    return Response.json({ error: "Something went wrong." }, { status: 500 })
  }
}
