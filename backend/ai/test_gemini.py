import base64
import io
import json
import unittest
import wave
from unittest.mock import Mock, patch
from urllib.error import HTTPError

from . import AIOutputError, clarify_request, parse_request
from .gemini import GeminiError
from .stt import transcribe_audio
from .test_service import COMPLETE, CONTEXT, INCOMPLETE
from .tts import synthesize_speech


def response(part):
    return io.BytesIO(json.dumps({
        "status": "completed", "steps": [{"type": "model_output", "content": [part]}],
    }).encode())


def wav_sample():
    out = io.BytesIO()
    with wave.open(out, "wb") as stream:
        stream.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        stream.writeframes(bytes(480))
    return out.getvalue()


class GeminiAdapterTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.enterContext(patch.dict("os.environ", {"GEMINI_API_KEY": "mock-only"}, clear=True))
        self.open = self.enterContext(patch("backend.ai.gemini.build_opener", return_value=Mock())).return_value.open

    def bodies(self):
        return [json.loads(call.args[0].data) for call in self.open.call_args_list]

    async def test_two_turn_clarification_uses_shared_schema_and_previous_draft(self):
        self.open.side_effect = [response({"type": "text", "text": json.dumps(result)})
                                 for result in (INCOMPLETE, COMPLETE)]
        draft = await parse_request("내일 샘플의원 정문에서 만나 병원에 같이 가 주세요", CONTEXT)
        final = await clarify_request(draft, "내일 오전 10시요", CONTEXT)
        self.assertEqual(draft, INCOMPLETE)
        self.assertEqual(final, COMPLETE)
        self.assertEqual(self.open.call_count, 2)
        first, second = self.bodies()
        self.assertEqual(first["model"], "gemini-3.5-flash-lite")
        self.assertFalse(first["store"])
        self.assertEqual(set(first["response_format"]["schema"]["required"]), set(COMPLETE))
        self.assertEqual(json.loads(second["input"])["prev_request"], draft)
        self.assertEqual(json.loads(second["input"])["reply_text"], "내일 오전 10시요")

    async def test_invalid_structure_does_not_bypass_shared_validation(self):
        self.open.return_value = response({"type": "text", "text": json.dumps(dict(COMPLETE, status="waiting"))})
        with self.assertRaises(AIOutputError):
            await parse_request("같이 가요", CONTEXT)
        self.open.assert_called_once()

    async def test_audio_modules_use_separate_models_and_validate_output(self):
        audio = wav_sample()
        self.open.side_effect = [response({"type": "text", "text": "안녕하세요"}), response({
            "type": "audio", "mime_type": "audio/wav", "data": base64.b64encode(audio).decode(),
        })]
        self.assertEqual(await transcribe_audio(audio, "audio/wav"), "안녕하세요")
        self.assertEqual(await synthesize_speech("안녕하세요"), audio)
        stt, tts = self.bodies()
        self.assertEqual(stt["model"], "gemini-transcribe-1")
        self.assertEqual(stt["generation_config"]["transcription_config"]["language_codes"], ["ko-KR"])
        self.assertEqual(base64.b64decode(stt["input"][0]["data"]), audio)
        self.assertEqual(tts["model"], "gemini-3.8-flash-lite-tts")
        self.assertEqual(tts["response_format"], {"type": "audio"})

    async def test_quota_and_outage_have_no_retry_or_fallback(self):
        for code, reason in ((429, "quota"), (503, "unavailable")):
            with self.subTest(code=code):
                self.open.reset_mock()
                self.open.side_effect = HTTPError("", code, "private details", {}, io.BytesIO())
                with self.assertRaises(AIOutputError) as error:
                    await parse_request("같이 가요", CONTEXT)
                self.assertEqual(error.exception.reason, reason)
                self.open.assert_called_once()

    async def test_rejects_invalid_audio_input_and_output(self):
        with self.assertRaisesRegex(ValueError, "INVALID_AUDIO"):
            await transcribe_audio(b"not wav", "audio/wav")
        self.open.assert_not_called()
        self.open.return_value = response({"type": "audio", "data": base64.b64encode(b"not wav").decode()})
        with self.assertRaisesRegex(GeminiError, "invalid_output"):
            await synthesize_speech("안녕하세요")