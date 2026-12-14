# Podcast production engine — offline pilot

Status: EXPERIMENT, not release-approved. This isolates the missing narration step following removal of Muse. The existing Freighter Weekly publisher and its complete archive (PR #2205) remain authoritative and untouched.

## Technology fit

ChatGPT drafts a sourced script; Python orchestrates; Kokoro-82M provides neural narration via ONNX Runtime's compiled CPU kernels; FFmpeg handles normalization, MP3 and decoding. No custom C++ unless a measured CPU bottleneck warrants it. No API keys, hosted inference, public endpoint, cron, storage service, repository model weights, or production writes. The standard public GitHub Actions runner is used only for this bounded benchmark; no new paid service. Runner timeout 20 minutes, one job per relevant change, artifacts expire after three days, explicit read-only token, no persisted checkout credentials.

## Model ledger

- Original [hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), Apache-2.0; [original model revision](https://huggingface.co/hexgrad/Kokoro-82M/tree/f3ff3571791e39611d31c381e3a41a3af07b4987) is a reference, not a proven conversion lineage for the ONNX assets.
- Runtime [kokoro-onnx 0.6.1](https://pypi.org/project/kokoro-onnx/0.6.1/) with [upstream ONNX release model-files-v1.1](https://github.com/thewh1teagle/kokoro-onnx/releases/expanded_assets/model-files-v1.1). Full model, int8 challenger and voice bank pinned by upstream published SHA-256 in both workflow and CLI. Models are ONNX files; voice bank is upstream NumPy archive, not arbitrary user-uploaded voice or cloned identity. Verify commercial-use and conversion lineage before production, as well as lock/review the full runtime dependency graph. Pilot packages are isolated and not deployed.
- [ResembleAI/chatterbox-nano](https://huggingface.co/ResembleAI/chatterbox-nano) (MIT) is a separate model challenger, not yet run; avoid voice cloning. Full and int8 Kokoro are precision variants, not two independent model families.

## Reproduce

The workflow compares eSpeak (offline baseline), Kokoro full and int8 on the same held-out 190-word rehearsal. Download the workflow artifact and listen blind. The CLI can also run locally with FFmpeg, eSpeak, Python 3.11 and, for the neural backend only, checksum-verified model files and kokoro-onnx/soundfile installed. It rejects empty/oversized scripts, changed chunks, bad model checksums, failed synthesis, silent or implausible audio, and existing output directories. No fallback narrator. It produces exactly one MP3, original script.txt and metrics.json. Audio must decode in full and meet pilot duration/size/level sanity checks; these do not prove spoken accuracy.

## Acceptance before production

White hat: compare same words and actual runtime, size, duration, audible quality. Black hat: corrupt model/empty script/missing voice, interrupted synthesis, silent audio, wrong pronunciation (Soo, Mackinac, Saginaw, Tregurtha), no accidental publication. Red hat: listen for fatigue and natural pacing on phone; confirm costs, stable voice, and accessible transcript. Score listener naturalness, intelligibility, pronunciation and consistency on a 1–5 scale, compare candidates blind, reject material omissions or name errors. Add separate model challenger and offline ASR comparison (e.g. licensed pinned Whisper) before selecting narrator. Require actual full-length 5–7 minute pilot, measured transcript alignment, dated source ledger, metadata and explicit editorial acceptance. Neither decoder checks nor a green workflow equal listener or transcript acceptance. No production integration or automation prompt replacement until qualified. Then pass validated package to existing scripts/freighter-weekly-auto-publish.mjs, preserve all old episodes and use one scoped PR and current release gates.

This phase changes no page or visitor interaction. Experience OS listener quality and Product Engineering OS evidence apply; change-intake reviewed main and open PRs. No current model performance or acceptance claim. No separate premium review requested.

## Open-source research and repair — 2026-12-13

The first exact-head [pilot run](https://github.com/izworskic/chrisizworski-com/actions/runs/49122557032) generated the eSpeak baseline (79.095 seconds, 1.819 seconds elapsed), verified model checksums and failed at neural inference with int32 versus float ONNX input. Upstream [issue #211](https://github.com/thewh1teagle/kokoro-onnx/issues/211) describes this failure class. Upstream [session code](https://github.com/thewh1teagle/kokoro-onnx/blob/main/src/kokoro_onnx/session.py) now reads graph-declared input types. Test pinned 0.6.1 on the same weights, not a hand-written tensor cast or a model download change; success remains unverified until CI. CPU explicitly selected.

| Candidate | License as declared by upstream | Disposition |
|---|---|---|
| [Kokoro ONNX](https://github.com/thewh1teagle/kokoro-onnx) / [weights](https://huggingface.co/hexgrad/Kokoro-82M) | MIT runtime / Apache-2.0 model | EXPERIMENT: full vs int8, same script |
| [KittenTTS Mini 0.8](https://huggingface.co/KittenML/kitten-tts-mini-0.8) / [code](https://github.com/KittenML/KittenTTS) | Apache-2.0 | EXPERIMENT NEXT: independent 80M model, ~79 MB; pin revision and inspect voice and runtime provenance before executing |
| [Chatterbox Nano](https://huggingface.co/ResembleAI/chatterbox-nano) | MIT model | Reserve challenger; 110M, upstream CPU claim unverified locally; use built-in voice, no cloning |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Apache-2.0 code | Alternate native offline runtime if Kokoro wrapper fails; not an independent model |
| [faster-whisper](https://github.com/SYSTRAN/faster-whisper) / [base.en weights](https://huggingface.co/Systran/faster-whisper-base.en/tree/3d3d5dee26484f91867d81cb899cfcf72b96be6c) | MIT code/model | EXPERIMENT: CPU int8, revision-pinned CTranslate2 model, checksum verified, no transcript prompt |

No hosted API, free-tier inference account, paid GPU, or remote execution service is required by these code libraries. CI compute has finite quota; use existing runner, no additional scheduled job. All downloads are for isolated pilot use only. No production rights or dependency-lock acceptance implied.

The ASR pass transcribes the actual MP3 without giving it the expected words, computes word-level edit distance and saves the raw transcript and hashes. ASR can itself misrecognize vessel names, punctuation, or numbers; metrics are diagnostic, never a release authorization. An actual audio listen, independent model comparison, and complete full-length pilot remain required. No production writes.

## Episode value function and publication boundary

The goal is one Great Lakes story that changes how a listener understands or plans a freighter outing, not a weekly MP3 quota. Open with the most useful, verified change within the first 30 seconds, explain why it matters in plain English, and end with one worthwhile viewing or follow-up decision. Attribute schedule or position claims and say what could change. No unsupported ETA, recycled filler, manufactured eyewitness detail or unlicensed audio.

Score the actual exported episode with specific evidence (use timestamps for sound, references for facts), not the draft script alone:

| Dimension | Weight | A 90-level result |
|---|---:|---|
| Listener value | 30% | Timely, specific Great Lakes story with a concrete takeaway that a generic recap misses |
| Narration | 25% | Natural, easy to follow on a phone; names, numbers and pronunciation sound right |
| Editorial accuracy | 20% | Dates, vessel details and claims trace to primary evidence; uncertainty survives narration |
| Structure and pacing | 15% | Useful opening, clear transitions, no padded middle, useful close |
| Mix and accessibility | 10% | Clean, consistent, comfortable audio; accurate accessible transcript and episode metadata |

The provisional thresholds are **90 overall and 85 in every dimension**, with no rounding up or compensation for vetoes. Before approving a narrator, compare it blind against eSpeak and a distinct offline model on the same text, checking Soo, Mackinac, Saginaw, Tregurtha and spoken numbers. For each episode, check the full 5–7 minutes, material facts against the dated claim/source ledger, critical speech and meaning against the audio, voice and source rights, transcript and metadata, and approved narrator/no silent fallback. Note which baseline and distinct model justified narrator approval. Use the 10% offline ASR limit as a conservative pilot screen, not as evidence that a rare name or a single vessel/date/number was correct. Calibrate the numeric thresholds after real listener evidence, not to force the pilot through.

The read-only evaluator recalculates ASR alignment from the transcript and decodes the MP3 again. Every pilot candidate gets an `episode-value.json` in the existing run artifact. Short or unreviewed pilots show `HOLD`, which is expected and does not fail the narration benchmark. To block a release rehearsal on insufficient evidence, run:

```sh
python experiments/podcast-production/episode_value.py --package /path/to/episode \
  --review /path/to/editorial-review.json --require-ready
```

A package contains `episode.mp3`, `script.txt`, `asr-transcript.txt`, `asr-metrics.json`, and `sources.txt` (dated claim-by-claim ledger with source URLs, dates and supported wording). The authorized editorial reviewer records `version: 1`, `reviewer`, and the exact `binding` object printed by the evaluator, plus every `VETOES` key in `checks` as `{pass, evidence}` and every `WEIGHTS` key in `dimensions` as `{score, evidence}`. Hold or revise episodes that fail; keep the last good episode visible rather than publishing filler.

A passing result means **READY_FOR_PUBLISH_REVIEW**, never publish permission. The JSON receipt and ASR files are evidence, not authenticated authorization. Use the read-only run's trusted artifact provenance and verify the actual reviewer and exact bytes out of band before the existing publisher can consume an episode. Do not give the pilot write credentials, point the publisher at its raw artifacts or embed its text in shell commands. The existing archive, schedule and publisher are untouched in this PR.

## Weekly repository automation

After merge, the existing narration workflow wakes Mondays at **14:20 UTC**. The PR trigger still tests the rehearsal. Use **Actions → Freighter Weekly preview and narration pilot → Run workflow → weekly** for a manual rehearsal of the weekly path once the workflow is on the default branch. Audio is a three-day GitHub Actions artifact, not a live episode or a private file store.

- **No added API charges by default.** Give the workflow a public editorial script in `data/freighter-weekly/drafts/current.json`, with `weekOf` (Monday in Detroit, `YYYY-MM-DD`), `title`, `description`, `script` (650–1050 words), and `sources` (dated source ledger with HTTPS references). A missing or stale draft skips audio and preserves the existing episode. Do not commit private scripts or notes.
- **Unattended writing is optional.** Only after the owner approves separate API billing, set the repository variables `FREIGHTER_WEEKLY_API_ENABLED=true` and `FREIGHTER_OPENAI_MODEL` to the approved model, and add the scoped `FREIGHTER_OPENAI_API_KEY` Actions secret. The owning repository’s main-only schedule/manual run can make one bounded Responses API call if there is no current committed draft. Pull requests never receive or use the key. No fresh matching evidence means no episode. The current sources are the Seaway and Duluth Port Authority public feeds; they are not comprehensive AIS or port coverage. Only small dated excerpts and no user data go to the model, with storage disabled. See [Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create).
- **Review-only.** Kokoro renders one weekly candidate; offline ASR and the value function add evidence. The job has a read-only token, no Vercel changes and no path to the publisher. Follow the exact-file listening and fact-check gates above before an owner-authorized publisher handoff. Leave the last good episode live if a week is missed or the proposed episode is weak. Turning off API drafting does not affect the committed-script path.

Cost and rollback: reuse the current Actions workflow, standard CPU runner and checksum-verified model assets; one additional scheduled run per week, one CPU render only when there is a draft, no new Vercel function/build configuration, archive mutation, external subscription, or automatic content release. Disable the workflow schedule or revert this scoped change to stop it.


### Script preflight before any narration

An edition needs a primary signal dated within eight days and newer than the last published edition. Input JSON also carries `signalDate` (ISO date that appears in the ledger), `weeklySignal` (the actual opening line about what changed) and `listenerDecision` (the action or watch/wait choice spoken near the end). The automatic writer gets season-specific context and the last four archived episode titles/descriptions so it can avoid telling listeners the same story. No sufficiently new source or materially repeated synopsis means no render. These checks are structural: an editor still judges whether the signal is genuinely new, interesting, locally useful and faithful to source evidence before issuing a score of 90+.
