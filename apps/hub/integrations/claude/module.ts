// O módulo do Claude roda no próprio provedor, sem imports do Node.
import type { EngineInterface, Register } from 'claude-code'

async function endpoint($: EngineInterface) {
  const response = await $.http.fetch('__DISCOVERY__', { method: 'GET', headers: { accept: 'application/json' } })
  if (!response.ok) return ''
  const info = JSON.parse(response.text)
  if (info.key !== '__INSTANCE__' || !Number.isInteger(info.port) || info.port < 1 || info.port > 65535) return ''
  return 'http://127.0.0.1:' + info.port
}

async function profile($: EngineInterface) {
  const home = await $.env.get('HOME') || await $.env.get('USERPROFILE')
  const dir = await $.env.get('CLAUDE_CONFIG_DIR') || (home ? home + '/.claude' : '')
  return dir.replace(/[\\/]+$/, '').split(/[\\/]/).pop()
}

async function send($: EngineInterface, url: string, body: object) {
  const response = await $.http.fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  if (response.ok) return JSON.parse(response.text)
}
