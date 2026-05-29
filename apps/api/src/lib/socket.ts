import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { logger } from './logger';

export let io: Server;

interface DecodedToken {
  userId: string;
  role: string;
}

export function initializeSocket(server: HttpServer) {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Notifications namespace
  const notificationsNamespace = io.of('/notifications');
  notificationsNamespace.use((socket: Socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.query.token;
    if (!token) {
      return next(new Error('Authentication error: Token missing'));
    }

    try {
      const decoded = jwt.verify(
        token as string,
        process.env.JWT_PUBLIC_KEY || 'jwt-public-key-fallback'
      ) as DecodedToken;
      socket.data = { userId: decoded.userId, role: decoded.role };
      next();
    } catch (err) {
      return next(new Error('Authentication error: Invalid Token'));
    }
  });

  notificationsNamespace.on('connection', (socket: Socket) => {
    const { userId } = socket.data;
    logger.info(`User ${userId} connected to notification namespace`);
    socket.join(userId);

    socket.on('disconnect', () => {
      logger.info(`User ${userId} disconnected from notifications namespace`);
    });
  });

  // Video namespace
  const videoNamespace = io.of('/video');
  videoNamespace.on('connection', (socket: Socket) => {
    logger.info(`Socket ${socket.id} connected to video namespace`);

    socket.on('video:join', async ({ videoId }: { videoId: string }) => {
      socket.join(videoId);
      logger.info(`Socket ${socket.id} joined room video:${videoId}`);

      // Broadcast updated count
      const sockets = await videoNamespace.in(videoId).fetchSockets();
      videoNamespace.to(videoId).emit('video:view_count', {
        videoId,
        count: sockets.length,
      });
    });

    socket.on('video:leave', async ({ videoId }: { videoId: string }) => {
      socket.leave(videoId);
      logger.info(`Socket ${socket.id} left room video:${videoId}`);

      // Broadcast updated count
      const sockets = await videoNamespace.in(videoId).fetchSockets();
      videoNamespace.to(videoId).emit('video:view_count', {
        videoId,
        count: sockets.length,
      });
    });

    socket.on('disconnect', () => {
      logger.info(`Socket ${socket.id} disconnected from video namespace`);
    });
  });
}

// Notification sender helper
export function sendNotificationToUser(userId: string, notification: any) {
  if (io) {
    io.of('/notifications').to(userId).emit('notification:new', notification);
  }
}

// Comment broadcast helper
export function broadcastComment(videoId: string, comment: any) {
  if (io) {
    io.of('/video').to(videoId).emit('comment:new', comment);
  }
}
