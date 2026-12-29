export interface PublicUser {
  uid: string;
  displayName: string;
  username: string;
  bio: string;
  photoURL: string;
  coverURL: string;
  visibility: 'public';
  followersCount: number;
  followingCount: number;
  reelsCount: number;
  postsCount: number;
  category?: string;
  verified?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FollowerRecord {
  followerId: string;
  followingId: string;
  followerName: string;
  followerUsername: string;
  followerPhotoURL: string;
  createdAt?: unknown;
}

export interface ReelOverlayItem {
  id: string;
  kind: 'text' | 'sticker';
  content: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  color?: string;
  bgStyle?: 'none' | 'solid' | 'translucent';
  fontFamily?: 'sans' | 'serif' | 'mono' | 'bold' | 'script';
  size?: number; // px scale 16..56
}

export type VideoSegmentationStatus = 'complete' | 'single' | 'partial' | 'none';

export interface VideoSegment {
  id: string;
  videoId: string;
  authorId: string;
  segmentNumber: number;
  totalSegments: number;
  mediaURL: string;
  cloudinaryPublicId: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  bytes?: number | null;
  format?: string;
  storedAsAsset: boolean;
  createdAt?: unknown;
}

export interface Reel {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoURL: string;
  caption: string;
  mediaURL: string;
  mediaType: 'video' | 'image';
  thumbnailURL: string;
  cloudinaryPublicId?: string;
  videoId?: string;
  originalMediaURL?: string;
  originalPublicId?: string;
  segmentDurationSec?: number;
  segmentCount?: number;
  segmentationStatus?: VideoSegmentationStatus;
  audioTrack: string;
  visibility: 'public' | 'friends' | 'private';
  location?: string;
  taggedPeople?: string[];
  scheduledFor?: string;
  shareToStory?: boolean;
  sharedGroups?: string[];
  filterId?: string;
  trimStart?: number;
  trimEnd?: number;
  cropRatio?: '9:16' | '4:5' | '1:1' | '16:9';
  brightness?: number;
  contrast?: number;
  saturation?: number;
  overlaysJson?: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  viewsCount?: number;
  isAiContent?: boolean;
  durationLabel?: string;
  nextReel?: {
    id?: string;
    authorName?: string;
    authorAvatar?: string;
    caption?: string;
    durationLabel?: string;
    thumbnailURL?: string;
  } | null;
  createdAt?: unknown;
  updatedAt?: unknown;
  isFeatured?: boolean;
}

export interface FeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoURL: string;
  text: string;
  mediaURL: string;
  mediaType: 'none' | 'image' | 'video';
  postType?: 'post' | 'vlog';
  title?: string;
  thumbnailURL?: string;
  sourceType?: 'cloudinary' | 'external_url';
  aspectRatio?: string;
  durationSec?: number | null;
  fileSizeMB?: number | null;
  videoId?: string;
  originalMediaURL?: string;
  originalPublicId?: string;
  segmentDurationSec?: number;
  segmentCount?: number;
  segmentationStatus?: VideoSegmentationStatus;
  visibility: 'public' | 'private';
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  savesCount?: number;
  viewsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  isFeatured?: boolean;
}

export interface VlogRecord {
  postType: 'vlog';
  title: string;
  description: string;
  videoUrl: string;
  thumbnailUrl: string;
  sourceType: 'cloudinary' | 'external_url';
  aspectRatio: string;
  durationSec: number | null;
  fileSizeMB: number | null;
  videoId?: string;
  originalVideoUrl?: string;
  originalPublicId?: string;
  segmentDurationSec?: number;
  segmentCount?: number;
  segmentationStatus?: VideoSegmentationStatus;
  createdAt: number;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoURL: string;
  mediaURL: string;
  mediaType: 'image' | 'video';
  caption: string;
  visibility: 'public';
  musicTrack?: string;
  volume?: number; // 0..100
  trimStart?: number; // seconds
  trimEnd?: number; // seconds
  overlaysJson?: string; // JSON-encoded ReelOverlayItem[]
  mentions?: string[]; // @usernames mentioned on story
  toggleOptionA?: boolean; // Allow replies & reactions (default false)
  toggleOptionB?: boolean; // Allow sharing (default false)
  expiresAt?: number; // epoch ms (createdAt + 24h)
  createdAt?: unknown;
  isFeatured?: boolean;
}

export interface SocialComment {
  id: string;
  targetId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorPhotoURL: string;
  text: string;
  createdAt?: unknown;
}

export interface SocialNotification {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorPhotoURL: string;
  type: 'like' | 'comment' | 'follow' | 'share' | 'message' | 'call';
  targetId: string;
  targetPreview: string;
  read: boolean;
  createdAt?: unknown;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  participantA: string;
  participantB: string;
  participantAName: string;
  participantAPhoto: string;
  participantBName: string;
  participantBPhoto: string;
  lastMessageText: string;
  lastMessageSenderId: string;
  lastMessageAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  createdAt?: unknown;
}

export type PaymentMethod = 'Bank Transfer';

export type PaymentAccountStatus =
  | 'not_configured'
  | 'pending_verification'
  | 'verified'
  | 'paused';

export type TaxVerificationStatus =
  | 'not_provided'
  | 'pending_review'
  | 'verified';

export interface PayoutAdminEntry {
  name: string;
  role: 'Owner' | 'Admin' | 'Finance';
  email: string;
}

export interface PaymentAccount {
  userId: string;
  accountHolderName: string;
  paymentMethod: PaymentMethod;
  paymentDetails: string;
  bankName?: string;
  bankAccountDetails?: string;
  upiId?: string;
  earningsBalance: number;
  totalEarnings?: number;
  availableBalance?: number;
  status: PaymentAccountStatus;
  // Tax & Payout Settings (owner-only private PII)
  country?: string;
  businessType?: string;
  businessPhone?: string;
  payoutEmail?: string;
  tinNumber?: string;
  vatGstNumber?: string;
  taxFormType?: string;
  taxStatus?: TaxVerificationStatus;
  // Payout Account Owner
  ownerFullName?: string;
  ownerDob?: string;
  ownerAddress?: string;
  addressLine2?: string;
  // Structured 7-step Content Monetization setup fields (owner-only private PII)
  legalFirstName?: string;
  legalMiddleName?: string;
  legalLastName?: string;
  businessCountry?: string;
  addressCity?: string;
  addressState?: string;
  addressPinCode?: string;
  panNumber?: string;
  panHolderName?: string;
  panCardImageURL?: string;
  panCardFileName?: string;
  panVerificationStatus?: TaxVerificationStatus;
  gstinNumber?: string;
  taxIdType?: string;
  taxCountry?: string;
  dobConfirmed?: boolean;
  addressHouseFlat?: string;
  addressStreetLocality?: string;
  addressDistrict?: string;
  addressCountry?: string;
  addressVerificationStatus?: TaxVerificationStatus;
  verificationSubmittedAt?: unknown;
  bankCountry?: string;
  bankIfscCode?: string;
  bankCurrency?: string;
  setupStep?: number;
  setupCompleted?: boolean;
  // Bounded lists (<= 10)
  payoutAdmins?: PayoutAdminEntry[];
  linkedEarningSources?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type WithdrawalStatus = 'pending' | 'processing' | 'paid' | 'rejected' | 'failed';

export type PayoutRequestStatus = 'pending' | 'processing' | 'paid' | 'rejected';

export interface PayoutRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  amount: number;
  currency: 'USD';
  bankName?: string;
  bankAccountNumber: string;
  bankAccountMasked: string;
  ifscCode: string;
  accountHolderName: string;
  status: PayoutRequestStatus;
  processingNote: string;
  adminNote?: string;
  transactionRef?: string;
  processedBy?: string;
  processedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  accountHolderName: string;
  accountMasked: string;
  status: WithdrawalStatus;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AppTab = 'home' | 'reels' | 'friends' | 'chat' | 'notifications' | 'profile';

export type CallType = 'audio' | 'video';

export type CallStatus =
  | 'ringing'
  | 'accepted'
  | 'connected'
  | 'rejected'
  | 'missed'
  | 'ended'
  | 'failed';

export type CallUiState =
  | 'idle'
  | 'loading'
  | 'calling'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'missed'
  | 'declined'
  | 'ended'
  | 'failed';

export interface SdpPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallRecord {
  id: string;
  conversationId: string;
  callerId: string;
  callerName: string;
  callerPhotoURL: string;
  calleeId: string;
  calleeName: string;
  calleePhotoURL: string;
  participantIds: string[];
  type: CallType;
  status: CallStatus;
  offer?: SdpPayload;
  answer?: SdpPayload;
  durationSec: number;
  endReason?: string;
  answeredAt?: unknown;
  endedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IceCandidateRecord {
  candidate: string;
  sdpMid: string | null;
  sdpMLineIndex: number | null;
  senderId: string;
  createdAt?: unknown;
}

export interface BlockedUserRecord {
  ownerUid: string;
  blockedUid: string;
  blockedName: string;
  blockedUsername: string;
  blockedPhotoURL: string;
  createdAt?: unknown;
}

export interface ChatPrefRecord {
  ownerUid: string;
  conversationId: string;
  muted: boolean;
  deletedAt?: number;
  updatedAt?: unknown;
}

export type UserReportReason =
  | 'harassment'
  | 'spam'
  | 'impersonation'
  | 'inappropriate'
  | 'scam'
  | 'other';

export interface UserReportRecord {
  id: string;
  reporterUid: string;
  reportedUid: string;
  conversationId?: string;
  reason: UserReportReason;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PresenceRecord {
  uid: string;
  online: boolean;
  lastSeen?: unknown;
}

