import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from 'dotenv';

// Load .env from the project root, falling back to config/.env
for (const candidate of ['.env', 'config/.env']) {
  const file = resolve(process.cwd(), candidate);
  if (existsSync(file)) {
    config({ path: file, quiet: true });
    break;
  }
}

import type { Express, Request, Response } from 'express';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createHandler } from 'graphql-http/lib/use/express';

import authController from './modules/auth/auth.controller';
import userController from './modules/user/user.controller';
import postController from './modules/post/post.controller';
import chatController from './modules/chat/chat.controller';

import { globalErrorHandling } from './utils/response/error.response';
import connectDB from './DB/connections.db';
import { initializeIo } from './modules/getway/getway';
import { schema } from './modules/graphql/schema.gql';
import { graphqlContext } from './modules/graphql/context';
import { uploadsRoot, publicUrlFor } from './utils/multer/cloud.multer';

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

// Bootstrap
const bootstrap = async (): Promise<void> => {
  const port: number | string = process.env.PORT || 5000;
  const app: Express = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(
    cors({
      origin: allowedOrigins.length ? allowedOrigins : true,
      credentials: true,
    }),
  );
  app.use(
    helmet({
      // Uploaded images are read by the frontend on a different port.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  const limiter = rateLimit({
    windowMs: 60 * 60000,
    limit: 1000,
    message: { error: 'Too many requests, please try again later.' },
    statusCode: 429,
  });
  app.use(limiter);

  // Uploaded files are stored on local disk and served from here.
  app.use(
    '/uploads',
    express.static(uploadsRoot(), {
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      },
    }),
  );

  // GraphQL endpoint
  app.all('/graphql', createHandler({ schema, context: graphqlContext }));

  // REST routes
  app.get('/', (req: Request, res: Response) => {
    return res.status(200).json({
      message: 'Welcome to the Social App API',
      endpoints: { rest: ['/auth', '/user', '/post'], graphql: '/graphql', uploads: '/uploads' },
    });
  });

  app.use('/auth', authController);
  app.use('/user', userController);
  app.use('/post', postController);
  app.use('/chat', chatController);

  app.use((req: Request, res: Response) => {
    return res.status(404).json({
      error: 'Not Found',
      message: 'The requested resource was not found on this server.',
    });
  });

  app.use(globalErrorHandling);

  await connectDB();

  const httpServer = app.listen(port, () => {
    console.log(`Server is running on port ${port} `);
    if (process.env.EMAIL && process.env.EMAIL_PASSWORD) {
      console.log('SMTP configured: confirmation and reset codes are emailed.');
    } else {
      console.log('SMTP not configured: codes are printed here instead of emailed.');
    }
    console.log(`Uploaded files: ${publicUrlFor('/uploads')}`);
  });

  initializeIo(httpServer);
};

export default bootstrap;
