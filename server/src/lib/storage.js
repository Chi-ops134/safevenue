// Storage abstraction for uploads.
// Development uses the local disk. To move to the cloud, add a driver here with the same
// save(file) -> { url } and remove(url) interface (e.g. S3 via @aws-sdk/client-s3) and set
// STORAGE_DRIVER in .env. Routes never touch the filesystem directly.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

export const uploadRoot = path.resolve(process.cwd(), config.uploadDir);

const EXT_BY_MIME = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
export const ALLOWED_IMAGE_TYPES = Object.keys(EXT_BY_MIME);

const localDriver = {
  async save(file, folder = 'venues') {
    const dir = path.join(uploadRoot, folder);
    await fs.mkdir(dir, { recursive: true });
    const name = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${EXT_BY_MIME[file.mimetype]}`;
    await fs.writeFile(path.join(dir, name), file.buffer);
    return { url: `/uploads/${folder}/${name}` };
  },
  async remove(url) {
    if (!url.startsWith('/uploads/')) return;
    const target = path.resolve(uploadRoot, url.replace('/uploads/', ''));
    if (!target.startsWith(uploadRoot)) return; // path traversal guard
    await fs.rm(target, { force: true });
  },
};

const drivers = { local: localDriver };

export const storage = drivers[config.storageDriver];
if (!storage) throw new Error(`Unknown STORAGE_DRIVER "${config.storageDriver}"`);
