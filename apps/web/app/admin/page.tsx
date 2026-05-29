'use client';

import React, { useEffect, useState } from 'react';
import Navbar from '../components/shared/Navbar';
import { apiClient } from '../lib/api-client';
import { Users, Video, DollarSign, Flag, ShieldAlert, CheckCircle, Trash2 } from 'lucide-react';

export default function AdminPanel() {
  const [stats, setStats] = useState<any>({ platformTotalRevenue: 0, activeSubscriptionsCount: 0 });
  const [users, setUsers] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAdminPanel = async () => {
      try {
        const [statsRes, usersRes, reportsRes] = await Promise.all([
          apiClient.get('/admin/revenue').catch(() => ({ data: { data: { platformTotalRevenue: 0 } } })),
          apiClient.get('/admin/users').catch(() => ({ data: { data: { users: [] } } })),
          apiClient.get('/admin/reports').catch(() => ({ data: { data: [] } })),
        ]);

        setStats(statsRes.data.data);
        setUsers(usersRes.data.data.users || []);
        setReports(reportsRes.data.data || []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    loadAdminPanel();
  }, []);

  const handleReportAction = async (id: string, actionStatus: 'ACTIONED' | 'DISMISSED') => {
    try {
      await apiClient.put(`/admin/reports/${id}`, { status: actionStatus });
      // Update reports state locally
      setReports((prev) => 
        prev.map((r) => r.id === id ? { ...r, status: actionStatus } : r)
      );
    } catch (e) {
      console.error(e);
    }
  };

  const updateUserRole = async (userId: string, newRole: string) => {
    try {
      await apiClient.put(`/admin/users/${userId}`, { role: newRole });
      setUsers((prev) => 
        prev.map((u) => u.id === userId ? { ...u, role: newRole } : u)
      );
    } catch (e) {
      console.error(e);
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

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-7xl mx-auto px-6 py-8 flex flex-col gap-8">
        
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Administrator Platform Controls
          </h1>
          <p className="text-zinc-400 text-xs mt-1">Review flagged videos and manage user access roles</p>
        </div>

        {/* Global Stats KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="glass-panel p-6 rounded-2xl flex items-center justify-between border border-zinc-900 shadow-xl">
            <div className="flex flex-col gap-1">
              <span className="text-zinc-400 text-xs font-semibold">Total Platform Earnings</span>
              <span className="text-2xl font-black text-white mt-1">
                ${((stats?.platformTotalRevenue || 0) / 100).toFixed(2)}
              </span>
            </div>
            <div className="p-3 rounded-xl text-emerald-500 bg-emerald-600/10">
              <DollarSign size={20} />
            </div>
          </div>

          <div className="glass-panel p-6 rounded-2xl flex items-center justify-between border border-zinc-900 shadow-xl">
            <div className="flex flex-col gap-1">
              <span className="text-zinc-400 text-xs font-semibold">Active Subscriptions</span>
              <span className="text-2xl font-black text-white mt-1">
                {stats?.activeSubscriptionsCount || 0}
              </span>
            </div>
            <div className="p-3 rounded-xl text-violet-500 bg-violet-600/10">
              <Users size={20} />
            </div>
          </div>

          <div className="glass-panel p-6 rounded-2xl flex items-center justify-between border border-zinc-900 shadow-xl">
            <div className="flex flex-col gap-1">
              <span className="text-zinc-400 text-xs font-semibold">Flagged Content Reports</span>
              <span className="text-2xl font-black text-white mt-1">
                {reports.filter((r) => r.status === 'PENDING').length}
              </span>
            </div>
            <div className="p-3 rounded-xl text-rose-500 bg-rose-600/10">
              <Flag size={20} />
            </div>
          </div>
        </div>

        {/* Content moderation flags table */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-bold text-white tracking-wide">Flagged Content Moderation Queue</h2>
          
          <div className="glass-panel rounded-2xl border border-zinc-900 overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-900 text-zinc-400 border-b border-zinc-900 font-semibold">
                  <th className="p-4">Report Details</th>
                  <th className="p-4">Reason</th>
                  <th className="p-4">Reporter</th>
                  <th className="p-4">Status</th>
                  <th className="p-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900 text-zinc-300">
                {reports.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-zinc-500">No content flags reported.</td>
                  </tr>
                ) : (
                  reports.map((report) => (
                    <tr key={report.id} className="hover:bg-zinc-900/30 transition-colors">
                      <td className="p-4">
                        {report.video ? (
                          <div className="flex flex-col">
                            <span className="font-bold text-zinc-200">Video: {report.video.title}</span>
                            <span className="text-[10px] text-zinc-500 mt-0.5">ID: {report.video.id}</span>
                          </div>
                        ) : (
                          <div className="flex flex-col">
                            <span className="font-bold text-zinc-200">Comment: {report.comment?.content?.substring(0, 30)}</span>
                          </div>
                        )}
                      </td>
                      <td className="p-4 text-zinc-400">{report.reason}</td>
                      <td className="p-4 text-zinc-400">{report.reporter?.email}</td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          report.status === 'PENDING' ? 'bg-amber-500/10 text-amber-400' : 'bg-zinc-800 text-zinc-500'
                        }`}>
                          {report.status}
                        </span>
                      </td>
                      <td className="p-4">
                        {report.status === 'PENDING' ? (
                          <div className="flex gap-2">
                            <button 
                              onClick={() => handleReportAction(report.id, 'ACTIONED')}
                              className="p-1.5 bg-rose-600/15 border border-rose-500/30 hover:bg-rose-600 text-rose-300 hover:text-white rounded-lg transition-colors"
                              title="Delete flagged content"
                            >
                              <Trash2 size={12} />
                            </button>
                            <button 
                              onClick={() => handleReportAction(report.id, 'DISMISSED')}
                              className="p-1.5 bg-emerald-600/15 border border-emerald-500/30 hover:bg-emerald-600 text-emerald-300 hover:text-white rounded-lg transition-colors"
                              title="Dismiss report"
                            >
                              <CheckCircle size={12} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-zinc-500 font-semibold italic text-[10px]">Reviewed</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* User Roles table */}
        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-bold text-white tracking-wide">User Account Settings</h2>
          
          <div className="glass-panel rounded-2xl border border-zinc-900 overflow-hidden shadow-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-zinc-900 text-zinc-400 border-b border-zinc-900 font-semibold">
                  <th className="p-4">User Email</th>
                  <th className="p-4">Name</th>
                  <th className="p-4">Current Role</th>
                  <th className="p-4">Verification</th>
                  <th className="p-4">Edit Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900 text-zinc-300">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-zinc-900/30 transition-colors">
                    <td className="p-4 font-bold text-zinc-200">{u.email}</td>
                    <td className="p-4 text-zinc-400">{u.name || 'N/A'}</td>
                    <td className="p-4">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-zinc-800 border border-zinc-700 font-semibold">{u.role}</span>
                    </td>
                    <td className="p-4 text-zinc-400">{u.isVerified ? 'Verified' : 'Unverified'}</td>
                    <td className="p-4">
                      <select 
                        value={u.role}
                        onChange={(e) => updateUserRole(u.id, e.target.value)}
                        className="bg-zinc-900 border border-zinc-800 rounded-lg text-xs px-2 py-1 text-zinc-300 focus:outline-none"
                      >
                        <option value="USER">User</option>
                        <option value="CREATOR">Creator</option>
                        <option value="ADMIN">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

      </main>
    </div>
  );
}
