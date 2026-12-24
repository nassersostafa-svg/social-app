import { v4 as uuid } from 'uuid';
import { mkdirSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import multer, { FileFilterCallback } from 'multer';
import { BadReauest } from '../response/error.response';
import type { Request } from 'express';

export enum storaeEnum {
  memory = 'memory',
  disk = 'disk',
}

export const fileValidation = {
  image: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
};

const extensionFor: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

/** Absolute path of the directory uploads are written to. */
export const uploadsRoot = (): string =>
  resolve(process.cwd(), process.env.UPLOAD_DIR || 'uploads');

/** Absolute URL for a stored path such as `/uploads/posts/abc.jpg`. */
export const publicUrlFor = (path: string): string => {
  const base = (
    process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 5000}`
  ).replace(/\/+$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
};

export const cloudFileUpload = ({
  validation = [],
  storageApproach = storaeEnum.memory,
  maxSizeMB = 5,
  folder = 'general',
  maxCount = 1,
}: {
  validation?: string[];
  storageApproach?: storaeEnum;
  maxSizeMB?: number;
  folder?: string;
  maxCount?: number;
}): multer.Multer => {
  const destination = resolve(uploadsRoot(), folder);

  const storage =
    storageApproach === storaeEnum.memory
      ? multer.memoryStorage()
      : multer.diskStorage({
          destination: (req, file, callback) => {
            mkdirSync(destination, { recursive: true });
            callback(null, destination);
          },
          filename: (req, file, callback) => {
            const ext = extensionFor[file.mimetype] || extname(file.originalname) || '';
            callback(null, `${uuid()}${ext}`);
          },
        });

  function fileFilter(req: Request, file: Express.Multer.File, callback: FileFilterCallback) {
    if (!validation.includes(file.mimetype)) {
      return callback(
        new BadReauest('validation error', {
          validationError: [{ key: 'file', issues: [{ path: 'file', message: 'invalid file format' }] }],
        }),
      );
    }
    return callback(null, true);
  }

  return multer({
    fileFilter,
    limits: { fileSize: maxSizeMB * 1024 * 1024, files: maxCount },
    storage,
  });
};

/** Relative public path for a file multer wrote to disk. */
export const storedPath = (file: Express.Multer.File | undefined, folder: string): string | undefined => {
  if (!file) return undefined;
  return `/uploads/${folder}/${file.filename}`;
};
