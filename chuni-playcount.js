(() => {
  const STORAGE_KEY = "chuni_playcount_db_v5";
  const CONST_URL = "https://reiwa.f5.si/chunirec_all.json";
  const GENRE_BASE = "https://new.chunithm-net.com/chuni-mobile/html/mobile/record/musicGenre";
  const GENRE_URL = `${GENRE_BASE}/master`;
  const LOG_URL = "https://new.chunithm-net.com/chuni-mobile/html/mobile/record/playlog";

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
  const diffPaths = [
    { diff: "BAS", path: "basic" },
    { diff: "ADV", path: "advanced" },
    { diff: "EXP", path: "expert" },
    { diff: "MAS", path: "master" },
    { diff: "ULT", path: "ultima" }
  ];

  // 難易度別一覧ページ（5ページ）から全譜面のハイスコアを一括取得して既存レコードに反映する関数
  const syncAllHighScores = async (onProgress) => {
    const scoreByIdx = new Map();
    const scoreByTitle = new Map();

    for (let i = 0; i < diffPaths.length; i++) {
      const { diff, path } = diffPaths[i];
      if (onProgress) onProgress(`スコア一覧を取得中 (${diff}: ${i + 1}/5)...`, 20 + i * 15);
      try {
        const res = await fetch(`${GENRE_BASE}/${path}`);
        const html = await res.text();
        if (html.includes("ログイン") && !html.includes("music_title")) {
          throw new Error("SESSION_EXPIRED");
        }
        const docRes = new DOMParser().parseFromString(html, "text/html");
        docRes.querySelectorAll('form[action*="sendMusicDetail"], .musiclist_box').forEach((el) => {
          const box = el.matches(".musiclist_box") ? el : el.closest(".musiclist_box") || el;
          const idx = box.querySelector('input[name="idx"]')?.value || null;
          const title = box.querySelector(".music_title")?.textContent.trim() || null;
          const scoreText = box.querySelector(".play_musicdata_highscore .text_b")?.textContent || "";
          const score = parseInt(scoreText.replace(/[^0-9]/g, ""), 10) || 0;
          if (score > 0) {
            if (idx) scoreByIdx.set(`${idx}_${diff}`, score);
            if (title) scoreByTitle.set(`${title}_${diff}`, score);
          }
        });
      } catch (e) {
        if (e.message === "SESSION_EXPIRED") throw e;
      }
      await sleep(150);
    }

    let matched = 0;
    db.records.forEach((r) => {
      const s =
        (r.idx && scoreByIdx.get(`${r.idx}_${r.diff}`)) ||
        (r.title && scoreByTitle.get(`${r.title}_${r.diff}`)) ||
        null;
      if (s !== null) {
        r.score = s;
        matched++;
      }
    });
    return matched;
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
    <div style="width:92%;max-width:380px;background:#14171f;color:#e2e8f0;border:1px solid #2a303c;border-radius:8px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,0.65);">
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
          <span>ランキングを表示</span>
          <span style="font-size:11px;opacity:0.7;">別タブ</span>
        </button>
        <button id="cl-delta" ${!hasData ? "disabled" : ""} style="${btnBase}background:#1c202b;color:${hasData ? "#e2e8f0" : "#475569"};border:1px solid #2a303c;cursor:${hasData ? "pointer" : "not-allowed"};">
          <span>履歴から差分更新（回数＋スコア）</span>
          <span style="font-size:11px;color:#64748b;">数秒</span>
        </button>
        <button id="cl-score-sync" ${!hasData ? "disabled" : ""} style="${btnBase}background:#1c202b;color:${hasData ? "#e2e8f0" : "#475569"};border:1px solid #2a303c;cursor:${hasData ? "pointer" : "not-allowed"};">
          <span>スコアのみ一括同期</span>
          <span style="font-size:11px;color:#64748b;">約2秒</span>
        </button>
        <button id="cl-resume" ${!hasData ? "disabled" : ""} style="${btnBase}background:#1c202b;color:${hasData ? "#e2e8f0" : "#475569"};border:1px solid #2a303c;cursor:${hasData ? "pointer" : "not-allowed"};">
          <span>未取得分の続きから取得</span>
          <span style="font-size:11px;color:#64748b;">再開</span>
        </button>
        <button id="cl-full" style="${btnBase}background:#1c202b;color:#e2e8f0;border:1px solid #2a303c;cursor:pointer;">
          <span>全曲スキャン（新規取得）</span>
          <span style="font-size:11px;color:#64748b;">全譜面</span>
        </button>
      </div>

      <div id="cl-progress-box" style="display:none;margin-top:6px;background:#0e1016;border:1px solid #222731;border-radius:6px;padding:12px;">
        <div id="cl-status" style="font-size:12px;color:#cbd5e1;margin-bottom:8px;font-variant-numeric:tabular-nums;">処理中...</div>
        <div style="width:100%;height:4px;background:#1e2330;border-radius:2px;overflow:hidden;">
          <div id="cl-bar" style="width:0%;height:100%;background:#94a3b8;transition:width 0.2s;"></div>
        </div>
        <button id="cl-launch-done" style="display:none;width:100%;margin-top:12px;background:#f8fafc;color:#0f172a;border:none;border-radius:6px;padding:9px;font-weight:700;font-size:13px;cursor:pointer;">
          結果を表示する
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
    btn.onclick = () => openViewerTab(lastDoneMessage);
  };

  const getScoreClass = (s) => {
    if (!s || s <= 0) return "sc-none";
    if (s >= 1009000) return "sc-sssp";
    if (s >= 1007500) return "sc-sss";
    if (s >= 1000000) return "sc-ss";
    return "sc-norm";
  };

  const openViewerTab = (statusMessage) => {
    const newTab = window.open("", "_blank");
    if (!newTab) {
      alert("ポップアップがブロックされています。ブラウザの設定から許可してください。");
      return;
    }
    overlay.remove();

    const doc = newTab.document;
    doc.open();
    doc.write("<!DOCTYPE html><html lang='ja'><head><meta charset='UTF-8'><title>CHUNITHM Playcount</title></head><body></body></html>");
    doc.close();

    const style = doc.createElement("style");
    style.textContent = `
      * { box-sizing: border-box; }
      body { margin: 0; background: #0d1017; color: #e2e8f0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif; font-size: 13px; line-height: 1.5; }
      header { background: #131720; border-bottom: 1px solid #232834; padding: 14px 24px; display: flex; justify-content: space-between; align-items: center; }
      header h1 { margin: 0; font-size: 15px; font-weight: 700; letter-spacing: 0.04em; color: #f8fafc; }
      .meta-info { font-size: 12px; color: #64748b; font-variant-numeric: tabular-nums; }
      .container { max-width: 1080px; margin: 0 auto; padding: 20px 16px 60px; }
      .summary-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
      .summary-box { background: #131720; border: 1px solid #232834; border-radius: 6px; padding: 12px 14px; }
      .summary-label { font-size: 11px; color: #64748b; margin-bottom: 2px; }
      .summary-val { font-size: 18px; font-weight: 700; color: #f8fafc; font-variant-numeric: tabular-nums; }
      .toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; align-items: center; }
      select, input[type="text"] { background: #131720; color: #e2e8f0; border: 1px solid #2a303c; border-radius: 5px; padding: 7px 10px; font-size: 12px; outline: none; }
      select:focus, input[type="text"]:focus { border-color: #64748b; }
      input[type="text"] { flex: 1; min-width: 160px; }
      .btn-export { background: #1c202b; color: #cbd5e1; border: 1px solid #2a303c; border-radius: 5px; padding: 7px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }
      .btn-export:hover { background: #262b38; color: #fff; }
      .sub-status { font-size: 12px; color: #64748b; margin-bottom: 10px; display: flex; justify-content: space-between; }
      .table-wrap { background: #131720; border: 1px solid #232834; border-radius: 6px; overflow: hidden; }
      table { width: 100%; border-collapse: collapse; }
      thead th { background: #181c26; color: #94a3b8; font-weight: 600; font-size: 11px; padding: 9px 12px; text-align: left; border-bottom: 1px solid #232834; position: sticky; top: 0; }
      tbody tr { border-bottom: 1px solid #1d222d; }
      tbody tr:last-child { border-bottom: none; }
      tbody tr:hover { background: #191e29; }
      tbody td { padding: 8px 12px; }
      .col-rank { width: 52px; text-align: right; color: #64748b; font-variant-numeric: tabular-nums; }
      .col-diff { width: 72px; text-align: center; }
      .col-const { width: 68px; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13px; color: #cbd5e1; }
      .col-score { width: 105px; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13px; font-variant-numeric: tabular-nums; }
      .col-count { width: 84px; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; color: #f8fafc; }
      .sc-sssp { color: #fde047; font-weight: 700; }
      .sc-sss { color: #facc15; font-weight: 600; }
      .sc-ss { color: #e2e8f0; }
      .sc-norm { color: #94a3b8; }
      .sc-none { color: #475569; }
      .unk { color: #64748b; font-size: 11px; }
      .diff-tag { display: inline-block; width: 42px; padding: 2px 0; border-radius: 3px; font-size: 10px; font-weight: 700; text-align: center; letter-spacing: 0.04em; }
      .d-BAS { background: rgba(34, 197, 94, 0.16); color: #4ade80; border: 1px solid rgba(74, 222, 128, 0.3); }
      .d-ADV { background: rgba(234, 179, 8, 0.16); color: #facc15; border: 1px solid rgba(250, 204, 21, 0.3); }
      .d-EXP { background: rgba(239, 68, 68, 0.16); color: #f87171; border: 1px solid rgba(248, 113, 113, 0.3); }
      .d-MAS { background: rgba(168, 85, 247, 0.18); color: #c084fc; border: 1px solid rgba(192, 132, 252, 0.35); }
      .d-ULT { background: #090b10; color: #f8fafc; border: 1px solid #475569; }
      .d-ALL { background: #1e293b; color: #94a3b8; border: 1px solid #334155; }
    `;
    doc.head.appendChild(style);

    doc.body.innerHTML = `
      <header>
        <h1>CHUNITHM Playcount</h1>
        <div class="meta-info">Updated: ${db.updatedAt || "-"}</div>
      </header>
      <div class="container">
        <div class="summary-row">
          <div class="summary-box"><div class="summary-label">合計プレイ回数</div><div class="summary-val" id="stat-total-plays">-</div></div>
          <div class="summary-box"><div class="summary-label">対象譜面数</div><div class="summary-val" id="stat-total-charts">-</div></div>
          <div class="summary-box"><div class="summary-label">最多プレイ</div><div class="summary-val" id="stat-top-count">-</div></div>
        </div>
        <div class="toolbar">
          <select id="mode">
            <option value="chart">譜面別</option>
            <option value="song">楽曲合算</option>
          </select>
          <select id="diff">
            <option value="ALL">全難易度</option>
            <option value="ULT">ULT</option>
            <option value="MAS">MAS</option>
            <option value="EXP">EXP</option>
            <option value="ADV">ADV</option>
            <option value="BAS">BAS</option>
          </select>
          <select id="const-filter">
            <option value="ALL">全定数</option>
          </select>
          <select id="sort">
            <option value="count">回数順</option>
            <option value="const">定数順</option>
            <option value="score-desc">スコア高い順</option>
            <option value="score-asc">スコア低い順</option>
          </select>
          <input type="text" id="search" placeholder="曲名フィルタ">
          <select id="limit">
            <option value="100">100件</option>
            <option value="300" selected>300件</option>
            <option value="1000">1000件</option>
            <option value="99999">全件</option>
          </select>
          <button id="btn-csv" class="btn-export">CSV出力</button>
        </div>
        <div class="sub-status">
          <span>${statusMessage}</span>
          <span id="const-status">定数JSON読込中...</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="col-rank">#</th>
                <th>曲名</th>
                <th class="col-diff">難易度</th>
                <th class="col-const">定数</th>
                <th class="col-score">スコア</th>
                <th class="col-count">回数</th>
              </tr>
            </thead>
            <tbody id="tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const $ = (id) => doc.getElementById(id);
    const tbodyEl = $("tbody");
    const modeSel = $("mode");
    const diffSel = $("diff");
    const constFilterSel = $("const-filter");
    const sortSel = $("sort");
    const searchInput = $("search");
    const limitSel = $("limit");

    const records = db.records;
    const constDict = {};

    const resolveConstInfo = (r) => {
      if (r.idx && constDict[`idx:${r.idx}_${r.diff}`]) return constDict[`idx:${r.idx}_${r.diff}`];
      if (r.title && constDict[`title:${r.title}_${r.diff}`]) return constDict[`title:${r.title}_${r.diff}`];
      return null;
    };

    const getConstBand = (c) => {
      const floor = Math.floor(c);
      const dec = Math.round((c - floor) * 10);
      return dec >= 5 ? `${floor}+` : `${floor}`;
    };

    let currentDisplayList = [];
    const renderTable = () => {
      const mode = modeSel.value;
      const diff = diffSel.value;
      const cFilter = constFilterSel.value;
      const sortBy = sortSel.value;
      const q = searchInput.value.trim().toLowerCase();
      const limit = parseInt(limitSel.value, 10) || 300;

      let list = [];
      if (mode === "chart") {
        diffSel.disabled = false;
        constFilterSel.disabled = false;
        sortSel.disabled = false;

        list = records.filter((r) => {
          if (r.count <= 0) return false;
          if (diff !== "ALL" && r.diff !== diff) return false;
          const info = resolveConstInfo(r);
          if (cFilter !== "ALL") {
            if (!info) return false;
            if (cFilter.startsWith("band:")) {
              if (getConstBand(info.c) !== cFilter.slice(5)) return false;
            } else if (cFilter.startsWith("exact:")) {
              if (info.c.toFixed(1) !== cFilter.slice(6)) return false;
            }
          }
          if (q && !r.title.toLowerCase().includes(q)) return false;
          return true;
        });

        if (sortBy === "const") {
          list.sort((a, b) => {
            const ca = resolveConstInfo(a)?.c ?? -1;
            const cb = resolveConstInfo(b)?.c ?? -1;
            return cb !== ca ? cb - ca : b.count - a.count;
          });
        } else if (sortBy === "score-desc") {
          list.sort((a, b) => {
            const sa = a.score || 0;
            const sb = b.score || 0;
            return sb !== sa ? sb - sa : b.count - a.count;
          });
        } else if (sortBy === "score-asc") {
          list.sort((a, b) => {
            const sa = a.score || 9999999;
            const sb = b.score || 9999999;
            return sa !== sb ? sa - sb : b.count - a.count;
          });
        } else {
          list.sort((a, b) => b.count - a.count);
        }
      } else {
        diffSel.disabled = true;
        constFilterSel.disabled = true;
        sortSel.disabled = true;
        const map = new Map();
        records.forEach((r) => {
          if (r.count <= 0) return;
          const key = r.idx || r.title;
          if (!map.has(key)) map.set(key, { idx: r.idx, title: r.title, diff: "ALL", score: 0, count: 0 });
          const item = map.get(key);
          item.count += r.count;
          if ((r.score || 0) > item.score) item.score = r.score;
        });
        list = Array.from(map.values()).filter((r) => !q || r.title.toLowerCase().includes(q));
        list.sort((a, b) => b.count - a.count);
      }

      currentDisplayList = list;

      const totalPlays = list.reduce((sum, r) => sum + r.count, 0);
      $("stat-total-plays").textContent = totalPlays.toLocaleString();
      $("stat-total-charts").textContent = list.length.toLocaleString();
      $("stat-top-count").textContent = list.length > 0 ? list[0].count.toLocaleString() : "-";

      tbodyEl.innerHTML = list.slice(0, limit).map((r, i) => {
        const info = mode === "chart" ? resolveConstInfo(r) : null;
        const constHtml = info
          ? `${info.c.toFixed(1)}${info.unk === 1 ? '<span class="unk">?</span>' : ""}`
          : "-";
        const scoreVal = r.score || 0;
        const scoreHtml = scoreVal > 0 ? scoreVal.toLocaleString() : "-";
        const scoreCls = getScoreClass(scoreVal);
        return `
          <tr>
            <td class="col-rank">${i + 1}</td>
            <td>${r.title}</td>
            <td class="col-diff"><span class="diff-tag d-${r.diff}">${r.diff === "ALL" ? "MAX" : r.diff}</span></td>
            <td class="col-const">${constHtml}</td>
            <td class="col-score ${scoreCls}">${scoreHtml}</td>
            <td class="col-count">${r.count}</td>
          </tr>
        `;
      }).join("");
    };

    modeSel.onchange = renderTable;
    diffSel.onchange = renderTable;
    constFilterSel.onchange = renderTable;
    sortSel.onchange = renderTable;
    searchInput.oninput = renderTable;
    limitSel.onchange = renderTable;

    $("btn-csv").onclick = () => {
      const csv = "\uFEFF順位,曲名,難易度,定数,スコア,プレイ回数\n" +
        currentDisplayList.map((r, i) => {
          const info = r.diff === "ALL" ? null : resolveConstInfo(r);
          const cStr = info ? info.c.toFixed(1) : "-";
          const sStr = r.score && r.score > 0 ? r.score : "-";
          return `${i + 1},"${r.title.replace(/"/g, '""')}",${r.diff},${cStr},${sStr},${r.count}`;
        }).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const a = doc.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "chunithm_playcount.csv";
      a.click();
    };

    renderTable();

    fetch(CONST_URL, { cache: "no-cache" })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((arr) => {
        if (!Array.isArray(arr)) throw new Error("Invalid JSON");
        let songCount = 0;
        arr.forEach((item) => {
          if (!item || !item.meta || !item.data) return;
          const idx = item.meta.idx ? String(item.meta.idx) : null;
          const title = item.meta.title ? String(item.meta.title).trim() : null;
          songCount++;

          Object.entries(item.data).forEach(([diff, info]) => {
            if (!info || info.const === undefined || info.const === null) return;
            const entry = { c: Number(info.const), unk: Number(info.is_const_unknown || 0) };
            if (idx) constDict[`idx:${idx}_${diff}`] = entry;
            if (title) constDict[`title:${title}_${diff}`] = entry;
          });
        });

        const allConstVals = new Set();
        const allBands = new Set();
        records.forEach((r) => {
          const info = resolveConstInfo(r);
          if (info) {
            allConstVals.add(info.c);
            allBands.add(getConstBand(info.c));
          }
        });

        if (allBands.size > 0) {
          const grpBand = doc.createElement("optgroup");
          grpBand.label = "レベル帯";
          Array.from(allBands)
            .sort((a, b) => parseFloat(b.replace("+", ".5")) - parseFloat(a.replace("+", ".5")))
            .forEach((band) => {
              const opt = doc.createElement("option");
              opt.value = `band:${band}`;
              opt.textContent = `Lv.${band}`;
              grpBand.appendChild(opt);
            });
          constFilterSel.appendChild(grpBand);

          const grpExact = doc.createElement("optgroup");
          grpExact.label = "譜面定数";
          Array.from(allConstVals)
            .sort((a, b) => b - a)
            .forEach((c) => {
              const opt = doc.createElement("option");
              opt.value = `exact:${c.toFixed(1)}`;
              opt.textContent = c.toFixed(1);
              grpExact.appendChild(opt);
            });
          constFilterSel.appendChild(grpExact);
        }

        $("const-status").textContent = `定数データ: ${songCount.toLocaleString()} 曲読込完了`;
        renderTable();
      })
      .catch(() => {
        $("const-status").textContent = "定数データ取得失敗";
      });
  };

  document.getElementById("cl-open-only").onclick = () => {
    openViewerTab(`保存データ表示（${db.records.length} 譜面）`);
  };

  document.getElementById("cl-score-sync").onclick = async () => {
    setProgress("スコア一覧を読み込み中...", 10);
    try {
      const matched = await syncAllHighScores(setProgress);
      db.updatedAt = new Date().toLocaleString("ja-JP");
      saveDB();
      showDoneButton(`スコア同期完了（${matched.toLocaleString()} 譜面反映）`);
    } catch (e) {
      alert("スコアの取得に失敗しました。ログイン状態を確認してください。");
      overlay.remove();
    }
  };

  document.getElementById("cl-delta").onclick = async () => {
    setProgress("プレイ履歴を取得中...", 10);
    try {
      const res = await fetch(LOG_URL);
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
      }
      await syncAllHighScores(setProgress);
      db.updatedAt = new Date().toLocaleString("ja-JP");
      saveDB();
      showDoneButton(newPlays.length > 0 ? `差分更新完了（+${newPlays.length}件・スコア同期済）` : "新規履歴なし（スコア同期済）");
    } catch (e) {
      alert("履歴の取得に失敗しました。ログイン状態を確認してください。");
      overlay.remove();
    }
  };

  const runFullOrResume = async (isResume) => {
    setProgress("曲一覧を取得中...", 2);
    let listDoc;
    try {
      const res = await fetch(GENRE_URL);
      const html = await res.text();
      if (html.includes("ログイン") && !html.includes("sendMusicDetail")) {
        alert("セッションが切れています。再ログイン後に実行してください。");
        overlay.remove();
        return;
      }
      listDoc = new DOMParser().parseFromString(html, "text/html");
    } catch (e) {
      alert("一覧の取得に失敗しました。");
      overlay.remove();
      return;
    }

    const songMap = new Map();
    listDoc.querySelectorAll('form[action*="sendMusicDetail"]').forEach((form) => {
      const idx = form.querySelector('input[name="idx"]')?.value;
      const title = form.querySelector(".music_title")?.textContent.trim() || "不明";
      if (idx && !songMap.has(idx)) {
        songMap.set(idx, { idx, title, action: form.action, params: new URLSearchParams(new FormData(form)).toString() });
      }
    });

    const allSongs = Array.from(songMap.values());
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
          const res = await fetch(song.action, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: song.params });
          const html = await res.text();
          if (html.includes("エラー") || (!html.includes("music_box") && html.includes("ログイン"))) {
            saveDB();
            showDoneButton(`セッション切れのため中断（${db.records.length} 譜面保存済）`);
            return;
          }
          const docRes = new DOMParser().parseFromString(html, "text/html");
          const boxes = docRes.querySelectorAll(".music_box");
          if (boxes.length > 0) {
            db.records = db.records.filter((r) => r.idx !== song.idx);
            boxes.forEach((box) => {
              let diffName = "UNK";
              for (const [cls, label] of Object.entries(diffMap)) { if (box.classList.contains(cls)) diffName = label; }
              let count = 0;
              let score = 0;
              box.querySelectorAll(".block_underline").forEach((row) => {
                const labelEl = row.querySelector(".musicdata_score_title");
                if (!labelEl) return;
                const txt = labelEl.textContent;
                const num = parseInt((row.querySelector(".musicdata_score_num")?.textContent || "0").replace(/[^0-9]/g, ""), 10) || 0;
                if (txt.includes("プレイ回数")) count = num;
                else if (txt.includes("ハイスコア")) score = num;
              });
              if (count > 0) db.records.push({ idx: song.idx, title: song.title, diff: diffName, score, count });
            });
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
      const logRes = await fetch(LOG_URL);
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
