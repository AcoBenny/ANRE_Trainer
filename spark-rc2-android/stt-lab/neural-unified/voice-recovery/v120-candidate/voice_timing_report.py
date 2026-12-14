#!/usr/bin/env python3
"""Summarize only SPARKVoiceTiming records; no audio or recognized text."""
import argparse
import json
import math
import re
import statistics
from pathlib import Path

TAG = re.compile(r'SPARKVoiceTiming\s*(?:\(\s*\d+\s*\))?\s*:\s*(tts|stt)\s+id=(?:nv|hf)-[0-9-]+\s+(.*)$')
FIELD = re.compile(r'\b([a-z_]+)=([0-9]+|true|false)(?=\s|$)')


def summarize(lines):
    data = {}
    accepted = 0
    for line in lines:
        match = TAG.search(line)
        if not match:
            continue
        domain, payload = match.groups()
        values = dict(FIELD.findall(payload))
        keys = []
        group = domain
        if domain == 'tts':
            if 'stage=audio-ready ' in payload:
                group = 'tts.cache' if values.get('cache_hit') == 'true' else 'tts.cold' if values.get('cold') == 'true' else 'tts.warm_or_no_result'
                keys = ['queue_ms', 'cache_read_ms', 'load_ms', 'synth_ms', 'first_callback_ms']
            elif 'stage=first-pcm-queued ' in payload:
                group, keys = 'tts.first_pcm_proxy', ['elapsed_ms']
            elif 'stage=cache-save ' in payload:
                group, keys = 'tts.cache_save', ['elapsed_ms']
            elif 'event=start ' in payload:
                group, keys = 'tts.native_start_proxy', ['elapsed_ms']
            elif 'event=done ' in payload:
                group, keys = 'tts.done', ['elapsed_ms']
        else:
            keys = ['tts_release_ms', 'mic_open_ms', 'cue_guard_ms', 'capture_ms', 'inference_ms']
        used = False
        for key in keys:
            value = values.get(key, '')
            if value.isdigit():
                data.setdefault(group + '.' + key, []).append(int(value))
                used = True
        accepted += int(used)
    result = {}
    for key, values in sorted(data.items()):
        values.sort()
        result[key] = {'n': len(values), 'p50_ms': statistics.median(values), 'p95_ms': values[math.ceil(0.95 * len(values)) - 1], 'max_ms': values[-1]}
    return {'records': accepted, 'metrics': result, 'notes': ['First PCM/native start are proxies, not measured audible onset.', 'Inference time excludes endpointing; no end-to-end response latency is inferred.', 'Use a separate log capture per engine and test condition. No threshold PASS is inferred.']}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('log', type=Path, help='Filtered logcat text from a physical test')
    args = p.parse_args()
    raw = args.log.read_bytes()
    encoding = 'utf-16' if raw.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig'
    result = summarize(raw.decode(encoding, errors='replace').splitlines())
    print(json.dumps(result, indent=2))
    if not result['records']:
        raise SystemExit(2)


if __name__ == '__main__':
    main()
