import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_BASE, getToken } from './api';
import { useAuth } from './auth';

type SocketValue = {
  socket: Socket | null;
  online: Set<string>;
  connected: boolean;
};

const SocketContext = createContext<SocketValue>({ socket: null, online: new Set(), connected: false });

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [connected, setConnected] = useState(false);
  const userId = user?._id;

  useEffect(() => {
    if (!userId) {
      setSocket(null);
      setOnline(new Set());
      setConnected(false);
      return;
    }
    const token = getToken();
    if (!token) return;

    const client = io(API_BASE, {
      auth: { authorization: `Bearer ${token}` },
      transports: ['websocket', 'polling'],
    });

    client.on('connect', () => setConnected(true));
    client.on('disconnect', () => setConnected(false));
    client.on('online_users', (payload: { users: string[] }) => setOnline(new Set(payload.users)));
    client.on('user_online', (payload: { userId: string }) =>
      setOnline((previous) => new Set(previous).add(payload.userId)),
    );
    client.on('user_offline', (payload: { userId: string }) =>
      setOnline((previous) => {
        const next = new Set(previous);
        next.delete(payload.userId);
        return next;
      }),
    );

    setSocket(client);
    return () => {
      client.close();
      setSocket(null);
      setConnected(false);
    };
  }, [userId]);

  const value = useMemo<SocketValue>(() => ({ socket, online, connected }), [socket, online, connected]);

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = (): SocketValue => useContext(SocketContext);
