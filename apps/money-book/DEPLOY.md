# MoneyBook Vercel 배포 가이드

## 1. Vercel 프로젝트 생성

1. https://vercel.com/new 에서 GitHub 저장소(MonoRepoApp) 선택
2. **Configure Project** 단계에서:
   - **Framework Preset**: Next.js (자동 감지됨)
   - **Root Directory**: `apps/money-book` ← 반드시 설정
   - **Build Command**: (기본값 유지 — Vercel이 모노레포 감지)
   - **Output Directory**: (기본값 유지)
   - **Install Command**: (기본값 유지 — pnpm-workspace.yaml 자동 인식)

## 2. 환경 변수 설정

Vercel 프로젝트 → Settings → Environment Variables 에 추가:

| 키 | 값 | 비고 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ruzsvvzimcwzlsfhefnl.supabase.co` | 공개 |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | 공개 |
| `SUPABASE_SECRET_KEY` | `sb_secret_...` | 시크릿 |
| `NEXT_PUBLIC_EXTENSION_ID` | (Chrome 확장 ID) | 공개 |
| `UPSTASH_REDIS_REST_URL` | `https://...upstash.io` | 시크릿 |
| `UPSTASH_REDIS_REST_TOKEN` | `...` | 시크릿 |

모두 **Production / Preview / Development** 환경에 적용.

## 3. Supabase 설정

Supabase 대시보드 → Authentication → URL Configuration:

- **Site URL**: `https://YOUR-DOMAIN.vercel.app`
- **Redirect URLs** 에 다음 추가:
  - `https://YOUR-DOMAIN.vercel.app/auth/callback`
  - `https://*-YOUR-TEAM.vercel.app/auth/callback` (Preview 배포용, 와일드카드)

Google OAuth 연동도 동일 도메인이 콘솔에 추가되어 있어야 함.

## 4. 배포

`main` 브랜치에 푸시 → Vercel이 자동 빌드/배포.

```bash
git push origin main
```

## 5. 검증 체크리스트

- [ ] `/login` 페이지 정상 표시
- [ ] Google 로그인 후 `/transactions` 진입
- [ ] 좌하단 BuildSeal 정상 표시 (방문자 카운터 동작)
- [ ] 대시보드 차트 정상 로드
- [ ] 카테고리 추가/수정/삭제 동작
- [ ] 룰 만들기 (드래그) 동작

## 6. Chrome 확장 (별도)

`apps/money-book-extension`은 Vercel과 무관. 로컬에서 `pnpm build` 후 `dist/`를 chrome://extensions 에 unpacked로 로드.
