import { Server } from 'socket.io';
import { GAME_EVENTS, PROTOCOL_VERSION, createMessage } from '../../shared/protocol.js';
import { serializeFullState } from './serializer.js';
import { logger } from '../utils/logger.js';

export class GameSocketServer {
  constructor(httpServer, engine, allowedOrigins = []) {
    this.engine = engine;
    this.seq = 0;
    this.allowedOrigins = new Set(allowedOrigins);
    this.io = new Server(httpServer, {
      serveClient: true,
      transports: ['websocket', 'polling'],
      pingInterval: 10000,
      pingTimeout: 20000,
      maxHttpBufferSize: 1e6,
      allowRequest: (req, callback) => {
        const origin = req.headers.origin;
        callback(null, !origin || this.allowedOrigins.has(origin));
      },
    });

    this.engine.onEvent = (event, payload) => this.broadcast(event, payload);
    this.io.on('connection', (socket) => {
      logger.info('OBS/client connected', { socketId: socket.id });
      socket.emit(GAME_EVENTS.FULL_STATE, this.wrap(serializeFullState(this.engine)));
      socket.on(GAME_EVENTS.READY, (clientInfo = {}) => {
        if (clientInfo.protocolVersion && clientInfo.protocolVersion > PROTOCOL_VERSION) {
          socket.emit('game:protocol_error', this.wrap({ expected: PROTOCOL_VERSION }));
          return;
        }
        socket.emit(GAME_EVENTS.FULL_STATE, this.wrap(serializeFullState(this.engine)));
      });
      socket.on('disconnect', (reason) => logger.info('OBS/client disconnected', { socketId: socket.id, reason }));
    });
  }

  wrap(payload) {
    return createMessage(this.engine.gameId, ++this.seq, payload);
  }

  broadcast(event, payload) {
    this.io.emit(event, this.wrap(payload));
  }

  get clientCount() { return this.io.engine.clientsCount; }

  close() { this.io.close(); }
}
