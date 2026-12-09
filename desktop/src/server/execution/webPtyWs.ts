import { createHash } from 'node:crypto';
import type { IncomingMessage, Server as HttpServer } from 'node:http';
import type { Duplex } from 'node:stream';
import { hasPermission, parseCookieHeader, SESSION_COOKIE_NAME, type SessionManager } from '../security';
import type { CommandCenterStore } from '../store';
import { webPtyManager } from './webPtyManager';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_WS_PAYLOAD_BYTES = 64 * 1024;

export interface DecodedWsFrame {
  opcode: number;
  payload: Buffer;
}

export function computeWebSocketAccept(secWebSocketKey: string): string {
  return createHash('sha1').update(`${secWebSocketKey.trim()}${WS_GUID}`).digest('base64');
}

export function encodeWsFrame(opcode: number, payloadInput: string | Buffer): Buffer {
  const payload = typeof payloadInput === 'string' ? Buffer.from(payloadInput, 'utf8') : payloadInput;
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len < 65_536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export function decodeWsFrames(buffer: Buffer): { frames: DecodedWsFrame[]; remaining: Buffer; error?: string } {
  const frames: DecodedWsFrame[] = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const firstByte = buffer[offset];
    const secondByte = buffer[offset + 1];
    const opcode = firstByte & 0x0f;
    const masked = (secondByte & 0x80) !== 0;
    let payloadLen = secondByte & 0x7f;
    let cursor = offset + 2;

    if (payloadLen === 126) {
      if (cursor + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(cursor);
      cursor += 2;
    } else if (payloadLen === 127) {
      if (cursor + 8 > buffer.length) break;
      const bigLen = buffer.readBigUInt64BE(cursor);
      if (bigLen > BigInt(MAX_WS_PAYLOAD_BYTES)) {
        return { frames, remaining: Buffer.alloc(0), error: 'Frame exceeds maximum size' };
      }
      payloadLen = Number(bigLen);
      cursor += 8;
    }

    if (payloadLen > MAX_WS_PAYLOAD_BYTES) {
      return { frames, remaining: Buffer.alloc(0), error: 'Frame exceeds maximum size' };
    }

    const maskOffset = cursor;
    if (masked) {
      if (cursor + 4 > buffer.length) break;
      cursor += 4;
    }

    if (cursor + payloadLen > buffer.length) break;

    const payload = Buffer.from(buffer.subarray(cursor, cursor + payloadLen));
    if (masked) {
      for (let i = 0; i < payload.length; i += 1) {
        payload[i] ^= buffer[maskOffset + (i % 4)];
      }
    }

    frames.push({ opcode, payload });
    offset = cursor + payloadLen;
  }

  return { frames, remaining: buffer.subarray(offset) };
}

function rejectUpgrade(socket: Duplex, statusLine: string, body: string): void {
  try {
    socket.write(`HTTP/1.1 ${statusLine}\r\nConnection: close\r\nContent-Type: text/plain\r\n\r\n${body}`);
  } finally {
    socket.destroy();
  }
}

export function attachPtyWebSocketServer(deps: {
  httpServer: HttpServer;
  store: CommandCenterStore;
  sessions: SessionManager;
  allowHostWorkspace: boolean;
  isAllowedOrigin: (origin: string, reqHost: string | undefined) => boolean;
}): void {
  const { httpServer, store, sessions, allowHostWorkspace, isAllowedOrigin } = deps;

  httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const rawUrl = req.url || '/';
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl, `http://${req.headers.host || 'localhost'}`);
    } catch {
      rejectUpgrade(socket, '400 Bad Request', 'Invalid URL');
      return;
    }

    if (parsedUrl.pathname !== '/api/v1/workspace/pty/ws') {
      socket.destroy();
      return;
    }

    if (!allowHostWorkspace) {
      rejectUpgrade(socket, '403 Forbidden', 'Host workspace PTY is disabled');
      return;
    }

    const origin = req.headers.origin;
    if (typeof origin === 'string' && origin.trim()) {
      const reqHost = req.headers['x-forwarded-host']?.toString().split(',')[0]?.trim() || req.headers.host;
      if (!isAllowedOrigin(origin, reqHost)) {
        rejectUpgrade(socket, '403 Forbidden', 'Origin denied');
        return;
      }
    }

    const sessionId = (parsedUrl.searchParams.get('sessionId') || '').trim();
    if (!sessionId || sessionId.length > 64) {
      rejectUpgrade(socket, '400 Bad Request', 'Valid sessionId required');
      return;
    }

    const wsKey = req.headers['sec-websocket-key'];
    if (typeof wsKey !== 'string' || !wsKey.trim()) {
      rejectUpgrade(socket, '400 Bad Request', 'Missing Sec-WebSocket-Key');
      return;
    }

    const resolveAuthenticatedUser = (candidateToken: string) => {
      if (!candidateToken) return null;
      const activeSession = sessions.get(candidateToken);
      if (!activeSession) return null;
      const user = store.getState().users.find((u) => u.id === activeSession.userId && u.status === 'active');
      if (!user || !hasPermission(user.role, 'runs:manage')) return null;
      return user;
    };

    const cookies = parseCookieHeader(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME]?.trim() || '';
    const bearerHeader = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';

    let authedUser = resolveAuthenticatedUser(bearerHeader || cookieToken);

    const acceptKey = computeWebSocketAccept(wsKey);
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        '\r\n',
      ].join('\r\n'),
    );

    let unsubscribePty: (() => void) | null = null;
    let closed = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (closed || !socket.writable) return;
      try {
        socket.write(encodeWsFrame(0x1, JSON.stringify(payload)));
      } catch {
        // Ignore broken pipe
      }
    };

    const closeSocket = (code = 1000, reason = '') => {
      if (closed) return;
      closed = true;
      unsubscribePty?.();
      unsubscribePty = null;
      try {
        const reasonBuf = Buffer.from(reason.slice(0, 100), 'utf8');
        const closePayload = Buffer.alloc(2 + reasonBuf.length);
        closePayload.writeUInt16BE(code, 0);
        reasonBuf.copy(closePayload, 2);
        socket.write(encodeWsFrame(0x8, closePayload));
      } catch {
        // Ignore close write errors
      }
      socket.destroy();
    };

    const attachPtySubscription = (userId: string) => {
      const unsub = webPtyManager.subscribeWs(sessionId, userId, (event, payload) => {
        sendJson({ type: event, ...payload });
        if (event === 'exit') {
          setTimeout(() => closeSocket(1000, 'pty_exited'), 25).unref?.();
        }
      });
      if (!unsub) {
        sendJson({ type: 'error', error: 'Terminal session not found or unauthorized' });
        closeSocket(4404, 'not_found');
        return false;
      }
      unsubscribePty = unsub;
      return true;
    };

    if (authedUser) {
      attachPtySubscription(authedUser.id);
    } else {
      const authTimeout = setTimeout(() => {
        if (!authedUser && !closed) {
          sendJson({ type: 'error', error: 'Authentication timeout' });
          closeSocket(4401, 'auth_timeout');
        }
      }, 5000);
      authTimeout.unref?.();
    }

    let recvBuffer: Buffer = head && head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);

    const handleFrame = (frame: DecodedWsFrame) => {
      if (frame.opcode === 0x8) {
        closeSocket(1000, 'client_closed');
        return;
      }
      if (frame.opcode === 0x9) {
        if (!closed && socket.writable) socket.write(encodeWsFrame(0xa, frame.payload));
        return;
      }
      if (frame.opcode !== 0x1 && frame.opcode !== 0x2) return;

      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(frame.payload.toString('utf8')) as Record<string, unknown>;
      } catch {
        return;
      }

      if (!authedUser) {
        if (msg.type === 'auth' && typeof msg.token === 'string') {
          authedUser = resolveAuthenticatedUser(msg.token.trim());
          if (!authedUser) {
            sendJson({ type: 'error', error: 'Unauthorized WebSocket PTY token' });
            closeSocket(4401, 'unauthorized');
            return;
          }
          attachPtySubscription(authedUser.id);
        } else {
          sendJson({ type: 'error', error: 'Authentication frame required' });
          closeSocket(4401, 'unauthorized');
        }
        return;
      }

      if (msg.type === 'input' && typeof msg.data === 'string') {
        webPtyManager.writeInput(sessionId, msg.data, authedUser.id);
      } else if (msg.type === 'resize' && typeof msg.cols === 'number' && typeof msg.rows === 'number') {
        webPtyManager.resize(sessionId, msg.cols, msg.rows, authedUser.id);
      }
    };

    socket.on('data', (chunk: Buffer) => {
      recvBuffer = Buffer.concat([recvBuffer, chunk]);
      const decoded = decodeWsFrames(recvBuffer);
      recvBuffer = Buffer.from(decoded.remaining);
      if (decoded.error) {
        closeSocket(1009, 'frame_too_large');
        return;
      }
      for (const frame of decoded.frames) {
        handleFrame(frame);
        if (closed) break;
      }
    });

    if (recvBuffer.length > 0) {
      const decoded = decodeWsFrames(recvBuffer);
      recvBuffer = Buffer.from(decoded.remaining);
      for (const frame of decoded.frames) {
        handleFrame(frame);
      }
    }

    socket.on('close', () => {
      closed = true;
      unsubscribePty?.();
      unsubscribePty = null;
    });
    socket.on('error', () => {
      closed = true;
      unsubscribePty?.();
      unsubscribePty = null;
    });
  });
}
