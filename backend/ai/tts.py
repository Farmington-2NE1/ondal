"""Non-streaming Korean speech synthesis, returning WAV bytes in memory."""

import base64
import binascii
import io
import wave

from . import gemini

_MAX_WAV_BYTES = 8 * 1024 * 1024


def _synthesize(text: str) -> bytes:
    parts = gemini.interact("GEMINI_TTS_MODEL", "gemini-3.8-flash-lite-tts", {
        "input": [{"type": "user_input", "content": [{"type": "text", "text": text}]}],
        "response_format": {"type": "audio"},
        "generation_config": {"speech_config": [{"voice": "Kore"}]},
    }, limit=12 * 1024 * 1024)
    try:
        audio, = (part for part in parts if part.get("type") == "audio")
        if audio.get("mime_type", "audio/wav") != "audio/wav":
            raise ValueError
        wav = base64.b64decode(audio["data"], validate=True)
        if len(wav) > _MAX_WAV_BYTES:
            raise ValueError
        with wave.open(io.BytesIO(wav), "rb") as stream:
            if stream.getnframes() <= 0 or len(stream.readframes(stream.getnframes())) != (
                stream.getnframes() * stream.getnchannels() * stream.getsampwidth()
            ):
                raise ValueError
    except (ValueError, KeyError, TypeError, AttributeError, binascii.Error, wave.Error, EOFError):
        raise gemini.GeminiError("invalid_output") from None
    return wav


async def synthesize_speech(text: str) -> bytes:
    if not isinstance(text, str) or not text.strip() or len(text) > 1000:
        raise ValueError("INVALID_TEXT")
    return await gemini.run(_synthesize, text.strip())