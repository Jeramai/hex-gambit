import type { DuelAction } from '../rules/duel'
import type { ClientMessage, DuelView, ServerMessage } from '../rules/duelView'

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export const DUEL_SERVER: string | undefined =
  import.meta.env.VITE_DUEL_URL ?? (import.meta.env.DEV ? 'ws://localhost:8787' : undefined)

export const newMatchCode = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => ALPHABET[n % ALPHABET.length]).join(
    '',
  )

export const normalizeCode = (raw: string | null | undefined): string | undefined => {
  const code = raw?.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return code && /^[A-Z0-9]{4,12}$/.test(code) ? code : undefined
}

export const matchCodeFromUrl = (): string | undefined =>
  normalizeCode(new URLSearchParams(window.location.search).get('duel'))

export const matchLink = (code: string): string => {
  const url = new URL(window.location.href)
  url.search = `?duel=${code}`
  return url.toString()
}

type Handlers = {
  readonly onView: (view: DuelView) => void
  readonly onLost: () => void
}

export class DuelLink {
  private readonly socket: WebSocket
  private closing = false

  constructor(server: string, code: string, handlers: Handlers) {
    this.socket = new WebSocket(`${server}/duel/${code}`)
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(String(event.data)) as ServerMessage
      if (message.type === 'view') handlers.onView(message.view)
    })
    this.socket.addEventListener('close', () => {
      if (!this.closing) handlers.onLost()
    })
  }

  get open(): boolean {
    return this.socket.readyState === WebSocket.OPEN
  }

  send(message: DuelAction | ClientMessage): void {
    this.socket.send(JSON.stringify(message))
  }

  close(): void {
    this.closing = true
    if (this.open) this.send({ type: 'resign' })
    this.socket.close()
  }
}
