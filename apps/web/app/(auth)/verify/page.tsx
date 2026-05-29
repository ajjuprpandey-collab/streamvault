'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { apiClient } from '../../../lib/api-client';
import { ShieldCheck, ShieldAlert } from 'lucide-react';

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const email = searchParams.get('email') || '';

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!email) {
      router.push('/register');
    }
  }, [email, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await apiClient.post('/auth/verify-otp', { email, code });
      const { accessToken } = response.data.data;
      
      // Store token
      localStorage.setItem('accessToken', accessToken);
      
      // Redirect
      router.push('/');
    } catch (err: any) {
      const errMsg = err.response?.data?.message || 'OTP verification failed. Check the code.';
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md glass-panel p-8 rounded-3xl flex flex-col gap-6 shadow-2xl relative">
      
      <div className="flex flex-col gap-1.5 text-center items-center">
        <Link href="/" className="text-2xl font-bold tracking-wider text-white">
          STREAM<span className="text-violet-500">VAULT</span>
        </Link>
        <p className="text-zinc-400 text-xs mt-1">Verification code sent to {email}</p>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-xl flex items-center gap-2">
          <ShieldAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5 items-center">
          <label className="text-xs font-semibold text-zinc-300 mb-2">Enter 6-Digit OTP Code</label>
          <input
            type="text"
            required
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="000000"
            className="w-48 tracking-[1em] text-center bg-zinc-900 border border-zinc-800 text-white font-mono text-xl py-3 rounded-xl focus:outline-none focus:border-violet-500 transition-all"
          />
        </div>

        <button
          type="submit"
          disabled={loading || code.length !== 6}
          className="w-full mt-4 bg-violet-600 hover:bg-violet-700 disabled:bg-zinc-800 disabled:text-zinc-500 disabled:shadow-none text-white font-semibold text-xs py-3 rounded-xl transition-all shadow-lg shadow-violet-600/25 flex items-center justify-center gap-2"
        >
          {loading ? 'Verifying...' : 'Verify & Continue'}
        </button>
      </form>

    </div>
  );
}

export default function VerifyPage() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6 relative">
      <div className="absolute top-1/4 left-1/4 w-80 h-80 bg-violet-600/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent/5 rounded-full blur-[120px] pointer-events-none" />
      <Suspense fallback={<div className="text-zinc-500">Loading verification details...</div>}>
        <VerifyContent />
      </Suspense>
    </div>
  );
}
