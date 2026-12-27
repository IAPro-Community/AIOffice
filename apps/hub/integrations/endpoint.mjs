// Acrescentado na instalação. Consultar o localizador antes de enviar dados da sessão.
async function endpoint() {
  try {
    const response = await fetch('__DISCOVERY__', { redirect: 'error', signal: AbortSignal.timeout(1200) });
    if (!response.ok) return '';
    const info = await response.json();
    if (info.key === '__INSTANCE__' && Number.isInteger(info.port) && info.port > 0 && info.port < 65536) {
      return 'http://127.0.0.1:' + info.port;
    }
  } catch { /* central encerrada */ }
  return '';
}
