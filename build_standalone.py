#!/usr/bin/env python3
"""Build VUSAL-standalone.html: one file, no server, no network.

Run from this directory:  python3 build_standalone.py
"""
import base64
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "VUSAL-standalone.html")


def read(name):
    with open(os.path.join(HERE, name), "r", encoding="utf-8") as f:
        return f.read()


def data_uri(name, mime="image/png"):
    with open(os.path.join(HERE, name), "rb") as f:
        return "data:%s;base64,%s" % (mime, base64.b64encode(f.read()).decode())


def data_uri_raw(data, mime):
    return "data:%s;base64,%s" % (mime, base64.b64encode(data).decode())


def main():
    html = read("index.html")
    # Release cache-busting queries are only for separate-file hosting. The
    # standalone artifact inlines these files and must not retain URL queries.
    html = re.sub(r'((?:src|href)="[^"?]+)\?[^"]*', r"\1", html)
    css = read("style.css")
    js = {n: read(n) for n in ("cards_data.js", "engine.js", "move_analysis.js", "move_recognition.js", "tutor_review.js", "tutor_lessons.js", "tutor_coach.js", "match_first_tutorial.js", "tutor_onboarding.js", "tutor_dialogue.js", "jazz_data.js", "app.js")}

    cards = {}
    folder = os.path.join(HERE, "assets", "cards")
    for filename in sorted(os.listdir(folder)):
        if filename.endswith(".png"):
            cards[filename[:-4]] = data_uri("assets/cards/" + filename)
    assert len(cards) == 108, "expected 108 card images, found %d" % len(cards)

    logo = data_uri("assets/logo.png")
    favicon = data_uri("assets/favicon.png")
    icon192 = data_uri("assets/icon-192.png")
    icon512 = data_uri("assets/icon-512.png")

    # Supplied Tutor Bot clips are embedded when available. The manifest's
    # literal .mp3 names map to the supplied .mp3.wav files; missing recap
    # clips intentionally remain text-only rather than being synthesized.
    audio = {}
    audio_folder = os.path.join(HERE, "assets", "audio")
    if os.path.isdir(audio_folder):
        for filename in sorted(os.listdir(audio_folder)):
            if not filename.endswith(".wav"):
                continue
            literal = filename[:-4]
            audio[literal] = data_uri("assets/audio/" + filename, "audio/wav")

    with open(os.path.join(HERE, "manifest.webmanifest"), "rb") as f:
        manifest = data_uri_raw(f.read(), "application/manifest+json")

    patch = (
        "<script>\n(function(){\n  var M = "
        + json.dumps(cards, separators=(",", ":"))
        + ";\n  Object.keys(M).forEach(function(k){ if (window.VUSAL_CARDS && window.VUSAL_CARDS[k]) window.VUSAL_CARDS[k].img = M[k]; });\n})();\n</script>\n"
    )

    html = html.replace('<link rel="stylesheet" href="style.css">', "<style>\n" + css + "\n</style>")
    html = (html.replace("manifest.webmanifest", manifest)
                .replace("assets/icon-192.png", icon192)
                .replace("assets/icon-512.png", icon512)
                .replace("assets/favicon.png", favicon)
                .replace("assets/logo.png", logo))
    html = html.replace('<script src="cards_data.js"></script>', "<script>\n" + js["cards_data.js"] + "\n</script>")
    html = html.replace('<script src="engine.js"></script>', "<script>\n" + js["engine.js"] + "\n</script>\n" + patch)
    html = html.replace('<script src="move_analysis.js"></script>', "<script>\n" + js["move_analysis.js"] + "\n</script>")
    html = html.replace('<script src="move_recognition.js"></script>', "<script>\n" + js["move_recognition.js"] + "\n</script>")
    html = html.replace('<script src="tutor_review.js"></script>', "<script>\n" + js["tutor_review.js"] + "\n</script>")
    html = html.replace('<script src="tutor_lessons.js"></script>', "<script>\n" + js["tutor_lessons.js"] + "\n</script>")
    html = html.replace('<script src="tutor_coach.js"></script>', "<script>\n" + js["tutor_coach.js"] + "\n</script>")
    audio_patch = "<script>window.VUSAL_AUDIO_FILES = " + json.dumps(audio, separators=(",", ":")) + ";</script>\n"
    html = html.replace('<script src="match_first_tutorial.js"></script>', audio_patch + "<script>\n" + js["match_first_tutorial.js"] + "\n</script>")
    html = html.replace('<script src="tutor_onboarding.js"></script>', "<script>\n" + js["tutor_onboarding.js"] + "\n</script>")
    html = html.replace('<script src="tutor_dialogue.js"></script>', "<script>\n" + js["tutor_dialogue.js"] + "\n</script>")
    html = html.replace('<script src="jazz_data.js"></script>', "<script>\n" + js["jazz_data.js"] + "\n</script>")
    html = html.replace('<script src="app.js"></script>', "<script>\n" + js["app.js"] + "\n</script>")

    assert "<script src=" not in html, "external script left in standalone build"
    assert 'href="style.css"' not in html, "external stylesheet left in standalone build"
    assert 'id="tutorDialogue"' in html, "Tutor introduction missing from standalone build"
    assert 'id="tutorCompanion"' in html, "Tutor match companion missing from standalone build"
    assert "VusalTutorDialogue" in html, "Tutor dialogue controller missing from standalone build"
    assert "createCompanion" in html, "Compact Tutor companion controller missing from standalone build"
    assert "VusalTutorOnboarding" in html, "Tutor onboarding controller missing from standalone build"
    assert "VusalMatchFirstTutorial" in html, "Match-first tutorial controller missing from standalone build"
    assert "ASK TUTOR: MOVE OVERVIEW" in html, "Move Overview missing from standalone build"
    # Card artwork and available Tutor Bot clips are embedded. Jazz is
    # intentionally external: the 19 MP3s stay in assets/jazz (packed in
    # assets.zip). Missing clips retain their exact on-screen text fallback.
    assert "assets/" not in html.replace("assets/cards/", "").replace("assets/jazz", "").replace("assets/audio", ""), "unexpected external asset left in standalone build"

    with open(OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("wrote", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
