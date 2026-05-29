'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiClient } from '../../../lib/api-client';
import { Sparkles, Mail, Lock, User, ShieldAlert } from 'lucide-react';

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await apiClient.post('/auth/register', { name, email, password });
      // Redirect to verification OTP page
      router.push(`/verify?email=${encodeURIComponent(email)}`);
    } catch (err: any) {
      const errMsg = err.response?.data?.message || 'Registration failed. Check inputs.';
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6 relative">
      
      {/* Background radial overlays */}
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-violet-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent/5 rounded-full blur-[120px] pointer-events-none" />

      {/* Register Glass Panel */}
      <div className="w-full max-w-md glass-panel p-8 rounded-3xl flex flex-col gap-6 shadow-2xl relative">
        
        <div className="flex flex-col gap-1.5 text-center items-center">
          <Link href="/" className="text-2xl font-bold tracking-wider text-white">
            STREAM<span className="text-violet-500">VAULT</span>
          </Link>
          <p className="text-zinc-400 text-xs mt-1">Create your platform viewer/creator account</p>
        </div>

        {error && (
          <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-xl flex items-center gap-2">
            <ShieldAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-300">Your Full Name</label>
            <div className="relative">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs px-4 py-3 pl-10 rounded-xl focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all"
              />
              <User className="absolute left-3.5 top-3.5 text-zinc-500" size={14} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-300">Email Address</label>
            <div className="relative">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs px-4 py-3 pl-10 rounded-xl focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all"
              />
              <Mail className="absolute left-3.5 top-3.5 text-zinc-500" size={14} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-zinc-300">Password</label>
            <div className="relative">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs px-4 py-3 pl-10 rounded-xl focus:outline-none focus:border-violet-500 focus:ring-1 focus:ring-violet-500 transition-all"
              />
              <Lock className="absolute left-3.5 top-3.5 text-zinc-500" size={14} />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs py-3 rounded-xl transition-all shadow-lg shadow-violet-600/25 flex items-center justify-center gap-2"
          >
            {loading ? 'Creating Account...' : 'Sign Up'}
          </button>
        </form>

        <div className="text-center text-xs text-zinc-400">
          Already have an account?{' '}
          <Link href="/login" className="text-violet-400 hover:underline">
            Login here
          </Link>
        </div>

      </div>
    </div>
  );
}
