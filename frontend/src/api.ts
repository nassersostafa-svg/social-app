export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') || 'http://localhost:3000';

export type User = {
  _id: string;
  firstName: string;
  lastName: string;
  username?: string;
  email?: string;
  profileImage?: string;
  createdAt?: string;
};

export type Post = {
  _id: string;
  content?: string;
  attachements?: string[];
  createdBy?: User | string;
  likes?: string[];
  allowComments?: 'allow' | 'deny';
  availability?: 'public' | 'friends' | 'only-me';
  createdAt: string;
};

export type Comment = {
  _id: string;
  content?: string;
  createdBy?: User | string;
  createdAt: string;
  commentId?: string;
  reply?: Comment[];
};

export type FeedItem = { post: Post; comments: Comment[] };

export type Feed = {
  decsCount: number;
  limit: number;
  pages: number;
  currentPage: number;
  resault: FeedItem[];
};

export type Credentials = { access_token: string; refresh_token: string };

export type ChatMessage = {
  _id: string;
  content: string;
  createdBy: string | User;
  createdAt: string;
  pending?: boolean;
};

export type Chat = {
  _id: string;
  participants: User[];
  messages: ChatMessage[];
  updatedAt?: string;
};

export type Conversation = {
  _id: string;
  participants: User[];
  lastMessage: { content: string; createdBy: string; createdAt?: string } | null;
  updatedAt?: string;
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const TOKEN_KEY = 'midad.token';

export const getToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

export const setToken = (token: string | null): void => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage can be unavailable in private mode */
  }
};

const messageFrom = (body: unknown, fallback: string): string => {
  if (!body || typeof body !== 'object') return fallback;
  const record = body as Record<string, unknown>;
  const direct = record.errror_message || record.error || record.message;
  if (typeof direct === 'string' && direct) return direct;
  const errors = record.errors;
  if (Array.isArray(errors) && errors.length) {
    const first = errors[0] as { issue?: { message?: string }[] };
    const message = first?.issue?.[0]?.message;
    if (message) return message;
  }
  return fallback;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && init.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  if (token) headers.set('authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running?', 0);
  }

  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401) setToken(null);
    throw new ApiError(messageFrom(body, `Request failed (${response.status})`), response.status);
  }
  return body as T;
}

export const assetUrl = (path?: string): string | undefined => {
  if (!path) return undefined;
  if (path.startsWith('http')) return path;
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
};

export type ProfilePayload = {
  user: User;
  friends: User[];
  groups: unknown[];
  requests: { _id: string; createdBy: User }[];
};

export const api = {
  signup: (input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    confirmPassword: string;
  }) =>
    request<{ message: string; data: { user: User[]; devOtp?: string } }>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  confirmEmail: (email: string, otp: string) =>
    request<{ message: string }>('/auth/confirm-email', {
      method: 'PATCH',
      body: JSON.stringify({ email, otp }),
    }),

  login: (email: string, password: string) =>
    request<{ message: string; data: { credentials: Credentials } }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  profile: () => request<{ message: string; date: ProfilePayload }>('/user'),

  publicProfile: (userId: string) =>
    request<{ message: string; data: { user: User; posts: Post[] } }>(`/user/${userId}`),

  sendFriendRequest: (userId: string) =>
    request<{ message: string }>(`/user/${userId}/send-friend-request`, { method: 'POST' }),

  acceptFriendRequest: (requestId: string) =>
    request<{ message: string }>(`/user/accept-friend-request/${requestId}`, { method: 'PATCH' }),

  feed: (page = 1, size = 10, userId?: string) =>
    request<Feed>(`/post?page=${page}&size=${size}${userId ? `&userId=${userId}` : ''}`),

  post: (postId: string) => request<{ success: boolean; post: Post & { comments?: Comment[] } }>(`/post/${postId}`),

  createPost: (content: string, files: File[]) => {
    const form = new FormData();
    if (content) form.set('content', content);
    form.set('availability', 'public');
    form.set('allowComments', 'allow');
    files.slice(0, 2).forEach((file) => form.append('attachments', file));
    return request<Post>('/post/add', { method: 'POST', body: form });
  },

  like: (postId: string) =>
    request<{ post: Post; isLiked: boolean }>(`/post/like/${postId}`, { method: 'PATCH' }),

  comment: (postId: string, content: string) =>
    request<Comment>(`/post/${postId}/comment`, { method: 'POST', body: JSON.stringify({ content }) }),

  conversations: () => request<{ data: { conversations: Conversation[] } }>('/chat/conversations'),

  chat: (userId: string, page = 1, size = 100) =>
    request<{ data: { chat: Chat | null } }>(`/user/${userId}/chat?page=${page}&size=${size}`),
};
