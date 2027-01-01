import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2, UploadCloud } from 'lucide-react';
import { cn } from '../../lib/cn';
import {
  MAX_IMAGES_PER_PRODUCT,
  uploadImageToCloudinary,
  validateImageFile,
} from '../../services/uploadService';

export function ImageUploader({
  images = [],
  onChange,
  token,
  disabled = false,
  error,
}) {
  const inputRef = useRef(null);
  const [uploads, setUploads] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const remainingSlots = MAX_IMAGES_PER_PRODUCT - images.length;

  const handleFiles = async (fileList) => {
    const selected = Array.from(fileList || []);
    if (!selected.length || disabled) return;

    setUploadError('');

    if (selected.length > remainingSlots) {
      setUploadError(
        `You can add up to ${MAX_IMAGES_PER_PRODUCT} images total (${remainingSlots} slot${remainingSlots === 1 ? '' : 's'} remaining).`
      );
      return;
    }

    const firstInvalid = selected.map(validateImageFile).find(Boolean);
    if (firstInvalid) {
      setUploadError(firstInvalid);
      return;
    }

    const nextImages = [...images];

    for (const file of selected) {
      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setUploads((prev) => [...prev, { id: tempId, name: file.name, progress: 0 }]);

      try {
        const uploaded = await uploadImageToCloudinary(file, {
          token,
          onProgress: (percent) => {
            setUploads((prev) =>
              prev.map((item) =>
                item.id === tempId ? { ...item, progress: percent } : item
              )
            );
          },
        });
        nextImages.push(uploaded);
        onChange?.([...nextImages]);
      } catch (err) {
        setUploadError(err?.message || `Failed to upload ${file.name}.`);
      } finally {
        setUploads((prev) => prev.filter((item) => item.id !== tempId));
      }
    }

    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = (index) => {
    if (disabled) return;
    const next = images.filter((_, idx) => idx !== index);
    onChange?.(next);
  };

  const displayError = uploadError || error;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-supporting font-medium text-tide-text">
          Product Images
        </span>
        <span className="text-caption text-tide-muted">
          {images.length}/{MAX_IMAGES_PER_PRODUCT} uploaded · JPEG, PNG, WebP · max 5 MB
        </span>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && remainingSlots > 0) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (!disabled && remainingSlots > 0) {
            handleFiles(e.dataTransfer.files);
          }
        }}
        className={cn(
          'rounded-lg border border-dashed p-6 text-center transition-all duration-200 ease-tide',
          isDragging
            ? 'border-tide-accent bg-tide-accent-soft/60'
            : 'border-tide-border-strong bg-tide-bg/60 hover:border-tide-secondary/50',
          (disabled || remainingSlots <= 0) && 'opacity-60 cursor-not-allowed'
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={disabled || remainingSlots <= 0 || uploads.length > 0}
          onChange={(e) => handleFiles(e.target.files)}
          className="sr-only"
          id="tide-product-images-input"
        />

        <div className="flex flex-col items-center gap-2">
          <div className="h-10 w-10 rounded-full bg-tide-surface border border-tide-border text-tide-secondary inline-flex items-center justify-center">
            {uploads.length > 0 ? (
              <Loader2 className="h-5 w-5 animate-spin text-tide-accent" aria-hidden="true" />
            ) : (
              <UploadCloud className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <p className="text-supporting text-tide-text font-medium">
            {remainingSlots <= 0
              ? 'Maximum image limit reached'
              : 'Drag and drop images here, or browse files'}
          </p>
          <p className="text-caption text-tide-muted">
            Direct signed upload to Cloudinary — files never hit the API server.
          </p>
          {remainingSlots > 0 && (
            <label
              htmlFor="tide-product-images-input"
              className={cn(
                'mt-2 inline-flex items-center gap-2 px-4 h-9 rounded-sm text-supporting font-medium',
                'bg-tide-surface border border-tide-border-strong text-tide-secondary',
                'cursor-pointer hover:border-tide-secondary hover:bg-tide-accent-soft/40 transition-colors',
                (disabled || uploads.length > 0) && 'pointer-events-none opacity-60'
              )}
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              Choose Images
            </label>
          )}
        </div>
      </div>

      {/* Active Upload Progress Bars */}
      {uploads.length > 0 && (
        <div className="flex flex-col gap-2">
          {uploads.map((item) => (
            <div
              key={item.id}
              className="rounded-md bg-tide-surface border border-tide-border p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2 text-caption">
                <span className="truncate font-medium text-tide-text">{item.name}</span>
                <span className="font-mono text-tide-secondary">{item.progress}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-tide-bg overflow-hidden">
                <div
                  className="h-full bg-tide-accent rounded-full transition-all duration-150"
                  style={{ width: `${item.progress}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error Message */}
      {displayError && (
        <p role="alert" className="text-caption font-medium text-tide-danger">
          {displayError}
        </p>
      )}

      {/* Uploaded Previews */}
      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {images.map((img, idx) => (
            <div
              key={img.publicId || `${img.url}-${idx}`}
              className="group relative rounded-md border border-tide-border bg-tide-surface overflow-hidden aspect-square"
            >
              <img
                src={img.url}
                alt={img.alt || `Product image ${idx + 1}`}
                loading="lazy"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleRemove(idx)}
                disabled={disabled}
                aria-label={`Remove image ${idx + 1}`}
                className={cn(
                  'absolute top-2 right-2 h-8 w-8 rounded-full inline-flex items-center justify-center',
                  'bg-tide-surface/95 text-tide-danger border border-tide-border shadow-sm',
                  'hover:bg-tide-danger hover:text-white transition-colors'
                )}
              >
                <Trash2 className="h-4 w-4" />
              </button>
              {idx === 0 && (
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-tide-secondary/90 text-white text-[11px] font-medium">
                  Primary
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
