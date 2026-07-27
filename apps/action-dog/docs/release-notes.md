# 액션독 출시노트

Play Console "새로운 기능" 칸에 붙여넣는 문구를 버전별로 기록한다.
Play 제한: 언어별 500자.

---

## 1.1.0 (versionCode 7) — 2026-07-27

### 한국어 (Play Console 붙여넣기용)

```
🐕 결과 공유가 생겼어요
게임이 끝나면 내 점수를 이미지 카드로 만들어 카카오톡, 문자, SNS로 바로 공유할 수 있어요.

🏆 친구 점수에 도전하기
친구가 보낸 링크로 들어오면 친구 기록이 목표로 표시돼요. 게임이 끝나면 넘었는지 바로 알려드려요.

⚙️ 그 외
· 안드로이드 16 지원
· 안정성 개선
```

### English (Play Console)

```
🐕 Share your result
When a run ends, turn your score into an image card and share it through messaging apps or social media.

🏆 Challenge a friend
Open a friend's shared link and their record becomes your target. You'll find out right away whether you beat it.

⚙️ Also
· Android 16 support
· Stability improvements
```

### 내부용 상세 변경 이력

**신규 기능**
- 게임 종료 화면에 `결과 공유` 버튼 추가. 1080×1080 PNG 스코어 카드를 생성해 Android 공유 시트로 전달한다. 카드에는 앱 이름·로고, 최종 점수(최대 강조), 최고 콤보, `내 기록을 넘을 수 있을까요?`, Play 스토어 URL이 들어간다.
- 커스텀 스킴 도전 링크 `actiondog://challenge?score=<점수>&v=1` 처리. 시작 화면에 `{점수}점 기록에 도전합니다` 배너와 `도전 그만두기`를, 게임 종료 시 `도전 성공!` / `조금만 더! (-N점)`과 `다시 도전`을 표시한다.

**플랫폼**
- Android 16 / API 36 (compileSdk·targetSdk 36) 대응. 이 버전이 API 36을 타겟하는 첫 배포다.
- Android 16은 targetSdk 36 앱에서 predictive back을 기본 활성화하는데, RN 0.79에는 대응 배선이 없어 `BackHandler`가 무력화된다. `android:enableOnBackInvokedCallback=false`로 고정해 기존 뒤로가기 동작을 유지했다. (1.0.2는 API 36을 타겟하지 않았으므로 사용자가 겪은 문제는 아니다.)
- 네이티브 라이브러리 16KB 페이지 크기 호환 확인 (arm64 13/13 정렬).

**보안·안정성**
- 링크로 받은 점수는 랭킹·최고 점수에 반영하지 않는다. 표시와 결과 비교에만 쓴다.
- 링크 검증: 숫자만 허용, 음수 차단, 상한 1억, 스킴·호스트 정확 일치, 포맷 버전 확인.
- 도전 상태는 6시간 TTL로 보관한다. 진행 중 앱이 종료돼도 이어지지만, 이후 일반 실행에는 남지 않는다.
- 스코어 카드는 캐시 디렉터리에만 저장하고 오래된 파일을 정리한다. 저장소 권한을 추가하지 않으며 `content://`로만 외부에 전달한다.
- 공유 중복 실행 방지, 실패 시 사용자 안내 추가.

**배포 메모**
- `minimumVersion`을 1.1.0으로 올려 강제 업데이트를 건다. **Play 출시·롤아웃이 끝난 뒤에** privacy-pages를 배포할 것. 순서가 바뀌면 기존 사용자가 설치할 새 버전 없이 업데이트 안내 화면에 갇힌다.
