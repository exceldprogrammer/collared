import { describe, it, expect } from 'vitest';
import { placePhoto } from './photoFrame.js';

const frame = { width: 400, height: 500 };
const start = { turns: 0, zoom: 1, x: 0, y: 0 };

describe('placePhoto', () => {
  it('fits the whole photo in the frame, also when it is turned', () => {
    expect(placePhoto({ width: 800, height: 1000 }, frame, start).scale).toBe(0.5);
    expect(placePhoto({ width: 1000, height: 800 }, frame, start).scale).toBe(0.4);
    expect(placePhoto({ width: 1000, height: 800 }, frame, { ...start, turns: 1 }).scale).toBe(0.5);
  });

  it('stops the photo being moved out of the frame', () => {
    const photo = { width: 800, height: 1000 };
    expect(placePhoto(photo, frame, { ...start, x: 0.9, y: -0.9 })).toMatchObject({ x: 0, y: -0 });
    const zoomed = placePhoto(photo, frame, { ...start, zoom: 2, x: 0.9, y: -0.9 });
    expect(zoomed).toMatchObject({ x: 0.5, y: -0.5 });
  });
});
