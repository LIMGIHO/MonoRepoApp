# MoneyBook 카테고리 선택 수정 계획

목표: 기존·사용자 추가 카테고리 모두 직접 선택을 최우선으로 적용하고, 규칙 및 거래 변경을 새 서버 응답과 동기화한 뒤 운영 배포한다.

설계: 공용 분류 API의 CategoryKey를 사용자 키까지 허용하도록 확장한다. 거래 목록과 대시보드의 서버 기반 로컬 상태를 갱신하고, 규칙 DTO 변환을 공유해 금액 조건과 합계 제외를 보존한다. 카테고리 저장은 반환 행을 확인하고 같은 거래의 중복 저장을 막는다.

- [x] Vitest/React renderer로 사용자 키 수동 선택, 기존 키 선택, 규칙 변경·거래 변경 후 재렌더, 저장 실패 회귀 테스트를 먼저 작성하고 실패를 확인한다.
- [x] packages/money/src/domain/classify.ts에서 기본 키만 허용하는 검사를 제거하고 사용자 키를 지원한다. 기본 키·사용자 키 모두 규칙보다 우선하고 null은 기존 규칙으로 복귀한다.
- [x] apps/money-book/src/lib/category-rule.ts에 규칙 변환을 통합한다. 두 화면에서 금액 조건과 제외 설정을 동일하게 전달한다.
- [x] 두 화면의 서버 props 변경을 반영하고 저장 중 select를 비활성화한다. update().select('id, category').single() 결과를 확인해 무변경 응답도 오류로 처리한다.
- [x] pnpm --filter @apps/money-book test, typecheck 및 build를 실행하고 diff를 검토한다.
- [ ] 수정 파일만 커밋하여 origin/main에 반영한다. GitHub deployment status가 success인지 확인하고 운영 로그인 페이지 및 보호 페이지 응답을 검증한다.

범위: 기존 데이터 변경이나 DB 마이그레이션 없음. 다른 앱의 미커밋 작업은 격리된 워크트리로 보호한다. 공개 API는 기존 문자열 키를 그대로 받아들이며 사용자 키 허용 범위를 넓히는 호환 변경이다.

검증 결과: 회귀 테스트 35개 통과. 머니북 및 money 패키지 타입 검사 통과. Next.js 운영 빌드 통과. Supabase Edge Runtime 관련 기존 의존성 경고는 남아 있으나 빌드를 통과한다.
