import { Server } from 'socket.io';
import { repository } from '../database/repository.js';
import { config } from '../config.js';
import { verifyBearerToken } from '../middleware/auth.js';

let ioInstance = null;

export function initSocket(server) {
  const io = new Server(server, {
    cors: {
      origin: config.corsOrigin,
      methods: ['GET', 'POST']
    }
  });

  io.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.substring(7).trim() : null;
      const token = socket.handshake.auth?.token || socket.handshake.query?.token || bearerToken;

      if (!token) {
        return next(new Error('Authentication error: JWT token is required'));
      }

      const verified = await verifyBearerToken(token);
      if (!verified) {
        return next(new Error('Authentication error: Invalid or expired JWT token'));
      }

      socket.data.user = verified.user;
      socket.data.claims = verified.decoded;
      next();
    } catch (err) {
      next(new Error('Socket authentication error: ' + err.message));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.data.user;

    socket.on('household:join', async (householdId, callback) => {
      try {
        if (!householdId) {
          if (callback) callback({ success: false, error: 'householdId is required' });
          return;
        }
        const memberships = await repository.getUserMemberships(user.id);
        const isMember = memberships.some((m) => m.household_id === householdId);

        if (!isMember) {
          if (callback) callback({ success: false, error: 'Forbidden: Unauthorized for this household' });
          return;
        }

        // Leave any previous household rooms so events stay strictly isolated
        for (const room of socket.rooms) {
          if (room.startsWith('household:') && room !== `household:${householdId}`) {
            socket.leave(room);
          }
        }

        socket.join(`household:${householdId}`);
        if (callback) callback({ success: true, room: `household:${householdId}` });
      } catch (err) {
        if (callback) callback({ success: false, error: err.message });
      }
    });

    socket.on('household:leave', (householdId) => {
      if (householdId) socket.leave(`household:${householdId}`);
    });
  });

  ioInstance = io;
  return io;
}

export function getIO() {
  return ioInstance;
}
