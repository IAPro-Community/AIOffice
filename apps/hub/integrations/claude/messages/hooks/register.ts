let busy = false
async function poll($: EngineInterface) {
  if (busy) return
  busy = true
  try {
    if (!(await $.session.surfaces()).length) return
    const base = await endpoint($)
    const account = await profile($)
    if (!base || !account) return
    const session = await $.session.id()
    const url = base + '/api/mod/inbox'
    const batch = await send($, url, { session, account })
    if (!Array.isArray(batch?.messages)) return
    for (const item of batch.messages) {
      if (!item?.text || typeof item.text !== 'string' || session !== await $.session.id()) break
      const result = await $.prompt.submit({ text: item.text, asUser: true })
      await send($, url + '/ack', { session, results: [{ id: item.id, ok: typeof result?.drop !== 'string' }] })
    }
  } catch { /* Sem confirmação a central indicará entrega incerta. */ }
  finally { busy = false }
}

export const register: Register = (on) => {
  on('session.start', async ($, event, next) => {
    try { $.clock.every(2000, () => { void poll($) }) } catch { /* segue no terminal */ }
    return next(event)
  })
}
