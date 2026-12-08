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
          { folder: 'collared', resource_type: 'image', overwrite: false },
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
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    },
  };
}
