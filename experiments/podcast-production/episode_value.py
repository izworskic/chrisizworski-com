"""Score Freighter Weekly episode evidence offline. Never publish or grant release authority."""
import argparse
import json
import math
from pathlib import Path

from produce import inspect_audio, read_script, sha
from verify_audio import REVISION, alignment, words

WEIGHTS = {
    "listener_value": 30,
    "narration": 25,
    "editorial_accuracy": 20,
    "structure_and_pacing": 15,
    "mix_and_accessibility": 10,
}
VETOES = (
    "claims_and_dates_checked",
    "critical_names_numbers_and_meaning_checked",
    "voice_and_source_rights_checked",
    "transcript_and_metadata_checked",
    "approved_narrator_and_fallback_reviewed",
    "full_episode_listened",
)


def read_small(path, limit):
    if path.is_symlink() or not path.is_file() or not 0 < path.stat().st_size <= limit:
        raise ValueError(f"Missing or invalid {path.name}")
    return path.read_text(encoding="utf-8")


def usable_note(value):
    return isinstance(value, str) and len(value.strip()) >= 15


def review_value(review, binding):
    """Validate evidence shape; an in-band receipt is not reviewer authentication."""
    if not isinstance(review, dict):
        return None, ["No editorial listening receipt"]
    blockers = []
    if review.get("version") != 1 or review.get("binding") != binding:
        blockers.append("Editorial receipt does not bind to these exact episode files")
    if not isinstance(review.get("reviewer"), str) or not review["reviewer"].strip():
        blockers.append("No identified editorial reviewer")
    vetoes = review.get("checks")
    vetoes = vetoes if isinstance(vetoes, dict) else {}
    for check in VETOES:
        entry = vetoes.get(check)
        if not isinstance(entry, dict) or entry.get("pass") is not True or not usable_note(entry.get("evidence")):
            blockers.append(f"Missing or failed editorial check: {check}")

    dims = review.get("dimensions")
    dims = dims if isinstance(dims, dict) else {}
    total = 0
    complete = True
    for key, weight in WEIGHTS.items():
        dim = dims.get(key)
        score = dim.get("score") if isinstance(dim, dict) else None
        if type(score) is not int or not 0 <= score <= 100 or not usable_note(dim.get("evidence")):
            blockers.append(f"No valid evidenced score for {key}")
            complete = False
            continue
        total += score * weight
        if score < 85:
            blockers.append(f"{key} below 85")
    if complete and total < 9000:
        blockers.append("Weighted score below 90")
    return (total / 100 if complete else None), blockers


def evaluate(package, review=None):
    blockers = []
    diagnostics = {}
    binding = {}
    try:
        audio = package / "episode.mp3"
        if audio.is_symlink() or not audio.is_file() or not 0 < audio.stat().st_size <= 20_000_000:
            raise ValueError("Missing or invalid episode.mp3")
        script = package / "script.txt"
        read_small(script, 20_000)
        reference = read_script(script)
        transcript = package / "asr-transcript.txt"
        observed = read_small(transcript, 30_000)
        if not words(observed) or len(words(observed)) > 3000 or len(words(reference)) > 3000:
            raise ValueError("Missing or oversized transcript evidence")
        report = json.loads(read_small(package / "asr-metrics.json", 16_000))
        binding = {"audioSha256": sha(audio), "scriptSha256": sha(script),
                   "asrTranscriptSha256": sha(transcript)}
        measured = alignment(reference, observed)
        if (not isinstance(report, dict)
                or report.get("revision") != REVISION
                or report.get("status") != "MEASURED_NOT_EDITORIALLY_VERIFIED"
                or any(report.get(key) != binding[key] for key in ("audioSha256", "scriptSha256"))
                or any(report.get(key) != measured[key] for key in measured)):
            raise ValueError("ASR evidence does not match the audio, script and transcript")
        media = inspect_audio(audio, len(reference.split()))
        diagnostics = {**media, **measured}
        if not 300 <= media["durationSeconds"] <= 420:
            blockers.append("Not a complete 5–7 minute episode")
        # WER is a triage limit, not a clearance of names, numbers or meaning.
        if measured["editDistance"] * 100 > measured["referenceWords"] * 10:
            blockers.append("ASR error exceeds the provisional 10% screening limit")
        ledger = package / "sources.txt"
        try:
            if not read_small(ledger, 50_000).strip():
                raise ValueError("Source ledger is empty")
            binding["sourceLedgerSha256"] = sha(ledger)
        except ValueError as exc:
            blockers.append(str(exc))
    except Exception as exc:
        blockers.append(f"Package could not be verified: {exc}")
    score, review_blockers = review_value(review, binding)
    blockers.extend(review_blockers)
    return {"contract": "freighter-weekly-episode-value-v1",
            "status": "HOLD" if blockers else "READY_FOR_PUBLISH_REVIEW",
            "score": score, "blockers": blockers, "diagnostics": diagnostics,
            "binding": binding, "publishingAuthorized": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--package", type=Path, required=True)
    parser.add_argument("--review", type=Path)
    parser.add_argument("--require-ready", action="store_true")
    args = parser.parse_args()
    try:
        review = json.loads(read_small(args.review, 50_000)) if args.review else None
        report = evaluate(args.package, review)
    except (OSError, ValueError) as exc:
        report = {"status": "HOLD", "score": None, "blockers": [str(exc)], "publishingAuthorized": False}
    print(json.dumps(report, indent=2, allow_nan=False))
    return 1 if args.require_ready and report["status"] != "READY_FOR_PUBLISH_REVIEW" else 0


if __name__ == "__main__":
    raise SystemExit(main())
