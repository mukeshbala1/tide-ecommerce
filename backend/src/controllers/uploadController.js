import { createSignedUploadParams } from '../config/cloudinary.js';
import { sendSuccess } from '../utils/response.js';

export function createUploadController(config) {
  /**
   * POST /api/uploads/cloudinary-signature
   * Auth: admin | sales.
   * Returns short-lived signed upload params for direct browser -> Cloudinary upload.
   */
  async function signCloudinaryUpload(req, res) {
    const signed = createSignedUploadParams(config, req.user._id, req.body);
    return sendSuccess(res, 200, signed, 'Upload signature generated');
  }

  return { signCloudinaryUpload };
}
