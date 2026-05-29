import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';

export function useNotificationsSocket(accessToken: string | null, onNotificationReceived: (notification: any) => void) {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!accessToken) return;

    // Connect to notifications namespace
    const socket = io(`${SOCKET_URL}/notifications`, {
      auth: { token: accessToken },
      transports: ['websocket'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to WebSocket notifications namespace');
    });

    socket.on('notification:new', (notification) => {
      onNotificationReceived(notification);
    });

    socket.on('connect_error', (err) => {
      console.error('Socket notification namespace error:', err.message);
    });

    return () => {
      socket.disconnect();
    };
  }, [accessToken, onNotificationReceived]);

  return socketRef.current;
}

export function useVideoSocket(videoId: string, onViewsUpdated: (count: number) => void, onNewComment: (comment: any) => void) {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!videoId) return;

    // Connect to video namespace
    const socket = io(`${SOCKET_URL}/video`, {
      transports: ['websocket'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log(`Connected to video WS namespace for ID: ${videoId}`);
      socket.emit('video:join', { videoId });
    });

    socket.on('video:view_count', (payload: { videoId: string; count: number }) => {
      if (payload.videoId === videoId) {
        onViewsUpdated(payload.count);
      }
    });

    socket.on('comment:new', (comment: any) => {
      if (comment.videoId === videoId) {
        onNewComment(comment);
      }
    });

    return () => {
      socket.emit('video:leave', { videoId });
      socket.disconnect();
    };
  }, [videoId, onViewsUpdated, onNewComment]);

  return socketRef.current;
}
