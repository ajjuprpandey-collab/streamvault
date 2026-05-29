'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Navbar from '../components/shared/Navbar';
import { apiClient } from '../lib/api-client';
import { PlayCircle, TrendingUp, Sparkles, Clock } from 'lucide-react';

export default function HomePage() {
  const [recommended, setRecommended] = useState<any[]>([]);
  const [trending, setTrending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [recRes, trendRes] = await Promise.all([
          apiClient.get('/videos/recommended?limit=8').catch(() => ({ data: { data: [] } })),
          apiClient.get('/videos/trending?limit=8').catch(() => ({ data: { data: [] } })),
        ]);
        
        setRecommended(recRes.data.data || []);
        setTrending(trendRes.data.data || []);
      } catch (e) {
        console.error('Error loading homepage data:', e);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8 flex flex-col gap-10">
        
        {/* Premium Banner Hero section */}
        <section className="relative overflow-hidden rounded-3xl premium-gradient p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl">
          <div className="flex flex-col gap-4 md:w-2/3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-violet-600/10 border border-violet-500/30 text-violet-300 rounded-full text-xs font-semibold w-fit">
              <Sparkles size={12} /> Introducing Premium Memberships
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white leading-tight">
              Support Creators Directly. <br /> Unlock <span className="gradient-text">Exclusive Content</span>.
            </h1>
            <p className="text-zinc-400 text-sm max-w-lg leading-relaxed">
              Unlock access to premium HLS videos, customized member badges, and real-time interaction capabilities directly with your favorite creators.
            </p>
          </div>
          
          <div className="flex gap-4">
            <Link 
              href="/register" 
              className="bg-violet-600 hover:bg-violet-700 text-white font-semibold text-sm px-6 py-3 rounded-full transition-all shadow-lg shadow-violet-600/20"
            >
              Get Started
            </Link>
          </div>
        </section>

        {/* Video Sections */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="flex flex-col gap-2.5">
                <div className="aspect-video w-full rounded-2xl shimmer-bg" />
                <div className="h-4 w-3/4 rounded shimmer-bg" />
                <div className="h-3 w-1/2 rounded shimmer-bg" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* For You Section */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <Sparkles className="text-violet-500" size={20} />
                <h2 className="text-lg font-bold text-white tracking-wide">For You</h2>
              </div>

              {recommended.length === 0 ? (
                <div className="text-center py-10 text-zinc-500 text-sm glass-panel rounded-2xl border border-zinc-900">
                  No personalized recommendations available yet. Start watching to build your profile!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {recommended.map((video) => (
                    <VideoCard key={video.id} video={video} />
                  ))}
                </div>
              )}
            </section>

            {/* Trending Section */}
            <section className="flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <TrendingUp className="text-accent" size={20} />
                <h2 className="text-lg font-bold text-white tracking-wide">Trending Now</h2>
              </div>

              {trending.length === 0 ? (
                <div className="text-center py-10 text-zinc-500 text-sm glass-panel rounded-2xl border border-zinc-900">
                  No trending videos found in the last 24h.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                  {trending.map((video) => (
                    <VideoCard key={video.id} video={video} />
                  ))}
                </div>
              )}
            </section>
          </>
        )}

      </main>
    </div>
  );
}

function VideoCard({ video }: { video: any }) {
  return (
    <Link href={`/video/${video.id}`} className="group flex flex-col gap-2.5">
      <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-900/50 group-hover:border-violet-500/30 transition-all shadow-sm">
        {/* Thumbnail fallback */}
        <img
          src={video.thumbnailUrl || '/api/placeholder/480/270'}
          alt={video.title}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          loading="lazy"
        />
        
        {/* Play HUD icon overlay */}
        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
          <PlayCircle className="text-white/95 w-12 h-12" strokeWidth={1.5} />
        </div>

        {/* Video details tags */}
        {video.visibility === 'PREMIUM' && (
          <span className="absolute top-2.5 left-2.5 text-[10px] font-bold tracking-wide uppercase px-2 py-0.5 rounded bg-violet-600 border border-violet-500 text-white">
            Premium
          </span>
        )}

        {video.duration && (
          <span className="absolute bottom-2.5 right-2.5 text-[10px] font-mono tracking-wide px-1.5 py-0.5 rounded bg-black/80 text-zinc-200">
            {Math.floor(video.duration / 60)}:{(Math.floor(video.duration % 60)).toString().padStart(2, '0')}
          </span>
        )}
      </div>

      <div className="flex flex-col">
        <h3 className="text-sm font-bold text-zinc-100 line-clamp-2 leading-snug group-hover:text-violet-400 transition-colors">
          {video.title}
        </h3>
        
        <div className="flex items-center gap-1.5 text-xs text-zinc-400 mt-1">
          <span>{video.creator?.channelName || 'Creator'}</span>
          <span className="w-1 h-1 rounded-full bg-zinc-700" />
          <span>{video.views} views</span>
        </div>
      </div>
    </Link>
  );
}
