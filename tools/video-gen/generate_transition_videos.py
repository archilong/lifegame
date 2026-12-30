# -*- coding: utf-8 -*-
"""构建阶段程序化生成 2 秒竖屏转场视频（MP4 H.264/AAC + SAPI 中文旁白 + 海报 + SRT + TS 清单）。"""
from __future__ import annotations

import hashlib
import json
import math
import os
import subprocess
import sys
from pathlib import Path

import yaml
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
MANIFEST_YAML = ROOT / "packages/content/transition-videos.yaml"
OUT_DIR = ROOT / "apps/game/public/transitions"
CACHE_DIR = ROOT / "node_modules/.cache/lifegame-voice"
TS_OUT = ROOT / "packages/content/src/generated-videos.ts"
REPORT_OUT = ROOT / "tools/reports/transition-video-report.json"

W, H, FPS, FRAMES, DURATION_MS = 720, 1280, 30, 60, 2000
FONT_BOLD = "C:/Windows/Fonts/simhei.ttf"
FONT_SERIF = "C:/Windows/Fonts/simsun.ttc"
VOICES = ["Microsoft Huihui Desktop", "Microsoft Huihui"]
TIER_LABEL = {
    "choice_echo": "岁月回响",
    "stage_enter": "人生新章",
    "level_intro": "关卡开篇",
    "level_outro": "本关终章",
}


def font(path: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(path, size)


def sapi_voices(items: list[dict]) -> dict[str, Path]:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    mapping: dict[str, Path] = {}
    entries = []
    for i, item in enumerate(items):
        voice = VOICES[i % len(VOICES)]
        wav = CACHE_DIR / f"{item['id']}.wav"
        mapping[item["id"]] = wav
        if not wav.exists() or wav.stat().st_size < 1000:
            entries.append({"id": item["id"], "text": item["narration"], "voice": voice, "path": str(wav)})
    if not entries:
        return mapping
    ps_json = json.dumps(entries, ensure_ascii=False)
    ps_script = f"""
$entries = @'
{ps_json}
'@ | ConvertFrom-Json
Add-Type -AssemblyName System.Speech
foreach ($e in $entries) {{
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  try {{ $s.SelectVoice($e.voice) }} catch {{ }}
  $s.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::NotSet, [System.Speech.Synthesis.VoiceAge]::Adult, 0, [System.Globalization.CultureInfo]::GetCultureInfo("zh-CN"))
  $s.Rate = 1
  $s.Volume = 95
  $s.SetOutputToWaveFile($e.path)
  $s.Speak($e.text)
  $s.Dispose()
}}
"""
    subprocess.run(["powershell", "-NoProfile", "-Command", ps_script], check=True)
    return mapping


def audio_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def make_noise_base(palette: tuple[int, int, int], seed: int) -> Image.Image:
    img = Image.new("RGB", (W, H), palette)
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    rng = (seed * 1103515245 + 12345) & 0xFFFFFFFF

    def nxt(n: int) -> int:
        nonlocal rng
        rng = (1103515245 * rng + 12345) & 0x7FFFFFFF
        return rng % n

    for _ in range(1500):
        x, y = nxt(W), nxt(H)
        c = 255 if nxt(2) == 0 else 40
        d.point((x, y), fill=(c, c, c, 22))
    for y in range(0, H, 64):
        d.line([(0, y), (W, y)], fill=(120, 100, 80, 10), width=1)
    return Image.alpha_composite(img.convert("RGBA"), overlay)


def draw_person(d: ImageDraw.ImageDraw, x: float, y: float, scale: float, color: tuple[int, int, int]):
    r = int(26 * scale)
    d.ellipse((x - r, y - r * 3.3, x + r, y - r * 1.3), fill=color)
    d.polygon(
        [
            (x - r * 2.0, y + r * 3.2),
            (x - r * 1.5, y - r * 0.8),
            (x + r * 1.5, y - r * 0.8),
            (x + r * 2.0, y + r * 3.2),
        ],
        fill=color,
    )


def draw_motif(
    d: ImageDraw.ImageDraw,
    motif: str,
    t: float,
    accent: tuple[int, int, int],
    accent2: tuple[int, int, int],
):
    cx, cy = W / 2, 560
    dark = (38, 34, 28)
    s = 1.0 + 0.06 * math.sin(t * math.pi)
    if motif in ("gear", "anvil", "factory"):
        bx, by = int(cx), int(cy)
        for i in range(3):
            gx = bx - 170 + i * 150
            gy = by + (40 if i == 1 else -20)
            r = 66 - i * 8
            ang = t * 1.4 * (1 if i % 2 == 0 else -1) + i
            for k in range(8):
                a = ang + k * math.pi / 4
                tx, ty = gx + math.cos(a) * (r + 12), gy + math.sin(a) * (r + 12)
                d.rectangle((tx - 9, ty - 9, tx + 9, ty + 9), fill=accent)
            d.ellipse((gx - r, gy - r, gx + r, gy + r), fill=accent)
            d.ellipse((gx - r // 2, gy - r // 2, gx + r // 2, gy + r // 2), fill=(236, 228, 210))
        draw_person(d, cx + 160, cy + 180, 1.25, dark)
    elif motif in ("train", "bridge", "dock"):
        off = int((t * 420) % 720)
        for i in range(-1, 4):
            x = i * 280 - off
            d.rectangle((x, cy + 110, x + 230, cy + 210), fill=accent)
            d.rectangle((x + 24, cy + 130, x + 86, cy + 170), fill=(238, 230, 204))
            d.rectangle((x + 110, cy + 130, x + 172, cy + 170), fill=(238, 230, 204))
        d.line([(0, cy + 215), (W, cy + 215)], fill=dark, width=8)
        draw_person(d, cx + 170, cy + 205, 1.2, dark)
    elif motif in ("lamp", "home", "sunset"):
        d.polygon([(cx - 240, cy - 30), (cx, cy - 210), (cx + 240, cy - 30)], fill=accent)
        d.rectangle((cx - 190, cy - 30, cx + 190, cy + 170), fill=(accent[0], accent[1], accent[2]))
        glow = int(28 + 12 * math.sin(t * 6.28))
        d.rectangle((cx - 55, cy + 10, cx + 55, cy + 95), fill=(255, min(255, 222 + glow), 150))
        draw_person(d, cx + 230, cy + 165, 1.15, dark)
    elif motif in ("letter", "calendar"):
        angle = int(math.sin(t * math.pi) * 14)
        env = Image.new("RGBA", (360, 240), (0, 0, 0, 0))
        ed = ImageDraw.Draw(env)
        ed.rectangle((0, 0, 360, 240), fill=(248, 242, 222), outline=accent, width=6)
        ed.polygon([(0, 0), (180, 130), (360, 0)], fill=(232, 222, 198), outline=accent)
        ed.ellipse((160, 95, 200, 135), fill=(158, 43, 37))
        rot = env.rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
        d._image.paste(rot, (int(cx - rot.width / 2), int(cy - 140 + 20 * math.sin(t * 6))), rot)
        draw_person(d, cx - 240, cy + 170, 1.05, dark)
    elif motif in ("wedding", "hands"):
        for i in range(3):
            r = int(140 - i * 36 + 4 * math.sin(t * 6.28 + i))
            d.ellipse((cx - r, cy - r - 40, cx + r, cy + r - 40), outline=accent, width=8)
        f1 = font(FONT_BOLD, 120)
        d.text((cx - 68, cy - 112), "囍" if motif == "wedding" else "家", font=f1, fill=accent)
        draw_person(d, cx - 100, cy + 185, 1.05, dark)
        draw_person(d, cx + 100, cy + 185, 1.05, dark)
    elif motif in ("rain", "river"):
        for k in range(46):
            rx = ((k * 97) + t * 260) % W
            ry = ((k * 151) + t * 920) % 700 + 100
            d.line([(rx, ry), (rx - 18, ry + 54)], fill=accent, width=4)
        draw_person(d, cx, cy + 160, 1.3, dark)
        d.pieslice((cx - 110, cy + 10, cx + 110, cy + 150), 180, 360, fill=accent2)
    elif motif in ("road", "mountain"):
        for k in range(5):
            y0 = cy - 180 + k * 110
            spread = 30 + k * 48
            d.polygon([(cx - spread, y0), (cx + spread, y0), (cx + spread + 40, y0 + 90), (cx - spread - 40, y0 + 90)], fill=accent)
        draw_person(d, cx - 90, cy + 170, 1.15, dark)
    elif motif in ("tree", "shop", "gate"):
        d.rectangle((cx - 20, cy - 10, cx + 20, cy + 190), fill=(96, 66, 40))
        r = int(130 * s)
        d.ellipse((cx - r, cy - 80 - r, cx + r, cy - 80 + r), fill=accent)
        draw_person(d, cx - 180, cy + 185, 1.1, dark)
    elif motif in ("coin",):
        for k in range(6):
            yy = cy + 120 - k * 44 - int(10 * math.sin(t * 6.28 + k))
            d.ellipse((cx - 120, yy - 30, cx + 120, yy + 30), fill=(206, 168, 74), outline=accent, width=5)
        draw_person(d, cx + 210, cy + 165, 1.1, dark)
    else:
        for i in range(7):
            bx = 70 + i * 90
            bh = 140 + (i * 53) % 210
            d.rectangle((bx, cy + 170 - bh, bx + 62, cy + 170), fill=accent)
        draw_person(d, cx, cy + 170, 1.2, dark)


def render_frame(item: dict, idx: int, base: Image.Image, voice_ratio: float) -> Image.Image:
    t = idx / FRAMES
    palette = tuple(item["palette"])
    accent = tuple(item["accent"])
    accent2 = tuple(min(255, int(c * 1.35 + 20)) for c in accent)
    frame = base.copy()
    # 推拉镜头底纹色块
    d = ImageDraw.Draw(frame)
    d._image = frame
    shift = int(30 * math.sin(t * math.pi))
    d.rectangle((40, 130, W - 40, 950 + shift // 2), fill=tuple(min(255, c + 10) for c in palette), outline=accent, width=3)
    draw_motif(d, item["motif"], t, accent, accent2)

    # 顶部年代印章与类型标签
    d.rectangle((48, 48, W - 48, 112), fill=(38, 34, 28))
    f_small = font(FONT_BOLD, 28)
    d.text((72, 62), TIER_LABEL.get(item["tier"], "岁月回响"), font=f_small, fill=(248, 240, 220))
    stamp_text = "片库 · 2s"
    tw = d.textlength(stamp_text, font=f_small)
    d.text((W - 72 - tw, 62), stamp_text, font=f_small, fill=(222, 168, 130))

    # 底部字幕遮幅与旁白字幕
    d.rectangle((0, H - 260, W, H), fill=(22, 20, 18))
    f_sub = font(FONT_BOLD, 50)
    text = item["narration"]
    tw = d.textlength(text, font=f_sub)
    d.text(((W - tw) / 2, H - 195), text, font=f_sub, fill=(250, 244, 228))
    # 同步字幕高亮进度条（约 0.8-1.8 秒旁白窗口）
    bar_w = int((W - 140) * min(1.0, t / max(0.45, voice_ratio)))
    d.rectangle((70, H - 92, W - 70, H - 86), fill=(90, 86, 78))
    d.rectangle((70, H - 92, 70 + bar_w, H - 86), fill=(196, 62, 48))
    d.rectangle((0, 0, W, 8), fill=(158, 43, 37))
    return frame.convert("RGB")


def build_video(item: dict, wav_path: Path) -> dict:
    vid = item["id"]
    mp4_path = OUT_DIR / f"{vid}.mp4"
    poster_path = OUT_DIR / f"{vid}.jpg"
    srt_path = OUT_DIR / f"{vid}.srt"
    raw_wav = wav_path
    dur = audio_duration(raw_wav)
    # 确保旁白时长落在 0.8-1.8 秒左右：若偏长则用 atempo 轻微加速
    tempo = dur / 1.65 if dur > 1.85 else 1.0
    af = f"atempo={tempo:.3f},apad=whole_dur=2" if abs(tempo - 1.0) > 0.01 else "apad=whole_dur=2"

    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-s",
        f"{W}x{H}",
        "-r",
        str(FPS),
        "-i",
        "pipe:0",
        "-i",
        str(raw_wav),
        "-filter_complex",
        f"[1:a]{af}[a]",
        "-map",
        "0:v",
        "-map",
        "[a]",
        "-t",
        "2",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "27",
        "-pix_fmt",
        "yuv420p",
        "-r",
        str(FPS),
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        "-ar",
        "44100",
        "-movflags",
        "+faststart",
        str(mp4_path),
    ]
    seed = int(hashlib.md5(vid.encode()).hexdigest()[:8], 16)
    base = make_noise_base(tuple(item["palette"]), seed)
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    poster_saved = False
    for idx in range(FRAMES):
        frame = render_frame(item, idx, base, min(0.92, (dur / tempo) / 2))
        if idx == 18 and not poster_saved:
            frame.save(poster_path, "JPEG", quality=84)
            poster_saved = True
        assert proc.stdin is not None
        proc.stdin.write(frame.tobytes())
    assert proc.stdin is not None
    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg failed for {vid}: {rc}")

    eff_voice = dur / tempo
    end_cs = min(190, int(eff_voice * 100) + 12)
    srt_text = f"1\n00:00:00,080 --> 00:00:01,{end_cs:02d}\n{item['narration']}\n"
    srt_path.write_text(srt_text, encoding="utf-8")

    probe = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "format=duration:stream=codec_name,codec_type",
                "-of",
                "json",
                str(mp4_path),
            ],
            text=True,
        )
    )
    duration_s = float(probe["format"]["duration"])
    codecs = {s["codec_type"]: s["codec_name"] for s in probe["streams"]}
    assert codecs.get("video") == "h264" and codecs.get("audio") == "aac", (vid, codecs)
    assert 1.95 <= duration_s <= 2.05, (vid, duration_s)
    assert 4 <= len(item["narration"].replace("，", "").replace("。", "")) <= 10
    return {
        "id": vid,
        "tier": item["tier"],
        "durationMs": DURATION_MS,
        "videoUrl": f"transitions/{vid}.mp4",
        "lowVideoUrl": f"transitions/{vid}_low.mp4",
        "audioUrl": f"transitions/{vid}.mp4",
        "posterUrl": f"transitions/{vid}.jpg",
        "subtitleUrl": f"transitions/{vid}.srt",
        "narrationText": item["narration"],
        "subtitleText": item["narration"],
        "tags": item["tags"],
        "priority": 10 if item["tier"] == "choice_echo" else 20,
        "cooldown": 2,
        "version": "1.0.0",
        "contentVersion": "2.0.0-v2",
        "sourceNote": f"程序化年代档案动态画面 + 本机 SAPI 旁白（ffmpeg {duration_s:.2f}s）",
        "sizeBytes": mp4_path.stat().st_size,
        "measuredDurationS": round(duration_s, 3),
        "levelId": item.get("levelId"),
    }


def main():
    items = yaml.safe_load(MANIFEST_YAML.read_text(encoding="utf-8"))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    REPORT_OUT.parent.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 1 and sys.argv[1] == "--check":
        print(f"Existing MP4 count: {len(list(OUT_DIR.glob('*.mp4')))}, manifest count: {len(items)}")
        missing = [i["id"] for i in items if not (OUT_DIR / f"{i['id']}.mp4").exists()]
        if missing:
            raise SystemExit(f"Missing videos: {missing}")
        return
    wavs = sapi_voices(items)
    results = []
    for item in items:
        info = build_video(item, wavs[item["id"]])
        results.append(info)
        print(f"[OK] {info['id']} {info['durationMs']}ms {info['sizeBytes'] // 1024}KB narration={info['narrationText']}")
    for item in items:
        vid = item["id"]
        subprocess.run(
            [
                "ffmpeg", "-y", "-loglevel", "error",
                "-i", str(OUT_DIR / f"{vid}.mp4"),
                "-vf", "scale=360:640",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "32",
                "-c:a", "aac", "-b:a", "40k",
                "-movflags", "+faststart", "-t", "2",
                str(OUT_DIR / f"{vid}_low.mp4"),
            ],
            check=True,
        )
    strip_fields = []
    for r in results:
        strip_fields.append(
            {
                k: v
                for k, v in r.items()
                if k not in ("sizeBytes", "measuredDurationS") and v is not None
            }
        )
    ts = (
        "// AUTO-GENERATED by tools/video-gen/generate_transition_videos.py. Do not edit manually.\n"
        "import type { TransitionVideo } from \"@lifegame/schema\";\n\n"
        f"export const transitionVideoManifest: TransitionVideo[] = {json.dumps(strip_fields, ensure_ascii=False, indent=2)};\n"
    )
    TS_OUT.write_text(ts, encoding="utf-8")
    REPORT_OUT.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Generated {len(results)} transition videos -> {OUT_DIR}")


if __name__ == "__main__":
    main()
