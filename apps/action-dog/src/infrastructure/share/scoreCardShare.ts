import type React from 'react';
import type { View } from 'react-native';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

import {
  buildShareCacheFileName,
  buildShareText,
  selectStaleShareFiles,
} from '../../application/scoreShare';
import { SCORE_CARD_SIZE } from '../../presentation/components/ScoreCardCanvas';

export interface ShareScoreCardResult {
  shared: boolean;
  reason?: 'capture_failed' | 'sharing_unavailable' | 'share_error';
}

// 캐시 정리 계약: writeAsync가 실제로 디스크에 쓴 파일명(dir + buildShareCacheFileName(score)의
// 마지막 세그먼트)을 keepUri로 넘기면, cleanStaleShareFiles는 readDirectoryAsync로 같은 디렉터리를
// 다시 나열해 그 이름과 정확히 일치하는 항목만 보존하고 나머지 actiondog-score- 접두 파일을 지운다.
// 새로 쓴 파일이 나열 시점에 이미 디스크에 존재해야 하므로(copyAsync가 완료된 뒤 호출해야 함),
// 절대로 캡처/쓰기보다 먼저 호출하지 않는다.
const cleanStaleShareFiles = async (keepUri: string): Promise<void> => {
  const dir = FileSystem.cacheDirectory;
  if (!dir) return;
  try {
    // readDirectoryAsync는 전체 URI가 아닌 파일명만 반환한다(expo-file-system v18 타입 정의 확인).
    // cacheDirectory는 trailing slash로 끝나므로 dir + name으로 원래 URI를 복원할 수 있다.
    const entries = await FileSystem.readDirectoryAsync(dir);
    const keepName = keepUri.split('/').pop();
    const stale = selectStaleShareFiles(entries, keepName);
    await Promise.all(
      stale.map((name) => FileSystem.deleteAsync(dir + name, { idempotent: true }).catch(() => undefined)),
    );
  } catch {
    // 정리는 베스트에포트. 실패해도 공유는 이미 끝났거나 진행 중이므로 무시한다.
  }
};

export const shareScoreCard = async (
  cardRef: React.RefObject<View | null>,
  score: number,
): Promise<ShareScoreCardResult> => {
  const dir = FileSystem.cacheDirectory;
  let capturedUri: string;
  try {
    const target = cardRef.current;
    if (!target || !dir) return { shared: false, reason: 'capture_failed' };
    // ScoreCardCanvas는 1080x1080 "포인트" 단위로 레이아웃되어 있다. react-native-view-shot은
    // 기본적으로 실제 픽셀 크기로 캡처하므로(3배 밀도 기기에서는 3240x3240) width/height 옵션을
    // 명시적으로 1080으로 지정해 최종 PNG를 리사이즈해야 한다 — README "Snapshotted image does not
    // match my width and height but is twice/3-times bigger" 항목에서 이 방식을 권장한다.
    const tmpUri = await captureRef(target, {
      format: 'png',
      quality: 1,
      width: SCORE_CARD_SIZE,
      height: SCORE_CARD_SIZE,
      result: 'tmpfile',
    });
    capturedUri = dir + buildShareCacheFileName(score);
    await FileSystem.copyAsync({ from: tmpUri, to: capturedUri });
  } catch {
    return { shared: false, reason: 'capture_failed' };
  }

  // capturedUri가 디스크에 쓰인 뒤에만 정리를 호출한다. 그렇지 않으면 readDirectoryAsync가
  // 아직 존재하지 않는 파일명을 keepName으로 비교하게 되어 방금 만든 파일이 목록에 없을 뿐이라
  // 실수로 지워지지는 않지만(다른 stale 파일만 지움), 안전을 위해 항상 쓰기 완료 후 호출한다.
  await cleanStaleShareFiles(capturedUri);

  try {
    if (!(await Sharing.isAvailableAsync())) {
      return { shared: false, reason: 'sharing_unavailable' };
    }
    // dialogTitle은 안드로이드 공유 시트 제목일 뿐, 수신 앱(특히 카카오톡)이 본문 텍스트로
    // 신뢰해서 보여주지는 않는다. 그래서 점수와 스토어 링크는 카드 이미지 자체에 렌더링해 두었다
    // (ScoreCardCanvas 참고) — buildShareText는 이미지 텍스트를 못 붙이는 공유 대상을 위한 보조 정보다.
    // expo-sharing은 file:// URI를 FileProvider content:// URI로 변환해 전달하므로 원본 경로가
    // 다른 앱에 노출되지 않는다.
    await Sharing.shareAsync(capturedUri, {
      mimeType: 'image/png',
      dialogTitle: buildShareText(score),
      UTI: 'public.png',
    });
    return { shared: true };
  } catch {
    return { shared: false, reason: 'share_error' };
  }
};
