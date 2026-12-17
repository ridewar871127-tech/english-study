import argparse
import datetime
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

DEFAULT_CONFIG = r"C:\Users\User_PC\AppData\Local\KindleCommute\notion_commute.json"
FALLBACK_CONFIG = r"C:\Users\User_PC\.gemini\config\notion_commute.json"
NOTION_VERSION = "2022-06-28"
DB_TITLE = "🌅 출근길 원서 브리핑 — The Housemaid"


def extract_uuid(raw: str) -> str:
    clean = str(raw or "").strip().split("?")[0].split("#")[0]
    matches = re.findall(r"[0-9a-fA-F]{32}", clean.replace("-", ""))
    if not matches:
        return ""
    h = matches[-1].lower()
    return f"{h[0:8]}-{h[8:12]}-{h[12:16]}-{h[16:20]}-{h[20:32]}"


def notion_request(token: str, method: str, path: str, body=None):
    url = f"https://api.notion.com/v1{path}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Notion-Version": NOTION_VERSION,
        "Content-Type": "application/json; charset=utf-8",
    }
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        err_body = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Notion API HTTP {e.code}: {err_body}") from e


def rt(text: str, bold: bool = False, italic: bool = False, code: bool = False, color: str = "default"):
    # Notion limits each rich_text chunk to 2000 chars
    s = str(text or "")[:1950]
    return {
        "type": "text",
        "text": {"content": s},
        "annotations": {
            "bold": bold,
            "italic": italic,
            "strikethrough": False,
            "underline": False,
            "code": code,
            "color": color,
        },
    }


def h2(text: str):
    return {"object": "block", "type": "heading_2", "heading_2": {"rich_text": [rt(text, bold=True)]}}


def bullet(rich_texts):
    return {"object": "block", "type": "bulleted_list_item", "bulleted_list_item": {"rich_text": rich_texts}}


def callout(icon: str, rich_texts, color: str = "gray_background", children=None):
    blk = {
        "object": "block",
        "type": "callout",
        "callout": {
            "icon": {"type": "emoji", "emoji": icon},
            "color": color,
            "rich_text": rich_texts,
        },
    }
    if children:
        blk["callout"]["children"] = children
    return blk


def toggle(rich_texts, children, color: str = "default"):
    return {
        "object": "block",
        "type": "toggle",
        "toggle": {
            "rich_text": rich_texts,
            "color": color,
            "children": children,
        },
    }


def para(rich_texts):
    return {"object": "block", "type": "paragraph", "paragraph": {"rich_text": rich_texts}}


def divider():
    return {"object": "block", "type": "divider", "divider": {}}


def ensure_database(cfg: dict, cfg_path: str) -> str:
    token = cfg["token"].strip()
    db_id = str(cfg.get("database_id") or "").strip()
    if db_id:
        try:
            notion_request(token, "GET", f"/databases/{db_id}")
            return db_id
        except Exception:
            pass

    parent_id = extract_uuid(cfg.get("parent_page_url") or cfg.get("parent_page_id") or "")
    if not parent_id:
        raise ValueError("노션 상위 페이지 링크(parent_page_url)에서 페이지 ID를 찾을 수 없습니다.")

    # Check if the target itself is already a database
    try:
        notion_request(token, "GET", f"/databases/{parent_id}")
        cfg["database_id"] = parent_id
        with open(cfg_path, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
        return parent_id
    except Exception:
        pass

    payload = {
        "parent": {"type": "page_id", "page_id": parent_id},
        "icon": {"type": "emoji", "emoji": "🌅"},
        "title": [rt(DB_TITLE, bold=True)],
        "properties": {
            "제목": {"title": {}},
            "챕터": {"number": {"format": "number"}},
            "원서": {"select": {}},
            "날짜": {"date": {}},
            "재생 시간": {"rich_text": {}},
            "학습 완료": {"checkbox": {}},
        },
    }
    created = notion_request(token, "POST", "/databases", payload)
    db_id = created["id"]
    cfg["database_id"] = db_id
    with open(cfg_path, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    print(f"CREATED_DB: {db_id}", flush=True)
    return db_id


def build_blocks(spec: dict, audio_url: str, duration_str: str, player_url: str = ""):
    blocks = []
    ch = spec["chapter"]
    book = spec.get("book", "The Housemaid")
    author = spec.get("author", "Freida McFadden")

    # Top info callout
    blocks.append(
        callout(
            "🎧",
            [
                rt(f"{book} — Chapter {ch}", bold=True),
                rt(f" ({author})\n"),
                rt(f"재생 시간: {duration_str} · AI 2인 진행 (한국어 여성 F1 + 영어 원어민 남성 M1 · 스포일러 없음)", color="gray"),
            ],
            color="blue_background",
        )
    )

    # Prominent Sticky Mobile Player callout (scroll-safe & lock-screen-safe!)
    if player_url:
        blocks.append(
            callout(
                "📱",
                [
                    {
                        "type": "text",
                        "text": {"content": f"스크롤·화면꺼짐에도 안 끊기는 전용 플레이어 열기 (Ch.{ch:02d}) →", "link": {"url": player_url}},
                        "annotations": {"bold": True, "italic": False, "strikethrough": False, "underline": True, "code": False, "color": "purple"},
                    },
                    rt("\n※ 노션 기본 오디오는 스크롤하면 꺼질 수 있어요. 위 링크를 Safari / Chrome으로 열면 상단 고정 + 배속 + 이어듣기 + 잠금화면 재생이 모두 됩니다!", color="gray"),
                ],
                color="purple_background",
            )
        )

    # Native Notion audio player block (external HTTPS MP3 URL — bypasses Free plan 5MB upload cap!)
    if audio_url:
        blocks.append(
            {
                "object": "block",
                "type": "audio",
                "audio": {"type": "external", "external": {"url": audio_url}},
            }
        )
        blocks.append(
            para(
                [
                    rt("💡 팁: ", bold=True),
                    rt("노션 앱에서 위 오디오를 바로 재생하거나, 오프라인 저장이 필요하면 "),
                    {
                        "type": "text",
                        "text": {"content": "여기(MP3 직접 링크)", "link": {"url": audio_url}},
                        "annotations": {"bold": True, "italic": False, "strikethrough": False, "underline": True, "code": False, "color": "blue"},
                    },
                    rt("를 눌러 내려받으세요."),
                ]
            )
        )

    blocks.append(divider())

    # 1. Summary & reading points
    blocks.append(h2("📖 1. 스포일러 없는 줄거리 & 읽기 포인트"))
    for item in spec.get("summary_bullets", []):
        blocks.append(bullet([rt(item["label"] + ": ", bold=True), rt(item["text"])]))

    focus_pts = spec.get("focus_points", [])
    if focus_pts:
        blocks.append(
            callout(
                "👀",
                [rt("킨들 원서를 읽을 때 주목할 포인트", bold=True)],
                color="yellow_background",
                children=[bullet([rt(pt["label"] + ": ", bold=True), rt(pt["text"])]) for pt in focus_pts],
            )
        )

    blocks.append(divider())

    # 2. English story summary with mobile-friendly toggles
    blocks.append(h2("🎧 2. 쉬운 영어 스토리 요약 (토글을 눌러 해석 확인)"))
    for i, st in enumerate(spec.get("stories", []), start=1):
        blocks.append(
            toggle(
                [rt(f"{i}. ", bold=True, color="orange"), rt(st["en"], bold=True)],
                [
                    para([rt("🇰🇷 ", bold=True), rt(st["ko"])]),
                    para([rt("💡 ", bold=True), rt(st.get("tip", ""), color="blue")]),
                ],
            )
        )

    blocks.append(divider())

    # 3. 10 Key expressions (one-thumb mobile toggle flashcards!)
    blocks.append(h2("✨ 3. 핵심 영어 표현 · 어휘 10선 (눌러서 뜻·예문 확인)"))
    for i, v in enumerate(spec.get("vocabs", []), start=1):
        blocks.append(
            toggle(
                [
                    rt(f"{i}. {v['term']} ", bold=True, color="purple"),
                    rt(f"[{v['pos']}]", code=True),
                ],
                [
                    para([rt("뜻: ", bold=True), rt(v["meaning"], bold=True)]),
                    para([rt("뉘앙스: ", bold=True), rt(v.get("nuance", ""), color="gray")]),
                    para([rt("예문: ", bold=True), rt(v["example_en"], italic=True)]),
                    para([rt("해석: ", bold=True), rt(v["example_ko"])]),
                ],
            )
        )

    blocks.append(divider())

    # 4. Mini quiz
    blocks.append(h2("🧠 4. 출근길 1분 미니 복습 퀴즈"))
    for i, q in enumerate(spec.get("quiz", []), start=1):
        blocks.append(
            toggle(
                [rt(f"Q{i}. ", bold=True, color="green"), rt(q["question"])],
                [para([rt("정답: ", bold=True), rt(q["answer"], bold=True, color="green")])],
            )
        )

    blocks.append(divider())
    blocks.append(
        callout(
            "✅",
            [
                rt("오늘의 다음 액션: ", bold=True),
                rt(f"지금 핸드폰 Kindle 앱에서 Chapter {ch}을 읽거나 Assistive Reader로 들어보세요. 읽다가 걸리는 문장은 하이라이트만 남겨두면 퇴근 후 PC 스튜디오에서 한 번에 정독할 수 있습니다.\n"),
                rt("※ 저작권 보호를 위해 원서 원문을 복제하지 않고 자체 작성한 요약·오리지널 예문으로 구성했습니다.", color="gray"),
            ],
            color="green_background",
        )
    )
    return blocks


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--spec", required=True)
    p.add_argument("--audio-url", default="")
    p.add_argument("--player-url", default="")
    p.add_argument("--duration", default="08:00")
    p.add_argument("--date", default="")
    p.add_argument("--config", default=DEFAULT_CONFIG)
    p.add_argument("--progress", default=r"c:\Users\User_PC\Desktop\영어 듣기\출근길_브리핑\The_Housemaid\progress.json")
    args = p.parse_args()

    cfg_path = args.config
    if not os.path.exists(cfg_path) and os.path.exists(FALLBACK_CONFIG):
        cfg_path = FALLBACK_CONFIG
    if not os.path.exists(cfg_path):
        raise FileNotFoundError(f"Notion 설정 파일이 없습니다: {cfg_path}")

    with open(cfg_path, "r", encoding="utf-8") as f:
        cfg = json.load(f)
    with open(args.spec, "r", encoding="utf-8") as f:
        spec = json.load(f)

    token = cfg["token"].strip()
    db_id = ensure_database(cfg, cfg_path)

    ch = int(spec["chapter"])
    title = spec.get("title") or f"Ch.{ch:02d} — Chapter {ch}"
    book = spec.get("book", "The Housemaid")
    date_str = args.date or datetime.datetime.now().strftime("%Y-%m-%d")

    blocks = build_blocks(spec, args.audio_url, args.duration, args.player_url)
    first_batch = blocks[:95]
    rest_batch = blocks[95:]

    page_payload = {
        "parent": {"database_id": db_id},
        "icon": {"type": "emoji", "emoji": "📖"},
        "properties": {
            "제목": {"title": [rt(title, bold=True)]},
            "챕터": {"number": ch},
            "원서": {"select": {"name": book}},
            "날짜": {"date": {"start": date_str}},
            "재생 시간": {"rich_text": [rt(args.duration)]},
            "학습 완료": {"checkbox": False},
        },
        "children": first_batch,
    }
    created = notion_request(token, "POST", "/pages", page_payload)
    page_id = created["id"]
    page_url = created.get("url", "")

    while rest_batch:
        chunk = rest_batch[:95]
        rest_batch = rest_batch[95:]
        notion_request(token, "PATCH", f"/blocks/{page_id}/children", {"children": chunk})

    # Update progress.json
    prog = {"book": book, "author": spec.get("author", "Freida McFadden"), "last_published_chapter": 0, "history": []}
    if os.path.exists(args.progress):
        try:
            with open(args.progress, "r", encoding="utf-8") as f:
                prog = json.load(f)
        except Exception:
            pass
    prog["last_published_chapter"] = max(int(prog.get("last_published_chapter", 0)), ch)
    prog["next_chapter"] = prog["last_published_chapter"] + 1
    prog.setdefault("history", []).append(
        {"chapter": ch, "title": title, "date": date_str, "notion_page_id": page_id, "notion_url": page_url}
    )
    os.makedirs(os.path.dirname(os.path.abspath(args.progress)), exist_ok=True)
    with open(args.progress, "w", encoding="utf-8") as f:
        json.dump(prog, f, ensure_ascii=False, indent=2)

    print(f"PUBLISHED_OK|{ch}|{page_id}|{page_url}", flush=True)


if __name__ == "__main__":
    main()
