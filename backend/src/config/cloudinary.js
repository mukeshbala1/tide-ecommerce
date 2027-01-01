import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { ApiError } from '../utils/ApiError.js';

export const ALLOWED_IMAGE_FORMATS = Object.freeze(['jpg', 'jpeg', 'png', 'webp']);
export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_PRODUCT = 8;

const FORMAT_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Checks whether Cloudinary credentials are fully configured.
 */
export function isCloudinaryConfigured(config) {
  const c = config?.cloudinary;
  return Boolean(c?.cloudName && c?.apiKey && c?.apiSecret);
}

/**
 * Builds the owner-scoped folder prefix for Cloudinary assets.
 */
export function getUserAssetPrefix(config, userId) {
  const folder = (config?.cloudinary?.uploadFolder || 'tide-ecommerce/products').replace(
    /^\/+|\/+$/g,
    ''
  );
  return `${folder}/${userId.toString()}/`;
}

/**
 * Creates signed direct-to-Cloudinary upload parameters without exposing apiSecret.
 */
export function createSignedUploadParams(config, userId, fileMeta) {
  if (!isCloudinaryConfigured(config)) {
    throw new ApiError(
      503,
      'Cloudinary upload service is not configured on the server',
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }

  const { cloudName, apiKey, apiSecret, uploadFolder } = config.cloudinary;

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  const format = FORMAT_BY_MIME[fileMeta.mimeType];
  if (!format || !ALLOWED_IMAGE_FORMATS.includes(format)) {
    throw new ApiError(
      400,
      'Unsupported image format. Allowed formats: JPEG, PNG, WebP',
      'INVALID_IMAGE_FORMAT'
    );
  }

  if (!Number.isInteger(fileMeta.fileSize) || fileMeta.fileSize <= 0 || fileMeta.fileSize > MAX_IMAGE_FILE_BYTES) {
    throw new ApiError(
      400,
      `Image file size must be between 1 byte and ${MAX_IMAGE_FILE_BYTES / (1024 * 1024)} MB`,
      'INVALID_IMAGE_SIZE'
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `${uploadFolder}/${userId.toString()}/${crypto.randomUUID()}`;

  // Only include parameters sent directly to Cloudinary upload API so signature matches 1:1.
  const paramsToSign = {
    allowed_formats: ALLOWED_IMAGE_FORMATS.join(','),
    overwrite: false,
    public_id: publicId,
    timestamp,
  };

  const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);

  return {
    cloudName,
    apiKey,
    timestamp,
    signature,
    publicId,
    overwrite: false,
    allowedFormats: [...ALLOWED_IMAGE_FORMATS],
    maxFileBytes: MAX_IMAGE_FILE_BYTES,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
  };
}

/**
 * Validates that every product image URL & publicId is safe and belongs to the
 * authenticated seller (or Admin / existing product owner during edits).
 */
export function validateProductImages(images, { config, user, existingPublicIds = new Set() }) {
  if (!Array.isArray(images)) {
    throw new ApiError(400, 'Images must be an array', 'INVALID_IMAGE_METADATA');
  }

  if (images.length > MAX_IMAGES_PER_PRODUCT) {
    throw new ApiError(
      400,
      `A product can contain at most ${MAX_IMAGES_PER_PRODUCT} images`,
      'TOO_MANY_IMAGES'
    );
  }

  const folder = (config?.cloudinary?.uploadFolder || 'tide-ecommerce/products').replace(
    /^\/+|\/+$/g,
    ''
  );
  const expectedCloud = config?.cloudinary?.cloudName || '';
  const userPrefix = getUserAssetPrefix(config, user._id);

  for (const img of images) {
    if (!img || typeof img.url !== 'string' || typeof img.publicId !== 'string') {
      throw new ApiError(
        400,
        'Each image must include valid url and publicId fields',
        'INVALID_IMAGE_METADATA'
      );
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(img.url);
    } catch {
      throw new ApiError(400, 'Product image URL is invalid', 'INVALID_IMAGE_METADATA');
    }

    if (parsedUrl.protocol !== 'https:') {
      throw new ApiError(
        400,
        'Product image URLs must use HTTPS',
        'INVALID_IMAGE_METADATA'
      );
    }

    // Reject path traversal or malformed publicId
    const publicId = img.publicId.trim();
    if (!publicId || publicId.includes('..') || publicId.startsWith('/')) {
      throw new ApiError(
        400,
        'Product image publicId is invalid',
        'INVALID_IMAGE_METADATA'
      );
    }

    // Keep Cloudinary host check strict when cloudName is configured
    if (expectedCloud) {
      const expectedHostPrefix = `/${expectedCloud}/image/upload/`;
      if (
        parsedUrl.hostname !== 'res.cloudinary.com' ||
        !parsedUrl.pathname.startsWith(expectedHostPrefix)
      ) {
        throw new ApiError(
          400,
          'Image URL must originate from the configured Cloudinary account',
          'INVALID_IMAGE_METADATA'
        );
      }
    }

    // Ownership enforcement on asset publicId:
    // - Always allow keeping an image already attached to the target product
    // - Admin may attach assets inside the application's uploadFolder
    // - Sales Person may only attach newly uploaded assets inside their own owner prefix
    if (existingPublicIds.has(publicId)) {
      continue;
    }

    if (user.role === 'admin') {
      if (!publicId.startsWith(`${folder}/`)) {
        throw new ApiError(
          403,
          'Image asset does not belong to this application upload folder',
          'FORBIDDEN_IMAGE_OWNERSHIP'
        );
      }
    } else if (!publicId.startsWith(userPrefix)) {
      throw new ApiError(
        403,
        'You can only attach images uploaded under your own account',
        'FORBIDDEN_IMAGE_OWNERSHIP'
      );
    }
  }
}
