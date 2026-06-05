import { describe, expect, it } from 'vitest';

import { createBuildSealDetails } from './buildSealDetails';

describe('createBuildSealDetails', () => {
  it('normalizes display fields for web and native BuildSeal components', () => {
    expect(
      createBuildSealDetails({
        version: '1.2.3',
        author: 'Giho',
        buildDate: '2026-06-05',
      })
    ).toEqual({
      initial: 'G',
      displayVersion: '1.2.3',
      title: 'Build 1.2.3 · 2026-06-05',
      detailLines: ['Giho', 'BUILD SEAL', '#1.2.3', '2026-06-05'],
    });
  });

  it('falls back to stable placeholders when optional values are blank', () => {
    expect(
      createBuildSealDetails({
        version: '',
        author: ' ',
        buildDate: '',
      })
    ).toEqual({
      initial: '?',
      displayVersion: '0.0.0',
      title: 'Build 0.0.0',
      detailLines: ['Unknown', 'BUILD SEAL', '#0.0.0'],
    });
  });
});
