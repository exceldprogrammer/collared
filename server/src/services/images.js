// Photos the shop uploads live in this folder. Anything else in the account is the
// owner's own file and is never deleted from here.
const FOLDER = 'collared';

// Product photo storage on Cloudinary. Uploads go through our server (admin
// only); Cloudinary's API secret never leaves the server.
import { v2 as cloudinary } from 'cloudinary';

export function createCloudinaryStore({ cloudName, apiKey, apiSecret }) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  return {
    /** Upload an already-checked image buffer. Returns { url, publicId }. */
    upload(buffer) {
      return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder: FOLDER, resource_type: 'image', overwrite: false },
          (err, result) => {
            if (err || !result)
              return reject(new Error(`Cloudinary upload failed: ${err?.message}`));
            resolve({ url: result.secure_url, publicId: result.public_id });
          },
        );
        stream.end(buffer);
      });
    },

    async remove(publicId) {
      if (!publicId.startsWith(`${FOLDER}/`)) return;
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    },
  };
}
