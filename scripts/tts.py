#!/usr/bin/env python3
"""out/script.json -> sahne basina Turkce ses (edge-tts) + kelime zamanli out/timeline.json"""
import asyncio
import base64
import json
import os
import pathlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

VOICE = "tr-TR-AhmetNeural"
RATE = "+6%"       # dengeli tempo (+18 cok hizli, -6 cok yavasti)
GAP = 0.12         # sahneler arasi bosluk (sn)
OUT = pathlib.Path("out")
AUDIO = OUT / "audio"


def spread_words(text, duration):
    """Kelime zamani gelmezse: sure, harf sayisina gore dagitilir."""
    words = text.split()
    total = sum(len(w) for w in words) or 1
    t, res = 0.0, []
    for w in words:
        d = duration * len(w) / total
        res.append({"text": w, "start": round(t, 3), "end": round(t + d, 3)})
        t += d
    return res


def build_timeline(scenes, durations, words_per_scene, gap=GAP):
    """Sahne sureleri + sahne ici kelime zamanlarindan global zaman cizelgesi."""
    t = 0.0
    out = []
    for i, sc in enumerate(scenes):
        d = durations[i]
        words = words_per_scene[i] or spread_words(sc["narration"], d)
        words = [
            {"text": w["text"], "start": round(t + w["start"], 3), "end": round(t + w["end"], 3)}
            for w in words
        ]
        out.append({
            "index": i,
            "start": round(t, 3),
            "duration": round(d, 3),
            "audio": f"audio/scene{i + 1}.mp3",
            "narration": sc["narration"],
            "on_screen_text": sc["on_screen_text"],
            "visual": sc["visual"],
            "effect": sc["effect"],
            "fact_ids": sc["fact_ids"],
            "words": words,
            **({"change": sc["change"]} if sc.get("change") else {}),
            **({"brawler": sc["brawler"]} if sc.get("brawler") else {}),
        })
        t += d + gap
    return out, round(t - gap, 3)


def audio_duration(path):
    r = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", str(path)],
        capture_output=True, text=True, check=True,
    )
    return float(r.stdout.strip())


async def synth(text, path):
    import edge_tts
    try:
        com = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    except TypeError:  # eski surum: boundary parametresi yok
        com = edge_tts.Communicate(text, VOICE, rate=RATE)
    words = []
    with open(path, "wb") as f:
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / 1e7
                words.append({"text": chunk["text"], "start": start,
                              "end": start + chunk["duration"] / 1e7})
    return words


GEMINI_API = "https://generativelanguage.googleapis.com/v1beta"
GEMINI_VOICE = os.environ.get("GEMINI_VOICE", "Puck")
STYLE = ("Say in an excited, natural, energetic Turkish YouTube gaming-news narrator voice, "
         "with expressive intonation, lively emphasis and natural pauses, not like a robot: ")


def _gemini_request(path, body=None):
    req = urllib.request.Request(
        GEMINI_API + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"x-goog-api-key": os.environ["GEMINI_API_KEY"], "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


def pick_tts_models():
    try:
        items = _gemini_request("/models?pageSize=200").get("models", [])
    except Exception as e:  # noqa: BLE001
        print(f"Gemini model listesi alinamadi: {type(e).__name__}")
        return []
    names = [m["name"].split("/")[-1] for m in items
             if "tts" in m["name"] and "generateContent" in m.get("supportedGenerationMethods", [])]
    names.sort(key=lambda n: (0 if "flash" in n else 1, n))
    return names


_QUOTA_HITS = 0


def gemini_tts(models, text, path):
    """Dogal Gemini sesi. Basarili ise True. Anahtar asla yazdirilmaz."""
    body = {
        "contents": [{"parts": [{"text": STYLE + text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": GEMINI_VOICE}}},
        },
    }
    global _QUOTA_HITS
    for model in models[:2]:
        for attempt in range(2):
            if _QUOTA_HITS >= 3:
                return False
            try:
                data = _gemini_request(f"/models/{model}:generateContent", body)
                part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
                pcm = base64.b64decode(part["data"])
                m = re.search(r"rate=(\d+)", part.get("mimeType", ""))
                rate = m.group(1) if m else "24000"
                subprocess.run(
                    ["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", rate, "-ac", "1", "-i", "pipe:0",
                     "-af", "silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=1:stop_threshold=-45dB:stop_duration=0.3,apad=pad_dur=0.05",
                     "-b:a", "128k", str(path)],
                    input=pcm, check=True)
                return True
            except urllib.error.HTTPError as e:
                print(f"  Gemini TTS {model}: HTTP {e.code}")
                if e.code == 429:
                    _QUOTA_HITS += 1
                if e.code in (429, 500, 503) and attempt < 1 and _QUOTA_HITS < 3:
                    time.sleep(15 if e.code == 429 else 6)
                    continue
                break
            except Exception as e:  # noqa: BLE001
                print(f"  Gemini TTS {model}: {type(e).__name__}")
                break
    return False


def scale_words(words, d_from, d_to):
    f = d_to / d_from if d_from > 0 else 1.0
    return [{"text": w["text"], "start": w["start"] * f, "end": w["end"] * f} for w in words]


async def main():
    data = json.loads((OUT / "script.json").read_text(encoding="utf-8"))
    scenes = data["script"]["scenes"]
    AUDIO.mkdir(parents=True, exist_ok=True)
    durations, words_all = [], []
    # 1) Edge ses: kelime zamanlari icin (ve yedek ses olarak)
    edge = []
    for i, sc in enumerate(scenes):
        path = AUDIO / f"scene{i + 1}.mp3"
        words = await synth(sc["narration"], path)
        edge.append((words, audio_duration(path)))
    # 2) Gemini ile dogal ses dene; hepsi basarili olmazsa Edge sesi kullanilir
    use_gemini = False
    if os.environ.get("GEMINI_API_KEY") and os.environ.get("TTS_ENGINE", "gemini") == "gemini":
        models = pick_tts_models()
        print("Gemini TTS modelleri:", models[:3])
        if models:
            ok = True
            gem = []
            for i, sc in enumerate(scenes):
                gpath = AUDIO / f"g{i + 1}.mp3"
                if i:
                    time.sleep(3)
                if not gemini_tts(models, sc["narration"], gpath):
                    ok = False
                    break
                if audio_duration(gpath) > max(3.0, edge[i][1] * 1.8):
                    print(f"  sahne {i + 1}: Gemini sesi anormal uzun ({audio_duration(gpath):.1f} sn), Edge sesine donuluyor")
                    ok = False
                    break
                gem.append(gpath)
            if ok:
                use_gemini = True
                for i, gpath in enumerate(gem):
                    gpath.replace(AUDIO / f"scene{i + 1}.mp3")
    print("Ses motoru:", "Gemini (dogal)" if use_gemini else "Edge (yedek)")
    for i, sc in enumerate(scenes):
        path = AUDIO / f"scene{i + 1}.mp3"
        d = audio_duration(path)
        words, d_edge = edge[i]
        if use_gemini:
            words = scale_words(words, d_edge, d)
        durations.append(d)
        words_all.append(words)
        src = "kelime zamani" if words else "YEDEK (harf orani)"
        print(f"sahne {i + 1}: {d:.2f} sn, {len(words)} kelime olcumu, {src}")
    timeline, total = build_timeline(scenes, durations, words_all)
    (OUT / "timeline.json").write_text(
        json.dumps({"voice": VOICE, "rate": RATE, "total_duration": total, "title": data["script"]["title"], "data": data.get("data", {}),
                    "scenes": timeline}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"\nToplam sure: {total:.2f} sn")
    fb = OUT / "tts_feedback.json"
    if total > 52 or total < 28:
        words = sum(len(sc["narration"].split()) for sc in scenes)
        if total > 52:
            msg = (f"Bu anlatim seslendirilince {total:.1f} saniye surdu; hedef 32-38 saniye (hook ve abone ol cagrisi dahil). "
                   f"Anlatimi yaklasik %{int((1 - 35.0 / total) * 100)} kisalt (su an {words} kelime), "
                   "sayilari kisalt, gereksiz cumleleri at.")
        else:
            msg = (f"Bu anlatim seslendirilince sadece {total:.1f} saniye surdu; hedef 32-38 saniye (hook ve abone ol cagrisi dahil). "
                   "Biraz daha uzat, ama yeni bilgi uydurma.")
        fb.write_text(json.dumps({"total": total, "message": msg}, ensure_ascii=False), encoding="utf-8")
        print(f"SONUC: Sure uygun degil ({total:.1f} sn) -> yeniden yazdirilacak.")
        sys.exit(3)
    if fb.exists():
        fb.unlink()
    print("SONUC: Seslendirme ve zaman cizelgesi hazir.")


def selftest():
    scenes = [{"narration": "Merhaba dunya", "on_screen_text": "A", "visual": "big_number", "effect": "none", "fact_ids": ["f1"]},
              {"narration": "Ikinci sahne", "on_screen_text": "B", "visual": "zoom_punch", "effect": "shake", "fact_ids": ["f2"]}]
    tl, total = build_timeline(scenes, [2.0, 3.0], [[{"text": "Merhaba", "start": 0.1, "end": 0.9}], []])
    assert tl[1]["start"] == 2.12, tl[1]["start"]
    assert tl[0]["words"][0]["start"] == 0.1
    assert abs(tl[1]["words"][-1]["end"] - (2.12 + 3.0)) < 0.01
    assert total == 5.12, total
    print("tts selftest: TAMAM")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--selftest":
        selftest()
    else:
        asyncio.run(main())
