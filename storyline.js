(() => {
  "use strict";

  const READ_KEY = "aespa_story_read_v1";

  const storyState = {
    data: null,
    subTab: "timeline", // timeline | glossary | characters | dimensions
    seasonFilter: "ALL",
    glossaryCat: "ALL",
    search: "",
    readSet: new Set(JSON.parse(localStorage.getItem(READ_KEY) || "[]")),
    termHistory: [],
    activeTerm: null,
  };

  // Ordered longest-first aliases for inline term auto-linking inside story prose.
  // Each rule maps matched text -> exact glossary `term` key in storyline.json.
  const INLINE_TERM_RULES = [
    { re: "Hallucination Quest", term: "Hallucination Quest（幻覺任務）", word: true },
    { re: "幻覺任務", term: "Hallucination Quest（幻覺任務）" },
    { re: "Port of Self", term: "P.O.S（傳送門／Port of Self）", word: true },
    { re: "P\\.O\\.S", term: "P.O.S（傳送門／Port of Self）" },
    { re: "傳送門", term: "P.O.S（傳送門／Port of Self）" },
    { re: "Black Mamba", term: "Black Mamba（黑曼巴）", word: true },
    { re: "黑曼巴", term: "Black Mamba（黑曼巴）" },
    { re: "SYNK DIVE", term: "SYNK DIVE（深度同步潛入）", word: true },
    { re: "深度同步潛入", term: "SYNK DIVE（深度同步潛入）" },
    { re: "SYNK OUT", term: "SYNK OUT（連線中斷）", word: true },
    { re: "連線中斷", term: "SYNK OUT（連線中斷）" },
    { re: "SYNK", term: "SYNK（同步連線）", word: true },
    { re: "Superbeing", term: "Superbeing（超能存在）", word: true },
    { re: "超能存在", term: "Superbeing（超能存在）" },
    { re: "KWANGYA", term: "KWANGYA（曠野）", word: true },
    { re: "曠野", term: "KWANGYA（曠野）" },
    { re: "KOSMOS", term: "KOSMOS（宇宙秩序）", word: true },
    { re: "宇宙秩序", term: "KOSMOS（宇宙秩序）" },
    { re: "REKALL", term: "REKALL（召喚時刻）", word: true },
    { re: "召喚時刻", term: "REKALL（召喚時刻）" },
    { re: "FLAT", term: "FLAT（平面次元）", word: true },
    { re: "平面次元", term: "FLAT（平面次元）" },
    { re: "ETHER", term: "ETHER（乙太／潛意識世界）", word: true },
    { re: "乙太之境", term: "ETHER（乙太／潛意識世界）" },
    { re: "乙太", term: "ETHER（乙太／潛意識世界）" },
    { re: "nævis", term: "nævis（那維斯）", word: true },
    { re: "na維斯", term: "nævis（那維斯）" },
    { re: "那維斯", term: "nævis（那維斯）" },
    { re: "æ-(?:Karina|Giselle|Winter|Ningning|aespa)", term: "æ（ae / 虛擬分身）", word: true },
    { re: "虛擬分身", term: "æ（ae / 虛擬分身）" },
    { re: "(?<![A-Za-z])æ(?![A-Za-z])", term: "æ（ae / 虛擬分身）" },
  ];

  const COMBINED_TERM_RE = new RegExp(
    INLINE_TERM_RULES.map((r) => (r.word ? `\\b(?:${r.re})\\b` : `(?:${r.re})`)).join("|"),
    "gi"
  );

  function resolveRuleForMatch(matched) {
    const low = matched.toLowerCase();
    for (const r of INLINE_TERM_RULES) {
      const testRe = new RegExp(`^(?:${r.re})$`, "i");
      if (testRe.test(matched) || low === r.re.toLowerCase()) {
        return r.term;
      }
    }
    return null;
  }

  function linkifyTerms(rawText, excludeTerm = null) {
    const escaped = esc(rawText);
    return escaped.replace(COMBINED_TERM_RE, (match) => {
      const targetTerm = resolveRuleForMatch(match);
      if (!targetTerm || targetTerm === excludeTerm) return match;
      return `<button type="button" class="inline-term" data-term="${esc(targetTerm)}" title="點擊查看「${esc(targetTerm)}」解釋">${match}</button>`;
    });
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function saveReadSet() {
    localStorage.setItem(READ_KEY, JSON.stringify([...storyState.readSet]));
  }

  async function initStoryline() {
    if (storyState.data) {
      renderStoryline();
      return;
    }
    try {
      const res = await fetch(`./data/storyline.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      storyState.data = await res.json();
      renderStoryline();
      renderHubView();
    } catch (err) {
      const el = document.getElementById("storylineContent");
      if (el) {
        el.innerHTML = `<div class="story-empty">無法載入故事線資料：${esc(err.message)}</div>`;
      }
    }
  }

  function openTermModal(termName, { fromBack = false } = {}) {
    if (!storyState.data) return;
    const item = (storyState.data.glossary || []).find(
      (g) => g.term === termName || g.term.toLowerCase().includes(termName.toLowerCase())
    );
    if (!item) return;

    const modal = document.getElementById("termModal");
    const isAlreadyOpen = !modal.classList.contains("hidden");
    if (!fromBack && isAlreadyOpen && storyState.activeTerm && storyState.activeTerm !== item.term) {
      storyState.termHistory.push(storyState.activeTerm);
    } else if (!isAlreadyOpen) {
      storyState.termHistory = [];
    }
    storyState.activeTerm = item.term;

    const backBtn = document.getElementById("termModalBackBtn");
    if (backBtn) {
      if (storyState.termHistory.length > 0) {
        const prev = storyState.termHistory[storyState.termHistory.length - 1];
        backBtn.textContent = `← 返回「${prev.split("（")[0]}」`;
        backBtn.classList.remove("hidden");
      } else {
        backBtn.classList.add("hidden");
      }
    }

    document.getElementById("termModalTitle").textContent = item.term;
    document.getElementById("termModalCat").textContent = item.category;
    document.getElementById("termModalShort").textContent = item.short;
    document.getElementById("termModalDetail").innerHTML = linkifyTerms(item.detail, item.term);
    modal.classList.remove("hidden");
  }

  function closeTermModal() {
    document.getElementById("termModal")?.classList.add("hidden");
    storyState.termHistory = [];
    storyState.activeTerm = null;
  }

  function renderStoryline() {
    const data = storyState.data;
    if (!data) return;

    const totalCh = (data.chapters || []).length;
    const readCount = (data.chapters || []).filter((c) => storyState.readSet.has(c.id)).length;
    const pct = totalCh ? Math.round((readCount / totalCh) * 100) : 0;

    // Update header progress
    const progText = document.getElementById("storyProgressText");
    const progBar = document.getElementById("storyProgressFill");
    if (progText) progText.textContent = `已追進度 ${readCount} / ${totalCh} 篇（${pct}%）`;
    if (progBar) progBar.style.width = `${pct}%`;

    // Sub-tab active states
    document.querySelectorAll(".story-subtab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.subtab === storyState.subTab);
    });

    const container = document.getElementById("storylineContent");
    if (!container) return;

    if (storyState.subTab === "timeline") {
      renderTimelineTab(container, data);
    } else if (storyState.subTab === "glossary") {
      renderGlossaryTab(container, data);
    } else if (storyState.subTab === "characters") {
      renderCharactersTab(container, data);
    } else if (storyState.subTab === "dimensions") {
      renderDimensionsTab(container, data);
    }
  }

  function renderTimelineTab(container, data) {
    const seasonButtons = [
      { id: "ALL", label: "全部 4 季" },
      ...(data.seasons || []).map((s) => ({ id: s.id, label: `${s.code} · ${s.title.split("：")[0]}` })),
    ];

    const q = storyState.search.trim().toLowerCase();
    const seasonsToRender = (data.seasons || []).filter(
      (s) => storyState.seasonFilter === "ALL" || s.id === storyState.seasonFilter
    );

    const sectionsHtml = seasonsToRender
      .map((season) => {
        const chs = (data.chapters || []).filter((c) => {
          if (c.season !== season.id) return false;
          if (!q) return true;
          const hay = [c.title, c.subtitle, c.plot, c.easter_eggs, c.date, ...(c.terms || [])]
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        });
        if (!chs.length) return "";

        const cardsHtml = chs
          .map((ch) => {
            const isRead = storyState.readSet.has(ch.id);
            const termChips = (ch.terms || [])
              .map(
                (t) =>
                  `<button type="button" class="story-term-chip" data-term="${esc(t)}"># ${esc(t.split("（")[0])}</button>`
              )
              .join("");

            const videoBtns = (ch.videos || [])
              .map(
                (v) =>
                  `<a class="story-action-btn" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(v.label)}</a>`
              )
              .join("");

            const mapRouteBtn = ch.map_route_id
              ? `<button type="button" class="story-action-btn primary" data-open-map-route="${esc(ch.map_route_id)}">📍 在地圖上看新宿 MV 路線</button>`
              : "";

            return `
              <article class="chapter-card ${isRead ? "is-read" : ""}" style="--season-color:${esc(season.color)};">
                <div class="chapter-top-row">
                  <div class="chapter-badges">
                    <span class="ep-badge">${esc(ch.ep)}</span>
                    <span class="date-badge">${esc(ch.date)}</span>
                  </div>
                  <button type="button" class="read-toggle-btn ${isRead ? "active" : ""}" data-read-id="${esc(ch.id)}">
                    ${isRead ? "✅ 已讀" : "○ 標記已讀"}
                  </button>
                </div>

                <h3 class="chapter-title">${esc(ch.title)}</h3>
                <p class="chapter-subtitle">${esc(ch.subtitle)}</p>

                <p class="chapter-plot">${linkifyTerms(ch.plot)}</p>

                <div class="chapter-easter-box">
                  <span class="easter-label">💡 關鍵彩蛋與伏筆</span>
                  <p>${linkifyTerms(ch.easter_eggs)}</p>
                </div>

                ${termChips ? `<div class="chapter-terms-row">${termChips}</div>` : ""}

                <div class="chapter-actions-row">
                  ${videoBtns}
                  ${mapRouteBtn}
                </div>
              </article>
            `;
          })
          .join("");

        return `
          <section class="season-block" style="--season-color:${esc(season.color)};">
            <div class="season-banner">
              <div class="season-banner-meta">
                <span class="season-code">${esc(season.code)}</span>
                <span class="season-period">${esc(season.period)}</span>
              </div>
              <h2 class="season-title">${esc(season.title)}</h2>
              <p class="season-summary">${linkifyTerms(season.summary)}</p>
            </div>
            <div class="chapter-list">${cardsHtml}</div>
          </section>
        `;
      })
      .join("");

    container.innerHTML = `
      <div class="story-intro-card">
        <div class="story-tagline">${esc(data.tagline)}</div>
        <p>${linkifyTerms(data.intro)}</p>
        <div class="story-inline-tip">👆 閱讀小技巧：點擊文章裡有虛線底線的世界觀名詞，就能直接看白話解釋，不用切換分頁。</div>
      </div>

      <div class="story-filter-bar">
        <div class="story-search-wrap">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="7"></circle>
            <path d="M20 20l-3.5-3.5"></path>
          </svg>
          <input id="storySearchInput" type="search" value="${esc(storyState.search)}" placeholder="搜尋劇情、歌名、黑曼巴、Supernova、ETHER…" autocomplete="off" />
        </div>
        <div class="story-pills-row">
          ${seasonButtons
            .map(
              (b) =>
                `<button type="button" class="story-pill ${storyState.seasonFilter === b.id ? "active" : ""}" data-season="${esc(b.id)}">${esc(b.label)}</button>`
            )
            .join("")}
        </div>
      </div>

      ${sectionsHtml || '<div class="story-empty">找不到符合關鍵字的劇情篇章</div>'}
    `;

    const searchInput = document.getElementById("storySearchInput");
    searchInput?.addEventListener("input", (e) => {
      storyState.search = e.target.value;
      const pos = e.target.selectionStart;
      renderTimelineTab(container, data);
      const nextInput = document.getElementById("storySearchInput");
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll("[data-season]").forEach((btn) => {
      btn.addEventListener("click", () => {
        storyState.seasonFilter = btn.dataset.season;
        renderStoryline();
      });
    });

    container.querySelectorAll("[data-read-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.readId;
        if (storyState.readSet.has(id)) storyState.readSet.delete(id);
        else storyState.readSet.add(id);
        saveReadSet();
        renderStoryline();
        renderHubView();
      });
    });

    container.querySelectorAll("[data-open-map-route]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.AespaApp?.openMapRoute?.(btn.dataset.openMapRoute);
      });
    });
  }

  function renderGlossaryTab(container, data) {
    const cats = ["ALL", "空間次元", "系統狀態", "關鍵角色", "核心概念"];
    const q = storyState.search.trim().toLowerCase();
    const list = (data.glossary || []).filter((g) => {
      if (storyState.glossaryCat !== "ALL" && g.category !== storyState.glossaryCat) return false;
      if (!q) return true;
      return `${g.term} ${g.short} ${g.detail} ${g.category}`.toLowerCase().includes(q);
    });

    container.innerHTML = `
      <div class="story-filter-bar">
        <div class="story-search-wrap">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="7"></circle>
            <path d="M20 20l-3.5-3.5"></path>
          </svg>
          <input id="glossarySearchInput" type="search" value="${esc(storyState.search)}" placeholder="搜尋名詞：SYNK、KWANGYA、P.O.S、ETHER…" autocomplete="off" />
        </div>
        <div class="story-pills-row">
          ${cats
            .map(
              (c) =>
                `<button type="button" class="story-pill ${storyState.glossaryCat === c ? "active" : ""}" data-gcat="${esc(c)}">${c === "ALL" ? "全部名詞" : esc(c)}</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="glossary-grid">
        ${list
          .map(
            (g) => `
          <article class="glossary-card">
            <div class="glossary-card-top">
              <h3>${esc(g.term)}</h3>
              <span class="glossary-cat-pill">${esc(g.category)}</span>
            </div>
            <div class="glossary-short">${esc(g.short)}</div>
            <p class="glossary-detail">${linkifyTerms(g.detail, g.term)}</p>
          </article>
        `
          )
          .join("")}
      </div>
    `;

    document.getElementById("glossarySearchInput")?.addEventListener("input", (e) => {
      storyState.search = e.target.value;
      const pos = e.target.selectionStart;
      renderGlossaryTab(container, data);
      const nextInput = document.getElementById("glossarySearchInput");
      if (nextInput) {
        nextInput.focus();
        nextInput.setSelectionRange(pos, pos);
      }
    });

    container.querySelectorAll("[data-gcat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        storyState.glossaryCat = btn.dataset.gcat;
        renderStoryline();
      });
    });
  }

  function renderCharactersTab(container, data) {
    container.innerHTML = `
      <div class="story-section-lead">
        ${linkifyTerms("從第一季「曠野戰鬥小隊（搭配 æ 虛擬分身與高科技裝備）」，到第三季《Supernova》覺醒為「超人類異能者（Superbeing）」，一次看懂四位成員與兩大關鍵角色的能力演變。")}
      </div>
      <div class="char-grid">
        ${(data.characters || [])
          .map(
            (c) => `
          <article class="char-card" style="--char-color:${esc(c.color)};--char-soft:${esc(c.softBg)};">
            <div class="char-header">
              <div>
                <h3 class="char-name">${esc(c.name)}</h3>
                <div class="char-ae">${linkifyTerms(c.ae_name)}</div>
              </div>
              <span class="char-emblem">${esc(c.emblem)}</span>
            </div>

            <div class="char-phase-box">
              <div class="char-phase-label">Season 1 · 曠野戰鬥定位</div>
              <div class="char-phase-title">${esc(c.s1_role)}</div>
              <p>${linkifyTerms(c.s1_desc)}</p>
            </div>

            <div class="char-phase-box accent">
              <div class="char-phase-label">Season 3+ · 多重宇宙超能力覺醒</div>
              <div class="char-phase-title">${esc(c.s3_power)}</div>
              <p>${linkifyTerms(c.s3_desc)}</p>
            </div>

            <div class="char-moment">
              <strong>高光時刻：</strong>${linkifyTerms(c.key_moment)}
            </div>
          </article>
        `
          )
          .join("")}
      </div>
    `;
  }

  function renderDimensionsTab(container, data) {
    const dims = data.dimensions || [];
    container.innerHTML = `
      <div class="story-section-lead">
        ${linkifyTerms("一張圖看懂 SMCU 六大空間次元的層級關係：從人類居住的現實地球，一路深入虛擬平面、曠野荒原、平行多重宇宙，直到最底層的潛意識本源「ETHER」。")}
      </div>
      <div class="dim-flow">
        ${dims
          .map(
            (d, idx) => `
          <div class="dim-node" style="--dim-color:${esc(d.color)};">
            <div class="dim-node-head">
              <span class="dim-step">0${idx + 1}</span>
              <h3>${esc(d.name)}</h3>
              <span class="dim-badge">${esc(d.badge)}</span>
            </div>
            <p>${linkifyTerms(d.summary)}</p>
          </div>
          ${idx < dims.length - 1 ? '<div class="dim-connector" aria-hidden="true">↕</div>' : ""}
        `
          )
          .join("")}
      </div>
    `;
  }

  function renderHubView() {
    const hub = document.getElementById("hubContent");
    if (!hub || !storyState.data) return;

    const totalCh = (storyState.data.chapters || []).length;
    const readCount = (storyState.data.chapters || []).filter((c) => storyState.readSet.has(c.id)).length;
    const placesCount = window.AespaApp?.getPlacesCount?.() || 102;

    const roadmapHtml = (storyState.data.roadmap || [])
      .map(
        (r) => `
      <div class="hub-roadmap-card">
        <div class="hub-card-icon">${esc(r.icon)}</div>
        <div class="hub-card-body">
          <div class="hub-card-title-row">
            <h3>${esc(r.title)}</h3>
            <span class="hub-pill soon">${esc(r.status)}</span>
          </div>
          <p>${esc(r.desc)}</p>
        </div>
      </div>
    `
      )
      .join("");

    hub.innerHTML = `
      <div class="hub-hero">
        <h2>aespa 全方位應援 App</h2>
        <p>整合聖地巡禮地圖、SMCU 完整故事線，以及未來將陸續加入的人物檔案、專輯歌曲、應援口號與行事曆。</p>
      </div>

      <h3 class="hub-section-title">已上線功能</h3>
      <div class="hub-active-grid">
        <button type="button" class="hub-active-card" data-jump-tab="map">
          <div class="hub-card-icon">📍</div>
          <div class="hub-card-body">
            <div class="hub-card-title-row">
              <h3>日本聖地巡禮地圖</h3>
              <span class="hub-pill live">已上線</span>
            </div>
            <p>已收錄 ${placesCount} 處精準定位點位（含東京 61 處）、成員原貼文連結、Google Maps 導航與遠端編輯。</p>
          </div>
        </button>

        <button type="button" class="hub-active-card" data-jump-tab="story">
          <div class="hub-card-icon">🌌</div>
          <div class="hub-card-body">
            <div class="hub-card-title-row">
              <h3>aespa 完整故事線</h3>
              <span class="hub-pill live">已上線</span>
            </div>
            <p>2020–2026 四季 ${totalCh} 篇編年史、16 個世界觀名詞詞典、角色能力演化與次元架構圖（已讀 ${readCount}/${totalCh}）。</p>
          </div>
        </button>
      </div>

      <h3 class="hub-section-title">接下來即將整合的模組</h3>
      <div class="hub-roadmap-grid">${roadmapHtml}</div>
    `;

    hub.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.AespaApp?.switchTab?.(btn.dataset.jumpTab);
      });
    });
  }

  function bindStorylineChrome() {
    document.querySelectorAll(".story-subtab").forEach((btn) => {
      btn.addEventListener("click", () => {
        storyState.subTab = btn.dataset.subtab;
        storyState.search = "";
        renderStoryline();
        document.getElementById("storylineView")?.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    // Delegated inline-term & #chip click handler across all storyline views & inside termModal
    document.getElementById("storylineContent")?.addEventListener("click", (ev) => {
      const termBtn = ev.target.closest("[data-term]");
      if (termBtn) {
        ev.preventDefault();
        openTermModal(termBtn.dataset.term);
      }
    });

    document.getElementById("termModal")?.addEventListener("click", (ev) => {
      if (ev.target.id === "termModal") {
        closeTermModal();
        return;
      }
      const termBtn = ev.target.closest("[data-term]");
      if (termBtn) {
        ev.preventDefault();
        openTermModal(termBtn.dataset.term);
      }
    });

    document.getElementById("termModalBackBtn")?.addEventListener("click", () => {
      const prev = storyState.termHistory.pop();
      if (prev) openTermModal(prev, { fromBack: true });
    });

    document.getElementById("closeTermModalBtn")?.addEventListener("click", closeTermModal);

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        const modal = document.getElementById("termModal");
        if (modal && !modal.classList.contains("hidden")) closeTermModal();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", bindStorylineChrome);

  window.AespaStoryline = {
    init: initStoryline,
    refreshHub: renderHubView,
  };
})();
