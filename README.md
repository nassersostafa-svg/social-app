# Midad — a small social app

A social app in two parts: an Express + TypeScript API (REST, GraphQL, Socket.IO chat) on MongoDB, and a React frontend in `frontend/` that uses it.

Posts with images, likes, comments, profiles, and one-to-one chat with live presence and typing indicators.

## Features

- **Accounts**: email signup with a six digit confirmation code, JWT access and refresh tokens, password reset by code, optional Google sign-in
- **Posts**: text and up to two images, likes, comments and replies, public / friends / private visibility, soft delete and hard delete
- **Feed**: newest first, paginated, with each post's author and first comments
- **Chat**: one-to-one conversations over Socket.IO, message history in MongoDB, online and offline presence, typing indicators, friend requests before a conversation can start
- **Two APIs**: the REST routes and a GraphQL schema over the same models, both behind the same bearer token
- **Frontend**: React + Vite + TypeScript, one stylesheet, no UI library

## Tech stack

Express 5 · TypeScript · MongoDB (Mongoose) · Socket.IO · GraphQL (graphql-http) · JWT · zod · nodemailer · multer (local disk uploads) · React 19 · Vite

## Project structure

```
src/
  modules/
    auth/        # signup, login, confirmation, password reset, Google sign-in
    user/        # profile, friends, blocking, avatar upload
    post/        # feed, create, like, update, freeze, delete
    comment/     # comments and replies
    chat/        # socket gateway, events, service, conversation history
    graphql/     # schema, context, resolvers
    getway/      # Socket.IO bootstrap, presence map
  middleware/    # authentication, zod validation
  DB/            # models and repositories
  utils/         # tokens, hashing, mail, uploads, errors
  scripts/       # seed
frontend/
  src/
    api.ts       # typed client for the API
    auth.tsx     # session, token storage
    socket.tsx   # socket connection, presence
    pages/       # feed, post, profile, messages, sign in, sign up
    components/  # header, composer, post card, avatars, skeletons
    styles.css   # single stylesheet, tokens first
uploads/         # files written at runtime (gitignored)
```

## Getting started

```bash
npm install
cp .env.example .env     # then set DB_URL
npm run seed             # demo users, posts, comments and a chat thread
npm run dev              # tsc --watch + node --watch on PORT (3000)
```

`DB_URL` and the four token secrets are the only values the server needs to boot. `npm run build && npm start` runs the compiled output.

## Running the full stack

Two terminals.

**1. API (port 3000)**

```bash
npm install
npm run seed
npm run dev
```

**2. Frontend (port 5173)**

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The frontend reads the API base from `VITE_API_URL` and falls back to `http://localhost:3000`, so nothing has to be configured when both run locally.

```bash
VITE_API_URL=https://api.example.com npm run dev   # point somewhere else
npm run build                                      # typecheck + production build
```

## What to try

1. Sign in as `layla@social.app` (password `Demo@12345`). The feed has posts with images, likes and comments.
2. Publish a post with an image, like something, open a post and add a comment.
3. Open Messages: Layla and Omar already have a thread. Send a message.
4. Sign in as `omar@social.app` in a second browser or a private window and reply. The typing indicator and the online dot follow the other session live.
5. Sign up a new account, then open someone's profile and send a friend request. Once they accept it under Messages, you can chat.

## Seed data

`npm run seed` is idempotent: running it again only adds what is missing. It creates four users, seven posts (four with images), comments with one reply, accepted friendships, and a Layla–Omar conversation with eight messages.

Images are generated into `uploads/seed/` when the seed runs, so the repository stays text only.

```text
layla@social.app    Demo@12345
omar@social.app     Demo@12345
nour@social.app     Demo@12345
youssef@social.app  Demo@12345
```

Override the password with `SEED_PASSWORD`.

## API

Every route below except signup, login and the two Google routes needs `Authorization: Bearer <access_token>`.

### Auth

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/auth/signup` | returns the user and, without SMTP, a `devOtp` |
| PATCH | `/auth/confirm-email` | `{ email, otp }` |
| POST | `/auth/login` | `{ email, password }` → `{ access_token, refresh_token }` |
| POST | `/auth/signup-gmail` | `{ idToken }` from Google |
| POST | `/auth/login-gmail` | `{ idToken }` |
| PATCH | `/auth/send-reset-password` | `{ email }` |
| PATCH | `/auth/verify-reset-password` | `{ email, otp }` |
| PATCH | `/auth/reset-password` | `{ email, otp, password, confirmPassword }` |

### Users

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/user` | your profile, friends, pending requests, groups |
| GET | `/user/:userId` | public profile and that user's posts |
| PATCH | `/user/profile-image` | multipart field `image` |
| POST | `/user/:userId/send-friend-request` | |
| PATCH | `/user/accept-friend-request/:requestId` | |
| DELETE | `/user/friend-request/:requestId` | |
| DELETE | `/user/unfriend/:userId` | |
| PATCH | `/user/block/:userId` | |
| PATCH | `/user/update-email` | |
| POST | `/user/refresh-token` | send the refresh token as the bearer |
| POST | `/user/logout` | `{ flag: "only" \| "all" }` |
| GET | `/user/dashboard` | admin only |

### Posts and comments

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/post?page&size&userId` | feed, newest first |
| GET | `/post/:postId` | one post with its comments |
| POST | `/post/add` | multipart: `content`, `attachments` (up to 2 images) |
| PATCH | `/post/:postId` | author only |
| PATCH | `/post/like/:postId` | toggles, the liker comes from the token |
| PATCH | `/post/freeze/:postId` | author or admin |
| DELETE | `/post/hard/:postId` | author or admin |
| GET | `/post/:postId/comment/:commentId` | |
| POST | `/post/:postId/comment` | `{ content }` |
| POST | `/post/:postId/comment/:commentId/reply` | |
| PATCH | `/post/:postId/comment/:commentId` | author or admin |
| DELETE | `/post/:postId/comment/:commentId/hard` | author or admin |

### Chat

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/chat/conversations` | your conversations with the last message |
| GET | `/user/:userId/chat?page&size` | message history with one person, `null` before the first message |
| POST | `/chat/group` | group rooms, API only |

Uploaded files are served from `/uploads/...`, so image paths returned by the API resolve directly.

## GraphQL

`POST /graphql` runs a real schema over the same MongoDB models. Send the same bearer token; every field except `user` needs it.

```graphql
query {
  me { id firstName lastName }
  posts(size: 5) {
    id
    content
    likeCount
    likedByMe
    author { firstName lastName }
    comments { content author { firstName } }
  }
}

mutation {
  createPost(content: "Hello from GraphQL") { id createdAt }
  likePost(id: "<post id>") { likeCount likedByMe }
  addComment(postId: "<post id>", content: "Nice") { id content }
}
```

Queries: `me`, `user(id)`, `users(limit)`, `posts(page, size, userId)`, `post(id)`.
Mutations: `createPost(content, attachements)`, `likePost(id)`, `addComment(postId, content)`.

## Socket.IO

Connect with the access token in the handshake: `io(API_URL, { auth: { authorization: 'Bearer <token>' } })`. A bad token is rejected during the handshake.

| Direction | Event | Payload |
| --- | --- | --- |
| server → client | `online_users` | `{ users: string[] }`, sent once on connect |
| server → client | `user_online` / `user_offline` | `{ userId, user }` |
| server → client | `newMessage` | `{ _id, content, createdAt, from }` |
| server → client | `successMessage` | the sender's own copy of a message |
| server → client | `typing_status` | `{ chatId, userId, userName, isTyping, user }` |
| server → client | `custom_error` | `{ message }` |
| client → server | `sendMessage` | `{ content, sendTo }` |
| client → server | `typing` | `{ chatId, isTyping }`, `chatId` is the other user's id |
| client → server | `join_room` / `sendGroupMessage` | group rooms |

## Notes and limits

- **Uploads are local disk**, not S3. `AWS_*` variables are unused; the S3 helper is left commented out in `src/utils/multer/s3.config.ts`.
- **Email is optional.** With no `EMAIL` and `EMAIL_PASSWORD`, confirmation and reset codes are printed to the server log and, outside production, returned as `devOtp` so signup still works. Set both to send real mail.
- **Google sign-in needs `WEB_CLIENT_IDS`**; the rest of the app works without it.
- **Friend requests have no screen of their own.** Send one from a profile, accept it under Messages. Without an accepted request the socket refuses to start a conversation.
- **Comments can only be replied to one level deep.**
- The API exposes a few fields under his original names, `date` instead of `data` in some responses and `attachements` on posts, kept as they are.
- There is no refresh loop in the frontend: an expired access token signs you out.
