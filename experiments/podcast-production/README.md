# Podcast production engine — offline pilot

Status: EXPERIMENT, not release-approved. This isolates the missing narration step following removal of Muse. The existing Freighter Weekly publisher and its complete archive (PR #2205) remain authoritative and untouched.

## Technology fit

ChatGPT drafts a sourced script; Python orchestrates; Kokoro-82M provides neural narration via ONNX Runtime's compiled CPU kernels; FFmpeg handles normalization, MP3 and decoding. No custom C++ unless a measured CPU bottleneck warrants it. No API keys, hosted inference, public endpoint, cron, storage service, repository model weights, or production writes. The standard public GitHub Actions runner is used only for this bounded benchmark; no new paid service. Runner timeout 20 minutes, one job per relevant change, artifacts expire after three days, explicit read-only token, no persisted checkout credentials.

## Model ledger

- Original [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), Apache-2.0; [original model revision](https://huggingface.co/hexgrad/Kokoro-82M/tree/f3ff3571791e39611d31c381e3a41a3af07b4987) is a reference, not a proven conversion lineage for the ONNX assets.
- Runtime [kokoro-onnx 0.4.9](https://pypi.org/project/kokoro-onnx/0.4.9/) with [upstream ONNX release model-files-v1.1](https://github.com/thewh1teagle/kokoro-onnx/releases/expanded_assets/model-files-v1.1). Full model, int8 challenger and voice bank pinned by upstream published SHA-256 in both workflow and CLI. Models are ONNX files; voice bank is upstream NumPy archive, not arbitrary user-uploaded voice or cloned identity. Verify commercial-use and conversion lineage before production, as well as lock/review the full runtime dependency graph. Pilot packages are isolated and not deployed.
- [ResembleAI/chatterbox-nano](https://huggingface.co/ResembleAI/chatterbox-nano) (MIT) is a separate model challenger, not yet run; avoid voice cloning. Full and int8 Kokoro are precision variants, not two independent model families.

## Reproduce

The workflow compares eSpeak (offline baseline), Kokoro full and int8 on the same held-out 190-word rehearsal. Download the workflow artifact and listen blind. The CLI can also run locally with FFmpeg, eSpeak, Python 3.11 and, for the neural backend only, checksum-verified model files and kokoro-onnx/soundfile installed. It rejects empty/oversized scripts, changed chunks, bad model checksums, failed synthesis, silent or implausible audio, and existing output directories. No fallback narrator. It produces exactly one MP3, original script.txt and metrics.json. Audio must decode in full and meet pilot duration/size/level sanity checks; these do not prove spoken accuracy.

## Acceptance before production

White hat: compare same words and actual runtime, size, duration, audible quality. Black hat: corrupt model/empty script/missing voice, interrupted synthesis, silent audio, wrong pronunciation (Soo, Mackinac, Saginaw, Tregurtha), no accidental publication. Red hat: listen for fatigue and natural pacing on phone; confirm costs, stable voice, and accessible transcript. Score listener naturalness, intelligibility, pronunciation and consistency on a 1–5 scale, compare candidates blind, reject material omissions or name errors. Add separate model challenger and offline ASR comparison (e.g. licensed pinned Whisper) before selecting narrator. Require actual full-length 5–7 minute pilot, measured transcript alignment, dated source ledger, metadata and explicit editorial acceptance. Neither decoder checks nor a green workflow equal listener or transcript acceptance. No production integration or automation prompt replacement until qualified. Then pass validated package to existing scripts/freighter-weekly-auto-publish.mjs, preserve all old episodes and use one scoped PR and current release gates.

This phase changes no page or visitor interaction. Experience OS listener quality and Product Engineering OS evidence apply; change-intake reviewed main and open PRs. No current model performance or acceptance claim. No separate premium review requested.
