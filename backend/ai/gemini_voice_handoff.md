# Gemini STT/TTS 연동 인계 — 계약 초안

C/A 검토 후 공통 API 계약에 반영한다. 아래 HTTP 라우트는 제안이며 이 브랜치에서 등록하지 않았다. 기존 `AI-PARSE`/`AI-CLARIFY`와 12필드 응답은 변경하지 않는다.

| 제안 | 요청 | 성공 |
|---|---|---|
| `POST /api/ai/transcribe` | Bearer, `multipart/form-data`, `audio` 파일 필드 1개. `audio/webm`, `audio/wav`, `audio/ogg`; 최대 2 MiB. 언어 `ko-KR` 고정 | `200 application/json`: `data: {"text": "안녕하세요"}` 및 공통 `meta` |
| `POST /api/ai/synthesize` | Bearer, `application/json`, `{"text":"안녕하세요"}`. 공백 제외 비어 있지 않고 최대 1,000자 | `200 audio/wav`, WAV 바이너리. `Cache-Control: no-store` |

**C 백엔드:** 권한·요청 동의를 확인하고, 입력 스트림에서 크기 제한을 먼저 적용한다. 각각 `await backend.ai.stt.transcribe_audio(audio_bytes, mime_type)`와 `await backend.ai.tts.synthesize_speech(text)`를 호출한다. 입력 오류(`INVALID_AUDIO`, `INVALID_TEXT`)는 400, 본문 크기 초과는 413을 제안한다. `GeminiError.reason=quota`는 429 `AI_QUOTA_EXCEEDED`, 그 외 공급자 실패는 503 `AI_TIMEOUT_OR_INVALID_OUTPUT`을 제안한다. 새 오류 코드는 확정 전 사용하지 않는다. 기존 LLM은 429 포함 `AIOutputError.code` → 기존 503 계약으로 유지한다. 입력·음성·상세 응답·키를 로그나 DB에 남기지 않는다. 서버 저장/파일 API/자동 재시도/유료 전환은 없다.

**A 프론트:** 동의가 확인된 뒤 마이크 녹음을 요청하고, 짧은 클립을 한 번만 제출한다. STT 결과는 수정 가능한 입력으로 보여 준다. 사용자 제출 시에만 기존 AI 분석 라우트로 보낸다. TTS는 승인된 비민감 안내 문장으로 제한하고, WAV를 Blob URL로 재생한 뒤 해제한다. 429·미지원·권한 거부·장애 시 자동 재전송하지 않고 버튼/텍스트 입력 또는 브라우저 음성 대체 및 화면 안내를 제공한다. STT/TTS를 쓸 수 없어도 최종 확인 없이 도움 요청을 생성하지 않는다.

**무료 구간 및 개인정보:** [Google 가격표](https://ai.google.dev/gemini-api/docs/pricing)에서 세 모델의 무료 구간을 확인했다. 키 자체로 무료 구간을 강제할 수 없으므로 **결제가 연결되지 않은 프로젝트의 키**를 사용한다. [Google 이용약관](https://ai.google.dev/gemini-api/terms)에 따라 무료 서비스에 실제 주소·전화·건강정보·개인 음성 등 민감하거나 개인 식별이 가능한 데이터를 보내지 않는다. `store=false`는 Interactions의 저장 설정이지 무료 서비스의 데이터 사용을 막는 옵션이 아니다. 실사용 데이터 경로는 별도 개인정보·약관 검토 전 개방하지 않는다. 데모에는 공개 문장과 합성 음성만 사용한다.

## 실제 연결 점검

키는 서버 환경에만 주입한다. 아래 두 명령은 무료 구간 설정을 확인한 뒤 저장소 루트에서 실행한다. 첫 명령은 LLM 연결과 2턴 보완을 겸하고, 두 번째는 STT/TTS를 각각 한 번 호출해 인사말 인식과 유효한 WAV 수신을 검사한다. WAV 실기기 청취 및 브라우저 마이크 검증은 별개다.

```sh
SERVICE_AI_PROVIDER=gemini python -m backend.ai.smoke_clarify
python -m backend.ai.smoke_gemini_audio /absolute/path/to/synthetic-korean-greeting.wav
```

로컬 합성 샘플이 없다면 macOS `say -v '?'`로 한국어 음성이 설치됐는지 확인한 후, 예를 들어 `say -v Yuna -o /tmp/ondal-greeting.aiff '안녕하세요'`와 `afconvert -f WAVE -d LEI16 /tmp/ondal-greeting.aiff /tmp/ondal-greeting.wav`로 만든다. 실제 사용자 녹음은 사용하지 않는다.