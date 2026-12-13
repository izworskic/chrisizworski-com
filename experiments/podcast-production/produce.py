"""Offline narration pilot. No network, publishing, or automatic fallback."""
import argparse
import hashlib
import json
import math
import re
import shutil
import subprocess
import tempfile
import textwrap
import time
from pathlib import Path

MODEL_SHA = "beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a"
VOICE_SHA = "bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d"
INT8_SHA = "ae315a79b623f244700e4afb9246c46a26066782e049ba174bf3ba433970ee9c"

def run(args, timeout=180):
    return subprocess.run([str(a) for a in args], check=True, capture_output=True,
                          text=True, timeout=timeout)

def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def read_script(path):
    if not path.is_file() or not 0 < path.stat().st_size <= 20000:
        raise ValueError("script must be a nonempty UTF-8 file of at most 20 KB")
    text = path.read_text(encoding="utf-8").strip()
    if not text or any(ord(c) < 32 and c not in "\n\r\t" for c in text):
        raise ValueError("empty script or unsupported control characters")
    return text

def chunks(text):
    # Whitespace normalization only; never silently drop words.
    result = []
    for paragraph in re.split(r"\n\s*\n", text):
        result.extend(textwrap.wrap(" ".join(paragraph.split()), width=300,
                                   break_long_words=False, break_on_hyphens=False))
    if " ".join(" ".join(result).split()) != " ".join(text.split()):
        raise ValueError("chunking changed script words")
    if not result or max(map(len, result)) > 500:
        raise ValueError("script cannot be safely divided into speech chunks")
    return result

def check_asset(path, expected):
    if path is None or not path.is_file() or sha(path) != expected:
        raise ValueError("missing model asset or SHA-256 mismatch")

def synthesize(args, text, work):
    parts = chunks(text)
    files = []
    if args.backend == "kokoro":
        check_asset(args.model, INT8_SHA if args.quantized else MODEL_SHA)
        check_asset(args.voices, VOICE_SHA)
        import numpy as np
        import soundfile as sf
        from kokoro_onnx import Kokoro
        model = Kokoro(str(args.model), str(args.voices))
    for i, part in enumerate(parts):
        raw = work / f"raw-{i:03d}.wav"
        if args.backend == "espeak":
            subprocess.run(["espeak", "-v", "en-us", "-s", "155", "-w", str(raw), "--stdin"],
                           input=part, text=True, check=True, capture_output=True, timeout=60)
        else:
            audio, rate = model.create(part, voice=args.voice, speed=1.0, lang="en-us")
            if rate != 24000 or len(audio) == 0 or not np.isfinite(audio).all():
                raise ValueError("invalid neural audio segment")
            if float(np.max(np.abs(audio))) < 0.001:
                raise ValueError("silent neural audio segment")
            sf.write(raw, audio, rate)
        pcm = work / f"part-{i:03d}.wav"
        run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", raw,
             "-af", "apad=pad_dur=0.18", "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", pcm])
        files.append(pcm)
    listing = work / "concat.txt"
    listing.write_text("".join("file '" + p.name + "'\n" for p in files), encoding="utf-8")
    output = work / "episode.mp3"
    run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "concat", "-safe", "1",
         "-i", listing, "-af", "loudnorm=I=-19:TP=-2:LRA=7",
         "-ar", "24000", "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", output])
    return output

def inspect_audio(path, words):
    # A container header alone is not a decoding or silence check.
    probe = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format",
                            "-of", "json", path]).stdout)
    streams = probe["streams"]
    duration = float(probe["format"]["duration"])
    if (len(streams) != 1 or streams[0].get("codec_name") != "mp3"
            or not math.isfinite(duration) or duration <= 0
            or not 0 < path.stat().st_size < 25 * 1024 * 1024):
        raise ValueError("invalid MP3 format, length, or size")
    if not 70 <= words * 60 / duration <= 230:
        raise ValueError("implausible speech rate; possible missing or repeated material")
    levels = run(["ffmpeg", "-nostdin", "-v", "info", "-xerror", "-i", path,
                  "-af", "volumedetect", "-f", "null", "-"]).stderr
    peak = re.search(r"max_volume:\s*(-?[\d.]+) dB", levels)
    mean = re.search(r"mean_volume:\s*(-?[\d.]+) dB", levels)
    if not peak or not mean or not -40 < float(mean[1]) < -5 or not -35 < float(peak[1]) <= 0:
        raise ValueError("audio is silent or outside pilot level bounds")
    return {"durationSeconds": round(duration, 3), "bytes": path.stat().st_size,
            "wordsPerMinute": round(words * 60 / duration, 1),
            "meanDb": float(mean[1]), "peakDb": float(peak[1]), "sha256": sha(path)}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--script", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True, help="New private pilot output directory")
    parser.add_argument("--backend", choices=["espeak", "kokoro"], required=True)
    parser.add_argument("--model", type=Path)
    parser.add_argument("--voices", type=Path)
    parser.add_argument("--voice", choices=["am_michael", "af_heart"], default="am_michael")
    parser.add_argument("--quantized", action="store_true")
    args = parser.parse_args()
    if args.output.exists():
        parser.error("output already exists; refusing overwrite")
    text = read_script(args.script)
    started = time.monotonic()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".podcast-", dir=args.output.parent) as tmp:
        work = Path(tmp)
        mp3 = synthesize(args, text, work)
        metrics = inspect_audio(mp3, len(text.split()))
        metrics.update({"backend": args.backend, "voice": args.voice if args.backend == "kokoro" else "en-us",
                        "modelSha256": (INT8_SHA if args.quantized else MODEL_SHA) if args.backend == "kokoro" else None,
                        "voiceBankSha256": VOICE_SHA if args.backend == "kokoro" else None,
                        "elapsedSeconds": round(time.monotonic() - started, 3),
                        "scriptSha256": sha(args.script), "status": "PILOT_ONLY",
                        "transcriptMatch": "NOT_VERIFIED", "listenerAcceptance": "NOT_VERIFIED"})
        package = work / "package"
        package.mkdir()
        shutil.copyfile(mp3, package / "episode.mp3")
        shutil.copyfile(args.script, package / "script.txt")
        (package / "metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
        # Never write into website paths; expose a completed package only after checks.
        package.rename(args.output)
    print(json.dumps(metrics, indent=2))

if __name__ == "__main__":
    main()
