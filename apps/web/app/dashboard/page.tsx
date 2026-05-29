'use client';

import React, { useEffect, useState } from 'react';
import Navbar from '../components/shared/Navbar';
import { apiClient } from '../lib/api-client';
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer 
} from 'recharts';
import { 
  Video, DollarSign, Users, Sparkles, Upload, 
  Settings, CheckCircle2, AlertCircle 
} from 'lucide-react';

export default function CreatorDashboard() {
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [videos, setVideos] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Upload Form State
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [tags, setTags] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  useEffect(() => {
    const loadCreatorDashboard = async () => {
      try {
        const [dashRes, videosRes, analyticRes] = await Promise.all([
          apiClient.get('/creator/dashboard').catch(() => ({ data: { data: null } })),
          apiClient.get('/creator/videos').catch(() => ({ data: { data: [] } })),
          apiClient.get('/creator/analytics').catch(() => ({ data: { data: [] } })),
        ]);

        setDashboardData(dashRes.data.data);
        setVideos(videosRes.data.data || []);
        
        // Formulate chart data formatting
        const formattedAnalytics = (analyticRes.data.data || []).map((day: any) => ({
          date: new Date(day.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          Views: day.totalViews,
          Revenue: day.revenue / 100, // convert cents to currency dollars
        }));
        
        // Provide mock charts data if empty
        if (formattedAnalytics.length === 0) {
          setAnalytics([
            { date: 'May 1', Views: 120, Revenue: 12 },
            { date: 'May 10', Views: 450, Revenue: 45 },
            { date: 'May 20', Views: 980, Revenue: 98 },
            { date: 'May 29', Views: 1540, Revenue: 154 },
          ]);
        } else {
          setAnalytics(formattedAnalytics);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    loadCreatorDashboard();
  }, []);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadProgress(0);

    try {
      // 1. Get signed Mux URL
      const response = await apiClient.post('/videos/upload-url', {
        title,
        description,
        visibility,
        tags: tags.split(',').map((t) => t.trim()).filter(Boolean),
        isPremium: visibility === 'PREMIUM',
      });

      const { uploadUrl, video } = response.data.data;

      // 2. Simulate direct file upload progress (as in developer mock environment)
      // In production, you would execute tus-js-client upload
      const interval = setInterval(() => {
        setUploadProgress((prev: any) => {
          if (prev >= 100) {
            clearInterval(interval);
            setUploadSuccess(true);
            
            // Reload video list
            apiClient.get('/creator/videos').then((res) => setVideos(res.data.data));
            setTimeout(() => {
              setShowUploadModal(false);
              setUploadProgress(null);
              setUploadSuccess(false);
              setTitle('');
              setDescription('');
            }, 1500);

            return 100;
          }
          return prev + 20;
        });
      }, 300);

    } catch (err) {
      console.error('Upload initiation error:', err);
      setUploadProgress(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col gap-6">
          <div className="h-8 w-48 rounded shimmer-bg" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="h-32 rounded-2xl shimmer-bg" />
            <div className="h-32 rounded-2xl shimmer-bg" />
            <div className="h-32 rounded-2xl shimmer-bg" />
          </div>
        </div>
      </div>
    );
  }

  const kpis = [
    { name: 'Channel Subscribers', value: dashboardData?.totalSubscribers || 0, icon: Users, color: 'text-violet-500 bg-violet-600/10' },
    { name: 'Lifetime Views', value: dashboardData?.totalViews || 0, icon: Video, color: 'text-accent bg-accent/10' },
    { name: 'Net Earnings', value: `$${((dashboardData?.totalRevenue || 0) / 100).toFixed(2)}`, icon: DollarSign, color: 'text-emerald-500 bg-emerald-600/10' },
  ];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8 flex flex-col gap-8">
        
        {/* Dashboard Title Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              Creator Studio
            </h1>
            <p className="text-zinc-400 text-xs mt-1">Manage content and revenue options</p>
          </div>

          <button 
            onClick={() => setShowUploadModal(true)}
            className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 text-white font-semibold text-xs px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-violet-600/20"
          >
            <Upload size={14} /> Upload Video
          </button>
        </div>

        {/* KPI Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {kpis.map((kpi, index) => {
            const Icon = kpi.icon;
            return (
              <div key={index} className="glass-panel p-6 rounded-2xl flex items-center justify-between border border-zinc-900 shadow-xl">
                <div className="flex flex-col gap-1">
                  <span className="text-zinc-400 text-xs font-semibold">{kpi.name}</span>
                  <span className="text-2xl font-black text-white mt-1">{kpi.value}</span>
                </div>
                <div className={`p-3 rounded-xl ${kpi.color}`}>
                  <Icon size={20} />
                </div>
              </div>
            );
          })}
        </div>

        {/* Analytics chart panel */}
        <section className="glass-panel p-6 rounded-2xl border border-zinc-900 shadow-xl">
          <h2 className="text-sm font-bold text-white tracking-wide mb-4">View Analytics History</h2>
          <div className="w-full h-64 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics}>
                <XAxis dataKey="date" stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#71717a" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip 
                  contentStyle={{ background: '#18181b', border: '1px solid #27272a', borderRadius: '8px', fontSize: '12px', color: '#fff' }}
                />
                <Bar dataKey="Views" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Content list manager */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-bold text-white tracking-wide">Video Catalog</h2>
          
          <div className="glass-panel rounded-2xl border border-zinc-900 overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-900 text-zinc-400 border-b border-zinc-900 font-semibold">
                  <th className="p-4">Video Details</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Visibility</th>
                  <th className="p-4">Views</th>
                  <th className="p-4">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {videos.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-zinc-500">No videos uploaded yet.</td>
                  </tr>
                ) : (
                  videos.map((vid) => (
                    <tr key={vid.id} className="hover:bg-zinc-900/30 transition-colors">
                      <td className="p-4 font-bold text-zinc-200">{vid.title}</td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          vid.status === 'READY' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'
                        }`}>
                          {vid.status}
                        </span>
                      </td>
                      <td className="p-4 text-zinc-400">{vid.visibility}</td>
                      <td className="p-4 text-zinc-400">{vid.views}</td>
                      <td className="p-4 text-zinc-400">{new Date(vid.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

      </main>

      {/* Upload Video Modal Overlay */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="w-full max-w-lg glass-panel p-8 rounded-3xl flex flex-col gap-6 shadow-2xl relative border border-zinc-800">
            
            <div>
              <h3 className="text-lg font-bold text-white">Upload New Video</h3>
              <p className="text-zinc-400 text-xs mt-1">Submit video attributes and stream parameters</p>
            </div>

            <form onSubmit={handleUploadSubmit} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-zinc-300">Video Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Cool Video Title"
                  className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs px-4 py-2.5 rounded-xl focus:outline-none focus:border-violet-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-zinc-300">Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tell your viewers about your video content..."
                  rows={3}
                  className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs px-4 py-2.5 rounded-xl focus:outline-none focus:border-violet-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-zinc-300">Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs px-4 py-2.5 rounded-xl focus:outline-none"
                  >
                    <option value="PUBLIC">Public</option>
                    <option value="PREMIUM">Premium</option>
                    <option value="PRIVATE">Private</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-zinc-300">Tags (comma separated)</label>
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="tag1, tag2"
                    className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 text-xs px-4 py-2.5 rounded-xl focus:outline-none"
                  />
                </div>
              </div>

              {/* Progress HUD indicator */}
              {uploadProgress !== null && (
                <div className="flex flex-col gap-2 mt-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{uploadSuccess ? 'Processing...' : 'Uploading File...'}</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                    <div 
                      style={{ width: `${uploadProgress}%` }}
                      className="h-full bg-violet-600 transition-all duration-300"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3 mt-4">
                <button
                  type="button"
                  onClick={() => setShowUploadModal(false)}
                  className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:text-zinc-200 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploadProgress !== null}
                  className="bg-violet-600 hover:bg-violet-700 text-white px-5 py-2 text-xs font-semibold rounded-xl shadow-lg transition-all"
                >
                  Submit Upload
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}
