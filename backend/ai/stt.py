"""Korean transcription of short clips, without local or remote file uploads."""

import base64

from . import gemini

MAX_AUDIO_BYTES = 2 * 1024 * 1024
_FORMATS = {"audio/wav", "audio/webm", "audio/ogg"}


def _transcribe(audio: bytes, mime_type: str) -> str:
    return gemini.output_text(gemini.interact("GEMINI_STT_MODEL", "gemini-transcribe-1", {
        "input": [{"type": "audio", "mime_type": mime_type, "data": base64.b64encode(audio).decode("ascii")}],
        "generation_config": {"transcription_config": {"language_codes": ["ko-KR"]}},
    }))


async def transcribe_audio(audio: bytes, mime_type: str) -> str:
    mime_type = mime_type.split(";", 1)[0].strip().lower()
    if not isinstance(audio, bytes) or not 0 < len(audio) <= MAX_AUDIO_BYTES or mime_type not in _FORMATS:
        raise ValueError("INVALID_AUDIO")
    signatures = {
        "audio/wav": audio[:4] == b"RIFF" and audio[8:12] == b"WAVE",
        "audio/webm": audio.startswith(b"\x1a\x45\xdf\xa3"),
        "audio/ogg": audio.startswith(b"OggS"),
    }
    if not signatures[mime_type]:
        raise ValueError("INVALID_AUDIO")
    transcript = await gemini.run(_transcribe, audio, mime_type)
    if len(transcript) > 2000:
        raise gemini.GeminiError("invalid_output")
    return transcript