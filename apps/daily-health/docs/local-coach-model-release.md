# 로컬 AI 모델 배포 절차

이 앱은 APK에 모델을 포함하지 않는다. 앱 내 공개키로 검증되는 서명 매니페스트와 모델 파일을 Firebase Storage에 배포한다.

## 사전 조건

- Hugging Face에서 `google/gemma-3n-E2B-it-litert-lm` 이용약관을 운영자 계정으로 수락한다.
- 배포 대상 `*.litertlm` 파일을 내려받아 검증한다. 모델 파일은 저장소에 커밋하지 않는다.
- 매니페스트 개인키는 운영자 비밀 저장소에만 보관한다. 현재 개발 키의 공개키는 Android 앱에 포함돼 있으므로, 개인키를 분실하면 새 키 쌍과 앱 업데이트가 필요하다.

## 파일과 URL

- 모델: `gs://healthdog-e88ec.firebasestorage.app/local-coach/gemma-3n-e2b/<version>/model.litertlm`
- 매니페스트: `gs://healthdog-e88ec.firebasestorage.app/local-coach/gemma-3n-e2b/manifest.json`
- 앱 기본 매니페스트 URL: `https://firebasestorage.googleapis.com/v0/b/healthdog-e88ec.firebasestorage.app/o/local-coach%2Fgemma-3n-e2b%2Fmanifest.json?alt=media`

## 배포

1. 모델 파일을 버전 경로에 업로드한다.

```bash
gcloud storage cp /secure/model.litertlm \
  gs://healthdog-e88ec.firebasestorage.app/local-coach/gemma-3n-e2b/2026-07-26/model.litertlm
```

2. 업로드한 파일의 공개 다운로드 URL을 넣어 서명 매니페스트를 만든다.

```bash
node apps/daily-health/scripts/create_local_coach_manifest.mjs \
  --model=/secure/model.litertlm \
  --private-key=/secure/local-coach-manifest-signing-private.pem \
  --model-id=gemma-3n-e2b \
  --version=2026-07-26 \
  --download-url='https://firebasestorage.googleapis.com/v0/b/healthdog-e88ec.firebasestorage.app/o/local-coach%2Fgemma-3n-e2b%2F2026-07-26%2Fmodel.litertlm?alt=media' \
  --notice-url=https://ai.google.dev/gemma/terms \
  --output=/secure/manifest.json
```

3. 매니페스트를 기본 경로에 올린 뒤, 물리 기기에서 새 설치와 이어받기를 각각 확인한다.

```bash
gcloud storage cp /secure/manifest.json \
  gs://healthdog-e88ec.firebasestorage.app/local-coach/gemma-3n-e2b/manifest.json
```

매니페스트 또는 모델이 공개적으로 읽히지 않으면 앱은 `모델 준비 실패` 상태와 원인을 표시해야 한다. 임의 URL, 서명 불일치, SHA-256 불일치는 다운로드하거나 실행하지 않는다.
