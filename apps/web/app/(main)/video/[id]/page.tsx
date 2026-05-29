'use client';

import React, { useEffect, useState, use } from 'react';
import Navbar from '../../../components/shared/Navbar';
import VideoPlayer from '../../../components/player/VideoPlayer';
import { apiClient } from '../../../lib/api-client';
import { useVideoSocket } from '../../../hooks/use-socket';
import { Sparkles, Users, MessageSquare, ThumbsUp, Send } from 'lucide-react';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function VideoDetailPage({ params }: PageProps) {
  const { id } = use(params);
  const [video, setVideo] = useState<any>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [concurrentViewers, setConcurrentViewers] = useState(1);
  const [loading, setLoading] = useState(true);
  const [sideVideos, setSideVideos] = useState<any[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Fetch video details and recommendations
  useEffect(() => {
    const loadVideoDetails = async () => {
      try {
        const response = await apiClient.get(`/videos/${id}`);
        setVideo(response.data.data.video);

        // Load sidebar videos
        const recResponse = await apiClient.get('/videos/recommended?limit=5');
        setSideVideos(recResponse.data.data || []);

        // Load comments
        const commentsResponse = await apiClient.get(`/videos/${id}/comments`).catch(() => ({ data: { data: [] } }));
        setComments(commentsResponse.data.data || []);
      } catch (err: any) {
        console.error(err);
        const msg = err.response?.data?.message || 'Failed to load video details';
        setErrorMsg(msg);
      } finally {
        setLoading(false);
      }
    };

    loadVideoDetails();
  }, [id]);

  // Connect to dynamic WebSocket updates for views and comments
  useVideoSocket(
    id,
    (count) => setConcurrentViewers(count),
    (newComment) => setComments((prev) => [newComment, ...prev])
  );

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;

    try {
      await apiClient.post(`/videos/${id}/comments`, {
        content: newCommentText,
      });
      setNewCommentText('');
    } catch (e) {
      console.error('Error posting comment:', e);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 flex flex-col gap-4">
            <div className="aspect-video w-full rounded-2xl shimmer-bg" />
            <div className="h-6 w-1/2 rounded shimmer-bg" />
            <div className="h-4 w-1/4 rounded shimmer-bg" />
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-xl mx-auto px-6 py-20 text-center flex flex-col gap-4 items-center">
          <div className="text-rose-400 font-bold text-lg">Access Restriction</div>
          <p className="text-zinc-400 text-sm">{errorMsg}</p>
          <button 
            onClick={() => window.location.href = '/'}
            className="mt-2 bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs px-4 py-2 rounded-xl transition-all"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Side: Custom Player, description, comments */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <VideoPlayer 
            videoId={video.id}
            src={video.playbackUrl} 
            chapters={video.chapters}
          />

          <div className="flex flex-col gap-3">
            <h1 className="text-xl md:text-2xl font-bold text-white leading-tight">
              {video.title}
            </h1>

            {/* Viewer count & interaction stats bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-900 pb-4 text-xs text-zinc-400">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5 bg-zinc-900 px-3 py-1.5 rounded-full border border-zinc-800 text-zinc-300">
                  <Users size={14} className="text-violet-500" />
                  <strong>{concurrentViewers}</strong> watching now
                </span>
                <span>{video.views} lifetime views</span>
              </div>
              
              <div className="flex items-center gap-2">
                <button className="flex items-center gap-1.5 hover:text-zinc-200 transition-colors">
                  <ThumbsUp size={14} /> {video.likesCount} Likes
                </button>
              </div>
            </div>

            {/* Description panel */}
            <div className="bg-zinc-900/40 border border-zinc-900 p-4 rounded-2xl flex flex-col gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-zinc-200">{video.creator?.channelName || 'Channel'}</span>
                <span className="text-zinc-500">Uploaded {new Date(video.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed whitespace-pre-line mt-1">
                {video.description || 'No description provided.'}
              </p>
            </div>
          </div>

          {/* Comments list HUD */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-sm font-bold text-white border-b border-zinc-900 pb-2">
              <MessageSquare size={16} className="text-violet-500" />
              <span>Discussion ({comments.length})</span>
            </div>

            {/* Comment write input form */}
            <form onSubmit={handleCommentSubmit} className="flex gap-3 items-start mt-2">
              <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xs text-zinc-300 shrink-0">
                U
              </div>
              <div className="relative w-full">
                <input
                  type="text"
                  placeholder="Share your thoughts on this content..."
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs px-4 py-3 pr-12 rounded-xl focus:outline-none focus:border-violet-500 transition-all"
                />
                <button 
                  type="submit" 
                  className="absolute right-2 top-2 p-1.5 text-violet-500 hover:text-violet-400 transition-colors"
                >
                  <Send size={14} />
                </button>
              </div>
            </form>

            {/* Rendered comments */}
            <div className="flex flex-col gap-4 mt-2">
              {comments.length === 0 ? (
                <div className="text-center py-6 text-zinc-500 text-xs">Be the first to share a thought!</div>
              ) : (
                comments.map((comment) => (
                  <div key={comment.id} className="flex gap-3 text-xs items-start">
                    <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0">
                      {comment.user?.name?.[0] || 'U'}
                    </div>
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="font-bold text-zinc-300">{comment.user?.name || 'Anonymous'}</span>
                        <span className="text-zinc-500">{new Date(comment.createdAt).toLocaleDateString()}</span>
                      </div>
                      <p className="text-zinc-400 leading-relaxed">{comment.content}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

        </div>

        {/* Right Side: Suggested sidebar */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 text-sm font-bold text-white mb-2">
            <Sparkles size={16} className="text-violet-500" />
            <span>Recommended for you</span>
          </div>

          <div className="flex flex-col gap-4">
            {sideVideos.map((item) => (
              <a 
                href={`/video/${item.id}`} 
                key={item.id} 
                className="flex gap-3 group border border-zinc-900/40 rounded-xl overflow-hidden hover:border-zinc-800 transition-colors"
              >
                <div className="relative aspect-video w-32 shrink-0 bg-zinc-900">
                  <img
                    src={item.thumbnailUrl || '/api/placeholder/180/100'}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex flex-col gap-1 py-1 pr-2 justify-center">
                  <h4 className="text-xs font-bold text-zinc-200 line-clamp-2 leading-snug group-hover:text-violet-400 transition-colors">
                    {item.title}
                  </h4>
                  <span className="text-[10px] text-zinc-500">{item.views} views</span>
                </div>
              </a>
            ))}
          </div>
        </div>

      </main>
    </div>
  );
}
