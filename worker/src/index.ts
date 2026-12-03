import { DurableObject } from 'cloudflare:workers'
import { applyDuel, type DuelState, forfeit, other, startDuel } from '../../src/rules/duel'
import { parseClientMessage, type ServerMessage, toSeat, viewFor } from '../../src/rules/duelView'
import type { Side } from '../../src/rules/pieces'
import { pickSeat, SEAT_TOKEN, SEATS, type SeatTokens } from '../../src/rules/seats'

type Env = { readonly MATCH: DurableObjectNamespace<Match> }

const ROUTE = /^\/duel\/([A-Z0-9]{4,12})$/
const ORIGINS = new Set(['https://jeramai.github.io', 'http://localhost:4350'])
const GRACE_MS = 45_000

export class Match extends DurableObject<Env> {
  private state: DuelState | undefined
  private tokens: SeatTokens = {}

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    void ctx.blockConcurrencyWhile(async () => {
      this.state = await ctx.storage.get<DuelState>('state')
      this.tokens = (await ctx.storage.get<SeatTokens>('seats')) ?? {}
    })
  }

  override async fetch(request: Request): Promise<Response> {
    const raw = new URL(request.url).searchParams.get('seat') ?? ''
    const token = SEAT_TOKEN.test(raw) ? raw : undefined
    const seat = pickSeat(this.tokens, token, (s) => this.online(s))
    if (!seat) return new Response('This match is full', { status: 409 })
    for (const stale of this.ctx.getWebSockets(seat)) this.drop(stale)
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket]
    this.ctx.acceptWebSocket(server, [seat])
    if (token && this.tokens[seat] !== token) {
      this.tokens = { ...this.tokens, [seat]: token }
      await this.ctx.storage.put('seats', this.tokens)
    }
    const full = SEATS.every((s) => s === seat || this.online(s))
    if (full && !this.state) await this.save(startDuel(Date.now()))
    else this.broadcast()
    if (!full && this.state && !this.state.winner) {
      await this.ctx.storage.setAlarm(Date.now() + GRACE_MS)
    }
    return new Response(null, { status: 101, webSocket: client })
  }

  override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    const seat = this.ctx.getTags(ws)[0] as Side | undefined
    const message = typeof raw === 'string' ? parseClientMessage(raw) : undefined
    if (!seat || !message) return this.send(ws, { type: 'error', text: 'Unknown message' })
    if (message.type === 'rematch') {
      if (this.state?.winner) await this.save(startDuel(Date.now()))
      return
    }
    if (message.type === 'resign') {
      const next = this.state && forfeit(this.state, seat)
      if (next) await this.save(next)
      return
    }
    const next = this.state && applyDuel(this.state, seat, toSeat(message, seat))
    if (next) return this.save(next)
    this.send(ws, { type: 'error', text: 'That move is not allowed' })
    this.send(ws, { type: 'view', view: this.viewFor(seat) })
  }

  override async webSocketClose(): Promise<void> {
    this.broadcast()
    if (this.state && !this.state.winner) await this.ctx.storage.setAlarm(Date.now() + GRACE_MS)
  }

  override async alarm(): Promise<void> {
    const state = this.state
    if (!state || state.winner) return
    const away = SEATS.filter((seat) => !this.online(seat))
    const [gone] = away
    if (away.length === 1 && gone) {
      const next = forfeit(state, gone)
      if (next) await this.save(next)
    }
  }

  private drop(ws: WebSocket): void {
    this.send(ws, { type: 'replaced' })
    try {
      ws.close(4000, 'Replaced')
    } catch {
      // Already closed.
    }
  }

  private online(seat: Side): boolean {
    return this.ctx.getWebSockets(seat).some((ws) => ws.readyState === WebSocket.READY_STATE_OPEN)
  }

  private async save(state: DuelState): Promise<void> {
    this.state = state
    await this.ctx.storage.put('state', state)
    this.broadcast()
  }

  private broadcast(): void {
    for (const seat of SEATS) {
      for (const ws of this.ctx.getWebSockets(seat)) {
        this.send(ws, { type: 'view', view: this.viewFor(seat) })
      }
    }
  }

  private viewFor(seat: Side) {
    return { ...viewFor(this.state, seat), opponentOnline: this.online(other(seat)) }
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message))
    } catch {
      ws.close(1011, 'send failed')
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const code = ROUTE.exec(new URL(request.url).pathname)?.[1]
    if (!code) return new Response('Not found', { status: 404 })
    const origin = request.headers.get('Origin')
    if (origin && !ORIGINS.has(origin)) return new Response('Origin not allowed', { status: 403 })
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected a WebSocket', { status: 426 })
    }
    return env.MATCH.get(env.MATCH.idFromName(code)).fetch(request)
  },
} satisfies ExportedHandler<Env>
