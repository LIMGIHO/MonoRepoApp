# 로컬 AI 모델 배포 절차

앱은 APK에 모델을 포함하지 않는다. 모델은 최초 사용 시 Wi-Fi로 내려받고, 앱에 포함된 공개키로 서명 매니페스트와 SHA-256을 검증한다.

## 현재 기본 배포

- 기본 모델: `litert-community/Qwen2.5-1.5B-Instruct`의 LiteRT-LM 아티팩트
- 모델 파일: Hugging Face의 공개 HTTPS URL
- 기본 매니페스트: `android/app/src/main/res/raw/local_coach_default_manifest.json`
- 기본 매니페스트는 앱 공개키로 서명돼 있으며, Firebase Storage 매니페스트 URL이 `404`일 때만 사용한다.

모델 대화, 프롬프트, 운동 프로그램 데이터는 모델 다운로드 URL로 전송되지 않는다. 다운로드 요청에는 일반적인 네트워크 메타데이터만 포함될 수 있다.

## Firebase 원격 배포 전환

Firebase Storage 버킷을 프로비저닝한 뒤에는 원격 매니페스트를 배포할 수 있다. 원격 매니페스트가 `2xx`로 응답하면 앱은 기본 매니페스트 대신 원격 값을 사용한다. 네트워크 오류, 5xx, 서명 불일치는 기본값으로 우회하지 않고 실패 처리한다.

1. 새 `*.litertlm` 모델 파일을 신뢰할 수 있는 HTTPS 또는 Firebase Storage 경로에 업로드한다.
2. 실제 모델 파일로 SHA-256과 서명을 포함한 매니페스트를 만든다.

```bash
node apps/daily-health/scripts/create_local_coach_manifest.mjs \
  --model=/secure/model.litertlm \
  --private-key=/secure/local-coach-manifest-signing-private.pem \
  --model-id=qwen2.5-1.5b-instruct \
  --version=2026-07-26 \
  --download-url='https://storage.googleapis.com/<bucket>/local-coach/<version>/model.litertlm' \
  --notice-url=https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct \
  --output=/secure/manifest.json
```

3. 서명된 `manifest.json`을 `LOCAL_COACH_MANIFEST_URL`에 배포한다.
4. 새 설치, 다운로드 중 앱 재시작 후 이어받기, SHA-256 불일치 실패를 물리 기기에서 확인한다.

개인키와 모델 파일은 저장소에 커밋하지 않는다. 공개키를 교체하면 앱 업데이트가 필요하다.
