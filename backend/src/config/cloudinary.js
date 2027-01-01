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
 * Configures and returns the official Cloudinary v2 SDK client.
 */
export function configureCloudinary(config) {
  const { cloudName, apiKey, apiSecret } = config.cloudinary;
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return cloudinary;
}

/**
 * Builds the owner-scoped folder path (without trailing slash) for dynamic folder mode.
 */
export function getUserAssetFolder(config, userId) {
  const folder = (config?.cloudinary?.uploadFolder || 'tide-ecommerce/products').replace(
    /^\/+|\/+$/g,
    ''
  );
  return `${folder}/${userId.toString()}`;
}

/**
 * Builds the owner-scoped prefix (with trailing slash) for Cloudinary public IDs.
 */
export function getUserAssetPrefix(config, userId) {
  return `${getUserAssetFolder(config, userId)}/`;
}

/**
 * Creates signed direct-to-Cloudinary upload parameters for Dynamic Folder Mode.
 * Explicitly signs both seller-scoped `asset_folder` and unique `public_id`.
 * Never exposes `CLOUDINARY_API_SECRET`.
 */
export function createSignedUploadParams(config, userId, fileMeta) {
  if (!isCloudinaryConfigured(config)) {
    throw new ApiError(
      503,
      'Cloudinary upload service is not configured on the server',
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }

  const { cloudName, apiKey, apiSecret } = config.cloudinary;
  const sdk = configureCloudinary(config);

  const format = FORMAT_BY_MIME[fileMeta.mimeType];
  if (!format || !ALLOWED_IMAGE_FORMATS.includes(format)) {
    throw new ApiError(
      400,
      'Unsupported image format. Allowed formats: JPEG, PNG, WebP',
      'INVALID_IMAGE_FORMAT'
    );
  }

  if (
    !Number.isInteger(fileMeta.fileSize) ||
    fileMeta.fileSize <= 0 ||
    fileMeta.fileSize > MAX_IMAGE_FILE_BYTES
  ) {
    throw new ApiError(
      400,
      `Image file size must be between 1 byte and ${MAX_IMAGE_FILE_BYTES / (1024 * 1024)} MB`,
      'INVALID_IMAGE_SIZE'
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const assetFolder = getUserAssetFolder(config, userId);
  const publicId = `${assetFolder}/${crypto.randomUUID()}`;

  // Every parameter included here MUST be sent verbatim in the direct browser upload FormData.
  const paramsToSign = {
    allowed_formats: ALLOWED_IMAGE_FORMATS.join(','),
    asset_folder: assetFolder,
    overwrite: false,
    public_id: publicId,
    timestamp,
  };

  const signature = sdk.utils.api_sign_request(paramsToSign, apiSecret);

  return {
    cloudName,
    apiKey,
    timestamp,
    signature,
    assetFolder,
    publicId,
    overwrite: false,
    allowedFormats: [...ALLOWED_IMAGE_FORMATS],
    maxFileBytes: MAX_IMAGE_FILE_BYTES,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
  };
}

/**
 * Validates that every product image URL & publicId is safe, uses an allowed format
 * when an extension is present, and belongs to the authenticated seller
 * (or Admin / existing product owner during edits).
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

    const publicId = img.publicId.trim();
    if (!publicId || publicId.includes('..') || publicId.startsWith('/')) {
      throw new ApiError(
        400,
        'Product image publicId is invalid',
        'INVALID_IMAGE_METADATA'
      );
    }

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

      // Ensure the URL actually references this exact publicId (prevents URL/publicId mismatch)
      const normalizedPath = parsedUrl.pathname.split('?')[0];
      if (!normalizedPath.includes(`/${publicId}`)) {
        throw new ApiError(
          400,
          'Product image URL does not match the provided publicId',
          'IMAGE_URL_MISMATCH'
        );
      }
    }

    // Validate extension format when present in URL pathname
    const extMatch = parsedUrl.pathname.match(/\.([a-z0-9]+)$/i);
    if (extMatch && !ALLOWED_IMAGE_FORMATS.includes(extMatch[1].toLowerCase())) {
      throw new ApiError(
        400,
        'Unsupported image format in URL. Allowed formats: JPEG, PNG, WebP',
        'INVALID_IMAGE_FORMAT'
      );
    }

    // Allow keeping assets already attached to the product being updated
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

/**
 * Verifies actual Cloudinary asset metadata (format, size <= 5 MB, asset_folder,
 * and URL association) for newly attached images.
 * Fails closed on any missing asset (404), permission error (403), or upstream failure
 * so unverified images can never be silently attached to products.
 */
export async function verifyUploadedProductImages(
  images,
  { config, user, existingPublicIds = new Set(), resourceFetcher = null }
) {
  // Always run strict structural, HTTPS, host, URL/publicId match, format & ownership checks first
  validateProductImages(images, { config, user, existingPublicIds });

  if (!Array.isArray(images) || images.length === 0) {
    return { verifiedRemotely: false };
  }

  const newImages = images.filter((img) => !existingPublicIds.has(img.publicId.trim()));
  if (newImages.length === 0) {
    return { verifiedRemotely: false, verifiedCount: 0 };
  }

  const fetchResource =
    resourceFetcher ||
    (isCloudinaryConfigured(config) && !config.isTest
      ? (publicId) =>
          configureCloudinary(config).api.resource(publicId, {
            resource_type: 'image',
          })
      : null);

  if (!fetchResource) {
    if (!config.isTest) {
      throw new ApiError(
        503,
        'Cloudinary is not configured to verify uploaded image metadata',
        'CLOUDINARY_NOT_CONFIGURED'
      );
    }
    return { verifiedRemotely: false };
  }

  const folder = (config?.cloudinary?.uploadFolder || 'tide-ecommerce/products').replace(
    /^\/+|\/+$/g,
    ''
  );
  const userFolder = getUserAssetFolder(config, user._id);
  let verifiedCount = 0;

  for (const img of newImages) {
    const publicId = img.publicId.trim();

    let resource;
    try {
      resource = await fetchResource(publicId);
    } catch (err) {
      const httpCode = err?.error?.http_code || err?.http_code;
      if (httpCode === 404) {
        throw new ApiError(
          400,
          'Referenced Cloudinary image asset does not exist',
          'IMAGE_ASSET_NOT_FOUND'
        );
      }
      if (httpCode === 403) {
        throw new ApiError(
          403,
          'Cloudinary denied permission to verify uploaded image metadata',
          'CLOUDINARY_VERIFICATION_FORBIDDEN'
        );
      }
      throw new ApiError(
        502,
        'Unable to verify image metadata with Cloudinary',
        'CLOUDINARY_VERIFICATION_FAILED'
      );
    }

    const format = String(resource?.format || '').toLowerCase();
    if (!ALLOWED_IMAGE_FORMATS.includes(format)) {
      throw new ApiError(
        400,
        'Uploaded Cloudinary asset format is not permitted',
        'INVALID_IMAGE_FORMAT'
      );
    }

    const bytes = Number(resource?.bytes);
    if (!Number.isFinite(bytes) || bytes <= 0 || bytes > MAX_IMAGE_FILE_BYTES) {
      throw new ApiError(
        400,
        `Uploaded image exceeds the ${MAX_IMAGE_FILE_BYTES / (1024 * 1024)} MB limit`,
        'INVALID_IMAGE_SIZE'
      );
    }

    const assetFolder = String(resource?.asset_folder || '');
    if (assetFolder) {
      const validFolder =
        user.role === 'admin'
          ? assetFolder === folder || assetFolder.startsWith(`${folder}/`)
          : assetFolder === userFolder || assetFolder.startsWith(`${userFolder}/`);
      if (!validFolder) {
        throw new ApiError(
          403,
          'Uploaded asset folder does not match your account scope',
          'FORBIDDEN_IMAGE_OWNERSHIP'
        );
      }
    }

    if (resource?.secure_url) {
      const remoteUrl = new URL(resource.secure_url);
      const submittedUrl = new URL(img.url);
      if (
        remoteUrl.hostname !== submittedUrl.hostname ||
        !submittedUrl.pathname.includes(`/${publicId}`)
      ) {
        throw new ApiError(
          400,
          'Submitted image URL does not match the verified Cloudinary asset',
          'IMAGE_URL_MISMATCH'
        );
      }
    }

    verifiedCount += 1;
  }

  return { verifiedRemotely: verifiedCount > 0, verifiedCount };
}
