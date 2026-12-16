(function () {
  "use strict";

  // Preserve identical localStorage keys so saved vocabulary, Notion connection, AI key, and history persist seamlessly!
  const STORAGE_VOCAB_KEY = "sitcom_dictation_vocab_v1";
  const STORAGE_NOTION_KEY = "sitcom_dictation_notion_v1";
  const STORAGE_KINDLE_HISTORY_KEY = "kindle_companion_history_v1";
  const STORAGE_KINDLE_AI_KEY = "kindle_companion_ai_key_v1";
  const STORAGE_KINDLE_BOOK_KEY = "kindle_companion_book_title_v1";
  const STORAGE_KINDLE_AI_CACHE_KEY = "kindle_companion_ai_cache_v1";
  const STORAGE_KINDLE_AUTO_TTS_KEY = "kindle_companion_auto_tts_v1";

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderClickableEnglishHtml(text) {
    const raw = String(text || "");
    const parts = raw.split(/([A-Za-z][A-Za-z'’-]*)/g);
    return parts
      .map((part) => {
        if (/^[A-Za-z][A-Za-z'’-]*$/.test(part)) {
          const cleanAttr = escapeHtml(part.replace(/’/g, "'"));
          return `<span class="clickable-word" data-word="${cleanAttr}" title="클릭해 '${cleanAttr}' 뜻 보기">${escapeHtml(part)}</span>`;
        }
        return escapeHtml(part);
      })
      .join("");
  }

  // ==================== Built-in Sample Kindle Passages ====================
  const KINDLE_SAMPLE_PASSAGES = [
    {
      book: "Atomic Habits — James Clear (p. 16)",
      passage:
        "Habits are the compound interest of self-improvement; the same way that money multiplies through compound interest, the effects of your habits multiply as you repeat them.",
      prebuilt: {
        isAi: true,
        koFull:
          "습관은 자기계발의 복리 이자와 같다. 돈이 복리를 통해 불어나는 것과 똑같은 방식으로, 당신의 습관이 내는 효과도 그것을 반복할수록 배가된다.",
        backbone:
          "뼈대 구조: [1절] Habits(S) + are(V) + the compound interest(C) ; [2절] the effects of your habits(S) + multiply(V) + [부사절 as you repeat them]",
        chunks: [
          { en: "Habits are the compound interest", ko: "습관은 복리 이자이다" },
          { en: "of self-improvement;", ko: "자기계발의; (즉, 다시 설명하자면)" },
          { en: "the same way that money multiplies through compound interest,", ko: "돈이 복리를 통해 불어나는 것과 똑같은 방식으로," },
          { en: "the effects of your habits multiply", ko: "당신의 습관이 지닌 효과들도 배로 불어난다" },
          { en: "as you repeat them.", ko: "당신이 그 습관들을 반복함에 따라." }
        ],
        grammarList: [
          {
            title: "세미콜론(;) 부연 대등 연결 & 관계부사 대용 that절 (the same way that ~)",
            desc: "원서에서 세미콜론(;)은 앞 문장의 핵심 비유(습관 = 복리)를 뒷문장에서 구체적 원리로 풀어줄 때 씁니다. 또한 'in the same way that S+V(~하는 것과 똑같은 방식으로)'에서 전치사 in이 생략되어 부사구처럼 문두를 이끕니다."
          },
          {
            title: "비례·시간 접속사 as (as you repeat them)",
            desc: "동사 'multiply(배가되다)'와 함께 쓰인 'as'는 단순 시간이 아니라 '~함에 따라 비례하여(~할수록)'라는 점진적 누적의 뉘앙스를 전달합니다."
          }
        ],
        vocab: [
          { term: "compound interest", typeLabel: "핵심 명사구", meaning: "복리(이자), 눈덩이처럼 불어나는 누적 효과", nuance: "원금뿐 아니라 붙은 이자에 다시 이자가 붙어 기하급수적으로 커지는 현상을 뜻합니다." },
          { term: "self-improvement", typeLabel: "명사", meaning: "자기계발, 자기 발전", nuance: "꾸준한 노력을 통해 스스로의 삶과 역량을 개선하는 일입니다." },
          { term: "multiply", typeLabel: "동사", meaning: "크게 증가하다, 배가되다, 증식하다", nuance: "단순히 조금 늘어나는(increase) 수준이 아니라 곱셈처럼 몇 배로 불어날 때 씁니다." }
        ]
      }
    },
    {
      book: "The Great Gatsby — F. Scott Fitzgerald (Ch. 1)",
      passage:
        "Whenever you feel like criticizing any one, just remember that all the people in this world haven't had the advantages that you've had.",
      prebuilt: {
        isAi: true,
        koFull:
          "누군가를 비판하고 싶은 마음이 들 때마다, 이 세상 모든 사람이 네가 누려온 그런 혜택들을 다 누리며 살지는 못했다는 사실을 기억하렴.",
        backbone:
          "뼈대 구조: [양보·시간 부사절 Whenever ~] , (You) just remember(명령문 본동사 V) + [목적어 명사절 that all the people ~ haven't had the advantages ~]",
        chunks: [
          { en: "Whenever you feel like criticizing any one,", ko: "네가 누군가를 비판하고 싶은 기분이 들 때마다," },
          { en: "just remember", ko: "그저 이 사실만은 꼭 기억하렴" },
          { en: "that all the people in this world haven't had", ko: "이 세상 모든 사람이 다 가졌던 것은 아니라는 점을 (부분부정)" },
          { en: "the advantages that you've had.", ko: "네가 지금껏 누려왔던 그 유리한 환경(혜택)들을." }
        ],
        grammarList: [
          {
            title: "전체어(all / every) + 부정어(not) = 부분부정 ('모두가 ~한 것은 아니다')",
            desc: "원서 독해에서 가장 오역하기 쉬운 핵심 구문입니다! 'all the people ~ haven't had'는 '아무도 못 누렸다(전체부정)'가 아니라 '세상 모든 사람이 다 누린 것은 아니다(누군가는 못 누렸다)'라는 부분부정입니다."
          },
          {
            title: "복합관계부사 Whenever + feel like V-ing (~하고 싶은 마음이 들다)",
            desc: "'Whenever(~할 때는 언제나)'가 시간·조건 부사절을 이끌고, 'feel like + 동명사(-ing)'가 '~하고 싶다'는 내면의 충동을 부드럽게 묘사합니다."
          }
        ],
        vocab: [
          { term: "feel like V-ing", typeLabel: "필수 구문", meaning: "~하고 싶은 기분(마음)이 들다", nuance: "'want to'보다 감성적·순간적으로 어떤 충동이나 기분이 올라올 때 씁니다." },
          { term: "criticize", typeLabel: "동사", meaning: "비판하다, 비난하다, 흠잡다", nuance: "남의 결점이나 잘못을 지적하고 평가하는 행위를 뜻합니다." },
          { term: "advantage", typeLabel: "명사", meaning: "(남보다 유리한) 혜택, 이점, 좋은 배경", nuance: "이 문맥에서는 주인공 닉이 타고난 부유하고 안정적인 가정·교육 배경을 뜻합니다." }
        ]
      }
    },
    {
      book: "Sapiens — Yuval Noah Harari (Part 1)",
      passage:
        "Sapiens can cooperate in extremely flexible ways with countless numbers of strangers, which is why Sapiens rule the world whereas ants eat our leftovers.",
      prebuilt: {
        isAi: true,
        koFull:
          "호모 사피엔스는 셀 수 없이 많은 낯선 사람들과 극도로 유연한 방식으로 협력할 수 있으며, 바로 그것이 개미들은 우리의 남은 음식 찌꺼기를 먹는 반면 사피엔스가 세상을 지배하는 이유이다.",
        backbone:
          "뼈대 구조: Sapiens(S) + can cooperate(V) ~ , which(앞 문장 전체 수식 계속적 관계대명사) + is(V) + why Sapiens rule the world [대조절 whereas ~]",
        chunks: [
          { en: "Sapiens can cooperate", ko: "사피엔스는 협력할 수 있다" },
          { en: "in extremely flexible ways", ko: "극도로 유연한 방식들로" },
          { en: "with countless numbers of strangers,", ko: "셀 수 없이 많은 낯선 타인들과 함께," },
          { en: "which is why Sapiens rule the world", ko: "그리고 바로 그것이 사피엔스가 세상을 지배하는 이유이다" },
          { en: "whereas ants eat our leftovers.", ko: "반면에 개미들은 우리가 남긴 찌꺼기를 먹는 데 비해." }
        ],
        grammarList: [
          {
            title: "앞 문장 전체를 받는 계속적 용법 (, which is why + 결과)",
            desc: "쉼표 뒤의 'which'는 특정 단어 하나가 아니라 앞 문장 전체('낯선 이들과 유연하게 협력할 수 있다는 사실')를 통째로 받아 '그리고 바로 그 때문에 ~한 결과가 나온다'로 자연스럽게 이어줍니다."
          },
          {
            title: "대조 접속사 whereas (~인 반면에)",
            desc: "논픽션 원서에서 두 대상(사피엔스 vs 개미)의 상반된 특성을 선명하게 대조할 때 'while'보다 훨씬 명확한 의미로 쓰이는 접속사입니다."
          }
        ],
        vocab: [
          { term: "cooperate", typeLabel: "동사", meaning: "협력하다, 협동하다", nuance: "공동의 목표를 위해 여러 개체가 힘을 합쳐 일하는 것을 뜻합니다." },
          { term: "countless", typeLabel: "형용사", meaning: "셀 수 없이 많은, 무수한", nuance: "'count(세다) + -less(~할 수 없는)'가 결합된 직관적인 형용사입니다." },
          { term: "leftovers", typeLabel: "명사(복수형)", meaning: "먹다 남은 음식, 찌꺼기", nuance: "보통 복수형 'leftovers'로 쓰여 식사 후 남은 음식을 가리킵니다." }
        ]
      }
    }
  ];

  // ==================== State ====================
  let savedVocab = loadJSON(STORAGE_VOCAB_KEY, []);
  let vocabModalFilter = "all";
  let webNotionCfg = loadJSON(STORAGE_NOTION_KEY, {
    token: "",
    targetUrl: "",
    databaseId: "",
    dbTitle: "",
    autoSync: true
  });

  let kindleAutoWatch = true;
  let kindleAutoTts = localStorage.getItem(STORAGE_KINDLE_AUTO_TTS_KEY) === "1";
  let kindlePollTimer = null;
  let lastKindleClipHash = "__INIT__";
  let kindleHistory = loadJSON(STORAGE_KINDLE_HISTORY_KEY, []);
  let kindleAiKey = String(localStorage.getItem(STORAGE_KINDLE_AI_KEY) || "").trim();
  let kindleBookTitle = String(localStorage.getItem(STORAGE_KINDLE_BOOK_KEY) || "").trim();
  let kindleAiCacheObj = loadJSON(STORAGE_KINDLE_AI_CACHE_KEY, {});
  let quickWordCache = new Map();
  let activeKindlePassage = "";
  let lastRenderedAnalysis = null;
  let activeQuickWordEntry = null;
  let cachedKindleGeminiModels = [];
  let bannerHideTimer = null;

  const elSavedVocabCount = document.getElementById("savedVocabCount");
  const elFeedbackBanner = document.getElementById("feedbackBanner");
  const elFeedbackText = document.getElementById("feedbackText");
  const elFeedbackAccuracy = document.getElementById("feedbackAccuracy");

  function showToastBanner(kind, message, rightInfo) {
    if (!elFeedbackBanner) return;
    elFeedbackBanner.className = `feedback-banner show ${kind}`;
    elFeedbackText.textContent = message;
    elFeedbackAccuracy.textContent = rightInfo || "";
    if (bannerHideTimer) clearTimeout(bannerHideTimer);
    bannerHideTimer = setTimeout(() => {
      elFeedbackBanner.className = "feedback-banner";
    }, 4500);
  }

  function updateHeaderIndicators() {
    if (elSavedVocabCount) elSavedVocabCount.textContent = String(savedVocab.length);

    const ttsBtn = document.getElementById("btnToggleAutoTts");
    if (ttsBtn) {
      ttsBtn.textContent = kindleAutoTts ? "🔊 자동 낭독: ON" : "🔇 자동 낭독: OFF";
      ttsBtn.style.borderColor = kindleAutoTts ? "#10b981" : "#64748b";
      ttsBtn.style.color = kindleAutoTts ? "#6ee7b7" : "#cbd5e1";
      ttsBtn.style.background = kindleAutoTts ? "rgba(16,185,129,0.18)" : "";
    }

    const aiBtn = document.getElementById("btnToggleKindleAiKey");
    if (aiBtn) {
      if (kindleAiKey) {
        aiBtn.textContent = "🟢 ✨ AI 해설: ON";
        aiBtn.style.borderColor = "#10b981";
        aiBtn.style.color = "#6ee7b7";
      } else {
        aiBtn.textContent = "✨ AI 키 설정";
        aiBtn.style.borderColor = "#818cf8";
        aiBtn.style.color = "#c7d2fe";
      }
    }

    const notionQuick = document.getElementById("notionQuickIndicator");
    if (notionQuick) {
      const connected = Boolean(webNotionCfg.token && webNotionCfg.targetUrl);
      if (connected && webNotionCfg.autoSync !== false) {
        notionQuick.textContent = `🟢 📓 노션 실시간 자동저장: 켜짐 (${webNotionCfg.dbTitle || "단어장 연동됨"})`;
        notionQuick.style.color = "#6ee7b7";
      } else {
        notionQuick.textContent = "⚪ 📓 노션 자동저장: 미연결 (우측 상단 단어장에서 연결 가능)";
        notionQuick.style.color = "var(--text-secondary)";
      }
    }
  }

  // ==================== Speech (TTS) ====================
  function speakEnglishText(text, rate) {
    const txt = String(text || "").trim();
    if (!txt || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(txt);
    utter.lang = "en-US";
    utter.rate = rate || 1.0;
    const voices = window.speechSynthesis.getVoices();
    const usVoice =
      voices.find((v) => v.lang === "en-US" && /Google|Natural|Aria|Guy|Jenny|Zira/i.test(v.name)) ||
      voices.find((v) => v.lang && v.lang.startsWith("en"));
    if (usVoice) utter.voice = usVoice;
    window.speechSynthesis.speak(utter);
  }

  // ==================== Notion Real-Time Auto-Sync ====================
  function extractWebNotionUuid(raw) {
    const cleanPath = String(raw || "").trim().split("?")[0].split("#")[0];
    const matches = cleanPath.replace(/-/g, "").match(/[0-9a-fA-F]{32}/g);
    if (!matches || !matches.length) return "";
    const hex = matches[matches.length - 1].toLowerCase();
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  async function webNotionProxy(token, method, path, body) {
    const resp = await fetch("/api/notion-proxy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, method, path, body })
    });
    return await resp.json();
  }

  function desiredWebNotionColumns() {
    return {
      "구분": {
        select: {
          options: [
            { name: "원서 어휘", color: "blue" },
            { name: "구동사", color: "purple" },
            { name: "관용어/숙어", color: "pink" },
            { name: "원서 문법·구문", color: "yellow" },
            { name: "문법 포인트", color: "yellow" },
            { name: "표현", color: "default" }
          ]
        }
      },
      "뜻 · 해설": { rich_text: {} },
      "뉘앙스 · 해석": { rich_text: {} },
      "원문 대사": { rich_text: {} },
      "작품명": { rich_text: {} },
      "저장일": { date: {} },
      "암기 완료": { checkbox: {} }
    };
  }

  async function inspectWebNotionDb(token, dbId, dbObjOverride) {
    const dbRes = dbObjOverride
      ? { ok: true, data: dbObjOverride }
      : await webNotionProxy(token, "GET", `/databases/${dbId}`);
    if (!dbRes.ok || !dbRes.data || dbRes.data.archived || dbRes.data.in_trash) return null;

    const props = dbRes.data.properties || {};
    let titlePropName = "표현 / 문법";
    Object.keys(props).forEach((k) => {
      if (props[k] && props[k].type === "title") titlePropName = k;
    });

    const desired = desiredWebNotionColumns();
    const missing = {};
    let hasMissing = false;
    Object.keys(desired).forEach((col) => {
      if (!props[col]) {
        missing[col] = desired[col];
        hasMissing = true;
      }
    });
    if (hasMissing) {
      await webNotionProxy(token, "PATCH", `/databases/${dbId}`, { properties: missing });
    }
    const titleArr = Array.isArray(dbRes.data.title) ? dbRes.data.title : [];
    const dbTitle =
      titleArr.map((t) => t.plain_text || "").join("").trim() || "📚 넷플릭스 영어 단어 · 문법장";
    return { databaseId: dbRes.data.id, titlePropName, dbTitle };
  }

  async function ensureWebNotionDb(token, targetUrl, cachedDbId) {
    const defaultTitle = "📚 넷플릭스 영어 단어 · 문법장";
    if (cachedDbId) {
      const cleanCached = extractWebNotionUuid(cachedDbId);
      if (cleanCached) {
        const ready = await inspectWebNotionDb(token, cleanCached);
        if (ready) return ready;
      }
    }
    const uuid = extractWebNotionUuid(targetUrl);
    if (!uuid) throw new Error("노션 페이지 링크(URL)에서 32자리 ID를 찾지 못했습니다.");

    const asDb = await webNotionProxy(token, "GET", `/databases/${uuid}`);
    if (asDb.ok && asDb.data && !asDb.data.archived) {
      const ready = await inspectWebNotionDb(token, uuid, asDb.data);
      if (ready) return ready;
    }
    if (asDb.status === 401) throw new Error("노션 API 토큰이 올바르지 않습니다.");

    const asPage = await webNotionProxy(token, "GET", `/pages/${uuid}`);
    if (asPage.status === 401) throw new Error("노션 API 토큰이 올바르지 않습니다.");
    if (!asPage.ok) {
      throw new Error("노션 페이지에 접근할 수 없습니다! 페이지 우측 상단 [•••] → [연결]에서 통합을 먼저 추가해 주세요.");
    }

    const children = await webNotionProxy(token, "GET", `/blocks/${uuid}/children?page_size=50`);
    if (children.ok && Array.isArray(children.data?.results)) {
      const existing = children.data.results.find(
        (b) =>
          b &&
          b.type === "child_database" &&
          !b.archived &&
          b.child_database &&
          /단어.*문법장|Dictation|Kindle/i.test(b.child_database.title || "")
      );
      if (existing) {
        const reused = await inspectWebNotionDb(token, existing.id);
        if (reused) return reused;
      }
    }

    const created = await webNotionProxy(token, "POST", "/databases", {
      parent: { type: "page_id", page_id: uuid },
      title: [{ type: "text", text: { content: defaultTitle } }],
      properties: Object.assign({ "표현 / 문법": { title: {} } }, desiredWebNotionColumns())
    });
    if (!created.ok) throw new Error(created.data?.message || "노션 표 자동 생성 실패");
    return { databaseId: created.data.id, titlePropName: "표현 / 문법", dbTitle: defaultTitle };
  }

  async function pushWebVocabItemToNotion(token, dbInfo, item) {
    const cat = String(item.kind === "grammar" ? "원서 문법·구문" : (item.typeLabel || "원서 어휘"))
      .replace(/,/g, "·")
      .slice(0, 80);
    const sentenceVal = item.sentence || item.example || "";
    const isoDate = (item.savedAt || new Date().toISOString()).slice(0, 10);

    const res = await webNotionProxy(token, "POST", "/pages", {
      parent: { database_id: dbInfo.databaseId },
      properties: {
        [dbInfo.titlePropName]: { title: [{ text: { content: String(item.term || "").slice(0, 300) } }] },
        "구분": { select: { name: cat || "원서 어휘" } },
        "뜻 · 해설": { rich_text: item.meaning ? [{ text: { content: String(item.meaning).slice(0, 1900) } }] : [] },
        "뉘앙스 · 해석": { rich_text: item.nuance ? [{ text: { content: String(item.nuance).slice(0, 1900) } }] : [] },
        "원문 대사": { rich_text: sentenceVal ? [{ text: { content: String(sentenceVal).slice(0, 1900) } }] : [] },
        "작품명": { rich_text: item.show ? [{ text: { content: String(item.show).slice(0, 300) } }] : [] },
        "저장일": { date: { start: isoDate } },
        "암기 완료": { checkbox: false }
      }
    });
    if (!res.ok) throw new Error(res.data?.message || `노션 저장 오류 (${res.status})`);
    return res.data.id;
  }

  function refreshWebNotionStatusUI() {
    const badge = document.getElementById("webNotionStatusBadge");
    const bulkBtn = document.getElementById("btnWebNotionBulkSync");
    const tokenIn = document.getElementById("webNotionTokenInput");
    const urlIn = document.getElementById("webNotionUrlInput");
    const autoChk = document.getElementById("webNotionAutoCheck");

    if (tokenIn && document.activeElement !== tokenIn && !tokenIn.value) tokenIn.value = webNotionCfg.token || "";
    if (urlIn && document.activeElement !== urlIn && !urlIn.value) urlIn.value = webNotionCfg.targetUrl || "";
    if (autoChk) autoChk.checked = webNotionCfg.autoSync !== false;

    const connected = Boolean(webNotionCfg.token && webNotionCfg.targetUrl);
    if (badge) {
      badge.textContent = connected
        ? `🟢 연결됨 (${webNotionCfg.dbTitle || "실시간 자동저장 ON"})`
        : "⚪ 미연결";
      badge.style.color = connected ? "#6ee7b7" : "#94a3b8";
    }
    if (bulkBtn) {
      const unsynced = savedVocab.filter((x) => !x.notionPageId).length;
      bulkBtn.style.display = connected && unsynced > 0 ? "inline-flex" : "none";
      bulkBtn.textContent = `🔄 미전송분 일괄 동기화(${unsynced})`;
    }
    updateHeaderIndicators();
  }

  function isVocabSaved(term) {
    const lower = String(term || "").toLowerCase();
    return savedVocab.some((item) => item.kind !== "grammar" && String(item.term || "").toLowerCase() === lower);
  }

  function toggleSaveVocab(vocabObj, showName, sentenceContext) {
    const isGrammar = vocabObj.kind === "grammar";
    const lowerTerm = String(vocabObj.term || "").toLowerCase();
    const idx = savedVocab.findIndex((item) =>
      isGrammar
        ? item.kind === "grammar" && item.term === vocabObj.term && item.sentence === sentenceContext
        : item.kind !== "grammar" && String(item.term || "").toLowerCase() === lowerTerm
    );

    if (idx >= 0) {
      const removed = savedVocab.splice(idx, 1)[0];
      if (removed && removed.notionPageId && webNotionCfg.token) {
        webNotionProxy(webNotionCfg.token, "PATCH", `/pages/${removed.notionPageId}`, { archived: true }).catch(() => {});
      }
      showToastBanner("retry", `'${vocabObj.term}' 항목을 단어장에서 삭제했습니다.`, "");
    } else {
      const newEntry = {
        ...vocabObj,
        show: showName,
        sentence: sentenceContext || vocabObj.example || "",
        savedAt: new Date().toISOString()
      };
      savedVocab.unshift(newEntry);

      if (webNotionCfg.token && webNotionCfg.targetUrl && webNotionCfg.autoSync !== false) {
        showToastBanner("success", `⏳ '${newEntry.term}' 단어장 저장 및 노션 전송 중...`, "");
        (async () => {
          try {
            const dbInfo = await ensureWebNotionDb(
              webNotionCfg.token,
              webNotionCfg.targetUrl,
              webNotionCfg.databaseId
            );
            const pageId = await pushWebVocabItemToNotion(webNotionCfg.token, dbInfo, newEntry);
            newEntry.notionPageId = pageId;
            if (dbInfo.databaseId !== webNotionCfg.databaseId) {
              webNotionCfg.databaseId = dbInfo.databaseId;
              webNotionCfg.dbTitle = dbInfo.dbTitle;
              saveJSON(STORAGE_NOTION_KEY, webNotionCfg);
            }
            saveJSON(STORAGE_VOCAB_KEY, savedVocab);
            refreshWebNotionStatusUI();
            showToastBanner("success", `📓 '${newEntry.term}' 항목이 노션 단어장에 실시간 자동 저장되었습니다!`, "노션 동기화됨");
          } catch (err) {
            showToastBanner("retry", `⚠️ 노션 자동저장 실패: ${err.message || err}`, "");
          }
        })();
      } else {
        showToastBanner("success", `★ '${newEntry.term}' 항목을 내 단어·문법장에 저장했습니다!`, "");
      }
    }

    saveJSON(STORAGE_VOCAB_KEY, savedVocab);
    refreshWebNotionStatusUI();
    updateQuickWordSaveButtonState();
  }

  function getFilteredVocabList() {
    if (vocabModalFilter === "grammar") return savedVocab.filter((x) => x.kind === "grammar");
    if (vocabModalFilter === "vocab") return savedVocab.filter((x) => x.kind !== "grammar");
    return savedVocab;
  }

  function renderSavedVocabModal() {
    refreshWebNotionStatusUI();
    const container = document.getElementById("savedVocabList");
    const filtered = getFilteredVocabList();

    if (filtered.length === 0) {
      container.innerHTML = `<p style="color:var(--text-secondary); font-size:14px; padding:8px 2px;">저장된 항목이 없습니다. 우측 원서 해설에서 <strong>[☆ 단어장 · 노션 저장]</strong> 또는 <strong>[☆ 구문·문법 저장]</strong>을 눌러보세요!</p>`;
      return;
    }

    container.innerHTML = "";
    filtered.forEach((v) => {
      const card = document.createElement("div");
      card.className = "vocab-item";
      if (v.kind === "grammar") card.style.borderLeft = "3px solid #f59e0b";
      card.innerHTML = `
        <div class="vocab-head">
          <div class="vocab-term-wrap">
            <span class="vocab-term" style="color:${v.kind === "grammar" ? "#fcd34d" : "#f472b6"};">${v.kind === "grammar" ? "🧩 " : ""}${escapeHtml(v.term)}</span>
            <span class="show-badge">${escapeHtml(v.show || "Kindle 원서")}</span>
            ${v.notionPageId ? `<span style="font-size:11px; color:#6ee7b7; font-weight:700;">📓 노션됨</span>` : ""}
          </div>
          <button class="btn btn-sm">삭제</button>
        </div>
        <div class="vocab-meaning">${escapeHtml(v.meaning || "")}</div>
        ${v.nuance ? `<div class="vocab-nuance">${escapeHtml(v.nuance)}</div>` : ""}
        ${v.sentence || v.example ? `<div class="vocab-example">"${escapeHtml(v.sentence || v.example)}"</div>` : ""}
      `;
      card.querySelector("button").addEventListener("click", () => {
        toggleSaveVocab(v, v.show, v.sentence);
        renderSavedVocabModal();
        if (lastRenderedAnalysis && activeKindlePassage) {
          renderKindleAnalysisResult(activeKindlePassage, lastRenderedAnalysis, kindleBookTitle);
        }
      });
      container.appendChild(card);
    });
  }

  function getTodayStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob(["\uFEFF" + content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  function exportToCsv() {
    const items = getFilteredVocabList();
    if (!items.length) return;
    const esc = (v) => `"${String(v || "").replace(/\r?\n/g, " ").trim().replace(/"/g, '""')}"`;
    const rows = [
      ["번호", "구분", "단어·숙어 / 구문명", "뜻 / 문법 해설", "뉘앙스 / 해석", "원서 문장", "출처 원서명", "저장일"].map(esc).join(",")
    ];
    items.forEach((item, i) => {
      rows.push(
        [
          i + 1,
          item.typeLabel || (item.kind === "grammar" ? "원서 문법·구문" : "원서 어휘"),
          item.term || "",
          item.meaning || "",
          item.nuance || "",
          item.sentence || item.example || "",
          item.show || "",
          item.savedAt ? item.savedAt.slice(0, 10) : ""
        ]
          .map(esc)
          .join(",")
      );
    });
    downloadBlob(rows.join("\r\n"), `킨들_영어원서_단어문법장_${getTodayStamp()}.csv`, "text/csv;charset=utf-8;");
  }

  function exportToTxt() {
    const items = getFilteredVocabList();
    if (!items.length) return;
    const lines = [
      "============================================================",
      `  Kindle English Book Studio — 나만의 영어원서 단어 & 구문 학습장`,
      `  내보낸 날짜: ${getTodayStamp()} (총 ${items.length}개 항목)`,
      "============================================================",
      ""
    ];
    items.forEach((item, i) => {
      const isG = item.kind === "grammar";
      lines.push(`[${i + 1}] ${isG ? "🧩 [구문·문법] " : "📚 [어휘·숙어] "}${item.term || ""} (${item.show || "Kindle 원서"})`);
      lines.push(` • 해설: ${item.meaning || ""}`);
      if (item.nuance) lines.push(` • 뉘앙스/참고: ${item.nuance}`);
      if (item.sentence || item.example) lines.push(` • 원서 문장: "${item.sentence || item.example}"`);
      lines.push("");
    });
    downloadBlob(lines.join("\r\n"), `킨들_영어원서_단어문법장_${getTodayStamp()}.txt`, "text/plain;charset=utf-8;");
  }

  // ==================== Full PC Settings & Data Backup / Restore (Feature ④) ====================
  function exportFullBackupJson() {
    const backup = {
      version: 2,
      exportedAt: new Date().toISOString(),
      savedVocab,
      webNotionCfg,
      kindleAiKey,
      kindleBookTitle,
      kindleHistory,
      kindleAutoTts
    };
    const jsonStr = JSON.stringify(backup, null, 2);
    const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `킨들스튜디오_전체백업_${getTodayStamp()}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
    showToastBanner("success", "💾 AI 키 · 노션 설정 · 단어장 · 원서 기록 전체 백업 파일을 다운로드했습니다!", "");
  }

  function importFullBackupJson(rawText) {
    try {
      const data = JSON.parse(rawText);
      if (!data || typeof data !== "object") throw new Error("잘못된 백업 파일 형식입니다.");

      if (Array.isArray(data.savedVocab)) {
        savedVocab = data.savedVocab;
        saveJSON(STORAGE_VOCAB_KEY, savedVocab);
      }
      if (data.webNotionCfg && typeof data.webNotionCfg === "object") {
        webNotionCfg = data.webNotionCfg;
        saveJSON(STORAGE_NOTION_KEY, webNotionCfg);
      }
      if (typeof data.kindleAiKey === "string") {
        kindleAiKey = data.kindleAiKey;
        localStorage.setItem(STORAGE_KINDLE_AI_KEY, kindleAiKey);
        const keyIn = document.getElementById("kindleAiKeyInput");
        if (keyIn) keyIn.value = kindleAiKey;
      }
      if (typeof data.kindleBookTitle === "string") {
        kindleBookTitle = data.kindleBookTitle;
        localStorage.setItem(STORAGE_KINDLE_BOOK_KEY, kindleBookTitle);
        const bIn = document.getElementById("kindleBookTitleInput");
        if (bIn) bIn.value = kindleBookTitle;
      }
      if (Array.isArray(data.kindleHistory)) {
        kindleHistory = data.kindleHistory;
        saveJSON(STORAGE_KINDLE_HISTORY_KEY, kindleHistory);
      }
      if (typeof data.kindleAutoTts === "boolean") {
        kindleAutoTts = data.kindleAutoTts;
        localStorage.setItem(STORAGE_KINDLE_AUTO_TTS_KEY, kindleAutoTts ? "1" : "0");
      }

      renderSavedVocabModal();
      renderKindleHistoryList();
      updateHeaderIndicators();
      showToastBanner(
        "success",
        `✓ 백업 복원 완료! (단어장 ${savedVocab.length}개 · 원서 기록 ${kindleHistory.length}개 · 노션/AI 설정 복구됨)`,
        ""
      );
    } catch (err) {
      showToastBanner("retry", `⚠️ 백업 파일 복원 실패: ${err.message || err}`, "");
    }
  }

  // ==================== ⚡ Instant Single-Word / Clicked-Word Dictionary (Feature ②) ====================
  function updateQuickWordSaveButtonState() {
    const btn = document.getElementById("btnQwSaveNotion");
    if (!btn || !activeQuickWordEntry) return;
    const saved = isVocabSaved(activeQuickWordEntry.term);
    btn.textContent = saved ? "★ 노션·단어장 저장됨" : "☆ 단어장 · 노션 즉시 저장";
    btn.classList.toggle("btn-toggle", saved);
    btn.classList.toggle("active", saved);
  }

  function renderQuickWordCard(entry) {
    activeQuickWordEntry = entry;
    const card = document.getElementById("quickWordCard");
    if (!card) return;
    card.style.display = "flex";

    document.getElementById("qwTerm").textContent = entry.term || "";
    document.getElementById("qwPhonetic").textContent = entry.phonetic || "";
    document.getElementById("qwPos").textContent = entry.typeLabel || "원서 어휘";
    document.getElementById("qwMeaningKo").textContent = entry.meaning || "뜻을 조회하는 중...";
    document.getElementById("qwNuance").textContent = entry.nuance || "";

    const synAntParts = [];
    if (entry.synonyms && entry.synonyms.length) synAntParts.push(`유의어: ${entry.synonyms.join(", ")}`);
    if (entry.antonyms && entry.antonyms.length) synAntParts.push(`반의어: ${entry.antonyms.join(", ")}`);
    document.getElementById("qwSynAnt").textContent = synAntParts.join("  ·  ");

    const exBox = document.getElementById("qwExamples");
    exBox.innerHTML = "";
    (entry.examples || []).forEach((ex) => {
      const div = document.createElement("div");
      div.style.cssText =
        "font-size:12.5px; background:rgba(15,23,42,0.7); border-left:2px solid #818cf8; padding:6px 9px; border-radius:4px;";
      div.innerHTML = `<div style="color:#e2e8f0; font-style:italic;">"${escapeHtml(ex.en || "")}"</div>${
        ex.ko ? `<div style="color:#93c5fd; margin-top:2px;">${escapeHtml(ex.ko)}</div>` : ""
      }`;
      exBox.appendChild(div);
    });

    updateQuickWordSaveButtonState();
  }

  async function requestAiSingleWordLookup(word, contextSentence) {
    const cleanKey = String(kindleAiKey || "").trim();
    if (!cleanKey) return null;
    const prompt = `한국인 영어원서 독자를 위해 영어 단어/숙어 "${word}"${
      contextSentence ? ` (원서 문맥: "${contextSentence}")` : ""
    }의 뜻을 순수 JSON으로만 답하세요.
{"term":"${word}","phonetic":"발음기호","typeLabel":"품사","meaning":"이 문맥에 딱 맞는 핵심 한국어 뜻 (주요 뜻 2~3개 포함)","nuance":"원서에서의 뉘앙스·어원 팁","synonyms":["유의어1","유의어2"],"antonyms":["반의어"],"examples":[{"en":"짧은 예문","ko":"한글 해석"}]}`;

    if (cleanKey.startsWith("sk-")) {
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cleanKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          max_tokens: 450,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }]
        })
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data?.error?.message || "AI 오류");
      return JSON.parse(data.choices[0].message.content);
    }

    const models = await ensureKindleGeminiModelList(cleanKey);
    for (const modelName of models.slice(0, 2)) {
      try {
        const genCfg = { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 500 };
        const url = `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${encodeURIComponent(cleanKey)}`;
        const resp = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: genCfg })
        });
        const data = await resp.json();
        if (!resp.ok || data.error) continue;
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const ansPart = parts.find((p) => !p.thought && typeof p.text === "string" && p.text.includes("{")) || parts[parts.length - 1];
        if (!ansPart || !ansPart.text) continue;
        let rawJson = ansPart.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
        const fb = rawJson.indexOf("{");
        const lb = rawJson.lastIndexOf("}");
        if (fb !== -1 && lb > fb) rawJson = rawJson.slice(fb, lb + 1);
        return JSON.parse(rawJson);
      } catch (_) {}
    }
    return null;
  }

  async function lookupQuickWord(rawWord, contextSentence, isStandaloneCopy) {
    const cleanWord = String(rawWord || "").replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, "").trim();
    if (!cleanWord) return;

    const cacheKey = `${cleanWord.toLowerCase()}::${contextSentence ? contextSentence.slice(0, 40) : ""}`;
    if (quickWordCache.has(cacheKey)) {
      renderQuickWordCard(quickWordCache.get(cacheKey));
      return;
    }

    // Immediate offline/loading render
    const offlineHit = window.KINDLE_ANALYZER ? window.KINDLE_ANALYZER.lookupOfflineWord(cleanWord) : null;
    const baseEntry = {
      term: offlineHit ? offlineHit.term : cleanWord,
      phonetic: "",
      typeLabel: offlineHit ? offlineHit.pos : "단어 조회 중...",
      meaning: offlineHit ? offlineHit.meaning : "⚡ 실시간 영한 사전에서 뜻을 불러오는 중...",
      nuance: offlineHit ? offlineHit.nuance : "",
      synonyms: [],
      antonyms: [],
      examples: [],
      sentence: contextSentence || ""
    };
    renderQuickWordCard(baseEntry);

    if (isStandaloneCopy) {
      const statusEl = document.getElementById("kindleAnalyzeStatus");
      if (statusEl) statusEl.textContent = `⚡ 단어 '${cleanWord}' 초고속 사전 모드`;
    }

    // 1. Free real-time dictionary + Korean translation via /api/dict-lookup (works even with ZERO API keys!)
    try {
      const r = await fetch(`/api/dict-lookup?w=${encodeURIComponent(cleanWord)}`);
      const d = await r.json();
      if (d && d.ok) {
        const merged = {
          term: offlineHit ? offlineHit.term : (d.word || cleanWord),
          phonetic: d.phonetic || "",
          typeLabel: offlineHit ? offlineHit.pos : (d.pos || "원서 어휘"),
          meaning: offlineHit ? offlineHit.meaning : (d.ko || (d.defs && d.defs[0]) || "사전 뜻 없음"),
          nuance: offlineHit
            ? offlineHit.nuance
            : (Array.isArray(d.defs) && d.defs.length ? `영영 풀이: ${d.defs.slice(0, 2).join(" / ")}` : ""),
          synonyms: Array.isArray(d.synonyms) ? d.synonyms : [],
          antonyms: Array.isArray(d.antonyms) ? d.antonyms : [],
          examples: Array.isArray(d.examples) ? d.examples : [],
          sentence: contextSentence || (d.examples && d.examples[0] ? d.examples[0].en : "")
        };
        quickWordCache.set(cacheKey, merged);
        if (activeQuickWordEntry && activeQuickWordEntry.term.toLowerCase() === baseEntry.term.toLowerCase()) {
          renderQuickWordCard(merged);
        }
      }
    } catch (_) {}

    // 2. If AI key is saved, refine with context-aware literary nuance!
    if (kindleAiKey) {
      try {
        const aiWord = await requestAiSingleWordLookup(cleanWord, contextSentence);
        if (aiWord && aiWord.meaning) {
          const aiEntry = {
            term: aiWord.term || cleanWord,
            phonetic: aiWord.phonetic || (activeQuickWordEntry && activeQuickWordEntry.phonetic) || "",
            typeLabel: aiWord.typeLabel || "원서 어휘",
            meaning: aiWord.meaning,
            nuance: aiWord.nuance || "",
            synonyms: Array.isArray(aiWord.synonyms) ? aiWord.synonyms : [],
            antonyms: Array.isArray(aiWord.antonyms) ? aiWord.antonyms : [],
            examples: Array.isArray(aiWord.examples) ? aiWord.examples : [],
            sentence: contextSentence || (aiWord.examples && aiWord.examples[0] ? aiWord.examples[0].en : "")
          };
          quickWordCache.set(cacheKey, aiEntry);
          renderQuickWordCard(aiEntry);
        }
      } catch (_) {}
    }
  }

  // ==================== Kindle Real-Time Clipboard Watcher & AI Analyzer ====================
  function startKindleClipboardPolling() {
    stopKindleClipboardPolling();
    lastKindleClipHash = "__INIT__";
    if (!kindleAutoWatch) return;

    const pollOnce = async () => {
      if (!kindleAutoWatch) return;
      try {
        const res = await fetch("/api/kindle-clipboard");
        const snap = await res.json();
        if (!snap || !snap.ok) return;

        if (lastKindleClipHash === "__INIT__") {
          lastKindleClipHash = snap.hash || "";
          return;
        }
        if (!snap.hash || snap.hash === lastKindleClipHash) return;
        lastKindleClipHash = snap.hash;

        if (snap.kind === "text" && snap.text) {
          const parsed = window.KINDLE_ANALYZER
            ? window.KINDLE_ANALYZER.parseKindleClipboardRaw(snap.text)
            : { passage: snap.text, bookMeta: "" };
          if (parsed.passage && parsed.passage.length >= 2) {
            if (parsed.bookMeta) {
              kindleBookTitle = parsed.bookMeta;
              localStorage.setItem(STORAGE_KINDLE_BOOK_KEY, kindleBookTitle);
              const bookIn = document.getElementById("kindleBookTitleInput");
              if (bookIn) bookIn.value = kindleBookTitle;
            }
            handleIncomingPassageOrWord(parsed.passage, kindleBookTitle, true);
          }
        } else if (snap.kind === "image") {
          handleKindleCapturedImage(snap.text || "", snap.imageBase64 || "");
        }
      } catch (_) {}
    };

    pollOnce();
    kindlePollTimer = setInterval(pollOnce, 800);
  }

  function stopKindleClipboardPolling() {
    if (kindlePollTimer) {
      clearInterval(kindlePollTimer);
      kindlePollTimer = null;
    }
  }

  function handleIncomingPassageOrWord(text, bookLabel, isAutoDetected) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return;

    if (isAutoDetected && kindleAutoTts) {
      speakEnglishText(clean, 1.0);
    }

    // Smart branch: 1~3 word lookup -> Instant Quick Dictionary Card!
    if (window.KINDLE_ANALYZER && window.KINDLE_ANALYZER.isSingleWordOrShortPhrase(clean)) {
      const inputEl = document.getElementById("kindleInputArea");
      if (inputEl) inputEl.value = clean;
      if (isAutoDetected) {
        showToastBanner("success", `⚡ 단어 '${clean}' 초고속 사전으로 즉시 조회했습니다!`, bookLabel || "Kindle 원서");
      }
      lookupQuickWord(clean, activeKindlePassage || "", true);
      return;
    }

    // Full sentence -> Hide stale quick word card & run full 3-stage deep reading analysis!
    const qwCard = document.getElementById("quickWordCard");
    if (qwCard) qwCard.style.display = "none";
    loadKindlePassageItem(clean, bookLabel, isAutoDetected);
  }

  function pushKindleHistory(passage, book) {
    const cleanP = passage.trim();
    if (!cleanP) return;
    const existingIdx = kindleHistory.findIndex((h) => h.passage === cleanP);
    if (existingIdx >= 0) kindleHistory.splice(existingIdx, 1);
    kindleHistory.unshift({
      passage: cleanP,
      book: book || kindleBookTitle || "Kindle 영어원서",
      savedAt: new Date().toISOString()
    });
    if (kindleHistory.length > 100) kindleHistory = kindleHistory.slice(0, 100);
    saveJSON(STORAGE_KINDLE_HISTORY_KEY, kindleHistory);
    renderKindleHistoryList();
  }

  function renderKindleHistoryList() {
    const listEl = document.getElementById("kindleHistoryList");
    const countEl = document.getElementById("kindleHistoryCount");
    if (countEl) countEl.textContent = String(kindleHistory.length);
    if (!listEl) return;

    if (kindleHistory.length === 0) {
      listEl.innerHTML = `<div style="font-size:12.5px; color:var(--text-muted); padding:10px;">킨들 프로그램에서 문장을 복사(<kbd>Ctrl</kbd>+<kbd>C</kbd>)하거나 하이라이트 파일을 불러오면 이곳에 기록이 쌓입니다.</div>`;
      return;
    }

    listEl.innerHTML = "";
    kindleHistory.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "line-item" + (item.passage === activeKindlePassage ? " active" : "");
      row.innerHTML = `
        <div class="line-num">${idx + 1}</div>
        <div class="line-info" style="flex:1;">
          <div class="line-meta" style="display:flex; justify-content:space-between; align-items:center;">
            <span>📖 ${escapeHtml(item.book || "Kindle 원서")}</span>
            <button class="btn-del-hist" title="이 문장 기록 삭제" style="background:none; border:none; color:#64748b; cursor:pointer; font-size:12px; padding:0 4px;">✕</button>
          </div>
          <div class="line-preview">${escapeHtml(item.passage)}</div>
        </div>
      `;
      row.addEventListener("click", (e) => {
        if (e.target && e.target.classList.contains("btn-del-hist")) {
          e.stopPropagation();
          kindleHistory.splice(idx, 1);
          saveJSON(STORAGE_KINDLE_HISTORY_KEY, kindleHistory);
          renderKindleHistoryList();
          return;
        }
        const qwCard = document.getElementById("quickWordCard");
        if (qwCard) qwCard.style.display = "none";
        loadKindlePassageItem(item.passage, item.book, false);
      });
      listEl.appendChild(row);
    });
  }

  function stepKindleHistory(delta) {
    if (!kindleHistory.length) return;
    const curIdx = kindleHistory.findIndex((h) => h.passage === activeKindlePassage);
    let nextIdx = curIdx < 0 ? 0 : curIdx + delta;
    if (nextIdx < 0) nextIdx = 0;
    if (nextIdx >= kindleHistory.length) nextIdx = kindleHistory.length - 1;
    const target = kindleHistory[nextIdx];
    if (target) {
      const qwCard = document.getElementById("quickWordCard");
      if (qwCard) qwCard.style.display = "none";
      loadKindlePassageItem(target.passage, target.book, false);
    }
  }

  async function ensureKindleGeminiModelList(apiKey) {
    if (cachedKindleGeminiModels.length > 0) return cachedKindleGeminiModels;
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    const data = await resp.json();
    if (!resp.ok || data.error) throw new Error(data?.error?.message || `API 키 오류 (${resp.status})`);
    const valid = (data.models || []).filter(
      (m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes("generateContent") &&
        /^models\/gemini/i.test(m.name || "") &&
        !/tts|image|embedding|veo|imagen|audio|live|robotics|computer-use|thinking|aqa/i.test(m.name || "")
    );
    const flashPool = valid.filter((m) => /flash/i.test(m.name));
    const pool = (flashPool.length ? flashPool : valid).slice();
    pool.sort((a, b) => {
      const liteA = /flash-lite/i.test(a.name) ? 1 : 0;
      const liteB = /flash-lite/i.test(b.name) ? 1 : 0;
      if (liteB !== liteA) return liteB - liteA;
      const expA = /exp|preview/i.test(a.name) ? 1 : 0;
      const expB = /exp|preview/i.test(b.name) ? 1 : 0;
      if (expA !== expB) return expA - expB;
      const vA = parseFloat((a.name.match(/gemini-(\d+(?:\.\d+)?)/i) || [0, "0"])[1]);
      const vB = parseFloat((b.name.match(/gemini-(\d+(?:\.\d+)?)/i) || [0, "0"])[1]);
      return vB - vA;
    });
    cachedKindleGeminiModels = pool.map((m) => m.name);
    return cachedKindleGeminiModels.length ? cachedKindleGeminiModels : ["models/gemini-flash-lite-latest"];
  }

  function buildKindleBookPrompt(passageText, bookTitleHint) {
    return `한국인 영어원서 독자를 위해 아래 영어원서 문장(${bookTitleHint || "영어원서"})을 정밀 분석해 순수 JSON만 출력하세요.
1) chunks: 긴 영어 문장을 앞에서부터 의미 단위(Sense-Group, 4~9단어 내외)로 끊어 배열로 만들고, 각 조각의 정확한 직독직해 한국어 뜻(ko)을 매칭하세요.
2) koFull: 문장 전체의 자연스럽고 매끄러운 한국어 번역.
3) backbone: 문장의 핵심 뼈대(주절 주어 S + 본동사 V + 목적어/보어 O/C 및 종속절 연결 구조)를 한눈에 보이게 1~2문장으로 요약.
4) grammarList: 이 문장을 이해하는 데 꼭 필요한 원서 문장 구조·문법(분사구문, 관계절, 도치, 가정법, 부분부정, 강조구문, 세미콜론/대시 등) 2~3개를 골라 초중급자도 단번에 이해되게 자세히 설명.
5) vocab: 문장 속 주요 원서 어휘·구동사·관용구·다의어를 빠짐없이 뽑아 이 문맥에서의 정확한 뜻(meaning)과 뉘앙스·유의어(nuance) 설명.

형식:
{"koFull":"전체 번역","backbone":"주절 뼈대 요약","chunks":[{"en":"영어 조각","ko":"직독직해 뜻"}],"grammarList":[{"title":"구문·문법명","desc":"상세 설명"}],"vocab":[{"term":"단어/숙어","typeLabel":"품사/구분","meaning":"문맥 속 뜻","nuance":"원서 뉘앙스·유의어"}]}

원서 문장: "${passageText}"`;
  }

  async function requestKindleAiAnalysis(passageText, bookTitleHint, optionalImageB64) {
    const cleanKey = String(kindleAiKey || "").trim();
    if (!cleanKey) return null;
    if (!optionalImageB64 && kindleAiCacheObj[passageText]) return kindleAiCacheObj[passageText];

    let parsed = null;
    if (cleanKey.startsWith("sk-")) {
      const prompt = buildKindleBookPrompt(passageText, bookTitleHint);
      const resp = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cleanKey}` },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          max_tokens: 1500,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "Expert English literature & non-fiction reading tutor for Korean learners. Output valid JSON only." },
            { role: "user", content: prompt }
          ]
        })
      });
      const data = await resp.json();
      if (!resp.ok || data.error) throw new Error(data?.error?.message || `HTTP ${resp.status}`);
      parsed = JSON.parse(data.choices[0].message.content);
    } else {
      const models = await ensureKindleGeminiModelList(cleanKey);
      const userParts = [];
      if (optionalImageB64) {
        userParts.push({ inlineData: { mimeType: "image/png", data: optionalImageB64 } });
        userParts.push({
          text:
            `첨부된 킨들 캡처 이미지에서 영어 원서 문장을 정확히 추출해 extractedPassage 필드에 넣고, ` +
            buildKindleBookPrompt(passageText || "(이미지 내 영어 문장)", bookTitleHint).replace(
              '{"koFull":',
              '{"extractedPassage":"추출된 영어 원문","koFull":'
            )
        });
      } else {
        userParts.push({ text: buildKindleBookPrompt(passageText, bookTitleHint) });
      }

      let lastErr = "AI 응답 실패";
      for (const modelName of models.slice(0, 3)) {
        try {
          const genCfg = { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 1600 };
          const ver = parseFloat((modelName.match(/gemini-(\d+(?:\.\d+)?)/i) || [0, "0"])[1]);
          if (!/flash-lite/i.test(modelName)) {
            if (ver >= 3) genCfg.thinkingConfig = { thinkingLevel: "minimal" };
            else if (ver >= 2.5) genCfg.thinkingConfig = { thinkingBudget: 0 };
          }
          const url = `https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${encodeURIComponent(cleanKey)}`;
          let resp = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts: userParts }], generationConfig: genCfg })
          });
          let data = await resp.json();
          if (resp.status === 400 && genCfg.thinkingConfig) {
            delete genCfg.thinkingConfig;
            resp = await fetch(url, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ contents: [{ parts: userParts }], generationConfig: genCfg })
            });
            data = await resp.json();
          }
          if (!resp.ok || data.error) {
            lastErr = data?.error?.message || `HTTP ${resp.status}`;
            continue;
          }
          const parts = data?.candidates?.[0]?.content?.parts || [];
          const ansPart =
            parts.find((p) => !p.thought && typeof p.text === "string" && p.text.includes("{")) ||
            parts[parts.length - 1];
          if (!ansPart || !ansPart.text) continue;
          let rawJson = ansPart.text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
          const fb = rawJson.indexOf("{");
          const lb = rawJson.lastIndexOf("}");
          if (fb !== -1 && lb > fb) rawJson = rawJson.slice(fb, lb + 1);
          parsed = JSON.parse(rawJson);
          break;
        } catch (e) {
          lastErr = e.message || String(e);
        }
      }
      if (!parsed) throw new Error(lastErr);
    }

    parsed.isAi = true;
    const cacheKey = parsed.extractedPassage || passageText;
    if (cacheKey) {
      kindleAiCacheObj[cacheKey] = parsed;
      const keys = Object.keys(kindleAiCacheObj);
      if (keys.length > 100) delete kindleAiCacheObj[keys[0]];
      saveJSON(STORAGE_KINDLE_AI_CACHE_KEY, kindleAiCacheObj);
    }
    return parsed;
  }

  async function handleKindleCapturedImage(offlineOcrText, imageBase64) {
    const statusEl = document.getElementById("kindleAnalyzeStatus");
    showToastBanner("success", "📸 킨들 화면 캡처 이미지를 감지하여 영어 문장을 추출하고 있습니다...", "");
    if (kindleAiKey && imageBase64) {
      if (statusEl) statusEl.textContent = "⚡ 캡처 이미지 AI 비전 원문 추출 및 구문 분석 중...";
      try {
        const aiRes = await requestKindleAiAnalysis(offlineOcrText, kindleBookTitle, imageBase64);
        const finalPassage = (aiRes && aiRes.extractedPassage) || offlineOcrText;
        if (finalPassage) {
          activeKindlePassage = finalPassage;
          document.getElementById("kindleInputArea").value = finalPassage;
          if (kindleAutoTts) speakEnglishText(finalPassage, 1.0);
          pushKindleHistory(finalPassage, kindleBookTitle);
          renderKindleAnalysisResult(finalPassage, aiRes, kindleBookTitle);
          return;
        }
      } catch (_) {}
    }
    if (offlineOcrText && offlineOcrText.length >= 2) {
      handleIncomingPassageOrWord(offlineOcrText, kindleBookTitle, true);
    }
  }

  function renderKindleAnalysisResult(passageText, analysis, bookLabel) {
    lastRenderedAnalysis = analysis;
    const sourceTag = `[원서] ${bookLabel || kindleBookTitle || "Kindle 영어원서"}`;
    const badgeEl = document.getElementById("kindleSourceBadge");
    const statusEl = document.getElementById("kindleAnalyzeStatus");
    const slashEl = document.getElementById("kindleSlashChunks");
    const fullKoEl = document.getElementById("kindleFullKo");
    const backboneEl = document.getElementById("kindleBackboneBox");
    const grammarEl = document.getElementById("kindleGrammarList");
    const vocabEl = document.getElementById("kindleVocabList");

    if (badgeEl) badgeEl.textContent = `📖 ${bookLabel || kindleBookTitle || "Kindle 영어원서"}`;
    if (statusEl) {
      statusEl.textContent = analysis.isAi
        ? "✨ 정밀 직독직해 · 문장구조 · 어휘 분석 완료"
        : "✓ 무료 구문·번역 분석 완료 (단어 클릭 시 즉시 사전 지원)";
    }

    slashEl.innerHTML = "";
    (analysis.chunks || []).forEach((ch, idx) => {
      const row = document.createElement("div");
      row.style.cssText =
        "display:grid; grid-template-columns:1.15fr 1fr; gap:12px; align-items:center; padding:10px 13px; border-radius:8px; background:rgba(15,23,42,0.58); border:1px solid #243359;";
      row.innerHTML = `
        <div style="font-size:15px; font-weight:700; color:#fff; font-family:Georgia, 'Pretendard', serif;">
          <span style="color:#f59e0b; font-size:11.5px; margin-right:6px;">#${idx + 1}</span>${renderClickableEnglishHtml(ch.en)} <span style="color:#f59e0b; font-weight:900;">/</span>
        </div>
        <div style="font-size:13.5px; color:#bae6fd; font-weight:600; line-height:1.48;">
          ${escapeHtml(ch.ko || "")}
        </div>
      `;
      slashEl.appendChild(row);
    });

    fullKoEl.textContent = analysis.koFull || "";
    backboneEl.innerHTML = `<strong>🎯 문장 뼈대 요약:</strong> ${escapeHtml(analysis.backbone || "")}`;

    // Grammar / Sentence Architecture Cards
    grammarEl.innerHTML = "";
    (analysis.grammarList || []).forEach((g) => {
      const gSaved = savedVocab.some(
        (item) => item.kind === "grammar" && item.term === g.title && item.sentence === passageText
      );
      const gCard = document.createElement("div");
      gCard.className = "vocab-item";
      gCard.style.borderLeft = "3px solid #f59e0b";
      gCard.innerHTML = `
        <div class="vocab-head">
          <div class="vocab-term-wrap">
            <span class="vocab-term" style="color:#fcd34d;">🧩 ${escapeHtml(g.title)}</span>
          </div>
          <button class="btn btn-sm ${gSaved ? "btn-toggle active" : ""}">
            ${gSaved ? "★ 저장됨" : "☆ 구문·문법 저장"}
          </button>
        </div>
        <div class="vocab-meaning" style="font-weight:500; line-height:1.55;">${escapeHtml(g.desc)}</div>
      `;
      gCard.querySelector("button").addEventListener("click", () => {
        toggleSaveVocab(
          {
            kind: "grammar",
            term: g.title,
            typeLabel: "원서 문법·구문",
            meaning: g.desc,
            nuance: analysis.koFull && !analysis.koFull.startsWith("💡") ? `해석: ${analysis.koFull}` : "",
            example: passageText
          },
          sourceTag,
          passageText
        );
        renderKindleAnalysisResult(passageText, analysis, bookLabel);
      });
      grammarEl.appendChild(gCard);
    });

    // Contextual Book Vocabulary Cards
    vocabEl.innerHTML = "";
    const vList = analysis.vocab || [];
    if (vList.length === 0) {
      vocabEl.innerHTML = `<div style="font-size:13px; color:var(--text-secondary);">기본 어휘로 구성된 문장입니다. 위 끊어읽기 문장에서 <strong>아무 단어나 클릭</strong>하면 즉시 뜻풀이와 노션 저장이 가능합니다!</div>`;
    } else {
      vList.forEach((v) => {
        const isSaved = isVocabSaved(v.term);
        const vCard = document.createElement("div");
        vCard.className = "vocab-item";
        vCard.innerHTML = `
          <div class="vocab-head">
            <div class="vocab-term-wrap">
              <span class="vocab-term">${escapeHtml(v.term)}</span>
              <span class="type-tag type-vocab">${escapeHtml(v.typeLabel || "원서 어휘")}</span>
            </div>
            <button class="btn btn-sm ${isSaved ? "btn-toggle active" : ""}">
              ${isSaved ? "★ 저장됨" : "☆ 단어장 · 노션 저장"}
            </button>
          </div>
          <div class="vocab-meaning">${escapeHtml(v.meaning || "")}</div>
          <div class="vocab-nuance">${escapeHtml(v.nuance || "")}</div>
        `;
        vCard.querySelector("button").addEventListener("click", () => {
          toggleSaveVocab(
            {
              kind: "vocab",
              term: v.term,
              typeLabel: v.typeLabel || "원서 어휘",
              meaning: v.meaning,
              nuance: v.nuance || "",
              example: passageText
            },
            sourceTag,
            passageText
          );
          renderKindleAnalysisResult(passageText, analysis, bookLabel);
        });
        vocabEl.appendChild(vCard);
      });
    }
  }

  async function loadKindlePassageItem(rawPassage, bookLabel, isAutoDetected) {
    const cleanPassage = String(rawPassage || "").replace(/\s+/g, " ").trim();
    if (!cleanPassage) return;
    activeKindlePassage = cleanPassage;

    const inputEl = document.getElementById("kindleInputArea");
    if (inputEl) inputEl.value = cleanPassage;

    const effBook = bookLabel || kindleBookTitle || "Kindle 영어원서";
    pushKindleHistory(cleanPassage, effBook);

    if (isAutoDetected) {
      showToastBanner("success", "📖 킨들에서 복사한 영어원서 문장을 자동으로 불러왔습니다!", effBook);
    }

    const matchedSample = KINDLE_SAMPLE_PASSAGES.find((s) => s.passage.trim() === cleanPassage);
    if (matchedSample && matchedSample.prebuilt) {
      renderKindleAnalysisResult(cleanPassage, matchedSample.prebuilt, matchedSample.book);
      return;
    }

    const offlineResult = window.KINDLE_ANALYZER
      ? window.KINDLE_ANALYZER.analyzeOfflinePassage(cleanPassage)
      : { isAi: false, koFull: "", chunks: [{ en: cleanPassage, ko: "" }], backbone: "", grammarList: [], vocab: [] };
    renderKindleAnalysisResult(cleanPassage, offlineResult, effBook);

    if (kindleAiKey) {
      const statusEl = document.getElementById("kindleAnalyzeStatus");
      if (statusEl) statusEl.textContent = "⚡ AI 원서 직독직해 · 문장구조 분석 중...";
      try {
        const aiRes = await requestKindleAiAnalysis(cleanPassage, effBook, "");
        if (aiRes && activeKindlePassage === cleanPassage) {
          renderKindleAnalysisResult(cleanPassage, aiRes, effBook);
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = `⚠️ AI 오류 (${err.message || err}) — 무료 번역·구문 표시 중`;
      }
    } else {
      // Even without an AI key, auto-fetch free real-time Korean translation via /api/translate-ko!
      try {
        const trResp = await fetch("/api/translate-ko", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: cleanPassage })
        });
        const trData = await trResp.json();
        if (trData && trData.ok && trData.ko && activeKindlePassage === cleanPassage) {
          offlineResult.koFull = trData.ko;
          renderKindleAnalysisResult(cleanPassage, offlineResult, effBook);
        }
      } catch (_) {}
    }
  }

  function loadKindleSample(sampleIndex) {
    const sample = KINDLE_SAMPLE_PASSAGES[sampleIndex];
    if (!sample) return;
    const qwCard = document.getElementById("quickWordCard");
    if (qwCard) qwCard.style.display = "none";
    kindleBookTitle = sample.book;
    const bookIn = document.getElementById("kindleBookTitleInput");
    if (bookIn) bookIn.value = sample.book;
    loadKindlePassageItem(sample.passage, sample.book, false);
  }

  // ==================== Event Bindings ====================
  function bindEvents() {
    // 1. Clipboard Auto-Watch Toggle
    const btnWatch = document.getElementById("btnToggleKindleWatch");
    btnWatch.addEventListener("click", () => {
      kindleAutoWatch = !kindleAutoWatch;
      btnWatch.textContent = kindleAutoWatch ? "🟢 자동 감지: ON" : "⚪ 자동 감지: OFF";
      btnWatch.style.borderColor = kindleAutoWatch ? "#10b981" : "#64748b";
      btnWatch.style.color = kindleAutoWatch ? "#6ee7b7" : "#94a3b8";
      if (kindleAutoWatch) startKindleClipboardPolling();
      else stopKindleClipboardPolling();
    });

    // 2. Auto-TTS Toggle (Feature ⑤)
    document.getElementById("btnToggleAutoTts").addEventListener("click", () => {
      kindleAutoTts = !kindleAutoTts;
      localStorage.setItem(STORAGE_KINDLE_AUTO_TTS_KEY, kindleAutoTts ? "1" : "0");
      updateHeaderIndicators();
      showToastBanner(
        "success",
        kindleAutoTts
          ? "🔊 자동 낭독 ON: 이제 킨들에서 Ctrl+C 복사 시 원어민 발음으로 자동 1회 읽어줍니다!"
          : "🔇 자동 낭독 OFF: 복사 시 조용히 화면 분석만 표시합니다.",
        ""
      );
    });

    // 3. One-Click Split Window Arrange (Feature ①)
    document.getElementById("btnArrangeWindows").addEventListener("click", async () => {
      try {
        const resp = await fetch("/api/arrange-windows", { method: "POST" });
        const data = await resp.json();
        if (data && data.ok) {
          const appTag = data.kindleType === "new_msix" ? "신규 킨들 앱" : "킨들 PC 앱";
          showToastBanner(
            "success",
            data.kindleMoved
              ? `📐 ${appTag}(왼쪽 50%) · 원서 스튜디오(오른쪽 50%) 자동 정렬 완료!`
              : "📐 스튜디오 창을 오른쪽 50%에 배치했습니다. (킨들 앱을 열면 왼쪽에 자동 정렬됩니다)",
            ""
          );
        } else if (data && data.message) {
          showToastBanner("retry", `💡 ${data.message}`, "");
        }
      } catch (_) {
        showToastBanner("retry", "⚠️ 창 자동 정렬은 로컬 서버 실행 상태에서 작동합니다.", "");
      }
    });

    // 4. Interactive Click-Any-Word Lookup in Slash Chunks (Feature ②)
    document.getElementById("kindleSlashChunks").addEventListener("click", (e) => {
      const target = e.target.closest(".clickable-word");
      if (!target) return;
      document.querySelectorAll(".clickable-word.selected").forEach((el) => el.classList.remove("selected"));
      target.classList.add("selected");
      const word = target.dataset.word || target.textContent || "";
      if (word) {
        if (kindleAutoTts) speakEnglishText(word, 0.95);
        lookupQuickWord(word, activeKindlePassage, false);
      }
    });

    document.getElementById("btnQwSpeak").addEventListener("click", () => {
      if (activeQuickWordEntry) speakEnglishText(activeQuickWordEntry.term, 0.92);
    });

    document.getElementById("btnQwSaveNotion").addEventListener("click", () => {
      if (!activeQuickWordEntry) return;
      const sourceTag = `[원서] ${kindleBookTitle || "Kindle 영어원서"}`;
      toggleSaveVocab(
        {
          kind: "vocab",
          term: activeQuickWordEntry.term,
          typeLabel: activeQuickWordEntry.typeLabel || "원서 어휘",
          meaning: activeQuickWordEntry.meaning,
          nuance: activeQuickWordEntry.nuance || "",
          example: activeQuickWordEntry.sentence || activeKindlePassage || ""
        },
        sourceTag,
        activeQuickWordEntry.sentence || activeKindlePassage || ""
      );
    });

    document.getElementById("btnQwClose").addEventListener("click", () => {
      document.getElementById("quickWordCard").style.display = "none";
      document.querySelectorAll(".clickable-word.selected").forEach((el) => el.classList.remove("selected"));
    });

    // 5. Kindle Highlights Importer Modal (Feature ③)
    const hlModal = document.getElementById("highlightsModal");
    const hlDrop = document.getElementById("highlightDropzone");
    const hlFileIn = document.getElementById("highlightFileInput");
    const hlTextarea = document.getElementById("highlightRawTextarea");
    const hlMsg = document.getElementById("highlightImportMsg");
    let loadedHighlightFileName = "";

    document.getElementById("btnOpenHighlightsModal").addEventListener("click", () => {
      hlMsg.textContent = "";
      hlFileIn.value = "";
      hlModal.classList.add("open");
    });
    document.getElementById("btnCloseHighlightsModal").addEventListener("click", () => {
      hlModal.classList.remove("open");
    });

    const readHighlightFile = (file) => {
      if (!file) return;
      loadedHighlightFileName = file.name;
      const reader = new FileReader();
      reader.onload = () => {
        hlTextarea.value = String(reader.result || "");
        const preview = window.KINDLE_ANALYZER
          ? window.KINDLE_ANALYZER.parseKindleHighlightsFile(hlTextarea.value, file.name)
          : [];
        hlMsg.style.color = preview.length ? "#6ee7b7" : "#fcd34d";
        hlMsg.textContent = preview.length
          ? `✓ '${file.name}'에서 하이라이트 문장 ${preview.length}개를 감지했습니다! 아래 [불러오기] 버튼을 눌러주세요.`
          : "⚠️ 파일에서 영어 하이라이트 문장을 찾지 못했습니다.";
      };
      reader.readAsText(file, "utf-8");
    };

    hlDrop.addEventListener("click", () => hlFileIn.click());
    hlFileIn.addEventListener("change", (e) => {
      if (e.target.files && e.target.files[0]) readHighlightFile(e.target.files[0]);
    });
    hlDrop.addEventListener("dragover", (e) => {
      e.preventDefault();
      hlDrop.classList.add("dragover");
    });
    hlDrop.addEventListener("dragleave", () => hlDrop.classList.remove("dragover"));
    hlDrop.addEventListener("drop", (e) => {
      e.preventDefault();
      hlDrop.classList.remove("dragover");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        readHighlightFile(e.dataTransfer.files[0]);
      }
    });

    document.getElementById("btnImportHighlightsConfirm").addEventListener("click", () => {
      const raw = hlTextarea.value.trim();
      if (!raw) {
        hlMsg.style.color = "#fca5a5";
        hlMsg.textContent = "⚠️ 킨들 하이라이트 파일을 선택하거나 문장을 붙여넣어 주세요.";
        return;
      }
      const parsedItems = window.KINDLE_ANALYZER
        ? window.KINDLE_ANALYZER.parseKindleHighlightsFile(raw, loadedHighlightFileName)
        : [];
      if (!parsedItems.length) {
        hlMsg.style.color = "#fca5a5";
        hlMsg.textContent = "⚠️ 추출할 영어 하이라이트 문장이 없습니다.";
        return;
      }

      // Add in reverse order so the first highlight stays at the top (#1)
      for (let i = parsedItems.length - 1; i >= 0; i--) {
        pushKindleHistory(parsedItems[i].passage, parsedItems[i].book);
      }

      hlModal.classList.remove("open");
      hlTextarea.value = "";
      loadKindlePassageItem(parsedItems[0].passage, parsedItems[0].book, false);
      showToastBanner("success", `🎨 킨들 하이라이트 ${parsedItems.length}문장을 불러왔습니다! [◀ 이전 / 다음 ▶]으로 순서대로 복습해 보세요.`, "");
    });

    // 6. Book Title & AI Key Controls
    const bookIn = document.getElementById("kindleBookTitleInput");
    bookIn.addEventListener("change", () => {
      kindleBookTitle = bookIn.value.trim();
      localStorage.setItem(STORAGE_KINDLE_BOOK_KEY, kindleBookTitle);
    });

    const aiBox = document.getElementById("kindleAiSetupBox");
    document.getElementById("btnToggleKindleAiKey").addEventListener("click", () => {
      aiBox.style.display = aiBox.style.display === "flex" ? "none" : "flex";
    });

    document.getElementById("btnPasteKindleAiKey").addEventListener("click", async () => {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip) document.getElementById("kindleAiKeyInput").value = clip.trim();
      } catch (_) {}
    });

    document.getElementById("btnSaveKindleAiKey").addEventListener("click", () => {
      kindleAiKey = String(document.getElementById("kindleAiKeyInput").value || "")
        .trim()
        .replace(/^["']+|["']+$/g, "")
        .replace(/\s+/g, "");
      cachedKindleGeminiModels = [];
      localStorage.setItem(STORAGE_KINDLE_AI_KEY, kindleAiKey);
      updateHeaderIndicators();
      const msgEl = document.getElementById("kindleAiKeyMsg");
      msgEl.textContent = kindleAiKey
        ? "✓ 원서 AI 키가 저장되었습니다! 현재 문장을 즉시 정밀 분석합니다."
        : "AI 키가 삭제되었습니다 (무료 내장 번역·사전·구문 분석기 작동).";
      if (kindleAiKey && activeKindlePassage) {
        loadKindlePassageItem(activeKindlePassage, kindleBookTitle, false);
      }
    });

    document.querySelectorAll(".kindle-sample-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        loadKindleSample(parseInt(btn.dataset.sample || "0", 10));
      });
    });

    const runManualAnalyze = () => {
      const raw = document.getElementById("kindleInputArea").value;
      const parsed = window.KINDLE_ANALYZER
        ? window.KINDLE_ANALYZER.parseKindleClipboardRaw(raw)
        : { passage: raw, bookMeta: "" };
      if (parsed.bookMeta) {
        kindleBookTitle = parsed.bookMeta;
        localStorage.setItem(STORAGE_KINDLE_BOOK_KEY, kindleBookTitle);
        document.getElementById("kindleBookTitleInput").value = kindleBookTitle;
      }
      handleIncomingPassageOrWord(parsed.passage || raw, kindleBookTitle, false);
    };

    document.getElementById("btnAnalyzeKindle").addEventListener("click", runManualAnalyze);
    document.getElementById("kindleInputArea").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        runManualAnalyze();
      }
    });

    document.getElementById("btnKindleTtsNormal").addEventListener("click", () =>
      speakEnglishText(document.getElementById("kindleInputArea").value || activeKindlePassage, 1.0)
    );
    document.getElementById("btnKindleTtsSlow").addEventListener("click", () =>
      speakEnglishText(document.getElementById("kindleInputArea").value || activeKindlePassage, 0.8)
    );
    document.getElementById("btnKindleStopTts").addEventListener("click", () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    });

    document.getElementById("btnHistoryPrev").addEventListener("click", () => stepKindleHistory(-1));
    document.getElementById("btnHistoryNext").addEventListener("click", () => stepKindleHistory(1));
    document.getElementById("btnClearKindleHistory").addEventListener("click", () => {
      kindleHistory = [];
      saveJSON(STORAGE_KINDLE_HISTORY_KEY, kindleHistory);
      renderKindleHistoryList();
    });

    // 7. Vocab, Notion & Full Backup/Restore Modal
    const vocabModal = document.getElementById("vocabModal");
    const openVocab = () => {
      renderSavedVocabModal();
      vocabModal.classList.add("open");
    };
    document.getElementById("btnOpenVocabModal").addEventListener("click", openVocab);
    document.getElementById("btnOpenNotionFromKindle").addEventListener("click", openVocab);
    document.getElementById("btnCloseVocabModal").addEventListener("click", () => {
      vocabModal.classList.remove("open");
    });

    document.getElementById("btnBackupJson").addEventListener("click", exportFullBackupJson);
    const restoreFileIn = document.getElementById("restoreJsonFileInput");
    document.getElementById("btnRestoreJsonTrigger").addEventListener("click", () => restoreFileIn.click());
    restoreFileIn.addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => importFullBackupJson(String(r.result || ""));
      r.readAsText(f, "utf-8");
      restoreFileIn.value = "";
    });

    document.querySelectorAll(".vocab-filter-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        vocabModalFilter = tab.dataset.vfilter || "all";
        document.querySelectorAll(".vocab-filter-tab").forEach((t) => {
          t.classList.remove("btn-toggle", "active");
        });
        tab.classList.add("btn-toggle", "active");
        renderSavedVocabModal();
      });
    });

    document.getElementById("btnExportCsv").addEventListener("click", exportToCsv);
    document.getElementById("btnExportTxt").addEventListener("click", exportToTxt);

    document.getElementById("webNotionAutoCheck").addEventListener("change", (e) => {
      webNotionCfg.autoSync = Boolean(e.target.checked);
      saveJSON(STORAGE_NOTION_KEY, webNotionCfg);
      refreshWebNotionStatusUI();
    });

    document.getElementById("btnWebNotionConnect").addEventListener("click", async () => {
      const btn = document.getElementById("btnWebNotionConnect");
      const tokenVal = String(document.getElementById("webNotionTokenInput").value || "").trim().replace(/\s+/g, "");
      const urlVal = String(document.getElementById("webNotionUrlInput").value || "").trim();
      const msgEl = document.getElementById("webNotionMsg");

      if (!tokenVal || !urlVal) {
        msgEl.style.color = "#fca5a5";
        msgEl.textContent = "⚠️ 노션 API 토큰과 노션 페이지 링크를 모두 입력해 주세요.";
        return;
      }
      btn.disabled = true;
      btn.textContent = "연결 확인 중...";
      msgEl.style.color = "#93c5fd";
      msgEl.textContent = "노션 페이지 권한 확인 및 단어·문법장 표 준비 중...";

      try {
        const dbInfo = await ensureWebNotionDb(
          tokenVal,
          urlVal,
          urlVal === webNotionCfg.targetUrl ? webNotionCfg.databaseId : ""
        );
        webNotionCfg = {
          token: tokenVal,
          targetUrl: urlVal,
          databaseId: dbInfo.databaseId,
          dbTitle: dbInfo.dbTitle,
          autoSync: Boolean(document.getElementById("webNotionAutoCheck").checked)
        };
        saveJSON(STORAGE_NOTION_KEY, webNotionCfg);
        refreshWebNotionStatusUI();
        msgEl.style.color = "#6ee7b7";
        msgEl.textContent = `✓ 연결 성공! '${dbInfo.dbTitle}'에 실시간 자동 저장됩니다.`;
      } catch (err) {
        msgEl.style.color = "#fca5a5";
        msgEl.textContent = `⚠️ ${err.message || "연결 실패"}`;
      } finally {
        btn.disabled = false;
        btn.textContent = "🔌 연결 & 노션 표 자동 생성";
      }
    });

    document.getElementById("btnWebNotionBulkSync").addEventListener("click", async () => {
      const btn = document.getElementById("btnWebNotionBulkSync");
      const msgEl = document.getElementById("webNotionMsg");
      const unsyncedIndices = [];
      savedVocab.forEach((item, idx) => {
        if (!item.notionPageId) unsyncedIndices.push(idx);
      });
      if (!unsyncedIndices.length) return;
      btn.disabled = true;
      btn.textContent = "전송 중...";
      try {
        const dbInfo = await ensureWebNotionDb(
          webNotionCfg.token,
          webNotionCfg.targetUrl,
          webNotionCfg.databaseId
        );
        for (let k = unsyncedIndices.length - 1; k >= 0; k--) {
          const idx = unsyncedIndices[k];
          const pageId = await pushWebVocabItemToNotion(webNotionCfg.token, dbInfo, savedVocab[idx]);
          savedVocab[idx].notionPageId = pageId;
        }
        saveJSON(STORAGE_VOCAB_KEY, savedVocab);
        renderSavedVocabModal();
        msgEl.style.color = "#6ee7b7";
        msgEl.textContent = `✓ 총 ${unsyncedIndices.length}개 항목을 노션 단어장으로 일괄 전송 완료했습니다!`;
      } catch (err) {
        msgEl.style.color = "#fca5a5";
        msgEl.textContent = `⚠️ 일괄 전송 오류: ${err.message || err}`;
      } finally {
        btn.disabled = false;
        refreshWebNotionStatusUI();
      }
    });
  }

  // ==================== Boot ====================
  function bootKindleStudio() {
    const bookIn = document.getElementById("kindleBookTitleInput");
    if (bookIn && kindleBookTitle) bookIn.value = kindleBookTitle;

    const keyIn = document.getElementById("kindleAiKeyInput");
    if (keyIn && kindleAiKey) keyIn.value = kindleAiKey;

    updateHeaderIndicators();
    refreshWebNotionStatusUI();
    bindEvents();
    renderKindleHistoryList();

    if (kindleHistory.length > 0) {
      loadKindlePassageItem(kindleHistory[0].passage, kindleHistory[0].book, false);
    } else {
      loadKindleSample(0);
    }

    startKindleClipboardPolling();
  }

  bootKindleStudio();
})();
