import React, { useEffect, useId, useRef, useState } from 'react';
import { useDataProvider, useInput, useNotify, useWrappedSource } from 'react-admin';
import { useFormContext, useWatch } from 'react-hook-form';
import {
  Box,
  Button,
  CircularProgress,
  FormHelperText,
  Link,
  Stack,
  Typography,
} from '@mui/material';
import {
  Crop,
  DeleteOutlined,
  FileUpload,
  ImageOutlined,
  PermMedia,
  PictureAsPdf,
} from '@mui/icons-material';
import { isPdfUrl, type ImageCropOptions } from '@tsyvinda/shared-types';
import type { AdminDataProvider } from '../../providers/dataProvider';
import { ImageCropDialog } from './ImageCropDialog';
import { MediaPickerDialog } from '../media/MediaPickerDialog';

/** Types and sizes the API's uploads accept (shared/upload-options.ts). */
const ACCEPTED_IMAGE_TYPES = 'image/jpeg,image/png,image/webp';
const PDF_TYPE = 'application/pdf';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const PREVIEW_HEIGHT = 120;

export interface ImageFieldInputProps {
  source: string;
  label: string;
  helperText?: string;
  /** Crop before upload: a picked file opens the crop dialog; stored images get a Crop button */
  crop?: ImageCropOptions;
  /**
   * Also takes a PDF. Its first page is drawn and uploaded as a picture into `previewSource`
   * (a sibling field, same base as `source`); an image empties it.
   */
  pdf?: { previewSource: string };
}

/**
 * A CMS image field: the picked file is uploaded at once and the field keeps its URL, so the
 * page is saved as plain JSON. With `crop`, a picked image is cropped first (and a stored one
 * can be re-cropped); the crop is uploaded as a new file. With `pdf`, a PDF is accepted too and
 * gets a picture of its first page. Remove clears the field; the API deletes files the page no
 * longer shows on save.
 */
export const ImageFieldInput: React.FC<ImageFieldInputProps> = ({
  source,
  label,
  helperText,
  crop,
  pdf,
}) => {
  const { field, fieldState } = useInput({
    source,
    parse: (value: string | null) => value || null,
  });
  const { setValue } = useFormContext();
  // Full form path of the PDF's picture (inside a list entry too); unused without `pdf`
  const previewPath = useWrappedSource(pdf?.previewSource ?? source);
  const watchedPreview = useWatch({ name: previewPath }) as unknown;
  const dataProvider = useDataProvider<AdminDataProvider>();
  const notify = useNotify();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const labelId = useId();
  const url = typeof field.value === 'string' && field.value ? field.value : null;
  const isPdf = url !== null && isPdfUrl(url);
  const pdfPreviewUrl =
    pdf && typeof watchedPreview === 'string' && watchedPreview ? watchedPreview : null;
  /** What the crop dialog shows: a picked file's object URL or the stored image; null = closed */
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);

  // Object URLs of picked files are freed when the dialog moves on
  useEffect(
    () => () => {
      if (cropSource?.startsWith('blob:')) URL.revokeObjectURL(cropSource);
    },
    [cropSource],
  );

  const setPdfPreview = (previewUrl: string | null) => {
    if (pdf) setValue(previewPath, previewUrl, { shouldDirty: true });
  };

  /**
   * Draws the PDF's first page and uploads it as the field's picture. A failure leaves no
   * picture (the website then shows a placeholder card) and says so.
   */
  const storePdfPreview = async (pdfSource: ArrayBuffer | string) => {
    try {
      const { drawPdfFirstPage } = await import('../../lib/pdfPreview');
      const picture = await drawPdfFirstPage(pdfSource);
      const pictureFile = new File([picture], 'pdf-preview.webp', { type: 'image/webp' });
      const { url: previewUrl } = await dataProvider.uploadPageImage(pictureFile);
      setPdfPreview(previewUrl);
    } catch {
      setPdfPreview(null);
      notify(
        'The PDF is saved, but its picture could not be drawn: the website shows a placeholder',
        {
          type: 'warning',
        },
      );
    }
  };

  /** Uploads a file (picked, or the crop result); true when the field now holds its URL. */
  const upload = async (file: Blob): Promise<boolean> => {
    const maxBytes = pdf ? MAX_FILE_BYTES : MAX_IMAGE_BYTES;
    if (file.size > maxBytes) {
      notify(`The file is larger than ${maxBytes / 1024 / 1024} MB`, { type: 'error' });
      return false;
    }
    setIsUploading(true);
    try {
      const named =
        file instanceof File
          ? file
          : new File([file], `image.${file.type === 'image/webp' ? 'webp' : 'jpg'}`, {
              type: file.type,
            });
      const { url: uploadedUrl } = pdf
        ? await dataProvider.uploadPageFile(named)
        : await dataProvider.uploadPageImage(named);
      field.onChange(uploadedUrl);
      if (named.type === PDF_TYPE) await storePdfPreview(await named.arrayBuffer());
      else setPdfPreview(null);
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Upload failed', { type: 'error' });
      return false;
    } finally {
      setIsUploading(false);
    }
  };

  const onFilePicked = (file: File) => {
    if (crop && file.type !== PDF_TYPE) setCropSource(URL.createObjectURL(file));
    else void upload(file);
  };

  const applyCrop = async (blob: Blob) => {
    if (await upload(blob)) setCropSource(null);
  };

  const pickFromLibrary = async (mediaUrl: string) => {
    field.onChange(mediaUrl);
    setIsLibraryOpen(false);
    if (!pdf) return;
    if (!isPdfUrl(mediaUrl)) {
      setPdfPreview(null);
      return;
    }
    setIsUploading(true);
    try {
      await storePdfPreview(mediaUrl);
    } finally {
      setIsUploading(false);
    }
  };

  const remove = () => {
    field.onChange(null);
    setPdfPreview(null);
  };

  const thumbnailUrl = isPdf ? pdfPreviewUrl : url;

  return (
    <Box
      role="group"
      aria-labelledby={labelId}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, my: 1 }}
    >
      <Typography id={labelId} variant="subtitle2" sx={{ mb: 1 }}>
        {label}
      </Typography>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Box
          sx={{
            // Thumbnail in the crop's aspect (wide for share images), 120 px tall
            width: Math.round(PREVIEW_HEIGHT * (crop?.aspect ?? 1)),
            height: PREVIEW_HEIGHT,
            flexShrink: 0,
            borderRadius: 1,
            bgcolor: 'action.hover',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {isUploading ? (
            <CircularProgress size={24} />
          ) : thumbnailUrl ? (
            <Box
              component="img"
              src={thumbnailUrl}
              // Same CORS mode as the crop dialog, so its request can reuse this cached copy
              crossOrigin="anonymous"
              alt={`${label} preview`}
              onLoad={(event: React.SyntheticEvent<HTMLImageElement>) =>
                setImageSize({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              sx={{
                width: '100%',
                height: '100%',
                objectFit: isPdf ? 'contain' : 'cover',
                borderRadius: crop?.shape === 'circle' ? '50%' : 0,
              }}
            />
          ) : isPdf ? (
            <PictureAsPdf sx={{ color: 'text.secondary', fontSize: 40 }} aria-label="PDF" />
          ) : (
            <ImageOutlined sx={{ color: 'text.disabled' }} />
          )}
        </Box>
        <Stack spacing={1}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<FileUpload />}
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {url ? 'Replace' : pdf ? 'Choose file' : 'Choose image'}
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<PermMedia />}
            disabled={isUploading}
            onClick={() => setIsLibraryOpen(true)}
          >
            Media library
          </Button>
          {url && crop && !isPdf && (
            <Button
              size="small"
              variant="outlined"
              startIcon={<Crop />}
              disabled={isUploading}
              onClick={() => setCropSource(url)}
            >
              Crop
            </Button>
          )}
          {url && (
            <Button
              size="small"
              color="error"
              startIcon={<DeleteOutlined />}
              disabled={isUploading}
              onClick={remove}
            >
              Remove
            </Button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept={pdf ? `${PDF_TYPE},${ACCEPTED_IMAGE_TYPES}` : ACCEPTED_IMAGE_TYPES}
            hidden
            aria-label={`Upload ${label}`}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) onFilePicked(file);
            }}
          />
          {isPdf && url ? (
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              PDF ·{' '}
              <Link href={url} target="_blank" rel="noopener noreferrer">
                Open
              </Link>
            </Typography>
          ) : (
            url &&
            imageSize && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {imageSize.width} × {imageSize.height} px
              </Typography>
            )
          )}
        </Stack>
      </Stack>
      {(fieldState.error?.message || helperText) && (
        <FormHelperText error={Boolean(fieldState.error)} sx={{ mt: 1 }}>
          {fieldState.error?.message ?? helperText}
        </FormHelperText>
      )}
      <MediaPickerDialog
        open={isLibraryOpen}
        label={label}
        acceptPdf={Boolean(pdf)}
        onClose={() => setIsLibraryOpen(false)}
        onSelect={(media) => void pickFromLibrary(media.url)}
      />
      {crop && (
        <ImageCropDialog
          open={cropSource !== null}
          label={label}
          src={cropSource}
          crop={crop}
          onCancel={() => setCropSource(null)}
          onApply={applyCrop}
        />
      )}
    </Box>
  );
};
