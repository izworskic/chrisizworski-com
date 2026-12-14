"""Offline ASR measurement; never grants publication approval."""
import argparse
import hashlib
import json
import re
import subprocess
import unicodedata
from pathlib import Path

MODEL_SHA = "2a166925539a16005f14ff328359f9b9adb9dc4fb631bb3b227526862e93e2ef"
REVISION = "3d3d5dee26484f91867d81cb899cfcf72b96be6c"

def words(text):
    return re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKC", text).casefold())

def alignment(reference, observed):
    a, b = words(reference), words(observed)
    if not a:
        raise ValueError("empty reference")
    # Exact word-level Levenshtein distance, with linear memory.
    row = list(range(len(b) + 1))
    for i, expected in enumerate(a, 1):
        nxt = [i]
        for j, actual in enumerate(b, 1):
            nxt.append(min(row[j] + 1, nxt[-1] + 1,
                            row[j-1] + (expected != actual)))
        row = nxt
    return {"referenceWords": len(a), "observedWords": len(b),
            "editDistance": row[-1], "wordErrorRate": round(row[-1] / len(a), 4)}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--candidate", action="append", choices=("baseline", "kokoro-full", "kokoro-int8", "weekly"))
    args = parser.parse_args()
    for f in ("model.bin", "config.json", "tokenizer.json", "vocabulary.txt"):
        if not (args.model / f).is_file():
            raise ValueError("incomplete local ASR model")
    with (args.model / "model.bin").open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != MODEL_SHA:
            raise ValueError("ASR model checksum mismatch")
    import numpy as np
    from faster_whisper import WhisperModel
    model = WhisperModel(str(args.model), device="cpu", compute_type="int8",
                         cpu_threads=2, local_files_only=True)
    for name in args.candidate or ("baseline", "kokoro-full", "kokoro-int8"):
        package = args.root / name
        reference = (package / "script.txt").read_text(encoding="utf-8")
        pcm = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i",
                              str(package / "episode.mp3"), "-ar", "16000", "-ac", "1",
                              "-f", "f32le", "-"], check=True, capture_output=True, timeout=90).stdout
        segments, _ = model.transcribe(np.frombuffer(pcm, dtype="<f4").copy(), language="en",
                                       beam_size=5, temperature=0.0,
                                       condition_on_previous_text=False, vad_filter=False)
        observed = " ".join(s.text.strip() for s in segments)
        report = alignment(reference, observed)
        report.update({"model": "Systran/faster-whisper-base.en", "revision": REVISION,
                       "status": "MEASURED_NOT_EDITORIALLY_VERIFIED",
                       "audioSha256": hashlib.sha256((package / "episode.mp3").read_bytes()).hexdigest(),
                       "scriptSha256": hashlib.sha256((package / "script.txt").read_bytes()).hexdigest()})
        (package / "asr-transcript.txt").write_text(observed + "\n", encoding="utf-8")
        (package / "asr-metrics.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(name, json.dumps(report))

if __name__ == "__main__":
    main()
