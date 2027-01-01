import { apiRequest } from './api';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGES_PER_PRODUCT = 8;

export function validateImageFile(file) {
  if (!file) return 'Please select a file.';
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
    return `"${file.name}" is unsupported. Use JPEG, PNG, or WebP.`;
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_FILE_BYTES) {
    return `"${file.name}" exceeds the 5 MB limit.`;
  }
  return null;
}

/**
 * Requests a short-lived signed upload payload from the backend, then uploads
 * the image directly from the browser to Cloudinary with real progress events.
 * Raw image files never pass through the Node.js application server.
 */
export async function uploadImageToCloudinary(file, { token, onProgress } = {}) {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const signatureData = await apiRequest('/uploads/cloudinary-signature', {
    method: 'POST',
    token,
    body: {
      fileName: file.name,
      mimeType: file.type,
      fileSize: file.size,
    },
  });

  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', signatureData.apiKey);
  formData.append('timestamp', String(signatureData.timestamp));
  formData.append('signature', signatureData.signature);
  formData.append('public_id', signatureData.publicId);
  if (signatureData.assetFolder) {
    formData.append('asset_folder', signatureData.assetFolder);
  }
  formData.append('overwrite', String(signatureData.overwrite));
  formData.append('allowed_formats', signatureData.allowedFormats.join(','));

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', signatureData.uploadUrl);

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      let json = null;
      try {
        json = JSON.parse(xhr.responseText);
      } catch {
        json = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && json?.secure_url) {
        resolve({
          url: json.secure_url,
          publicId: json.public_id || signatureData.publicId,
          alt: file.name.replace(/\.[^.]+$/, ''),
        });
      } else {
        const message =
          json?.error?.message || `Cloudinary upload failed (${xhr.status})`;
        reject(new Error(message));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error while uploading image to Cloudinary.'));
    });

    xhr.addEventListener('abort', () => {
      reject(new Error('Image upload was cancelled.'));
    });

    xhr.send(formData);
  });
}
