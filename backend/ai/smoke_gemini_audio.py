"""Live Gemini audio smoke test with a prerecorded, non-sensitive WAV sample."""

import argparse
import asyncio
import os
from pathlib import Path

from .gemini import GeminiError
from .stt import MAX_AUDIO_BYTES, transcribe_audio
from .tts import synthesize_speech


async def main(sample: Path) -> None:
    if not os.getenv("GEMINI_API_KEY", "").strip():
        raise SystemExit("미실행: GEMINI_API_KEY가 설정되지 않았습니다.")
    with sample.open("rb") as stream:
        audio = stream.read(MAX_AUDIO_BYTES + 1)

    failures = []
    try:
        transcript = await transcribe_audio(audio, "audio/wav")
        if "안녕" not in transcript:
            raise GeminiError("unexpected_transcript")
    except (GeminiError, ValueError) as exc:
        failures.append(f"STT 실패: {exc}")
    else:
        print("STT 통과: 한국어 인사말 인식.", flush=True)

    try:
        await synthesize_speech("안녕하세요. 샘플 음성입니다.")
    except GeminiError as exc:
        failures.append(f"TTS 실패: {exc}")
    else:
        print("TTS 통과: 비어 있지 않은 WAV 응답.")
    if failures:
        raise SystemExit("\n".join(failures))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sample", type=Path, help="WAV of a synthetic Korean '안녕하세요' sample")
    asyncio.run(main(parser.parse_args().sample))