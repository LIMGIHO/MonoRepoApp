# MoneyBook 수집기 확장 설치 가이드

Chrome 확장은 아직 스토어에 게시되지 않았습니다. 직접 빌드한 폴더를 로드하는 방식(unpacked)으로 사용합니다.

---

## A. 본인이 직접 설치 (개발자 = 본인용)

### 1. 확장 빌드

저장소 루트에서:

```bash
pnpm install
pnpm --filter @apps/money-book-extension build
```

→ `apps/money-book-extension/dist/` 폴더 생성됨.

### 2. Chrome에 로드

1. Chrome 주소창에 `chrome://extensions` 입력
2. 우측 상단 **"개발자 모드"** 토글 ON
3. **"압축해제된 확장 프로그램을 로드합니다"** 클릭
4. `apps/money-book-extension/dist/` 폴더 선택
5. 확장이 목록에 추가됨

### 3. 확장 ID 등록

확장 카드에 표시된 **ID** (예: `abcdefghijklmnop...`)를 복사 → MoneyBook 웹앱 환경 변수에 등록:

- **로컬 개발**: `apps/money-book/.env.local`
  ```
  NEXT_PUBLIC_EXTENSION_ID=abcdefghijklmnop...
  ```
- **Vercel 배포본**: Vercel 프로젝트 → Settings → Environment Variables → `NEXT_PUBLIC_EXTENSION_ID` 업데이트

확장 ID가 일치해야 웹앱과 확장이 메시지를 주고받습니다.

### 4. 확장 업데이트

코드를 수정한 뒤:
```bash
pnpm --filter @apps/money-book-extension build
```
Chrome `chrome://extensions` 페이지에서 카드의 **↻ 새로고침** 아이콘 클릭.

---

## B. 다른 사용자(가족 등)에게 zip으로 배포

스토어 게시 전 단계에서는 zip으로 공유 후 본인이 unpacked로 로드하게 합니다.

### 1. zip 파일 만들기

```bash
cd apps/money-book-extension/dist
zip -r ../money-book-extension.zip .
```

→ `apps/money-book-extension/money-book-extension.zip` 생성.

### 2. 받는 사람이 해야 할 일

1. zip 다운로드 → 압축 풀기 (어디든)
2. Chrome → `chrome://extensions` → **개발자 모드 ON**
3. **"압축해제된 확장 프로그램을 로드합니다"** → 압축 푼 폴더 선택
4. 확장 ID는 **로드한 사람마다 달라짐** (사용자별 ID 등록 필요 — 아직 미해결 이슈)

> ⚠️ unpacked 방식은 Chrome이 "이 확장은 신뢰할 수 없는 출처에서 왔습니다" 등의 경고를 띄울 수 있습니다. 비전문가에게는 친절한 가이드 동영상이 필요할 수 있어요.

---

## C. Chrome Web Store에 정식 게시 (권장 장기 방향)

가족이 아닌 일반 사용자에게 배포하려면 스토어 게시가 사실상 필수입니다.

### 준비물

1. **Chrome Web Store 개발자 계정** ($5 일회성, https://chrome.google.com/webstore/devconsole )
2. **확장 zip 파일** (위 B-1 과정과 동일)
3. **스토어 자산**:
   - 아이콘 128×128 PNG
   - 스크린샷 1280×800 또는 640×400 (1~5장)
   - 짧은 설명 (132자 이하), 자세한 설명
   - 개인정보처리방침 URL
4. **호스트 권한 정당화**: 우리은행/신한/네이버 사이트 접근 권한이 왜 필요한지 검토자에게 설명 (보통 1~3일 소요)

### 게시 후

- 한 번 등록된 **고유 확장 ID**가 영구적으로 부여됨
- 사용자들이 스토어 링크 한 번 클릭으로 설치
- Vercel 환경변수의 `NEXT_PUBLIC_EXTENSION_ID`도 그 ID로 고정

---

## 현재 상태에서 권장 흐름

1. **본인**: A 방식으로 설치 → 본인 환경 변수에 ID 등록 → 본인용 동작 확인 (지금 가능)
2. **silverkies@gmail.com (가족 공유 보기)**: 
   - 옵션 1) B 방식으로 zip 전달, 본인이 unpacked 로드 → 그 사용자의 확장 ID도 환경변수에 추가해야 함 (현재 단일 ID만 지원, 코드 수정 필요)
   - 옵션 2) 데이터 수집은 본인이 하고, silverkies는 공유 보기로만 조회 (확장 설치 불필요)
3. **장기**: 스토어 게시 → 단일 ID로 모든 사용자 사용
