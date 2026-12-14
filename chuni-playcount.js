(() => {
  const STORAGE_KEY = "chuni_playcount_db_v5";
  const VIEWER_URL = "https://mynyachan.github.io/chuni-playcount/";
  const GENRE_TOP_URL = "https://new.chunithm-net.com/chuni-mobile/html/mobile/record/musicGenre/";
  const GENRE_BASE = "https://new.chunithm-net.com/chuni-mobile/html/mobile/record/musicGenre";
  const LOG_URL = "https://new.chunithm-net.com/chuni-mobile/html/mobile/record/playlog";

  if (!location.hostname.includes("chunithm-net.com")) {
    alert("CHUNITHM-NET（new.chunithm-net.com）にログインした状態で実行してください。");
    return;
  }

  const existing = document.getElementById("chuni-launcher-overlay");
  if (existing) existing.remove();

  let db = { updatedAt: null, lastLogKey: null, fetchedIdxList: [], records: [] };
  try {
    const saved =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem("chuni_playcount_db_v4") ||
      localStorage.getItem("chuni_playcount_db_v3");
    if (saved) db = { fetchedIdxList: [], ...JSON.parse(saved) };
  } catch (e) {}

  const saveDB = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const diffMap = { bg_basic: "BAS", bg_advanced: "ADV", bg_expert: "EXP", bg_master: "MAS", bg_ultima: "ULT" };
  const genreEndpoints = ["basic", "advanced", "expert", "master", "ultima"];

  const initGenreSession = async () => {
    const res = await fetch(GENRE_TOP_URL, { credentials: "same-origin" });
    const html = await res.text();
    if (html.includes("ログイン") && !html.includes("musicGenre")) {
      throw new Error("SESSION_EXPIRED");
    }
    const doc = new DOMParser().parseFromString(html, "text/html");
    const tokenInput = doc.querySelector('form input[name="token"]');
    return tokenInput ? tokenInput.value : null;
  };

  const collectAllSongForms = async (onProgress) => {
    if (onProgress) onProgress("楽曲一覧セッションを初期化中...", 1);
    const token = await initGenreSession();

    const songMap = new Map();
    for (let i = 0; i < genreEndpoints.length; i++) {
      const ep = genreEndpoints[i];
      if (onProgress) onProgress(`曲リスト収集中 (${ep.toUpperCase()}: ${i + 1}/5)...`, i + 1);

      let res = await fetch(`${GENRE_BASE}/${ep}`, { credentials: "same-origin" });
      let html = await res.text();

      if (!html.includes("sendMusicDetail")) {
        const params = new URLSearchParams();
        params.set("genre", "99");
        if (token) params.set("token", token);
        res = await fetch(`${GENRE_BASE}/${ep}`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params.toString()
        });
        html = await res.text();
      }

      if (html.includes("ログイン") && !html.includes("sendMusicDetail") && !html.includes("music_title")) {
        throw new Error("SESSION_EXPIRED");
      }

      const listDoc = new DOMParser().parseFromString(html, "text/html");
      listDoc.querySelectorAll('form[action*="sendMusicDetail"]').forEach((form) => {
        const idx = form.querySelector('input[name="idx"]')?.value;
        const title = form.querySelector(".music_title")?.textContent.trim() || "不明";
        if (idx && !songMap.has(idx)) {
          songMap.set(idx, {
            idx,
            title,
            action: new URL(form.getAttribute("action") || "sendMusicDetail/", `${GENRE_BASE}/${ep}/`).href,
            params: new URLSearchParams(new FormData(form)).toString()
          });
        }
      });
      await sleep(120);
    }
    return Array.from(songMap.values());
  };

  const parseMusicBoxes = (docRes, idx, title) => {
    const results = [];
    docRes.querySelectorAll(".music_box").forEach((box) => {
      let diffName = "UNK";
      for (const [cls, label] of Object.entries(diffMap)) {
        if (box.classList.contains(cls)) diffName = label;
      }

      let count = 0;
      let score = 0;

      box.querySelectorAll(".musicdata_score_title").forEach((titleEl) => {
        const labelTxt = titleEl.textContent.trim();
        const row = titleEl.parentElement;
        if (!row) return;
        const numEl = row.querySelector(".musicdata_score_num, .text_b, span:last-child");
        const numVal = parseInt((numEl?.textContent || "0").replace(/[^0-9]/g, ""), 10) || 0;
        if (labelTxt.includes("プレイ回数")) {
          count = numVal;
        } else if (labelTxt.includes("ハイスコア") || labelTxt.includes("SCORE")) {
          score = numVal;
        }
      });

      if (score === 0) {
        const hsEl = box.querySelector(".play_musicdata_highscore .text_b, .play_musicdata_highscore, .musicdata_score_highscore");
        if (hsEl) {
          score = parseInt((hsEl.textContent || "0").replace(/[^0-9]/g, ""), 10) || 0;
        }
      }

      if (count > 0) {
        results.push({ idx, title, diff: diffName, score, count });
      }
    });
    return results;
  };

  const overlay = document.createElement("div");
  overlay.id = "chuni-launcher-overlay";
  overlay.style.cssText =
    "position:fixed;inset:0;background:rgba(9,11,16,0.72);display:flex;align-items:center;justify-content:center;z-index:99999;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Hiragino Kaku Gothic ProN','Yu Gothic',sans-serif;";

  const hasData = db.records.length > 0;
  const scoredCount = db.records.filter((r) => (r.score || 0) > 0).length;
  const btnBase =
    "width:100%;padding:10px 14px;border-radius:6px;font-size:13px;font-weight:600;text-align:left;display:flex;justify-content:space-between;align-items:center;";

  overlay.innerHTML = `
    <div style="width:92%;max-width:390px;background:#14171f;color:#e2e8f0;border:1px solid #2a303c;border-radius:8px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,0.65);">
      <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1px solid #242934;margin-bottom:12px;">
        <span style="font-size:14px;font-weight:700;letter-spacing:0.03em;color:#f8fafc;">CHUNITHM Playcount</span>
        <button id="cl-close" style="background:transparent;color:#94a3b8;border:1px solid #2a303c;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:12px;">閉じる</button>
      </div>

      <div style="font-size:12px;color:#94a3b8;background:#0e1016;border:1px solid #222731;padding:10px 12px;border-radius:6px;margin-bottom:14px;line-height:1.7;font-variant-numeric:tabular-nums;">
        <div style="display:flex;justify-content:space-between;">
          <span>保存譜面数</span>
          <span style="color:#e2e8f0;font-weight:600;">${hasData ? `${db.records.length.toLocaleString()} 譜面（スコア済 ${scoredCount.toLocaleString()}）` : "未取得"}</span>
        </div>
        <div style="display:flex;justify-content:space-between;">
          <span>最終更新</span>
          <span style="color:#cbd5e1;">${db.updatedAt || "-"}</span>
        </div>
      </div>

      <div id="cl-buttons" style="display:flex;flex-direction:column;gap:8px;">
        <button id="cl-open-only" ${!hasData ? "disabled" : ""} style="${btnBase}background:${hasData ? "#f8fafc" : "#1c202b"};color:${hasData ? "#0f172a" : "#475569"};border:1px solid ${hasData ? "#f8fafc" : "#262b38"};cursor:${hasData ? "pointer" : "not-allowed"};">
          <span>専用URLへ同期して開く</span>
          <span style="font-size:11px;opacity:0.7;">GitHub Pages</span>
        </button>
        <button id="cl-delta" ${!hasData ? "disabled" : ""} style="${btnBase}background:#1c202b;color:${hasData ? "#e2e8f0" : "#475569"};border:1px solid #2a303c;cursor:${hasData ? "pointer" : "not-allowed"};">
          <span>履歴から差分更新</span>
          <span style="font-size:11px;color:#64748b;">playlog</span>
        </button>
        <button id="cl-resume" ${!hasData ? "disabled" : ""} style="${btnBase}background:#1c202b;color:${hasData ? "#e2e8f0" : "#475569"};border:1px solid #2a303c;cursor:${hasData ? "pointer" : "not-allowed"};">
          <span>未取得分の続きから取得</span>
          <span style="font-size:11px;color:#64748b;">MAS未プレイ含む</span>
        </button>
        <button id="cl-full" style="${btnBase}background:#1c202b;color:#e2e8f0;border:1px solid #2a303c;cursor:pointer;">
          <span>全曲スキャン（全難易度・スコア込）</span>
          <span style="font-size:11px;color:#64748b;">全譜面</span>
        </button>
      </div>

      <div id="cl-progress-box" style="display:none;margin-top:6px;background:#0e1016;border:1px solid #222731;border-radius:6px;padding:12px;">
        <div id="cl-status" style="font-size:12px;color:#cbd5e1;margin-bottom:8px;font-variant-numeric:tabular-nums;">処理中...</div>
        <div style="width:100%;height:4px;background:#1e2330;border-radius:2px;overflow:hidden;">
          <div id="cl-bar" style="width:0%;height:100%;background:#94a3b8;transition:width 0.2s;"></div>
        </div>
        <button id="cl-launch-done" style="display:none;width:100%;margin-top:12px;background:#f8fafc;color:#0f172a;border:none;border-radius:6px;padding:9px;font-weight:700;font-size:13px;cursor:pointer;">
          専用URLへ同期して開く
        </button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  let isAborted = false;
  let lastDoneMessage = "";
  document.getElementById("cl-close").onclick = () => {
    isAborted = true;
    overlay.remove();
  };

  const setProgress = (text, percent = null) => {
    document.getElementById("cl-buttons").style.display = "none";
    document.getElementById("cl-progress-box").style.display = "block";
    document.getElementById("cl-status").textContent = text;
    if (percent !== null) {
      document.getElementById("cl-bar").style.width = `${Math.min(100, Math.max(0, percent))}%`;
    }
  };

  const showDoneButton = (message) => {
    lastDoneMessage = message;
    setProgress(message, 100);
    document.getElementById("cl-bar").style.background = "#e2e8f0";
    const btn = document.getElementById("cl-launch-done");
    btn.style.display = "block";
    btn.onclick = () => syncAndOpenViewer(lastDoneMessage);
  };

  // 専用URL（GitHub Pages）を開き、postMessageでデータを転送・保存する
  const syncAndOpenViewer = (statusMessage) => {
    const viewerWin = window.open(VIEWER_URL, "_blank");
    if (!viewerWin) {
      alert("ポップアップがブロックされています。ブラウザの設定から許可してください。");
      return;
    }

    const targetOrigin = new URL(VIEWER_URL).origin;
    const payload = {
      type: "CHUNI_SYNC_DATA",
      message: statusMessage,
      db: { updatedAt: db.updatedAt, records: db.records }
    };

    let acknowledged = false;
    const onMessage = (event) => {
      if (event.origin !== targetOrigin) return;
      if (event.data?.type === "CHUNI_VIEWER_READY") {
        viewerWin.postMessage(payload, targetOrigin);
      } else if (event.data?.type === "CHUNI_SYNC_ACK") {
        acknowledged = true;
        window.removeEventListener("message", onMessage);
        clearInterval(retryTimer);
        overlay.remove();
      }
    };
    window.addEventListener("message", onMessage);

    // ページ読み込み完了タイミングのズレに備えて数回送信
    let tries = 0;
    const retryTimer = setInterval(() => {
      if (acknowledged || tries++ > 25) {
        clearInterval(retryTimer);
        window.removeEventListener("message", onMessage);
        overlay.remove();
        return;
      }
      try {
        viewerWin.postMessage(payload, targetOrigin);
      } catch (e) {}
    }, 300);
  };

  document.getElementById("cl-open-only").onclick = () => {
    syncAndOpenViewer("同期完了");
  };

  document.getElementById("cl-delta").onclick = async () => {
    setProgress("プレイ履歴を取得中...", 20);
    try {
      const res = await fetch(LOG_URL, { credentials: "same-origin" });
      const docRes = new DOMParser().parseFromString(await res.text(), "text/html");
      const newPlays = [];
      let newestKey = null;
      for (const block of docRes.querySelectorAll(".frame02.w400")) {
        const dateStr = block.querySelector(".play_datalist_date")?.textContent.trim();
        const title = block.querySelector(".play_musicdata_title")?.textContent.trim();
        const diffImg = block.querySelector(".play_track_result img")?.src || "";
        const scoreStr = block.querySelector(".play_musicdata_score_text")?.textContent || "";
        const score = parseInt(scoreStr.replace(/[^0-9]/g, ""), 10) || 0;
        if (!dateStr || !title) continue;
        const key = `${dateStr}_${title}`;
        if (!newestKey) newestKey = key;
        if (key === db.lastLogKey) break;
        let diff = "MAS";
        if (diffImg.includes("basic")) diff = "BAS";
        else if (diffImg.includes("advanced")) diff = "ADV";
        else if (diffImg.includes("expert")) diff = "EXP";
        else if (diffImg.includes("ultima")) diff = "ULT";
        newPlays.push({ title, diff, score });
      }
      if (newPlays.length > 0) {
        newPlays.forEach((p) => {
          const target = db.records.find((r) => r.title === p.title && r.diff === p.diff);
          if (target) {
            target.count += 1;
            if (p.score > (target.score || 0)) target.score = p.score;
          } else {
            db.records.push({ idx: null, title: p.title, diff: p.diff, score: p.score, count: 1 });
          }
        });
        if (newestKey) db.lastLogKey = newestKey;
        db.updatedAt = new Date().toLocaleString("ja-JP");
        saveDB();
      }
      showDoneButton(newPlays.length > 0 ? `差分更新完了（+${newPlays.length}件）` : "新規履歴なし");
    } catch (e) {
      alert("履歴の取得に失敗しました。ログイン状態を確認してください。");
      overlay.remove();
    }
  };

  const runFullOrResume = async (isResume) => {
    setProgress("全難易度の曲一覧を収集中...", 1);
    let allSongs;
    try {
      allSongs = await collectAllSongForms(setProgress);
    } catch (e) {
      alert(e.message === "SESSION_EXPIRED" ? "セッションが切れています。再ログイン後に実行してください。" : "一覧の取得に失敗しました。");
      overlay.remove();
      return;
    }

    if (!isResume) { db.records = []; db.fetchedIdxList = []; }
    const fetchedSet = new Set(db.fetchedIdxList || []);
    const targetSongs = isResume ? allSongs.filter((s) => !fetchedSet.has(s.idx)) : allSongs;

    if (targetSongs.length === 0) {
      showDoneButton(`取得済み（${db.records.length} 譜面）`);
      return;
    }

    const startTime = Date.now();
    for (let i = 0; i < targetSongs.length; i++) {
      if (isAborted) return;
      const song = targetSongs[i];
      const elapsed = (Date.now() - startTime) / 1000;
      const remain = i > 0 ? Math.round((targetSongs.length - i) / (i / elapsed)) : Math.round(targetSongs.length * 0.35);
      const pct = Math.round(((i + 1) / targetSongs.length) * 100);
      setProgress(`${i + 1} / ${targetSongs.length} 曲（残り約 ${remain}秒） - ${song.title}`, pct);

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch(song.action, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: song.params
          });
          const html = await res.text();
          if (html.includes("エラー") || (!html.includes("music_box") && html.includes("ログイン"))) {
            saveDB();
            showDoneButton(`セッション切れのため中断（${db.records.length} 譜面保存済）`);
            return;
          }
          const docRes = new DOMParser().parseFromString(html, "text/html");
          if (docRes.querySelectorAll(".music_box").length > 0) {
            db.records = db.records.filter((r) => r.idx !== song.idx);
            const parsed = parseMusicBoxes(docRes, song.idx, song.title);
            db.records.push(...parsed);
            fetchedSet.add(song.idx);
            break;
          }
        } catch (e) {}
        await sleep(600);
      }
      if ((i + 1) % 100 === 0) {
        db.fetchedIdxList = Array.from(fetchedSet);
        db.updatedAt = new Date().toLocaleString("ja-JP");
        saveDB();
      }
      await sleep(220);
    }

    try {
      const logRes = await fetch(LOG_URL, { credentials: "same-origin" });
      const logDoc = new DOMParser().parseFromString(await logRes.text(), "text/html");
      const firstBlock = logDoc.querySelector(".play_datalist_date")?.textContent.trim();
      const firstTitle = logDoc.querySelector(".play_musicdata_title")?.textContent.trim();
      if (firstBlock && firstTitle) db.lastLogKey = `${firstBlock}_${firstTitle}`;
    } catch (e) {}

    db.fetchedIdxList = Array.from(fetchedSet);
    db.updatedAt = new Date().toLocaleString("ja-JP");
    saveDB();
    showDoneButton(`取得完了（${db.records.length} 譜面）`);
  };

  document.getElementById("cl-resume").onclick = () => runFullOrResume(true);
  document.getElementById("cl-full").onclick = () => runFullOrResume(false);
})();
