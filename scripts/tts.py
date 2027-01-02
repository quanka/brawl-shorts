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


def build_timeline(scenes, durations, words_per_scene, gap=GAP, pauses=None):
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
            "pauses": (pauses[i] if pauses else []),
            **({"change": sc["change"]} if sc.get("change") else {}),
            **({"brawler": sc["brawler"]} if sc.get("brawler") else {}),
            **({"image": sc["image"]} if sc.get("image") else {}),
            **({"caption": sc["caption"]} if sc.get("caption") else {}),
            **({"icon": sc["icon"]} if sc.get("icon") else {}),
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


def _model_key(n):
    m = re.search(r"gemini-(\d+(?:\.\d+)?)", n)
    ver = float(m.group(1)) if m else 0.0
    group = 1 if "lite" in n else (0 if "flash" in n else 2)
    return (group, -ver, n)


def pick_tts_models():
    try:
        items = _gemini_request("/models?pageSize=200").get("models", [])
    except Exception as e:  # noqa: BLE001
        print(f"Gemini model listesi alinamadi: {type(e).__name__}")
        return []
    names = [m["name"].split("/")[-1] for m in items
             if "tts" in m["name"] and "generateContent" in m.get("supportedGenerationMethods", [])]
    names.sort(key=_model_key)
    pref = os.environ.get("GEMINI_TTS_PREFER", "")
    if pref:  # belirli model ailesi one alinsin (or. 2.5)
        names.sort(key=lambda n: (0 if pref in n else 1))
    print("Gemini TTS tercihi:", pref or "yok")
    return names


_DEAD = set()  # kotasi dolan / calismayan modeller (bu calistirma boyunca denenmez)
TRIM = ("silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.05")


def gemini_tts(models, text, path, trim=True):
    """Dogal Gemini sesi. Basarili ise True. Anahtar asla yazdirilmaz. trim=False: ham kayit (wav)."""
    body = {
        "contents": [{"parts": [{"text": text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": GEMINI_VOICE}}},
        },
    }
    for model in models:
        if model in _DEAD:
            continue
        for attempt in range(2):
            try:
                data = _gemini_request(f"/models/{model}:generateContent", body)
                part = data["candidates"][0]["content"]["parts"][0]["inlineData"]
                pcm = base64.b64decode(part["data"])
                m = re.search(r"rate=(\d+)", part.get("mimeType", ""))
                rate = m.group(1) if m else "24000"
                cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", rate, "-ac", "1", "-i", "pipe:0"]
                # adeclick/adeclip: yapay zeka sesindeki cizirti ve kirpilmalari onarir
                cmd += ["-af", "highpass=f=70,adeclip,adeclick=t=2:b=6,afftdn=nr=14:nf=-32,lowpass=f=9000," + (TRIM if trim else "anull")]
                if not str(path).endswith(".wav"):
                    cmd += ["-b:a", "128k"]
                subprocess.run(cmd + [str(path)], input=pcm, check=True)
                print(f"  Gemini TTS {model}: TAMAM")
                return True
            except urllib.error.HTTPError as e:
                print(f"  Gemini TTS {model}: HTTP {e.code}")
                if e.code in (429, 400, 403, 404):
                    _DEAD.add(model)  # kota dolu / model yok: siradaki modele gec
                    break
                if e.code in (500, 503) and attempt < 1:
                    time.sleep(6)
                    continue
                break
            except Exception as e:  # noqa: BLE001
                print(f"  Gemini TTS {model}: {type(e).__name__}")
                break
    return False


def soften_ends(n):
    """Her sahne sesinin basina/sonuna kisa yumusatma: kesim yerindeki cizirti/tik sesini onler."""
    for i in range(1, n + 1):
        path = AUDIO / f"scene{i}.mp3"
        d = audio_duration(path)
        tail = 0.2 if i == n else 0.09
        tmp = AUDIO / f"scene{i}_f.mp3"
        # basa/sona kisa sessizlik + yumusak fade: kesim yerinde cirt sesi olmaz; limiter kirpilmayi onler
        af = (f"volume=0.85,alimiter=limit=0.9,adelay=35,apad=pad_dur=0.06,"
              f"afade=t=in:st=0.03:d=0.03,afade=t=out:st={max(d + 0.04 - tail, 0):.3f}:d={tail}")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(path), "-af", af, "-ar", "44100", "-b:a", "192k", str(tmp)], check=True)
        tmp.replace(path)


def find_silences(path):
    """[(orta_nokta, sure)] - konusma icindeki sessizlikler."""
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af",
                        "silencedetect=noise=-33dB:d=0.07", "-f", "null", "-"], capture_output=True, text=True)
    res = []
    for end, dur in re.findall(r"silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", r.stderr):
        end, dur = float(end), float(dur)
        start = end - dur
        if start > 0.3:
            res.append((round(start + dur / 2, 3), dur))
    return res


def split_points(silences, est):
    """Tahmini sinirlara en yakin (uzun sessizlik odullu), artan sirali sessizlikleri secer."""
    n, m = len(silences), len(est)
    if m == 0:
        return []
    if n < m:
        return None
    INF = 1e18
    cost = lambda i, k: abs(silences[i][0] - est[k]) - 3.0 * min(silences[i][1], 0.5)  # noqa: E731
    dp = [[INF] * n for _ in range(m)]
    back = [[-1] * n for _ in range(m)]
    for i in range(n):
        dp[0][i] = cost(i, 0)
    for k in range(1, m):
        best, bj = INF, -1
        for i in range(n):
            if i > 0 and dp[k - 1][i - 1] < best:
                best, bj = dp[k - 1][i - 1], i - 1
            if bj >= 0:
                dp[k][i] = best + cost(i, k)
                back[k][i] = bj
    last = min(range(n), key=lambda i: dp[m - 1][i])
    if dp[m - 1][last] >= INF:
        return None
    idx = [last]
    for k in range(m - 1, 0, -1):
        idx.append(back[k][idx[-1]])
    idx.reverse()
    return [silences[i][0] for i in idx]


def cut_audio(src, start, end, dst):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-ss", f"{start:.3f}", "-to", f"{end:.3f}",
                    "-af", TRIM, "-b:a", "128k", str(dst)], check=True)


def gemini_each(models, scenes, edge):
    """Her sahneyi AYRI seslendirir (kesim hatasi olmaz). Herhangi biri basarisizsa None."""
    out = []
    for i, sc in enumerate(scenes):
        path = AUDIO / f"g{i + 1}.mp3"
        if not gemini_tts(models, sc["narration"], path):
            return None
        d, de = audio_duration(path), edge[i][1]
        if d < 0.3 * de or d > 3.0 * de:
            print(f"  sahne {i + 1}: Gemini parcasi uygunsuz ({d:.1f} sn, Edge {de:.1f} sn)")
            return None
        out.append(path)
        time.sleep(2)
    return out


def gemini_full(models, scenes, edge):
    """Tum anlatimi TEK istekle seslendirir (kota icin), sessizliklerden sahnelere boler. Basarisizsa None."""
    full = AUDIO / "gfull.wav"
    if not gemini_tts(models, "\n\n".join(sc["narration"] for sc in scenes), full, trim=False):
        return None
    g = audio_duration(full)
    if g > 1.6 * sum(d for _, d in edge) + 2:
        print(f"  Gemini sesi beklenenden cok uzun ({g:.1f} sn): fazladan konusma olabilir")
        return None
    sil = find_silences(full)
    tot = sum(d for _, d in edge) or 1.0
    cum, acc = [], 0.0
    for _, d in edge[:-1]:
        acc += d
        cum.append(g * acc / tot)
    print('  sessizlikler:', [(round(t, 1), round(d, 2)) for t, d in sil], '| tahmin:', [round(c, 1) for c in cum])
    pts = split_points(sil, cum)
    if pts is None:
        print(f"  Gemini sesi sahnelere bolunemedi ({len(sil)} sessizlik, {len(cum)} sinir gerekli)")
        return None
    bounds = [0.0] + pts + [g]
    out = []
    for i in range(len(scenes)):
        path = AUDIO / f"g{i + 1}.mp3"
        cut_audio(full, bounds[i], bounds[i + 1], path)
        d, de = audio_duration(path), edge[i][1]
        if d < 0.3 * de or d > 3.0 * de:
            print(f"  sahne {i + 1}: Gemini parcasi uygunsuz ({d:.1f} sn, Edge {de:.1f} sn)")
            return None
        out.append(path)
    return out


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
    # 2) Gemini ile dogal ses dene (TEK istek; basarisizsa Edge sesi)
    use_gemini = False
    edge_total = sum(d for _, d in edge)
    if os.environ.get("GEMINI_API_KEY") and os.environ.get("TTS_ENGINE", "gemini") == "gemini":
        if not 14 <= edge_total <= 50:
            print(f"Anlatim suresi uygun degil ({edge_total:.1f} sn): kota harcanmadan yeniden yazdirilacak.")
        else:
            models = pick_tts_models()
            print("Gemini TTS modelleri:", models)
            pieces = gemini_each(models, scenes, edge) if models else None
            if not pieces and models:
                print('Sahne sahne seslendirme olmadi: tek istek deneniyor')
                pieces = gemini_full(models, scenes, edge)
            if pieces:
                use_gemini = True
                for i, gpath in enumerate(pieces):
                    gpath.replace(AUDIO / f"scene{i + 1}.mp3")
    print("Ses motoru:", "Gemini (dogal)" if use_gemini else "Edge (yedek)")
    soften_ends(len(scenes))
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
    pauses = []
    for i in range(len(scenes)):
        try:
            r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(AUDIO / f"scene{i + 1}.mp3"), "-af",
                                "silencedetect=noise=-32dB:d=0.06", "-f", "null", "-"], capture_output=True, text=True)
            ps = []
            for end, dur in re.findall(r"silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", r.stderr):
                end, dur = float(end), float(dur)
                if end - dur > 0.25 and end < durations[i] - 0.25:
                    ps.append(round(end - dur / 2, 3))
            pauses.append(ps)
        except Exception:
            pauses.append([])
    timeline, total = build_timeline(scenes, durations, words_all, pauses=pauses)
    (OUT / "timeline.json").write_text(
        json.dumps({"voice": VOICE, "rate": RATE, "total_duration": total, "title": data["script"]["title"], "data": data.get("data", {}),
                    "scenes": timeline}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"\nToplam sure: {total:.2f} sn")
    fb = OUT / "tts_feedback.json"
    if total > 40 or total < 18:
        words = sum(len(sc["narration"].split()) for sc in scenes)
        if total > 40:
            msg = (f"Bu anlatim seslendirilince {total:.1f} saniye surdu; hedef 22-30 saniye (hook ve abone ol cagrisi dahil). "
                   f"Anlatimi yaklasik %{int((1 - 28.0 / total) * 100)} kisalt (su an {words} kelime), "
                   "sayilari kisalt, gereksiz cumleleri at.")
        else:
            msg = (f"Bu anlatim seslendirilince sadece {total:.1f} saniye surdu; hedef 22-30 saniye (hook ve abone ol cagrisi dahil). "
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
    # Ses bolme: sentetik ses (ton + sessizlik) ile
    import wave, math, tempfile
    sr = 16000
    segs = [("t", 1.0), ("s", 0.5), ("t", 1.4), ("s", 0.2), ("t", 0.8), ("s", 0.55), ("t", 1.2)]
    frames = bytearray()
    for kind, dur in segs:
        for n in range(int(sr * dur)):
            v = int(9000 * math.sin(2 * math.pi * 440 * n / sr)) if kind == "t" else 0
            frames += v.to_bytes(2, "little", signed=True)
    with tempfile.TemporaryDirectory() as td:
        wav = pathlib.Path(td) / "t.wav"
        with wave.open(str(wav), "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(bytes(frames))
        sil = find_silences(wav)
        assert len(sil) == 3, sil
        pts = split_points(sil, [1.4, 3.6])
        assert pts and abs(pts[0] - 1.25) < 0.1 and abs(pts[1] - 4.175) < 0.1, pts
        assert split_points(sil, [1, 2, 3, 4]) is None
        dst = pathlib.Path(td) / "c.mp3"
        cut_audio(wav, pts[0], pts[1], dst)
        assert 2.2 < audio_duration(dst) < 3.2, audio_duration(dst)
    print("tts selftest: TAMAM")


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--selftest":
        selftest()
    else:
        asyncio.run(main())
