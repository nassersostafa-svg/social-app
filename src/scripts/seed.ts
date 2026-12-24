/**
 * Demo data for local development.
 *
 *   npm run seed
 *
 * Idempotent: running it twice only adds what is missing. Images are generated
 * into uploads/seed so the repository stays text-only.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import mongoose, { Types } from 'mongoose';
import { config } from 'dotenv';

for (const candidate of ['.env', 'config/.env']) {
  const file = resolve(process.cwd(), candidate);
  if (existsSync(file)) {
    config({ path: file, quiet: true });
    break;
  }
}

import { UserModel } from '../DB/model/User.model';
import { PostModel } from '../DB/model/post.model';
import { CommentModel } from '../DB/model/comment.model';
import { CHatModel } from '../DB/model/chat.model';
import { FriendRequestModel } from '../DB/model/friendRequest.model';
import { uploadsRoot } from '../utils/multer/cloud.multer';
import type { Model } from 'mongoose';

// The models are registered once and reused, which mongoose types as a union.
const Users = UserModel as Model<any>;
const Posts = PostModel as Model<any>;
const Comments = CommentModel as Model<any>;
const Chats = CHatModel as Model<any>;
const FriendRequests = FriendRequestModel as Model<any>;

const PASSWORD = process.env.SEED_PASSWORD || 'Demo@12345';

/* ------------------------------------------------------------------ images */

const crcTable = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

const crc32 = (buffer: Buffer): number => {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Buffer): Buffer => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};

type Rgb = [number, number, number];

const hash = (x: number, y: number, seed: number): number => {
  let h = x * 374761393 + y * 668265263 + seed * 1442695040888963407;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

/** A calm two-tone gradient with a soft light and a little grain. */
const gradientPng = (width: number, height: number, from: Rgb, to: Rgb, seed: number): Buffer => {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  const lightX = width * (0.3 + 0.4 * hash(seed, 7, 11));
  const lightY = height * (0.25 + 0.3 * hash(seed, 13, 17));
  const maxDistance = Math.hypot(width, height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const t = (x / width) * 0.35 + (y / height) * 0.65;
      const light = 1 - Math.min(1, Math.hypot(x - lightX, y - lightY) / (maxDistance * 0.75));
      const grain = (hash(x, y, seed) - 0.5) * 6;
      const mix = t * 0.82 + light * 0.18;
      const offset = rowStart + 1 + x * 3;
      for (let channel = 0; channel < 3; channel++) {
        const value = from[channel]! + (to[channel]! - from[channel]!) * mix + grain;
        raw[offset + channel] = Math.max(0, Math.min(255, Math.round(value)));
      }
    }
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

const seedImages: { name: string; from: Rgb; to: Rgb }[] = [
  { name: 'morning-window', from: [231, 219, 202], to: [168, 143, 120] },
  { name: 'quiet-harbour', from: [206, 216, 214], to: [104, 129, 133] },
  { name: 'olive-grove', from: [222, 226, 205], to: [116, 134, 104] },
  { name: 'clay-and-salt', from: [235, 214, 202], to: [163, 112, 93] },
  { name: 'late-sun', from: [240, 226, 199], to: [190, 158, 118] },
  { name: 'cold-linen', from: [230, 230, 228], to: [140, 146, 150] },
];

const ensureImages = (): Record<string, string> => {
  const folder = resolve(uploadsRoot(), 'seed');
  mkdirSync(folder, { recursive: true });
  const paths: Record<string, string> = {};
  seedImages.forEach((image, index) => {
    const file = resolve(folder, `${image.name}.png`);
    if (!existsSync(file)) {
      writeFileSync(file, gradientPng(1200, 800, image.from, image.to, index + 1));
    }
    paths[image.name] = `/uploads/seed/${image.name}.png`;
  });
  return paths;
};

/* -------------------------------------------------------------------- data */

const people = [
  { firstName: 'Layla', lastName: 'Mansour', email: 'layla@social.app' },
  { firstName: 'Omar', lastName: 'Haddad', email: 'omar@social.app' },
  { firstName: 'Nour', lastName: 'Adel', email: 'nour@social.app' },
  { firstName: 'Youssef', lastName: 'Kamal', email: 'youssef@social.app' },
];

const upsertUser = async (person: (typeof people)[number]) => {
  const existing = await Users.findOne({ email: person.email });
  if (existing) return existing;
  return Users.create({
    ...person,
    password: PASSWORD,
    confirmAt: new Date(),
    role: 'user',
    provider: 'SYSTEM',
  });
};

const ensureFriendship = async (a: Types.ObjectId, b: Types.ObjectId) => {
  const existing = await FriendRequests.findOne({
    $or: [
      { createdBy: a, sendTo: b },
      { createdBy: b, sendTo: a },
    ],
  });
  if (existing) return;
  await FriendRequests.create({ createdBy: a, sendTo: b, acceptedAt: new Date() });
};

const posts = [
  {
    author: 'layla@social.app',
    content:
      'Took the long way home along the river this evening. The light was doing that thing where everything looks like it was painted rather than photographed.',
    image: 'morning-window',
    comments: [
      { author: 'omar@social.app', content: 'That stretch is the best part of the city and nobody talks about it.' },
      { author: 'nour@social.app', content: 'You have to show me the route, I keep taking the metro.' },
    ],
  },
  {
    author: 'omar@social.app',
    content:
      'Four hours on the harbour wall with a notebook and no phone. Wrote two pages. Deleted one. Calling it a good day.',
    image: 'quiet-harbour',
    comments: [{ author: 'layla@social.app', content: 'Two pages is a very good day. What was the deleted one about?' }],
  },
  {
    author: 'nour@social.app',
    content:
      'The olive oil from the little shop on El Nasr street is unreasonably good. Third bottle this month. No regrets.',
    image: 'olive-grove',
    comments: [
      { author: 'youssef@social.app', content: 'The one with the green label? That is the good one.' },
      { author: 'nour@social.app', content: 'Green label, yes. Ask for the November pressing.' },
    ],
  },
  {
    author: 'youssef@social.app',
    content: 'Slow morning, strong coffee, and a stack of books I keep promising to finish.',
    image: 'late-sun',
    comments: [],
  },
  {
    author: 'layla@social.app',
    content:
      'Small thing that made today better: the bakery started putting cardamom in the morning bread again.',
    image: null,
    comments: [{ author: 'omar@social.app', content: 'This is the news I needed.' }],
  },
  {
    author: 'nour@social.app',
    content: 'Anyone else find that the last hour of daylight is the only hour they can actually think in?',
    image: 'cold-linen',
    comments: [
      { author: 'layla@social.app', content: 'Between five and six I am a genius. At nine I cannot open a jar.' },
      { author: 'youssef@social.app', content: 'Same, and then I am useless by ten.' },
    ],
  },
  {
    author: 'omar@social.app',
    content:
      'Repotted everything on the balcony. Two of them will live, two of them are lying to me. Update in a month.',
    image: 'clay-and-salt',
    comments: [],
  },
];

const chatScript = [
  { from: 'layla@social.app', content: 'Did you actually finish the book or did you just read the last chapter again?' },
  { from: 'omar@social.app', content: 'Last chapter. Twice. I regret nothing.' },
  { from: 'layla@social.app', content: 'I knew it.' },
  { from: 'omar@social.app', content: 'In my defence the middle section is 200 pages of weather.' },
  { from: 'layla@social.app', content: 'It is a book about a sea voyage. The weather is the plot.' },
  { from: 'omar@social.app', content: 'Fine. I will read it properly this week and report back.' },
  { from: 'layla@social.app', content: 'Deal. Coffee on Thursday?' },
  { from: 'omar@social.app', content: 'Thursday works. The place by the river, not the loud one.' },
];

const seed = async () => {
  const uri = process.env.DB_URL;
  if (!uri) throw new Error('DB_URL is not set');

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  console.log('Connected to MongoDB');

  const images = ensureImages();
  const users = new Map<string, mongoose.HydratedDocument<any>>();
  for (const person of people) {
    const user = await upsertUser(person);
    users.set(person.email, user);
  }

  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = users.get(people[i]!.email);
      const b = users.get(people[j]!.email);
      if (a && b) await ensureFriendship(a._id, b._id);
    }
  }

  const createdPosts: Record<string, Types.ObjectId> = {};
  for (const item of posts) {
    const author = users.get(item.author);
    if (!author) continue;
    let post = await Posts.findOne({ content: item.content, createdBy: author._id });
    if (!post) {
      post = await Posts.create({
        content: item.content,
        attachements: item.image ? [images[item.image]] : [],
        createdBy: author._id,
        likes: [users.get('omar@social.app')?._id, users.get('nour@social.app')?._id].filter(Boolean),
      });
    }
    createdPosts[item.content] = post._id;

    for (const comment of item.comments) {
      const commentAuthor = users.get(comment.author);
      if (!commentAuthor) continue;
      const exists = await Comments.findOne({ postId: post._id, content: comment.content });
      if (!exists) {
        await Comments.create({ postId: post._id, content: comment.content, createdBy: commentAuthor._id });
      }
    }
  }

  // one reply, so the thread shape is visible in the UI
  const firstPostId = createdPosts[posts[0]!.content];
  if (firstPostId) {
    const parent = await Comments.findOne({ postId: firstPostId, commentId: { $exists: false } });
    const layla = users.get('layla@social.app');
    if (parent && layla) {
      const reply = 'It is twenty minutes out of the way and worth every one of them.';
      const exists = await Comments.findOne({ postId: firstPostId, content: reply });
      if (!exists) {
        await Comments.create({
          postId: firstPostId,
          commentId: parent._id,
          content: reply,
          createdBy: layla._id,
        });
      }
    }
  }

  const layla = users.get('layla@social.app');
  const omar = users.get('omar@social.app');
  if (layla && omar) {
    const chat = await Chats.findOne({
      participants: { $all: [layla._id, omar._id] },
      group: { $exists: false },
    });
    if (!chat) {
      await Chats.create({
        createdBy: layla._id,
        participants: [layla._id, omar._id],
        messages: chatScript.map((message) => ({
          _id: new Types.ObjectId(),
          content: message.content,
          createdBy: users.get(message.from)?._id,
          createdAt: new Date(),
        })),
      });
    }
  }

  const userCount = await Users.countDocuments();
  const postCount = await Posts.countDocuments();
  console.log(`Seed complete: ${userCount} users, ${postCount} posts.`);
  console.log('');
  console.log('Sign in with any of these:');
  for (const person of people) {
    console.log(`  ${person.email} / ${PASSWORD}`);
  }
  console.log('');
  console.log(`Layla and Omar already have a chat thread open.`);

  await mongoose.disconnect();
};

seed().catch(async (error) => {
  console.error('Seed failed:', error);
  await mongoose.disconnect();
  process.exit(1);
});
