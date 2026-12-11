// BLOCK WAR — Colyseus client wrapper
import { Client } from '@colyseus/sdk';

export class Net {
  constructor() {
    this.client = null;
    this.room = null;
    this.serverUrl = import.meta.env.VITE_SERVER_URL || this._defaultServerUrl();
    this.connected = false;
    this.handlers = {};
  }
  _defaultServerUrl() {
    if (typeof window === 'undefined') return 'ws://localhost:2567';
    const { protocol, hostname } = window.location;
    const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
    if (hostname === 'localhost' || hostname === '127.0.0.1') return `${wsProtocol}//${hostname}:2567`;
    // Arena previews use a port-prefixed hostname; route the browser directly
    // to the paired multiplayer-server preview without localhost assumptions.
    const previewHost = hostname.replace(/^5173-/, '2567-');
    return `${wsProtocol}//${previewHost}`;
  }
  on(evt, fn) { this.handlers[evt] = fn; }
  _emit(evt, data) { if (this.handlers[evt]) this.handlers[evt](data); }
  _client() {
    if (!this.client) this.client = new Client(this.serverUrl);
    return this.client;
  }
  async createRoom(opts) {
    const room = await this._client().create('game', opts);
    this._bind(room);
    return room.roomId;
  }
  async joinRoom(code, opts) {
    const room = await this._client().joinById(code, opts);
    this._bind(room);
    return room.roomId;
  }
  async quickMatch(opts) {
    const room = await this._client().joinOrCreate('game', opts);
    this._bind(room);
    return room.roomId;
  }
  _bind(room) {
    this.room = room;
    this.connected = true;
    room.onStateChange((state) => this._emit('state', state));
    room.onMessage('*', (type, msg) => this._emit(type, msg));
    room.onLeave(() => { this.connected = false; this._emit('leave', {}); });
    room.onError((e) => this._emit('error', { message: String(e) }));
    this._emit('joined', { roomId: room.roomId });
  }
  send(type, data = {}) {
    if (this.room && this.connected) {
      try { this.room.send(type, data); } catch (e) { /* ignore */ }
    }
  }
  leave() {
    if (this.room) { this.room.leave().catch(() => {}); this.room = null; this.connected = false; }
  }
}
