async function report($: EngineInterface, limits: readonly {kind:string, percentUsed:number, resetsAt?:string}[]) {
  const base = await endpoint($)
  const account = await profile($)
  if (!base || !account) return
  const windows: Record<string, object> = {}
  for (const limit of limits) {
    if (!['five_hour','seven_day'].includes(limit.kind) || !Number.isFinite(limit.percentUsed)) continue
    const end = Date.parse(limit.resetsAt || '')
    windows[limit.kind] = { utilization: limit.percentUsed, resets_at: Number.isFinite(end) ? end / 1000 : undefined }
  }
  await send($, base + '/api/mod/usage', { account, ...windows })
}

export const register: Register = (on) => {
  on('session.start', async ($, event, next) => {
    try { void report($, (await $.session.usage()).rateLimits).catch(() => {}) } catch { /* sem leitura */ }
    return next(event)
  })
  on('session.measure', async ($, event, next) => {
    void report($, event.rateLimits).catch(() => {})
    return next(event)
  })
}
