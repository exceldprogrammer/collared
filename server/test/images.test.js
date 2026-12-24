import { describe, it, expect, vi, afterEach } from 'vitest';
import { v2 as cloudinary } from 'cloudinary';
import { createCloudinaryStore } from '../src/services/images.js';

describe('Cloudinary store', () => {
  afterEach(() => vi.restoreAllMocks());

  it('only deletes files the shop uploaded, never the owner’s own', async () => {
    const destroy = vi.spyOn(cloudinary.uploader, 'destroy').mockResolvedValue({ result: 'ok' });
    const store = createCloudinaryStore({ cloudName: 'demo', apiKey: 'k', apiSecret: 's' });
    await store.remove('my-original-photo');
    expect(destroy).not.toHaveBeenCalled();
    await store.remove('collared/abc');
    expect(destroy).toHaveBeenCalledWith('collared/abc', { resource_type: 'image' });
  });
});
