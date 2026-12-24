/**
 * Demo data for local development.
 *
 *   npm run seed
 *
 * Idempotent: running it twice only adds what is missing. Images are generated
 * into uploads/seed so the repository stays text-only.
 */
import { deflateSync } from 'node:zlib';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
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

const clampChannel = (value: number): number => Math.max(0, Math.min(255, Math.round(value)));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

const hash = (x: number, y: number, seed: number): number => {
  let h = x * 374761393 + y * 668265263 + seed * 1442695040888963407;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

// frames are 3:2, so horizontal distances need the aspect correction
const ASPECT = 3 / 2;
const distance = (u: number, v: number, cu: number, cv: number): number => Math.hypot((u - cu) * ASPECT, v - cv);

type Artwork = { name: string; draw: (u: number, v: number) => Rgb };

/** A window of light on a plaster wall, one mullion, a floor shadow. */
const morningWindow: Artwork = {
  name: 'morning-window',
  draw: (u, v) => {
    let colour = mixRgb([240, 231, 217], [200, 181, 161], v * 0.85);
    const acrossX = smoothstep(0.17, 0.195, u) * (1 - smoothstep(0.705, 0.73, u));
    const acrossY = smoothstep(0.10, 0.125, v) * (1 - smoothstep(0.82, 0.85, v));
    colour = mixRgb(colour, [248, 241, 229], acrossX * acrossY * 0.9);
    const mullion = 1 - smoothstep(0.004, 0.009, Math.abs(u - 0.44));
    colour = mixRgb(colour, [184, 163, 144], mullion * 0.55);
    const shadow = smoothstep(0.68, 0.76, v + (u - 0.5) * 0.1);
    colour = mixRgb(colour, [172, 152, 134], shadow * 0.6);
    return colour;
  },
};

/** Water, a low sun and a headland. */
const quietHarbour: Artwork = {
  name: 'quiet-harbour',
  draw: (u, v) => {
    const horizon = 0.57;
    if (v < horizon) {
      let sky = mixRgb([224, 230, 229], [194, 207, 209], v / horizon);
      const sun = 1 - smoothstep(0.045, 0.07, distance(u, v, 0.66, 0.39));
      sky = mixRgb(sky, [246, 243, 233], sun * 0.8);
      const ridge = 0.475 + 0.016 * Math.sin(u * 9) + 0.01 * Math.sin(u * 23 + 1);
      const land = smoothstep(ridge - 0.003, ridge + 0.003, v) * (1 - smoothstep(0.30, 0.40, u));
      sky = mixRgb(sky, [148, 162, 164], land * 0.9);
      return sky;
    }
    const depth = (v - horizon) / (1 - horizon);
    let water = mixRgb([148, 167, 169], [92, 113, 117], depth);
    const ripple = Math.sin((v - horizon) * 160 + Math.sin(u * 7) * 1.6) * 0.5 + 0.5;
    water = mixRgb(water, [176, 189, 189], ripple * 0.12 * (1 - depth));
    const sunPath = (1 - smoothstep(0.015, 0.10, Math.abs(u - 0.66))) * (1 - smoothstep(0, 0.55, depth));
    water = mixRgb(water, [236, 233, 220], sunPath * 0.3);
    return water;
  },
};

/** Three ridgelines stepping back into the distance. */
const oliveGrove: Artwork = {
  name: 'olive-grove',
  draw: (u, v) => {
    let colour = mixRgb([230, 234, 219], [206, 214, 190], v);
    const hills: { base: number; amp: number; phase: number; tone: Rgb }[] = [
      { base: 0.5, amp: 0.035, phase: 0.7, tone: [176, 190, 160] },
      { base: 0.64, amp: 0.05, phase: 1.9, tone: [138, 157, 120] },
      { base: 0.79, amp: 0.04, phase: 3.1, tone: [100, 121, 88] },
    ];
    for (const hill of hills) {
      const ridge =
        hill.base + hill.amp * Math.sin(u * Math.PI * 1.6 + hill.phase) + hill.amp * 0.4 * Math.sin(u * 7 + hill.phase * 2);
      const cover = smoothstep(ridge - 0.005, ridge + 0.005, v);
      colour = mixRgb(colour, hill.tone, cover);
    }
    return colour;
  },
};

/** An arcade of four arches, each one step deeper in tone. */
const clayArches: Artwork = {
  name: 'clay-and-salt',
  draw: (u, v) => {
    let colour = mixRgb([236, 217, 206], [206, 171, 156], v * 0.8);
    // the floor the arches stand on
    colour = mixRgb(colour, [196, 165, 150], smoothstep(0.858, 0.87, v) * 0.55);
    const tones: Rgb[] = [
      [216, 180, 162],
      [192, 147, 126],
      [168, 120, 100],
      [141, 97, 81],
    ];
    for (let index = 0; index < tones.length; index++) {
      const centre = 0.155 + index * 0.23;
      const halfWidth = 0.075;
      const springLine = 0.34 + index * 0.022;
      const floorLine = 0.86;
      const dx = Math.abs(u - centre) * ASPECT;
      const insideArch =
        v > springLine
          ? 1 - smoothstep(halfWidth - 0.003, halfWidth + 0.003, dx)
          : 1 - smoothstep(halfWidth - 0.003, halfWidth + 0.003, Math.hypot(dx, v - springLine));
      const shape = insideArch * (1 - smoothstep(floorLine - 0.003, floorLine + 0.003, v));
      colour = mixRgb(colour, tones[index] as Rgb, shape * 0.92);
    }
    return colour;
  },
};

/** A low sun behind soft horizontal bands. */
const lateSun: Artwork = {
  name: 'late-sun',
  draw: (u, v) => {
    let colour = mixRgb([244, 231, 206], [213, 178, 133], v);
    const band = Math.floor(v * 9) % 2 === 0;
    colour = mixRgb(colour, band ? [250, 241, 219] : [205, 175, 137], 0.14);
    const halo = 1 - smoothstep(0.16, 0.32, distance(u, v, 0.5, 0.6));
    colour = mixRgb(colour, [249, 238, 212], halo * 0.3);
    const sun = 1 - smoothstep(0.115, 0.15, distance(u, v, 0.5, 0.6));
    colour = mixRgb(colour, [252, 242, 218], sun * 0.85);
    return colour;
  },
};

/** A quiet grid of tone panels with one accent square. */
const coldLinen: Artwork = {
  name: 'cold-linen',
  draw: (u, v) => {
    let colour = mixRgb([236, 236, 234], [213, 216, 217], v);
    const columns = 4;
    const rows = 3;
    const column = Math.floor(u * columns);
    const row = Math.floor(v * rows);
    const localU = u * columns - column;
    const localV = v * rows - row;
    const gap = 0.055;
    const cell =
      smoothstep(gap, gap + 0.02, localU) *
      (1 - smoothstep(1 - gap - 0.02, 1 - gap, localU)) *
      smoothstep(gap, gap + 0.02, localV) *
      (1 - smoothstep(1 - gap - 0.02, 1 - gap, localV));
    const tone: Rgb = (column + row) % 2 === 0 ? [227, 229, 228] : [203, 208, 209];
    colour = mixRgb(colour, tone, cell * 0.9);
    if (column === 2 && row === 1) {
      colour = mixRgb(colour, [122, 142, 125], cell * 0.88);
    }
    return colour;
  },
};

const seedArtworks: Artwork[] = [morningWindow, quietHarbour, oliveGrove, clayArches, lateSun, coldLinen];

/** Draw one artwork into a PNG buffer, with grain and a soft vignette on top. */
const renderArtwork = (artwork: Artwork, width: number, height: number, seed: number): Buffer => {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);

  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const base = artwork.draw(u, v);
      const grain = (hash(x, y, seed) - 0.5) * 9;
      const vignette = 1 - 0.16 * (Math.hypot(u - 0.5, v - 0.5) ** 2) * 2;
      const offset = rowStart + 1 + x * 3;
      raw[offset] = clampChannel(base[0] * vignette + grain);
      raw[offset + 1] = clampChannel(base[1] * vignette + grain);
      raw[offset + 2] = clampChannel(base[2] * vignette + grain);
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

const ensureImages = (): Record<string, string> => {
  const folder = resolve(uploadsRoot(), 'seed');
  mkdirSync(folder, { recursive: true });
  const paths: Record<string, string> = {};
  seedArtworks.forEach((artwork, index) => {
    const file = resolve(folder, `${artwork.name}.png`);
    // redraw every run, so changing the artwork refreshes existing seeds too
    writeFileSync(file, renderArtwork(artwork, 1200, 800, index + 1));
    paths[artwork.name] = `/uploads/seed/${artwork.name}.png`;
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
