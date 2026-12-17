import argparse
import glob
import html
import json
import os
import re
import urllib.parse

PLAYER_TEMPLATE = r"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#070b14" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <title>🎧 __PAGE_TITLE__</title>
  <style>
    :root {
      --bg: #070b14;
      --card: #111827;
      --card-2: #161f33;
      --border: #25324a;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --amber: #f59e0b;
      --indigo: #818cf8;
      --green: #34d399;
    }
    * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
      background: radial-gradient(circle at top right, #1e1b4b 0%, var(--bg) 42%);
      color: var(--text);
      line-height: 1.65;
      padding: 12px 14px calc(56px + env(safe-area-inset-bottom));
    }
    .wrap { max-width: 720px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 13px;
    }
    .nav-link {
      color: #c7d2fe;
      text-decoration: none;
      background: rgba(30, 41, 59, 0.85);
      border: 1px solid #334155;
      border-radius: 9px;
      padding: 6px 11px;
      font-weight: 600;
      white-space: nowrap;
    }
    .hero {
      background: linear-gradient(135deg, rgba(245,158,11,0.16), rgba(99,102,241,0.14));
      border: 1px solid rgba(245,158,11,0.45);
      border-radius: 16px;
      padding: 16px 17px;
    }
    .badge {
      display: inline-block;
      font-size: 11.5px;
      font-weight: 700;
      color: #fde68a;
      background: rgba(245,158,11,0.2);
      border: 1px solid rgba(245,158,11,0.45);
      border-radius: 999px;
      padding: 3px 10px;
      margin-bottom: 7px;
    }
    h1 { margin: 0 0 5px; font-size: 20px; line-height: 1.3; }
    .sub { margin: 0; color: #cbd5e1; font-size: 12.5px; }

    /* Sticky persistent player — NEVER unloads on scroll! */
    .player-sticky {
      position: -webkit-sticky;
      position: sticky;
      top: calc(6px + env(safe-area-inset-top));
      z-index: 100;
      background: rgba(15, 23, 42, 0.96);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border: 1px solid rgba(129, 140, 248, 0.65);
      border-radius: 15px;
      padding: 12px 13px;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.55);
    }
    .player-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #c7d2fe;
      font-weight: 700;
      margin-bottom: 6px;
      gap: 6px;
    }
    .resume-pill {
      font-size: 11px;
      color: #6ee7b7;
      font-weight: 600;
    }
    audio { width: 100%; height: 42px; border-radius: 8px; display: block; }
    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 8px;
      align-items: center;
      justify-content: space-between;
    }
    .btn-group { display: flex; gap: 5px; flex-wrap: wrap; }
    button, .dl-btn {
      background: #1e293b;
      color: var(--text);
      border: 1px solid #334155;
      border-radius: 8px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    button:active, .dl-btn:active { transform: scale(0.96); }
    button.active {
      background: rgba(99, 102, 241, 0.32);
      border-color: var(--indigo);
      color: #e0e7ff;
    }
    .tip-bar {
      font-size: 11.5px;
      color: #93c5fd;
      margin-top: 7px;
      line-height: 1.45;
    }

    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 15px;
    }
    .card h2 {
      margin: 0 0 11px;
      font-size: 15.5px;
      color: #fde68a;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    ul.pts { margin: 0; padding-left: 18px; color: #e2e8f0; font-size: 14px; }
    ul.pts li { margin-bottom: 7px; }
    .focus-box {
      margin-top: 12px;
      background: rgba(245, 158, 11, 0.08);
      border: 1px solid rgba(245, 158, 11, 0.32);
      border-radius: 10px;
      padding: 10px 12px;
      font-size: 13px;
    }
    .focus-box strong.ftitle { display: block; color: #fcd34d; margin-bottom: 5px; }

    .line-box {
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 11px;
      padding: 12px 13px;
      margin-bottom: 9px;
    }
    .line-en { font-size: 15px; font-weight: 600; color: #fff; margin-bottom: 5px; cursor: pointer; }
    .line-ko { font-size: 13.5px; color: #cbd5e1; margin-bottom: 4px; }
    .line-tip { font-size: 12px; color: #93c5fd; }
    .hide-ko .line-ko { filter: blur(6px); user-select: none; cursor: pointer; transition: filter 0.2s; }
    .hide-ko .line-ko.revealed { filter: none; }

    .vocab-item {
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 11px;
      padding: 11px 13px;
      margin-bottom: 8px;
    }
    .vocab-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; cursor: pointer; }
    .vocab-term { font-size: 15px; font-weight: 700; color: #fcd34d; }
    .vocab-pos {
      font-size: 11px;
      color: #c7d2fe;
      background: rgba(99, 102, 241, 0.22);
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .vocab-meaning { font-size: 13.5px; color: #e2e8f0; margin-top: 5px; font-weight: 600; }
    .vocab-nuance { font-size: 12px; color: #94a3b8; margin-top: 2px; }
    .vocab-ex { font-size: 12.5px; color: #cbd5e1; margin-top: 6px; border-top: 1px dashed #29364f; padding-top: 6px; cursor: pointer; }
    .hide-vocab .vocab-body { display: none; }
    .hide-vocab .vocab-item.open .vocab-body { display: block; }

    .quiz-q {
      background: var(--card-2);
      border: 1px solid var(--border);
      border-radius: 11px;
      padding: 12px;
      margin-bottom: 8px;
      font-size: 13.5px;
    }
    .quiz-ans {
      display: none;
      margin-top: 7px;
      color: var(--green);
      font-weight: 700;
      font-size: 14px;
    }
    .note-foot { font-size: 11.5px; color: var(--muted); text-align: center; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="wrap">
    <nav class="topbar">
      <a class="nav-link" href="./index.html">📚 챕터 목록</a>
      <div style="display:flex; gap:6px;">
        __PREV_LINK__
        __NEXT_LINK__
      </div>
    </nav>

    <header class="hero">
      <span class="badge">🎧 __BOOK__ · __DURATION__ · AI 2인 진행</span>
      <h1>__TITLE__</h1>
      <p class="sub">__AUTHOR__ · 스크롤해도 상단 고정 · 스포일러 없음</p>
    </header>

    <section class="player-sticky" aria-label="고정 오디오 플레이어">
      <div class="player-head">
        <span>🎙️ 한·영 출근길 오디오 (__DURATION__)</span>
        <span class="resume-pill" id="resumePill"></span>
      </div>
      <audio id="audio" controls preload="metadata" playsinline src="__AUDIO_SRC__"></audio>
      <div class="controls">
        <div class="btn-group">
          <button type="button" onclick="skip(-10)">⏪ -10초</button>
          <button type="button" onclick="skip(10)">⏩ +10초</button>
          <a class="dl-btn" href="__AUDIO_SRC__" download>⬇ 저장</a>
        </div>
        <div class="btn-group" id="speedBtns">
          <button type="button" onclick="setRate(0.85, this)">0.85x</button>
          <button type="button" class="active" onclick="setRate(1.0, this)">1.0x</button>
          <button type="button" onclick="setRate(1.15, this)">1.15x</button>
          <button type="button" onclick="setRate(1.3, this)">1.3x</button>
        </div>
      </div>
      <div class="tip-bar">💡 노션 앱 안에서 열었다면 <strong>Safari / Chrome으로 열기</strong>를 누르면 화면을 꺼도 계속 재생됩니다.</div>
    </section>

    <section class="card">
      <h2>📖 1. 줄거리 &amp; 읽기 포인트</h2>
      <ul class="pts" id="summaryList"></ul>
      <div class="focus-box" id="focusBox" style="display:none;">
        <strong class="ftitle">👀 킨들 원서 읽을 때 주목할 포인트</strong>
        <ul class="pts" id="focusList"></ul>
      </div>
    </section>

    <section class="card" id="storyCard">
      <h2>
        <span>🎧 2. 쉬운 영어 스토리 요약</span>
        <button type="button" id="btnToggleKo" onclick="toggleKo()">🙈 해석 가리기</button>
      </h2>
      <div id="storyList"></div>
    </section>

    <section class="card" id="vocabCard">
      <h2>
        <span>✨ 3. 핵심 표현 · 어휘 10선</span>
        <button type="button" id="btnToggleVocab" onclick="toggleVocab()">🙈 암기 모드</button>
      </h2>
      <div id="vocabList"></div>
    </section>

    <section class="card">
      <h2>🧠 4. 출근길 1분 미니 퀴즈</h2>
      <div id="quizList"></div>
    </section>

    <p class="note-foot">
      ※ 저작권 보호를 위해 원서 원문을 복제하지 않고 자체 작성한 요약·오리지널 예문으로 구성했습니다.<br />
      원문 전체 낭독은 스마트폰 Kindle 앱의 <strong>Assistive Reader</strong> 또는 <strong>Audible</strong>을 함께 이용해 주세요.
    </p>
  </div>

  <script>
    const DATA = __DATA_JSON__;
    const POS_KEY = "commute_pos_" + (DATA.book || "book") + "_ch" + DATA.chapter;
    const audio = document.getElementById("audio");
    const resumePill = document.getElementById("resumePill");

    function fmtTime(sec) {
      sec = Math.max(0, Math.floor(sec || 0));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return m + ":" + String(s).padStart(2, "0");
    }

    // Auto-save & resume playback position
    audio.addEventListener("loadedmetadata", () => {
      try {
        const saved = parseFloat(localStorage.getItem(POS_KEY) || "0");
        if (saved > 5 && audio.duration && saved < audio.duration - 5) {
          audio.currentTime = saved;
          resumePill.textContent = "이어듣기 " + fmtTime(saved);
        }
      } catch (_) {}
    });
    audio.addEventListener("timeupdate", () => {
      if (audio.currentTime > 3) {
        try { localStorage.setItem(POS_KEY, String(Math.floor(audio.currentTime))); } catch (_) {}
      }
    });
    audio.addEventListener("ended", () => {
      try { localStorage.removeItem(POS_KEY); } catch (_) {}
      resumePill.textContent = "✓ 완청!";
    });

    function skip(sec) {
      audio.currentTime = Math.max(0, Math.min(audio.duration || 99999, audio.currentTime + sec));
    }
    function setRate(r, btn) {
      audio.playbackRate = r;
      document.querySelectorAll("#speedBtns button").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
    }

    // Lock-screen / Bluetooth MediaSession controls (iOS Safari & Android Chrome)
    if ("mediaSession" in navigator) {
      const setupMeta = () => {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: DATA.title || ("Chapter " + DATA.chapter),
            artist: (DATA.book || "The Housemaid") + " · 출근길 브리핑",
            album: DATA.author || "Freida McFadden"
          });
        } catch (_) {}
      };
      audio.addEventListener("play", setupMeta);
      setupMeta();
      const bind = (act, fn) => { try { navigator.mediaSession.setActionHandler(act, fn); } catch (_) {} };
      bind("play", () => audio.play());
      bind("pause", () => audio.pause());
      bind("seekbackward", (d) => skip(-(d && d.seekOffset ? d.seekOffset : 10)));
      bind("seekforward", (d) => skip(d && d.seekOffset ? d.seekOffset : 10));
      bind("seekto", (d) => { if (d && typeof d.seekTime === "number") audio.currentTime = d.seekTime; });
    }

    function toggleKo() {
      const card = document.getElementById("storyCard");
      const btn = document.getElementById("btnToggleKo");
      const hidden = card.classList.toggle("hide-ko");
      document.querySelectorAll(".line-ko").forEach(el => el.classList.remove("revealed"));
      btn.textContent = hidden ? "👀 해석 보기" : "🙈 해석 가리기";
    }
    function toggleVocab() {
      const card = document.getElementById("vocabCard");
      const btn = document.getElementById("btnToggleVocab");
      const hidden = card.classList.toggle("hide-vocab");
      document.querySelectorAll(".vocab-item").forEach(el => el.classList.remove("open"));
      btn.textContent = hidden ? "👀 전체 뜻 보기" : "🙈 암기 모드";
    }
    function speakEn(text) {
      if (!("speechSynthesis" in window)) return;
      if (!audio.paused) audio.pause();
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const best = voices.find(v => v.lang === "en-US" && /Natural|Aria|Jenny|Guy|Google/i.test(v.name));
      if (best) u.voice = best;
      window.speechSynthesis.speak(u);
    }

    // Render summary
    const sumUl = document.getElementById("summaryList");
    (DATA.summary_bullets || []).forEach(b => {
      const li = document.createElement("li");
      const st = document.createElement("strong");
      st.textContent = b.label + ": ";
      li.appendChild(st);
      li.appendChild(document.createTextNode(b.text));
      sumUl.appendChild(li);
    });

    if (DATA.focus_points && DATA.focus_points.length) {
      document.getElementById("focusBox").style.display = "block";
      const fUl = document.getElementById("focusList");
      DATA.focus_points.forEach(p => {
        const li = document.createElement("li");
        const st = document.createElement("strong");
        st.textContent = p.label + ": ";
        li.appendChild(st);
        li.appendChild(document.createTextNode(p.text));
        fUl.appendChild(li);
      });
    }

    // Render story lines
    const sList = document.getElementById("storyList");
    (DATA.stories || []).forEach((s, i) => {
      const div = document.createElement("div");
      div.className = "line-box";
      const enEl = document.createElement("div");
      enEl.className = "line-en";
      enEl.textContent = (i + 1) + ". " + s.en + " 🔊";
      enEl.addEventListener("click", () => speakEn(s.en));
      const koEl = document.createElement("div");
      koEl.className = "line-ko";
      koEl.textContent = s.ko;
      koEl.addEventListener("click", () => koEl.classList.toggle("revealed"));
      div.appendChild(enEl);
      div.appendChild(koEl);
      if (s.tip) {
        const tipEl = document.createElement("div");
        tipEl.className = "line-tip";
        tipEl.textContent = "💡 " + s.tip;
        div.appendChild(tipEl);
      }
      sList.appendChild(div);
    });

    // Render vocab flashcards
    const vList = document.getElementById("vocabList");
    (DATA.vocabs || []).forEach((v, i) => {
      const div = document.createElement("div");
      div.className = "vocab-item";
      const top = document.createElement("div");
      top.className = "vocab-top";
      const term = document.createElement("span");
      term.className = "vocab-term";
      term.textContent = (i + 1) + ". " + v.term + " 🔊";
      const pos = document.createElement("span");
      pos.className = "vocab-pos";
      pos.textContent = v.pos || "";
      top.appendChild(term);
      top.appendChild(pos);
      top.addEventListener("click", () => {
        if (document.getElementById("vocabCard").classList.contains("hide-vocab")) {
          div.classList.toggle("open");
        }
        speakEn(v.term);
      });

      const body = document.createElement("div");
      body.className = "vocab-body";
      const mEl = document.createElement("div");
      mEl.className = "vocab-meaning";
      mEl.textContent = v.meaning || "";
      body.appendChild(mEl);
      if (v.nuance) {
        const nEl = document.createElement("div");
        nEl.className = "vocab-nuance";
        nEl.textContent = v.nuance;
        body.appendChild(nEl);
      }
      const exEl = document.createElement("div");
      exEl.className = "vocab-ex";
      const exStrong = document.createElement("strong");
      exStrong.textContent = (v.example_en || "") + " 🔊";
      exEl.appendChild(exStrong);
      exEl.appendChild(document.createElement("br"));
      exEl.appendChild(document.createTextNode(v.example_ko || ""));
      exEl.addEventListener("click", () => speakEn(v.example_en || ""));
      body.appendChild(exEl);

      div.appendChild(top);
      div.appendChild(body);
      vList.appendChild(div);
    });

    // Render quiz
    const qList = document.getElementById("quizList");
    (DATA.quiz || []).forEach((q, i) => {
      const div = document.createElement("div");
      div.className = "quiz-q";
      const qt = document.createElement("div");
      const qb = document.createElement("strong");
      qb.textContent = "Q" + (i + 1) + ". ";
      qt.appendChild(qb);
      qt.appendChild(document.createTextNode(q.question));
      const btn = document.createElement("button");
      btn.type = "button";
      btn.style.marginTop = "6px";
      btn.textContent = "정답 확인";
      const ans = document.createElement("div");
      ans.className = "quiz-ans";
      ans.textContent = q.answer;
      btn.addEventListener("click", () => {
        ans.style.display = ans.style.display === "block" ? "none" : "block";
      });
      div.appendChild(qt);
      div.appendChild(btn);
      div.appendChild(ans);
      qList.appendChild(div);
    });
  </script>
</body>
</html>
"""

INDEX_TEMPLATE = r"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#070b14" />
  <title>🌅 출근길 영어원서 브리핑 — __BOOK__</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif;
      background: radial-gradient(circle at top right, #1e1b4b 0%, #070b14 45%);
      color: #f1f5f9;
      padding: 20px 14px 48px;
    }
    .wrap { max-width: 680px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
    .hero {
      background: linear-gradient(135deg, rgba(245,158,11,0.18), rgba(99,102,241,0.15));
      border: 1px solid rgba(245,158,11,0.45);
      border-radius: 16px;
      padding: 20px;
    }
    h1 { margin: 0 0 6px; font-size: 22px; }
    p { margin: 0; color: #cbd5e1; font-size: 13.5px; line-height: 1.5; }
    .item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: #111827;
      border: 1px solid #25324a;
      border-radius: 14px;
      padding: 15px 16px;
      text-decoration: none;
      color: #f1f5f9;
    }
    .item:hover { border-color: #818cf8; }
    .item-title { font-size: 16px; font-weight: 700; color: #fde68a; }
    .item-meta { font-size: 12.5px; color: #94a3b8; margin-top: 3px; }
    .play-pill {
      background: rgba(99, 102, 241, 0.25);
      border: 1px solid #818cf8;
      color: #e0e7ff;
      border-radius: 999px;
      padding: 7px 13px;
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
    }
    .tip { font-size: 12px; color: #94a3b8; text-align: center; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <h1>🌅 __BOOK__</h1>
      <p>__AUTHOR__ · 평일 아침 출근길 AI 영어원서 브리핑 (총 __COUNT__개 챕터)<br />스크롤·화면 잠금에도 끊기지 않는 상단 고정 오디오 플레이어</p>
    </header>
    __ITEMS__
    <p class="tip">💡 Chrome/Safari에서 <strong>홈 화면에 추가</strong>해 두시면 앱처럼 한 번에 열 수 있습니다.</p>
  </div>
</body>
</html>
"""


def render_all(book_dir: str, durations: dict):
    spec_files = sorted(glob.glob(os.path.join(book_dir, "ch*_spec.json")))
    chapters = []
    for sf in spec_files:
        with open(sf, "r", encoding="utf-8") as f:
            spec = json.load(f)
        ch = int(spec["chapter"])
        mp3_check = os.path.join(book_dir, f"Ch{ch:02d}_출근길_오디오.mp3")
        if not os.path.exists(mp3_check):
            continue
        chapters.append((ch, spec))
    chapters.sort(key=lambda x: x[0])

    ch_nums = [c[0] for c in chapters]
    book_name = chapters[0][1].get("book", "The Housemaid") if chapters else "The Housemaid"
    author_name = chapters[0][1].get("author", "Freida McFadden") if chapters else "Freida McFadden"

    for ch, spec in chapters:
        ch_tag = f"Ch{ch:02d}"
        mp3_name = f"{ch_tag}_출근길_오디오.mp3"
        audio_src = "./" + urllib.parse.quote(mp3_name)
        dur = durations.get(ch) or spec.get("duration") or "약 8분"
        title = spec.get("title") or f"{ch_tag} — Chapter {ch}"
        page_title = f"{title} | {book_name}"

        prev_link = f'<a class="nav-link" href="./ch{ch-1:02d}.html">◀ Ch.{ch-1:02d}</a>' if (ch - 1) in ch_nums else ""
        next_link = f'<a class="nav-link" href="./ch{ch+1:02d}.html">Ch.{ch+1:02d} ▶</a>' if (ch + 1) in ch_nums else ""

        safe_json = json.dumps(spec, ensure_ascii=False).replace("</", "<\\/")
        out_html = (
            PLAYER_TEMPLATE
            .replace("__PAGE_TITLE__", html.escape(page_title))
            .replace("__BOOK__", html.escape(book_name))
            .replace("__AUTHOR__", html.escape(author_name))
            .replace("__TITLE__", html.escape(title))
            .replace("__DURATION__", html.escape(dur))
            .replace("__AUDIO_SRC__", audio_src)
            .replace("__PREV_LINK__", prev_link)
            .replace("__NEXT_LINK__", next_link)
            .replace("__DATA_JSON__", safe_json)
        )

        # Clean short ASCII URL (ch01.html, ch02.html, ...)
        short_path = os.path.join(book_dir, f"ch{ch:02d}.html")
        with open(short_path, "w", encoding="utf-8") as f:
            f.write(out_html)

        # Keep legacy Korean filename synced if it exists (e.g., Ch01_출근길_모바일플레이어.html)
        legacy_path = os.path.join(book_dir, f"{ch_tag}_출근길_모바일플레이어.html")
        if ch == 1 or os.path.exists(legacy_path):
            with open(legacy_path, "w", encoding="utf-8") as f:
                f.write(out_html)
        print(f"RENDERED_PLAYER: {short_path}", flush=True)

    # Render index.html (newest chapter first for fast morning access!)
    items_html = []
    for ch, spec in reversed(chapters):
        title = spec.get("title") or f"Ch.{ch:02d} — Chapter {ch}"
        dur = durations.get(ch) or spec.get("duration") or "약 8분"
        v_cnt = len(spec.get("vocabs", []))
        items_html.append(
            f'<a class="item" href="./ch{ch:02d}.html">'
            f'<div><div class="item-title">{html.escape(title)}</div>'
            f'<div class="item-meta">🎧 {html.escape(dur)} · 핵심 표현 {v_cnt}선 · 퀴즈 3문제</div></div>'
            f'<span class="play-pill">▶ 듣기</span></a>'
        )
    idx_html = (
        INDEX_TEMPLATE
        .replace("__BOOK__", html.escape(book_name))
        .replace("__AUTHOR__", html.escape(author_name))
        .replace("__COUNT__", str(len(chapters)))
        .replace("__ITEMS__", "\n    ".join(items_html))
    )
    idx_path = os.path.join(book_dir, "index.html")
    with open(idx_path, "w", encoding="utf-8") as f:
        f.write(idx_html)
    print(f"RENDERED_INDEX: {idx_path} ({len(chapters)} chapters)", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--book-dir", default=r"c:\Users\User_PC\Desktop\영어 듣기\출근길_브리핑\The_Housemaid")
    p.add_argument("--durations", default="")
    args = p.parse_args()
    durations = {}
    for pair in str(args.durations or "").split(","):
        if "=" in pair:
            k, v = pair.split("=", 1)
            k = k.strip()
            if k.isdigit():
                durations[int(k)] = v.strip()
    render_all(args.book_dir, durations)
