import { describe, expect, it } from 'vitest';
import { selectWolfMode } from '../../apps/web/src/features/formal-shell/wolf-renderer';

describe('wolf enhancement policy', () => {
  it('enhances only a motion-enabled desktop with WebGL', () => {
    expect(
      selectWolfMode({
        reducedMotion: false,
        mobile: false,
        webgl: true,
      }),
    ).toBe('enhanced');
  });

  it.each([
    { reducedMotion: true, mobile: false, webgl: true },
    { reducedMotion: false, mobile: true, webgl: true },
    { reducedMotion: false, mobile: false, webgl: false },
  ])(
    'uses a static stage for $reducedMotion/$mobile/$webgl',
    (capabilities) => {
      expect(selectWolfMode(capabilities)).toBe('static');
    },
  );
});
