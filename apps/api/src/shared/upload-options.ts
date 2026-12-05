import { memoryStorage } from 'multer';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { HttpError } from './http-error';

const MAX_SIZE = 5 * 1024 * 1024;
/** Max size of a file for a page field that takes PDFs (certificates are often larger). */
const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;

export const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const PDF_MIME = 'application/pdf';

/** Types a page image field with `pdf` takes: the images, plus PDF. */
export const DOCUMENT_EXT_BY_MIME: Record<string, string> = { ...EXT_BY_MIME, [PDF_MIME]: 'pdf' };

// File extension for a validated upload mimetype (image or PDF). Throws if unknown (each
// upload's fileFilter already rejects types its route does not take — this is a
// belt-and-braces guard).
export function extForMime(mimetype: string): string {
  const ext = DOCUMENT_EXT_BY_MIME[mimetype];
  if (!ext) {
    throw new HttpError(400, 'INVALID_FILE_TYPE', 'Only jpeg, png, webp or pdf are allowed');
  }
  return ext;
}

const imageFileFilter: NonNullable<MulterOptions['fileFilter']> = (_req, file, cb) => {
  if (!(file.mimetype in EXT_BY_MIME)) {
    cb(new HttpError(400, 'INVALID_FILE_TYPE', 'Only jpeg, png, webp are allowed'), false);
    return;
  }
  cb(null, true);
};

// In-memory image upload (file.buffer) for routes that stream the buffer straight to S3.
// No disk write, no filename — the handler builds the object key. `maxFiles` > 1 is for
// FileFieldsInterceptor routes with several image fields (e.g. a post's cover + OG image).
// MulterError (size) and the HttpError passed to fileFilter propagate to the
// global exception filter, which maps them to 413/400.
export function imageUploadMemoryOptions(maxFiles = 1): MulterOptions {
  return {
    storage: memoryStorage(),
    limits: { fileSize: MAX_SIZE, files: maxFiles },
    fileFilter: imageFileFilter,
  };
}

const documentFileFilter: NonNullable<MulterOptions['fileFilter']> = (_req, file, cb) => {
  if (!(file.mimetype in DOCUMENT_EXT_BY_MIME)) {
    cb(new HttpError(400, 'INVALID_FILE_TYPE', 'Only pdf, jpeg, png, webp are allowed'), false);
    return;
  }
  cb(null, true);
};

// In-memory upload of one image or PDF (10 MB) for page fields that take PDFs.
export function documentUploadMemoryOptions(): MulterOptions {
  return {
    storage: memoryStorage(),
    limits: { fileSize: MAX_DOCUMENT_SIZE, files: 1 },
    fileFilter: documentFileFilter,
  };
}
