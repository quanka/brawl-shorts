#!/usr/bin/env python3
"""out/script.json -> sahne basina Turkce ses (edge-tts) + kelime zamanli out/timeline.json"""
import asyncio
import json
import pathlib
import subprocess
import sys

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


async def main():
    data = json.loads((OUT / "script.json").read_text(encoding="utf-8"))
    scenes = data["script"]["scenes"]
    AUDIO.mkdir(parents=True, exist_ok=True)
    durations, words_all = [], []
    for i, sc in enumerate(scenes):
        path = AUDIO / f"scene{i + 1}.mp3"
        words = await synth(sc["narration"], path)
        d = audio_duration(path)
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
    if total > 46 or total < 28:
        words = sum(len(sc["narration"].split()) for sc in scenes)
        if total > 46:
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
