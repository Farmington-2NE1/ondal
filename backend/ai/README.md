# 요청 해석 어댑터

저장소 루트에서 `python -m pip install -r backend/ai/requirements.txt`로 계약에 지정된 JSON Schema 검증기를 설치한다. 배포 시 `docs/ai_result.schema.json`을 함께 둔다.

서비스 기본 제공자는 Gemini(`SERVICE_AI_PROVIDER=gemini`)다. 무료 프로젝트의 서버 환경에 `GEMINI_API_KEY`를 주입한다. 모델 기본값은 `GEMINI_LLM_MODEL=gemini-3.5-flash-lite`, `GEMINI_STT_MODEL=gemini-transcribe-1`, `GEMINI_TTS_MODEL=gemini-3.8-flash-lite-tts`다. `.env.example`은 설정 예시이며 코드가 직접 읽지 않는다. 프론트에 키를 전달하지 않는다.

개발용 OpenRouter 설정(`AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`)과 기존 요청 어댑터는 보존한다. 개발자가 기존 요청 어댑터를 명시적으로 호출해 비교할 때만 `SERVICE_AI_PROVIDER=openrouter`를 설정한다. Gemini 실패 후 자동으로 OpenRouter를 호출하지 않는다.

- C의 라우트는 권한을 확인한 뒤 `await backend.ai.parse_request(raw_text, context)` 또는 `await backend.ai.clarify_request(prev_request, reply_text, context)`를 호출한다. `AIContext`는 `now_iso`, `timezone="Asia/Seoul"`, `home_location`, `allowed_categories`만 받는다. 외부로 집 주소 대신 등록 여부만 보낸다. 발화와 기존 초안은 외부 모델 입력이므로 실서비스에서는 라우트에서 외부 전송에 불필요한 전화번호·상세 주소·건강정보·토큰을 제거하고, 테스트에는 모의 데이터만 사용한다.
- 성공 시 검증된 12필드만 반환한다. 라우트는 문서대로 `AIOutputError.code`를 503에, `ValueError("INVALID_TEXT")`와 `ValueError("INVALID_PREVIOUS_DRAFT")`를 해당 400에 매핑한다. draft 소유권·revision·재시도/질문 횟수 및 버튼 전환은 라우트 책임이다. 이 어댑터는 모의 결과로 자동 대체하지 않는다.
- 요청당 선택된 제공자로 POST 1회, 응답 대기 최대 10초, 자동 재시도 없음. Gemini의 429는 내부 `reason=quota`, 장애는 `reason=unavailable` 또는 `timeout`으로 분류하며 기존 LLM 공개 오류 코드는 유지한다. 서버에서 원본 스키마에 더해 허용 카테고리, 누락 필드 일치, 일정, 거절·추가 질문·확인 분기의 일관성을 검사한다. 최종 확인과 요청 생성 시 지원 범위 재검증은 별도로 필요하다.

키 없이 `python -m unittest backend.ai.test_service backend.ai.test_gemini -v`로 실행한다. 공급자 응답을 모의하며 실제 모델 가용성·방언 정확도·비용은 이 테스트로 검증하지 않는다.

실제 보완 흐름은 무료 프로젝트 키를 설정하고 저장소 루트에서 `SERVICE_AI_PROVIDER=gemini python -m backend.ai.smoke_clarify`로 확인한다. 최대 두 번 호출하며 첫 검사 실패 시 두 번째 호출은 하지 않는다. 이 첫 호출을 LLM 모델 연결 스모크로 겸한다. 음성 스모크와 인계는 [Gemini 음성 계약 초안](gemini_voice_handoff.md)을 참조한다.

## 프론트·백엔드 연동 인계

[`fixtures/integration.json`](fixtures/integration.json)은 양쪽이 같은 응답을 사용하는 모의 데이터다. 기준 시각은 `server_now_iso`로 고정하며, 서로 독립인 시나리오는 초안을 초기화하고 실행한다. 실제 계정·토큰을 포함하지 않으므로 라우트 테스트에서는 권한이 있는 테스트 계정을 사용한다.

| 예제 | 프론트(A/B) 확인 | 백엔드(C) 확인 |
|---|---|---|
| `ready` | 확인 문장을 보여 주고 사용자 확인 전에는 요청을 생성하지 않음 | 검증된 12필드를 `data`로 반환하고 초안 메타데이터는 `meta`에 둠 |
| `missing_time` | 시간 질문을 보여 주고 확인 화면은 열지 않음 | `datetime=null`, `missing_fields=["datetime"]`로 초안을 저장 |
| `clarify_time` | 기존 입력을 유지하며 질문 화면에서 확인 화면으로 전환 | 같은 초안 ID, 증가한 revision, 기존 분류·장소·이동 조건 유지 |
| `unsupported` | 누락 필드가 있어도 먼저 지원 불가 이유를 표시하고 확인·추천을 막음 | 지원 불가 결과로 도움 요청이나 매칭을 만들지 않음 |

파싱 본문은 `parse.base_request`에 `raw_text: cases[이름].input`을 더한다. 보완 본문은 `draft_id: cases.missing_time.response.meta.draft_id`, `prev_request: cases.missing_time.response.data`, `reply_text: cases.clarify_time.input`이다. 이 fixture의 `model_mode`는 `mock`이며 실제 OpenRouter 결과로 보고하지 않는다. 503은 별도로 공급자 오류를 모의해 `AI_TIMEOUT_OR_INVALID_OUTPUT`과 수동 입력 대체 흐름을 확인한다.

## 브라우저 STT 대체 경로 실기기 사전 확인 (A 연결 전)

Chrome의 신뢰 가능한 테스트 페이지(`localhost` 또는 HTTPS)를 열고 DevTools Console에서 아래 코드를 한 번 실행한다. 추가된 버튼을 직접 누르고, 권한 안내가 나오면 허용한 뒤 **“내일 오전 열 시에 샘플의원 정문에서 만나요”**라고 말한다. 이 코드는 앱에 넣지 않으며 새로고침하면 제거된다.

```js
(() => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  console.info({ secureContext: window.isSecureContext, webSpeech: Boolean(Recognition) });
  if (!window.isSecureContext || !Recognition) return;

  const button = document.createElement("button");
  button.textContent = "한국어 마이크 테스트";
  document.body.prepend(button);

  const recognition = new Recognition();
  recognition.lang = "ko-KR";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onaudiostart = () => console.info("마이크 입력 시작");
  recognition.onresult = (event) => {
    console.info("최종 인식:", event.results[event.resultIndex][0].transcript);
  };
  recognition.onerror = (event) => console.warn("음성 인식 오류:", event.error);
  recognition.onend = () => { button.disabled = false; };
  button.onclick = () => {
    button.disabled = true;
    try {
      recognition.start();
    } catch (error) {
      button.disabled = false;
      console.warn("음성 인식 시작 실패:", error.name);
    }
  };
})();
```

성공 기준: `secureContext`·`webSpeech`가 `true`, 버튼 클릭 후 마이크 입력 시작, 최종 결과에서 **내일·오전 10시·샘플의원 정문**이 전달됨(숫자 표기·띄어쓰기는 무관). Chrome 사이트 설정에서 마이크를 차단한 상태로 다시 눌러 오류도 확인하고 원래 권한으로 복원한다. 권한 오류면 Chrome 사이트 권한과 macOS 개인정보 보호 및 보안 → 마이크의 Chrome 권한을 각각 확인한다. 인식은 Chrome 제공 기능으로 네트워크가 필요할 수 있으며, 개인정보 없는 예문만 사용한다. 실제 앱에서는 A의 훅에 연결하고 권한 거부나 인식 실패 시 텍스트·버튼 입력으로 대체한다.