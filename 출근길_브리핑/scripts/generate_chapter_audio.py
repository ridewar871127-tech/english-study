import argparse
import json
import os
import numpy as np
import soundfile as sf
from supertonic import TTS

SR = 44100


def silence(sec: float) -> np.ndarray:
    return np.zeros(int(round(sec * SR)), dtype=np.float32)


def fade(arr: np.ndarray, ms: float = 12.0) -> np.ndarray:
    arr = arr.astype(np.float32, copy=True)
    n = min(int(SR * ms / 1000.0), len(arr) // 3)
    if n > 1:
        ramp = np.linspace(0.0, 1.0, n, dtype=np.float32)
        arr[:n] *= ramp
        arr[-n:] *= ramp[::-1]
    return arr


def trim_silence(arr: np.ndarray, thresh: float = 0.004, pad_ms: float = 35.0) -> np.ndarray:
    idx = np.where(np.abs(arr) > thresh)[0]
    if len(idx) == 0:
        return arr
    pad = int(SR * pad_ms / 1000.0)
    return arr[max(0, idx[0] - pad) : min(len(arr), idx[-1] + pad)]


def normalize_rms(arr: np.ndarray, target_rms: float = 0.11, peak_cap: float = 0.88) -> np.ndarray:
    rms = float(np.sqrt(np.mean(arr ** 2)) + 1e-8)
    out = arr * (target_rms / rms)
    peak = float(np.max(np.abs(out)) + 1e-8)
    if peak > peak_cap:
        out *= peak_cap / peak
    return out.astype(np.float32)


def soft_chime(notes=(523.25, 659.25), dur_each=0.20, gap=0.05, vol=0.075) -> np.ndarray:
    parts = []
    for f in notes:
        t = np.linspace(0, dur_each, int(SR * dur_each), endpoint=False, dtype=np.float32)
        env = np.exp(-6.5 * t) * np.minimum(1.0, t / 0.012)
        tone = (np.sin(2 * np.pi * f * t) * 0.78 + np.sin(2 * np.pi * (2 * f) * t) * 0.22) * env * vol
        parts.append(tone.astype(np.float32))
        parts.append(silence(gap))
    return np.concatenate(parts)


def build_audio(spec_path: str, out_wav: str, ko_voice: str = "F1", en_voice: str = "M1", steps: int = 12):
    with open(spec_path, "r", encoding="utf-8") as f:
        spec = json.load(f)

    print(f"Loading Supertonic TTS (ko={ko_voice}, en={en_voice}, steps={steps})...", flush=True)
    tts = TTS(auto_download=True)
    style_ko = tts.get_voice_style(voice_name=ko_voice)
    style_en = tts.get_voice_style(voice_name=en_voice)

    segments: list[np.ndarray] = []

    def say(text: str, lang: str, speed: float, pause: float):
        text = str(text or "").strip()
        if not text:
            return
        style = style_ko if lang == "ko" else style_en
        wav, dur = tts.synthesize(text=text, voice_style=style, total_steps=steps, speed=speed, lang=lang)
        arr = np.asarray(wav).squeeze().astype(np.float32)
        n_valid = int(round(float(np.asarray(dur).squeeze()) * SR))
        if 0 < n_valid < len(arr):
            arr = arr[:n_valid]
        target = 0.115 if lang == "ko" else 0.110
        segments.append(fade(normalize_rms(trim_silence(arr), target_rms=target)))
        if pause > 0:
            segments.append(silence(pause))

    # Opening chime + lines
    segments.append(silence(0.25))
    segments.append(soft_chime((523.25, 659.25, 783.99), dur_each=0.22, gap=0.05, vol=0.085))
    segments.append(silence(0.25))
    for line in spec.get("opening_ko", []):
        say(line, "ko", 1.08, 0.45)
    segments.append(silence(0.4))

    # Part 1: Korean spoiler-free summary
    print("Synthesizing Part 1 (Summary)...", flush=True)
    segments.append(soft_chime())
    segments.append(silence(0.25))
    for line in spec.get("summary_audio_ko", []):
        say(line, "ko", 1.08, 0.45)
    segments.append(silence(0.45))

    # Part 2: English story lines (full 1.02x pass -> slow 0.88x + ko + 1.02x pass)
    print("Synthesizing Part 2 (English Story)...", flush=True)
    segments.append(soft_chime())
    segments.append(silence(0.25))
    say("자, 이제 두 번째 파트. 귀로 듣는 쉬운 영어 스토리 요약이에요.", "ko", 1.08, 0.4)
    stories = spec.get("stories", [])
    say("먼저 다섯 문장을 자연스러운 원어민 속도로 처음부터 끝까지 한 번 들어볼게요." if len(stories) == 5 else f"먼저 {len(stories)}개 문장을 자연스러운 원어민 속도로 한 번 들어볼게요.", "ko", 1.08, 0.75)
    for st in stories:
        say(st["en"], "en", 1.02, 0.6)

    say("어떠셨나요? 이번에는 한 문장씩 조금 천천히 듣고, 한국어 뜻을 확인한 다음, 보통 속도로 한 번 더 들어볼게요.", "ko", 1.08, 0.75)
    ko_ord = ["첫 번째", "두 번째", "세 번째", "네 번째", "다섯 번째", "여섯 번째", "일곱 번째", "여덟 번째", "아홉 번째", "열 번째"]
    for i, st in enumerate(stories):
        ord_label = ko_ord[i] if i < len(ko_ord) else f"{i + 1}번째"
        say(f"{ord_label} 문장이에요.", "ko", 1.08, 0.35)
        say(st["en"], "en", 0.88, 0.95)
        say(st.get("audio_ko") or st["ko"], "ko", 1.08, 0.45)
        say(st["en"], "en", 1.02, 0.95)

    # Part 3: Key expressions
    print("Synthesizing Part 3 (Key Expressions)...", flush=True)
    segments.append(soft_chime())
    segments.append(silence(0.25))
    say("마지막 세 번째 파트. 이번 챕터 분위기에 딱 맞는 필수 영어 표현 열 가지입니다.", "ko", 1.08, 0.4)
    say("표현을 두 번 들려드리고 뜻과 예문을 이어서 읽어드릴게요. 속으로라도 가볍게 따라 말해 보세요.", "ko", 1.08, 0.75)
    ko_nums = ["일번.", "이번.", "삼번.", "사번.", "오번.", "육번.", "칠번.", "팔번.", "구번.", "십번.", "십일번.", "십이번."]
    for i, v in enumerate(spec.get("vocabs", [])):
        print(f"  - {v['term']}", flush=True)
        say(ko_nums[i] if i < len(ko_nums) else f"{i + 1}번.", "ko", 1.10, 0.25)
        say(v["term"] + ".", "en", 0.90, 0.45)
        say(v["term"] + ".", "en", 1.02, 0.45)
        say(v.get("audio_ko") or v["meaning"], "ko", 1.08, 0.4)
        say(v["example_en"], "en", 0.88, 0.7)
        say(v["example_en"], "en", 1.02, 0.95)

    # Closing
    print("Synthesizing Closing...", flush=True)
    segments.append(soft_chime((659.25, 523.25, 783.99)))
    segments.append(silence(0.25))
    for line in spec.get("closing_ko", [
        "오늘도 정말 수고 많으셨어요! 출근길 브리핑은 여기까지입니다.",
        "이제 핸드폰 킨들 앱에서 이번 챕터를 직접 읽으시거나, 어시스티브 리더 기능으로 가볍게 들어보세요."
    ]):
        say(line, "ko", 1.08, 0.45)
    say("Have a wonderful morning, and enjoy your reading!", "en", 1.00, 0.6)

    os.makedirs(os.path.dirname(os.path.abspath(out_wav)), exist_ok=True)
    full = np.concatenate(segments)
    sf.write(out_wav, full, SR, subtype="PCM_16")
    dur = len(full) / SR
    print(f"DONE_WAV: {out_wav} | {int(dur//60):02d}:{int(round(dur%60)):02d} ({dur:.1f}s)", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--spec", required=True)
    p.add_argument("--out-wav", required=True)
    p.add_argument("--ko-voice", default="F1")
    p.add_argument("--en-voice", default="M1")
    p.add_argument("--steps", type=int, default=12)
    args = p.parse_args()
    build_audio(args.spec, args.out_wav, args.ko_voice, args.en_voice, args.steps)
