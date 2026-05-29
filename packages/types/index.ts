export type UserRole = 'USER' | 'CREATOR' | 'ADMIN';
export type VideoStatus = 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED' | 'DELETED';
export type VideoVisibility = 'PUBLIC' | 'PRIVATE' | 'PREMIUM';
export type AdType = 'BANNER' | 'SIDEBAR' | 'PREROLL' | 'MIDROLL';
export type ReportStatus = 'PENDING' | 'REVIEWED' | 'ACTIONED' | 'DISMISSED';
export type MembershipStatus = 'ACTIVE' | 'CANCELLED' | 'EXPIRED';

export interface UserDTO {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  role: UserRole;
  isVerified: boolean;
  isPremium: boolean;
  createdAt: Date;
}

export interface CreatorDTO {
  id: string;
  userId: string;
  channelName: string;
  bio: string | null;
  banner: string | null;
  totalSubscribers: number;
  totalRevenue: number;
}

export interface VideoDTO {
  id: string;
  creatorId: string;
  title: string;
  description: string | null;
  muxPlaybackId: string | null;
  thumbnailUrl: string | null;
  duration: number | null;
  status: VideoStatus;
  visibility: VideoVisibility;
  views: number;
  likes: number;
  isPremium: boolean;
  isMonetized: boolean;
  createdAt: Date;
}

export interface CommentDTO {
  id: string;
  userId: string;
  videoId: string;
  parentId: string | null;
  content: string;
  isEdited: boolean;
  isPinned: boolean;
  createdAt: Date;
  user?: {
    name: string | null;
    avatar: string | null;
  };
}

export interface NotificationDTO {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  actionUrl: string | null;
  createdAt: Date;
}

export interface SocketServerToClientEvents {
  'notification:new': (notification: NotificationDTO) => void;
  'video:view_count': (payload: { videoId: string; count: number }) => void;
  'comment:new': (comment: CommentDTO) => void;
  'upload:status': (payload: { videoId: string; status: VideoStatus; progress?: number }) => void;
}

export interface SocketClientToServerEvents {
  'video:join': (payload: { videoId: string }) => void;
  'video:leave': (payload: { videoId: string }) => void;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    details?: any;
  };
}
