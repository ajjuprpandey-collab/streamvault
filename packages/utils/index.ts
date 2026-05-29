import { z } from 'zod';

// Shared Validation Schemas
export const RegisterSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  name: z.string().min(2, 'Name must be at least 2 characters long').optional(),
});

export const LoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const OtpSchema = z.object({
  email: z.string().email(),
  code: z.string().length(6, 'OTP must be exactly 6 digits'),
});

export const VideoUploadSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(100),
  description: z.string().max(5000).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE', 'PREMIUM']),
  isPremium: z.boolean().default(false),
  isMonetized: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
});

export const CreateCommentSchema = z.object({
  content: z.string().min(1, 'Comment cannot be empty').max(1000),
  parentId: z.string().uuid().optional().nullable(),
});

// Helper Calculations
export function calculateRevenueSplit(amount: number, splitPct: number = 80): { creatorShare: number; platformShare: number } {
  const creatorShare = Math.round((amount * splitPct) / 100);
  const platformShare = amount - creatorShare;
  return { creatorShare, platformShare };
}

// Simple HTML sanitizer (basic fallback for DOMPurify on server)
export function sanitizeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

// Format duration in seconds to HH:MM:SS or MM:SS
export function formatDuration(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  const formattedMins = mins.toString().padStart(2, '0');
  const formattedSecs = secs.toString().padStart(2, '0');

  if (hrs > 0) {
    return `${hrs}:${formattedMins}:${formattedSecs}`;
  }
  return `${formattedMins}:${formattedSecs}`;
}
