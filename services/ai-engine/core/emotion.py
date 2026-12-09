"""Speech emotion over a recording, per candidate segment and overall.

The model costs about 0.4 s of CPU per second of audio, so it doesn't hear every second
(docs/ai-hiring/21-performance.md §9). Each answer is cut into short windows (4 s, about the
length of the clips the model learned from) and, when an interview has more audio than
EMOTION_MAX_AUDIO_SEC, an evenly spread sample of those windows is analysed: every answer gets
at least one, longer answers proportionally more. Window probabilities are averaged per answer,
and answers are weighted by their full duration, so the overall picture is the same in expectation.
"""
import math

import numpy as np

from core import config
from core.media import slice_ms

MIN_CHUNK_SEC = 0.4


def window_starts(length: int, sr: int, window_sec: float, limit: int | None = None) -> list[int]:
    """Start sample of each window over `length` samples; at most `limit`, spread evenly."""
    window = max(1, int(window_sec * sr))
    starts = list(range(0, length, window))
    # A tail shorter than MIN_CHUNK_SEC is too short to classify
    starts = [s for s in starts if length - s >= int(MIN_CHUNK_SEC * sr)]
    if limit is not None and 0 < limit < len(starts):
        picks = np.linspace(0, len(starts) - 1, num=limit)
        starts = [starts[int(round(i))] for i in picks]
    return starts


def segment_probs(waveform: np.ndarray, sr: int, predict, max_windows: int | None = None,
                  window_sec: float | None = None) -> tuple[np.ndarray, list] | None:
    """Average class probabilities over the segment's windows. None if the audio is too short."""
    window_sec = window_sec or config.EMOTION_WINDOW_SEC
    if len(waveform) < int(MIN_CHUNK_SEC * sr):
        return None
    window = int(window_sec * sr)
    probs, labels = [], None
    for start in window_starts(len(waveform), sr, window_sec, max_windows):
        p, labels = predict(waveform[start:start + window], sr)
        probs.append(p)
    if not probs:
        return None
    return np.mean(probs, axis=0), labels


def window_budget(durations_sec: list[float], max_audio_sec: float, window_sec: float) -> list[int | None]:
    """Windows each segment may use: None (no limit) when everything fits, else a share ≥ 1 by duration."""
    needed = [max(1, math.ceil(d / window_sec)) for d in durations_sec]
    total_allowed = int(max_audio_sec // window_sec) if max_audio_sec > 0 else 0
    if total_allowed <= 0 or sum(needed) <= total_allowed:
        return [None] * len(durations_sec)
    total = sum(durations_sec) or 1.0
    return [max(1, min(n, int(total_allowed * d / total))) for n, d in zip(needed, durations_sec, strict=True)]


def analyze(y: np.ndarray, sr: int, predict, segments: list | None = None,
            max_audio_sec: float | None = None, window_sec: float | None = None) -> dict:
    """segments: [{id, startMs, endMs}]; without segments the whole recording is one segment."""
    max_audio_sec = config.EMOTION_MAX_AUDIO_SEC if max_audio_sec is None else max_audio_sec
    window_sec = window_sec or config.EMOTION_WINDOW_SEC
    spans = segments or [{"id": None, "startMs": 0, "endMs": int(len(y) * 1000 / sr)}]
    pieces = [slice_ms(y, sr, seg["startMs"], seg["endMs"]) for seg in spans]
    budget = window_budget([len(p) / sr for p in pieces], max_audio_sec, window_sec)
    per_segment, weighted, total_weight, labels = [], None, 0.0, None

    for seg, piece, limit in zip(spans, pieces, budget, strict=True):
        result = segment_probs(piece, sr, predict, max_windows=limit, window_sec=window_sec)
        if result is None:
            per_segment.append({"id": seg.get("id"), "emotion": None, "confidence": None})
            continue
        probs, labels = np.asarray(result[0], dtype=float), result[1]
        top = int(np.argmax(probs))
        per_segment.append({"id": seg.get("id"), "emotion": labels[top], "confidence": round(float(probs[top]), 4)})
        weight = len(piece) / sr
        weighted = probs * weight if weighted is None else weighted + probs * weight
        total_weight += weight

    if weighted is None or total_weight <= 0:
        return {"dominant": None, "distribution": {}, "confidenceAvg": None, "segments": per_segment}

    mean = weighted / total_weight
    confidences = [s["confidence"] for s in per_segment if s["confidence"] is not None]
    return {
        "dominant": labels[int(np.argmax(mean))],
        "distribution": {label: round(float(p), 4) for label, p in zip(labels, mean, strict=True)},
        "confidenceAvg": round(float(np.mean(confidences)), 4),
        "segments": per_segment if segments else [],
    }
