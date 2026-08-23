import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/interfaces/reader/screens/ReaderWebViewScreen.tsx', 'utf8');

describe('ReaderWebViewScreen playback recovery', () => {
  it('paused 세션을 재생 세션으로 유지하고 resume 명령을 연결한다', () => {
    expect(source).toContain("event.state === 'playing' || event.state === 'paused'");
    expect(source).toContain('ttsGatewayRef.current.resume()');
    expect(source).toContain('isPlaybackPaused');
  });
});
