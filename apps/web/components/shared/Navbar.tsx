'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Search, User, LogOut, Video, Settings, Layout } from 'lucide-react';
import { apiClient } from '../../lib/api-client';
import { useNotificationsSocket } from '../../hooks/use-socket';

export default function Navbar() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const token = localStorage.getItem('accessToken');
      setAccessToken(token);

      // Simple payload extraction from JWT
      if (token) {
        try {
          const payload = JSON.parse(atob(token.split('.')[1]));
          setUser(payload);
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, []);

  // Set up real-time socket connections for notifications
  useNotificationsSocket(accessToken, (newNotification) => {
    setNotifications((prev) => [newNotification, ...prev]);
  });

  // Load initial notification set
  useEffect(() => {
    if (accessToken) {
      apiClient.get('/notifications')
        .then((res) => setNotifications(res.data.data))
        .catch((e) => console.error(e));
    }
  }, [accessToken]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery)}`);
    }
  };

  const handleLogout = async () => {
    try {
      await apiClient.post('/auth/logout');
      if (typeof window !== 'undefined') {
        localStorage.removeItem('accessToken');
        window.location.href = '/login';
      }
    } catch (e) {
      console.error(e);
    }
  };

  const markAllAsRead = async () => {
    try {
      await apiClient.put('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (e) {
      console.error(e);
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <nav className="sticky top-0 w-full z-40 bg-zinc-950/80 backdrop-blur-md border-b border-zinc-900 py-3 px-6 flex items-center justify-between">
      
      {/* Brand logo */}
      <Link href="/" className="flex items-center gap-2">
        <span className="text-xl font-bold tracking-wider text-white">
          STREAM<span className="text-violet-500">VAULT</span>
        </span>
      </Link>

      {/* Search Input bar */}
      <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center w-1/3 relative">
        <input
          type="text"
          placeholder="Search videos, creators, tags..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full bg-zinc-900 text-zinc-100 text-sm px-4 py-2 pl-10 rounded-full border border-zinc-800 focus:outline-none focus:border-violet-500 transition-all"
        />
        <Search className="absolute left-3.5 text-zinc-400" size={16} />
      </form>

      {/* User Actions HUD */}
      <div className="flex items-center gap-4">
        {user?.role === 'CREATOR' && (
          <Link 
            href="/dashboard" 
            className="flex items-center gap-1 bg-violet-600/10 border border-violet-500/30 text-violet-300 hover:bg-violet-600 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold tracking-wide transition-all"
          >
            <Video size={14} /> Create
          </Link>
        )}

        {accessToken ? (
          <>
            {/* Notifications Menu Trigger */}
            <div className="relative">
              <button 
                onClick={() => setShowNotifications(!showNotifications)} 
                className="relative text-zinc-400 hover:text-zinc-100 transition-colors p-1"
              >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-violet-600 text-white rounded-full text-[10px] font-bold flex items-center justify-center animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-3 w-80 glass-panel rounded-xl shadow-2xl overflow-hidden z-50">
                  <div className="p-3 border-b border-zinc-900 flex justify-between items-center text-xs">
                    <span className="font-bold text-zinc-200">Notifications</span>
                    {unreadCount > 0 && (
                      <button onClick={markAllAsRead} className="text-violet-400 hover:underline">
                        Mark all as read
                      </button>
                    )}
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-zinc-500 text-xs">No notifications yet</div>
                    ) : (
                      notifications.map((n) => (
                        <div 
                          key={n.id} 
                          className={`p-3 border-b border-zinc-900/50 text-xs transition-colors ${
                            n.isRead ? 'opacity-65' : 'bg-violet-500/5'
                          }`}
                        >
                          <div className="font-semibold text-zinc-200">{n.title}</div>
                          <div className="text-zinc-400 mt-0.5">{n.body}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown Trigger */}
            <div className="relative">
              <button 
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-300 hover:border-violet-500 transition-colors"
              >
                <User size={16} />
              </button>

              {showProfileMenu && (
                <div className="absolute right-0 mt-3 w-48 glass-panel rounded-xl shadow-2xl py-1 overflow-hidden z-50 text-xs">
                  <div className="p-3 border-b border-zinc-900 text-zinc-300">
                    <div className="font-bold truncate">{user?.email}</div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">{user?.role} Account</div>
                  </div>
                  
                  {user?.role === 'ADMIN' && (
                    <Link href="/admin" className="flex items-center gap-2 px-3 py-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900 transition-colors">
                      <Layout size={14} /> Admin panel
                    </Link>
                  )}

                  <button 
                    onClick={handleLogout}
                    className="flex items-center gap-2 w-full text-left px-3 py-2 text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <LogOut size={14} /> Log Out
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <Link href="/login" className="bg-violet-600 hover:bg-violet-700 text-white px-4 py-1.5 rounded-full text-xs font-semibold tracking-wide transition-all shadow-md shadow-violet-600/20">
            Sign In
          </Link>
        )}
      </div>

    </nav>
  );
}
