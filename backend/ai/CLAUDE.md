# AI·PM D 지침 — 브라우저 음성 + 백엔드 외부 LLM

현재는문서준비이며서비스코드/실제호출/키설정/기존코드이전금지. 대회시작후팀장승인범위에서루트→team_tasks→ai_pipeline/common/API/ai_result.schema를읽는다.

STT=브라우저SpeechRecognition, TTS=브라우저speechSynthesis로확정. A가훅코드를소유하고D는안내문장·실기기·오류흐름을협업한다. 서버STT/TTS/오디오저장/재생API를만들지않는다. LLM만backend/ai에서외부API를호출,제공자/모델/키·예산은팀장이추후결정한다.

G0에표준JSON3개·키사용가능여부·브라우저음성. G1에서parse/clarify/지원불가/10초/12필드와A연결. 5개smoke먼저,30개정답셋완결은G3~R. 추천XAI는C의규칙기반이며LLM/RAG/학습/다중모델라우팅을추가하지않는다.

D는backend/ai/**·AI tests를소유한다. G1이안정되면센터pages/center/**와api/center.ts·공공CSV내용을맡아B의부하를나눈다. G2센터등록/대리요청,G4지도/시설/KPI,R통합·발표. AI가아직끊기면센터개발보다G1복구가먼저다. C의DB/라우트·A/B공유소스는무단수정하지않는다.

C가권한확인한context(server now/timezone/home/카테고리)로parse_request/clarify_request를호출한다. D는검증된12필드또는명시예외만반환,DB쓰기/세션/요청확정/지수계산은하지않는다. 보완시기존값유지,지원범위재검증. status필드추가금지. 의료행위/금전대리등불가요청을다른카테고리로위장하지않는다.

전체LLM10초·자동외부재호출0·사용자재시도상한·3회미해결버튼. 제공자없음/오류는503,명시DEMO_AI_FALLBACK만mock표시. raw출력/전화/주소/건강/토큰/키를로그로남기지않는다. jsonschema와날짜/누락/지원의미검증을분리한다.

실측전정확도/비용/속도를발표하지않는다. 11.5시간부터새기능을멈추고통합·발표를보장한다. 팀장예산·모델결정외기술구조를다시논쟁하지않는다. commit/push/merge/rebase/reset은팀장이직접한다.

센터 UI 작업을 시작할 때 frontend/CLAUDE.md와 frontend_api_mapping.md의 센터 항목도 읽어라. 센터 파일은 D 단독 소유다.
