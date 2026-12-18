(function (root) {
  "use strict";

  var APP = "jing-qing";
  var TOKEN_KEY = "jing-qing.wendie.token";
  var LAST_HANDLE_KEY = "jing-qing.wendie.lastHandle";

  var PETALS = {
    peach: { name: "灼桃", bg1: "#fce7e4", bg2: "#f3c3be", vein: "#d48581", ink: "#3b1f22", sub: "#7a4448", dot: "#e79995" },
    cinnabar: { name: "絳英", bg1: "#f9ded8", bg2: "#e39b8e", vein: "#b85545", ink: "#3b1814", sub: "#75362c", dot: "#c95b48" },
    ivory: { name: "玉蘭", bg1: "#fbf7ee", bg2: "#ece0c9", vein: "#c2b08f", ink: "#2f271e", sub: "#6f604b", dot: "#e4d6bb" },
    gold: { name: "金桂", bg1: "#fbf1d6", bg2: "#e9cc8a", vein: "#bd9642", ink: "#382a12", sub: "#755a27", dot: "#dfb65c" },
    jade: { name: "青蘋", bg1: "#e8f3ee", bg2: "#bcd8cd", vein: "#6da193", ink: "#1b332d", sub: "#3f6a60", dot: "#8bbcb0" }
  };
  var PETAL_ORDER = ["peach", "cinnabar", "ivory", "gold", "jade"];

  var PHASE_TEXT = {
    submit: "投稿中：只看得到自己的譯文和全班交了幾份。老師按「開牆」後才能互看、投票。",
    vote: "互評中：每句可投 3 票，不能投自己，投票時選一個理由。票數要到定本階段才公布。",
    final: "定本：最高票（或老師指定）的譯文戴上「班級定本」框，和官方對照並列。"
  };

  var ERR = {
    unauthorized: "請先出示花瓣文牒登入。",
    wall_closed: "這一班已經開牆，譯文不能再改。",
    not_passed: "這句還沒譯通，先在遊戲裡譯到過關再推上來。",
    too_long: "譯文最多 80 字。",
    blocked_words: "文字裡有不適合的字眼，請換個說法。",
    self_vote: "不能投自己。",
    no_votes_left: "這句的 3 票已經用完。先收回一票再投。",
    not_voting: "現在不是投票階段。",
    reason_required: "投票時要選一個理由。",
    other_group: "只能投自己班上的譯文。",
    wrong_password: "密碼不對，請再看一次。",
    wrong_credentials: "文牒名號或口令不對，請再確認一次。",
    credentials_required: "請填寫文牒名號與口令。",
    handle_too_short: "文牒名號至少要 2 個字。",
    handle_too_long: "文牒名號最多 20 個字。",
    handle_invalid: "文牒名號不能含有 @、/、<、> 等特殊符號。",
    handle_taken: "這個文牒名號已經有人用了；若這是你的，請切換到「持牒登入」，否則換個名號。",
    passphrase_too_short: "口令至少要 4 個字（中文、英文或數字皆可）。",
    passphrase_too_long: "口令最多 64 個字。",
    old_passphrase_required: "修改口令前要先輸入原本的口令。",
    group_too_long: "班級／雅集名稱最多 30 個字。",
    group_invalid: "班級／雅集名稱包含不允許的字元。",
    account_disabled: "這份文牒目前已停用，請洽老師或站長。",
    too_many_attempts: "嘗試太多次了，請稍候再試。",
    note_too_long: "到此一言最多 60 字。",
    not_found: "文牒服務尚未完成後端更新（請部署 workers/auth 並套用 0006 資料庫遷移）。",
    network: "連不上文牒服務。遊戲照樣能玩，譯牆與刻字牆等連上後就能同步。"
  };

  function authBase() {
    if (typeof root.PEACHBLOSSOM_AUTH_BASE === "string" && root.PEACHBLOSSOM_AUTH_BASE) {
      return root.PEACHBLOSSOM_AUTH_BASE.replace(/\/$/, "");
    }
    var h = root.location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return "http://" + h + ":8787";
    return "https://auth.peachspring.cc";
  }

  /* 首頁登入的桃花源帳號優先於這個 App 自己的花瓣文牒。 */
  function accountBase() {
    if (typeof root.PEACHBLOSSOM_ACCOUNT_BASE === "string" && root.PEACHBLOSSOM_ACCOUNT_BASE) {
      return root.PEACHBLOSSOM_ACCOUNT_BASE.replace(/\/$/, "");
    }
    var h = root.location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return "http://" + h + ":8788";
    return "https://peachblossom.shirlyspeaking.workers.dev";
  }
  function platformToken() {
    try { return localStorage.getItem("peachblossom.token") || localStorage.getItem("jingqing.token") || ""; }
    catch (e) { return ""; }
  }
  function clearPlatformToken() {
    try {
      localStorage.removeItem("peachblossom.token");
      localStorage.removeItem("jingqing.token");
    } catch (e) { /* 隱私模式 */ }
  }
  function tokenForRequest() {
    var platform = platformToken();
    if (platform) return { value: platform, kind: "platform" };
    return { value: readToken(), kind: "wendie" };
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function readToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; }
  }
  function saveToken(t) {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (e) { /* ignore */ }
  }
  function readLastHandle() {
    try { return localStorage.getItem(LAST_HANDLE_KEY) || ""; } catch (e) { return ""; }
  }
  function saveLastHandle(h) {
    try { if (h) localStorage.setItem(LAST_HANDLE_KEY, h); } catch (e) { /* ignore */ }
  }

  function request(path, body) {
    var tok = tokenForRequest();
    var headers = {};
    if (tok.value) headers["Authorization"] = "Bearer " + tok.value;
    var opt = { credentials: tok.kind === "platform" ? "omit" : "include", cache: "no-store", headers: headers };
    if (body !== undefined) {
      opt.method = "POST";
      opt.headers["Content-Type"] = "application/json";
      opt.body = JSON.stringify(body);
    }
    return fetch(authBase() + path, opt).then(
      function (r) {
        return r.json().then(
          function (d) { d._status = r.status; return d; },
          function () { return { ok: false, error: "http_" + r.status, _status: r.status }; }
        );
      },
      function () { return { ok: false, error: "network", _status: 0 }; }
    );
  }

  function errText(code) { return ERR[code] || "出了點問題（" + code + "）"; }

  function petalStyleOf(style) {
    return PETALS[style] ? style : "peach";
  }

  function petalIconSvg(style, size) {
    var p = PETALS[petalStyleOf(style)];
    var s = size || 16;
    return (
      '<svg class="petal-emblem" width="' + s + '" height="' + s + '" viewBox="0 0 28 28" aria-hidden="true">' +
      '<path d="M14 2 C21 5 25 12 23 19 C21.5 24 17 26 14 26 C11 26 6.5 24 5 19 C3 12 7 5 14 2 Z" ' +
      'fill="' + p.bg2 + '" stroke="' + p.vein + '" stroke-width="1.4"/>' +
      '<path d="M14 5 C14.4 11 14 18 14 24 M14 12 C11 10.5 9.5 11.5 8 13 M14 14 C17 12.5 18.5 13.5 20 15" ' +
      'fill="none" stroke="' + p.vein + '" stroke-width="0.9" stroke-linecap="round" opacity="0.65"/>' +
      "</svg>"
    );
  }

  var session = { checked: false, user: null, offline: false };
  var listeners = [];

  function notify() {
    listeners.forEach(function (fn) { fn(session); });
  }

  function refreshSession() {
    var tok = tokenForRequest();
    return request("/auth/session").then(function (d) {
      if (tok.kind === "platform" && d._status === 200 && !(d && d.authenticated)) {
        clearPlatformToken();
        if (readToken()) return refreshSession();
      }
      session.checked = true;
      session.offline = d._status === 0;
      if (d && d.authenticated && d.user) {
        session.user = d.user;
        if (d.user.handle) saveLastHandle(d.user.handle);
      } else {
        session.user = null;
        if (d._status === 200 && tok.kind === "wendie") saveToken("");
      }
      notify();
      return session;
    });
  }

  function registerWendie(handle, passphrase, group, petalStyle) {
    return request("/auth/wendie/register", {
      handle: handle,
      passphrase: passphrase,
      group: group || "",
      petalStyle: petalStyleOf(petalStyle)
    }).then(function (d) {
      if (!d.ok) return { ok: false, error: errText(d.error), code: d.error };
      if (d.token) saveToken(d.token);
      if (d.wendie && d.wendie.handle) saveLastHandle(d.wendie.handle);
      return refreshSession().then(function () { return { ok: true }; });
    });
  }

  function loginWendie(handle, passphrase) {
    return request("/auth/wendie/login", { handle: handle, passphrase: passphrase }).then(function (d) {
      if (!d.ok) return { ok: false, error: errText(d.error), code: d.error };
      if (d.token) saveToken(d.token);
      if (d.wendie && d.wendie.handle) saveLastHandle(d.wendie.handle);
      return refreshSession().then(function () { return { ok: true }; });
    });
  }

  function loginLegacyPassword(password) {
    return request("/auth/password/login", { password: password }).then(function (d) {
      if (!d.ok) return { ok: false, error: errText(d.error), code: d.error };
      if (d.token) saveToken(d.token);
      return refreshSession().then(function () { return { ok: true }; });
    });
  }

  function updateProfile(patch) {
    return request("/auth/wendie/profile", patch).then(function (d) {
      if (!d.ok) return { ok: false, error: errText(d.error), code: d.error };
      return refreshSession().then(function () { return { ok: true }; });
    });
  }

  function logout() {
    var jobs = [];
    var platform = platformToken();
    if (platform) {
      jobs.push(fetch(accountBase() + "/jq/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + platform, "Content-Type": "application/json" },
        body: "{}"
      }).catch(function () {}));
    }
    var headers = {};
    var token = readToken();
    if (token) headers["Authorization"] = "Bearer " + token;
    jobs.push(fetch(authBase() + "/auth/apps/" + APP + "/logout", {
      method: "POST",
      credentials: "include",
      headers: headers
    }).catch(function () {}));
    return Promise.all(jobs).then(function () {
      clearPlatformToken();
      saveToken("");
      return refreshSession();
    });
  }

  function push(pid, text) {
    return request("/wall/" + APP + "/translations", { pid: pid, text: text }).then(function (d) {
      return d.ok ? { ok: true } : { ok: false, error: errText(d.error) };
    });
  }

  function notes(pid) {
    return request("/wall/" + APP + "/notes?pid=" + encodeURIComponent(pid)).then(function (d) {
      return d.ok ? { ok: true, notes: d.notes } : { ok: false, error: errText(d.error), notes: [] };
    });
  }

  function postNote(pid, text) {
    return request("/wall/" + APP + "/notes", { pid: pid, text: text }).then(function (d) {
      return d.ok ? { ok: true } : { ok: false, error: errText(d.error) };
    });
  }

  function syncProgress(summary) {
    return request("/wall/" + APP + "/progress", summary).then(function (d) { return { ok: !!d.ok }; });
  }

  /* ---------- 花瓣文牒視覺卡片 ---------- */

  function formatDate(ts) {
    var d = ts ? new Date(ts * 1000) : new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "." + m + "." + day;
  }

  function petalPassHtml(info) {
    var style = petalStyleOf(info.petalStyle);
    var handle = info.handle || "未題名";
    var group = info.group ? info.group : "桃源同遊";
    var verified = !!info.verified;
    var stats = info.stats || null;
    var roleTag = info.role === "admin" ? "站長" : info.role === "teacher" ? "先生" : "行客";
    return (
      '<div class="petal-pass petal-' + style + (verified ? " is-verified" : "") + '">' +
      '<svg class="petal-veins" viewBox="0 0 280 340" aria-hidden="true">' +
      '<path d="M140 16 C142 110 140 215 140 320" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.24"/>' +
      '<path d="M140 88 C102 68 72 80 46 106 M140 118 C178 96 208 106 234 132" fill="none" stroke="currentColor" stroke-width="1.1" opacity="0.2"/>' +
      '<path d="M140 168 C94 146 62 162 38 194 M140 198 C186 174 218 190 242 222" fill="none" stroke="currentColor" stroke-width="1.1" opacity="0.18"/>' +
      '<path d="M140 248 C108 232 82 246 64 274 M140 264 C172 248 198 260 216 284" fill="none" stroke="currentColor" stroke-width="1" opacity="0.16"/>' +
      "</svg>" +
      '<div class="petal-top">' +
      '<span class="petal-kicker">桃源文牒・荊卿</span>' +
      '<span class="petal-role">' + esc(roleTag) + "</span>" +
      "</div>" +
      '<div class="petal-center">' +
      '<div class="petal-label">持牒人</div>' +
      '<div class="petal-name" data-preview-name>' + esc(handle) + "</div>" +
      '<div class="petal-group" data-preview-group>' + esc(group) + "</div>" +
      (stats
        ? '<div class="petal-stats">' +
          "<span>譯通 <b>" + stats.passed + "</b>/" + stats.total + "</span>" +
          "<span>金餅 <b>" + stats.coins + "</b></span>" +
          "<span>刻字 <b>" + stats.notes + "</b></span>" +
          "</div>"
        : '<div class="petal-motto">書名於落英・持牒行燕市</div>') +
      "</div>" +
      '<div class="petal-foot">' +
      '<span class="petal-date">' + esc(formatDate(info.createdAt)) + "</span>" +
      '<span class="petal-seal">' + (verified ? "驗訖" : "待印") + "</span>" +
      "</div>" +
      "</div>"
    );
  }

  function downloadPetalCard(user, stats) {
    var style = petalStyleOf(user.petalStyle);
    var p = PETALS[style];
    var canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 920;
    var ctx = canvas.getContext("2d");

    ctx.fillStyle = "#161410";
    ctx.fillRect(0, 0, 720, 920);

    var bgGrad = ctx.createRadialGradient(360, 420, 60, 360, 460, 460);
    bgGrad.addColorStop(0, "rgba(201,162,74,0.18)");
    bgGrad.addColorStop(1, "rgba(22,20,16,0)");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 720, 920);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(360, 68);
    ctx.bezierCurveTo(548, 128, 636, 336, 594, 560);
    ctx.bezierCurveTo(560, 738, 456, 836, 360, 852);
    ctx.bezierCurveTo(264, 836, 160, 738, 126, 560);
    ctx.bezierCurveTo(84, 336, 172, 128, 360, 68);
    ctx.closePath();

    var grad = ctx.createLinearGradient(180, 90, 560, 830);
    grad.addColorStop(0, p.bg1);
    grad.addColorStop(1, p.bg2);
    ctx.fillStyle = grad;
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.lineWidth = 4;
    ctx.strokeStyle = p.vein;
    ctx.stroke();

    ctx.clip();
    ctx.strokeStyle = p.vein;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(360, 110);
    ctx.lineTo(360, 810);
    ctx.moveTo(360, 260); ctx.quadraticCurveTo(250, 220, 175, 290);
    ctx.moveTo(360, 320); ctx.quadraticCurveTo(470, 280, 545, 350);
    ctx.moveTo(360, 470); ctx.quadraticCurveTo(240, 430, 165, 510);
    ctx.moveTo(360, 520); ctx.quadraticCurveTo(480, 480, 550, 560);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();

    ctx.textAlign = "center";
    ctx.fillStyle = p.sub;
    ctx.font = '600 24px "Noto Serif TC", serif';
    ctx.fillText("桃 源 文 牒 ・ 荊 卿", 360, 220);

    ctx.fillStyle = p.sub;
    ctx.font = '500 20px "Noto Sans TC", sans-serif';
    ctx.fillText("持 牒 人", 360, 330);

    ctx.fillStyle = p.ink;
    var name = user.handle || user.name || "行客";
    var fontSize = name.length > 8 ? 52 : name.length > 5 ? 64 : 78;
    ctx.font = '700 ' + fontSize + 'px "Ma Shan Zheng", "Noto Serif TC", serif';
    ctx.fillText(name, 360, 430);

    ctx.fillStyle = p.sub;
    ctx.font = '600 28px "Noto Serif TC", serif';
    ctx.fillText(user.group || "桃源同遊", 360, 502);

    if (stats) {
      ctx.fillStyle = p.ink;
      ctx.font = '500 24px "Noto Serif TC", serif';
      ctx.fillText(
        "譯通 " + stats.passed + "/" + stats.total + " 站  ·  金餅 " + stats.coins + " 枚  ·  刻字 " + stats.notes + " 則",
        360,
        594
      );
    }

    ctx.fillStyle = p.sub;
    ctx.font = '500 20px "Noto Sans TC", sans-serif';
    ctx.fillText("立牒 " + formatDate(user.createdAt), 360, 686);

    ctx.save();
    ctx.translate(454, 712);
    ctx.rotate(-0.12);
    ctx.strokeStyle = "#b23a2b";
    ctx.lineWidth = 4;
    ctx.strokeRect(-42, -42, 84, 84);
    ctx.fillStyle = "rgba(178,58,43,0.12)";
    ctx.fillRect(-42, -42, 84, 84);
    ctx.fillStyle = "#b23a2b";
    ctx.font = '700 32px "Noto Serif TC", serif';
    ctx.fillText("驗訖", 0, 12);
    ctx.restore();

    var a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "荊卿-花瓣文牒-" + name + ".png";
    a.click();
  }

  /* ---------- 文牒登入／領取表單（可獨立彈窗或嵌在譯牆內） ---------- */

  function wendieAuthHtml(msg, defaultTab) {
    var tab = defaultTab || (readLastHandle() ? "login" : "register");
    var lastHandle = readLastHandle();
    var swatches = PETAL_ORDER.map(function (k, idx) {
      var p = PETALS[k];
      return (
        '<button type="button" class="petal-swatch' + (idx === 0 ? " on" : "") + '" data-petal="' + k + '" title="' + esc(p.name) + '">' +
        '<i style="background:' + p.dot + '"></i><span>' + esc(p.name) + "</span></button>"
      );
    }).join("");

    return (
      '<div class="wendie-auth">' +
      (msg ? '<p class="wendie-intro">' + esc(msg) + "</p>" : "") +
      '<div class="wendie-grid">' +
      '<div class="wendie-preview-col">' +
      petalPassHtml({ handle: lastHandle || "青衫客", group: "桃源同遊", petalStyle: "peach", verified: false }) +
      '<p class="empty wendie-tip">寫在桃花瓣上的通行文牒：自己定名號與口令，不必等人發密碼；登入後這台裝置會一直記得你。</p>' +
      "</div>" +
      '<div class="wendie-form-col">' +
      '<div class="wendie-tabs" role="tablist">' +
      '<button type="button" role="tab" class="' + (tab === "login" ? "on" : "") + '" data-wtab="login">持牒登入</button>' +
      '<button type="button" role="tab" class="' + (tab === "register" ? "on" : "") + '" data-wtab="register">領新文牒</button>' +
      "</div>" +
      '<form class="wendie-form" id="wd-form" autocomplete="on">' +
      '<input type="hidden" id="wd-mode" value="' + tab + '">' +
      '<input type="hidden" id="wd-petal" value="peach">' +
      '<label class="wd-field"><span>文牒名號</span>' +
      '<input id="wd-handle" type="text" maxlength="20" autocomplete="username" placeholder="例如：青衫客、01王小明" value="' + esc(tab === "login" ? lastHandle : "") + '" required></label>' +
      '<label class="wd-field"><span>口令</span>' +
      '<div class="wd-pass-wrap"><input id="wd-pass" type="password" maxlength="64" autocomplete="' + (tab === "login" ? "current-password" : "new-password") + '" placeholder="至少 4 字，中文或英數皆可" required>' +
      '<button type="button" class="btn btn-text btn-sm wd-eye" id="wd-eye" aria-label="顯示或隱藏口令">顯示</button></div></label>' +
      '<div class="wd-reg-only' + (tab === "register" ? "" : " hidden") + '">' +
      '<label class="wd-field"><span>班級／雅集 <small>（選填；同班填一樣即可一起看譯牆）</small></span>' +
      '<input id="wd-group" type="text" maxlength="30" placeholder="例如：八年甲班（不填為桃源同遊）"></label>' +
      '<div class="wd-field"><span>花瓣色澤</span><div class="petal-swatches">' + swatches + "</div></div>" +
      "</div>" +
      '<div class="row"><button type="submit" class="btn btn-seal" id="wd-submit">' + (tab === "login" ? "驗牒入園" : "落印領牒") + "</button></div>" +
      '<div class="err" id="wd-err" role="alert"></div>' +
      "</form>" +
      '<details class="wd-teacher-box"><summary>先生／站長持舊密碼登入</summary>' +
      '<div class="wd-teacher-inner">' +
      '<input id="wd-legacy-pw" type="password" autocomplete="off" placeholder="站長密碼或 XXXX-XXXX-XXXX">' +
      '<button type="button" class="btn btn-sm" id="wd-legacy-go">登入</button>' +
      "</div></details>" +
      "</div></div></div>"
    );
  }

  function bindWendieAuth(container, onDone) {
    var modeInput = container.querySelector("#wd-mode");
    var petalInput = container.querySelector("#wd-petal");
    var handleInput = container.querySelector("#wd-handle");
    var passInput = container.querySelector("#wd-pass");
    var groupInput = container.querySelector("#wd-group");
    var submitBtn = container.querySelector("#wd-submit");
    var errEl = container.querySelector("#wd-err");
    var regOnly = container.querySelector(".wd-reg-only");
    var eyeBtn = container.querySelector("#wd-eye");
    var passCard = container.querySelector(".petal-pass");
    var previewName = container.querySelector("[data-preview-name]");
    var previewGroup = container.querySelector("[data-preview-group]");
    var form = container.querySelector("#wd-form");

    function updatePreview() {
      var h = handleInput.value.trim();
      previewName.textContent = h || "青衫客";
      if (modeInput.value === "register") {
        previewGroup.textContent = (groupInput.value.trim()) || "桃源同遊";
      } else {
        previewGroup.textContent = "持牒驗身";
      }
      var style = petalStyleOf(petalInput.value);
      passCard.className = "petal-pass petal-" + style;
    }

    function setTab(tab) {
      modeInput.value = tab;
      errEl.textContent = "";
      container.querySelectorAll("[data-wtab]").forEach(function (b) {
        b.classList.toggle("on", b.getAttribute("data-wtab") === tab);
      });
      regOnly.classList.toggle("hidden", tab !== "register");
      submitBtn.textContent = tab === "login" ? "驗牒入園" : "落印領牒";
      passInput.setAttribute("autocomplete", tab === "login" ? "current-password" : "new-password");
      if (tab === "login" && !handleInput.value && readLastHandle()) {
        handleInput.value = readLastHandle();
      }
      updatePreview();
      handleInput.focus();
    }

    container.querySelectorAll("[data-wtab]").forEach(function (b) {
      b.addEventListener("click", function () { setTab(b.getAttribute("data-wtab")); });
    });

    container.querySelectorAll("[data-petal]").forEach(function (b) {
      b.addEventListener("click", function () {
        petalInput.value = b.getAttribute("data-petal");
        container.querySelectorAll("[data-petal]").forEach(function (x) {
          x.classList.toggle("on", x === b);
        });
        updatePreview();
      });
    });

    handleInput.addEventListener("input", updatePreview);
    groupInput.addEventListener("input", updatePreview);

    eyeBtn.addEventListener("click", function () {
      var showing = passInput.type === "text";
      passInput.type = showing ? "password" : "text";
      eyeBtn.textContent = showing ? "顯示" : "隱藏";
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      errEl.textContent = "";
      submitBtn.disabled = true;
      var promise = modeInput.value === "register"
        ? registerWendie(handleInput.value, passInput.value, groupInput.value, petalInput.value)
        : loginWendie(handleInput.value, passInput.value);
      promise.then(function (r) {
        submitBtn.disabled = false;
        if (r.ok) {
          if (onDone) onDone();
        } else {
          errEl.textContent = r.error;
        }
      });
    });

    var legacyInput = container.querySelector("#wd-legacy-pw");
    var legacyBtn = container.querySelector("#wd-legacy-go");
    function goLegacy() {
      if (!legacyInput.value.trim()) return;
      errEl.textContent = "";
      legacyBtn.disabled = true;
      loginLegacyPassword(legacyInput.value).then(function (r) {
        legacyBtn.disabled = false;
        if (r.ok) {
          if (onDone) onDone();
        } else {
          errEl.textContent = r.error;
        }
      });
    }
    legacyBtn.addEventListener("click", goLegacy);
    legacyInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); goLegacy(); } });

    updatePreview();
    setTimeout(function () { handleInput.focus(); }, 30);
  }

  /* ---------- 我的花瓣文牒彈窗（已登入看文牒、改設定、存圖卡、登出；未登入開領牒／登入） ---------- */

  function openWendie(modalRoot, opts) {
    opts = opts || {};
    var onDone = opts.onDone;
    var stats = opts.getStats ? opts.getStats() : null;

    if (!session.user) {
      modalRoot.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" aria-label="花瓣文牒"><article class="wendie-modal">' +
        '<header><h2>花瓣文牒</h2><button class="btn btn-text" data-close>關閉</button></header>' +
        wendieAuthHtml(opts.msg || "", opts.defaultTab) +
        "</article></div>";
      var m = modalRoot.firstChild;
      m.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
      m.addEventListener("click", function (e) { if (e.target === m) modalRoot.innerHTML = ""; });
      bindWendieAuth(m, function () { modalRoot.innerHTML = ""; if (onDone) onDone(); });
      return;
    }

    var u = session.user;
    var isWendie = u.authType === "wendie";
    var curPetal = petalStyleOf(u.petalStyle);
    var swatches = PETAL_ORDER.map(function (k) {
      var p = PETALS[k];
      return (
        '<button type="button" class="petal-swatch' + (k === curPetal ? " on" : "") + '" data-petal="' + k + '" title="' + esc(p.name) + '">' +
        '<i style="background:' + p.dot + '"></i><span>' + esc(p.name) + "</span></button>"
      );
    }).join("");

    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="我的花瓣文牒"><article class="wendie-modal">' +
      '<header><h2>我的花瓣文牒</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div class="wendie-profile">' +
      '<div class="wendie-preview-col">' +
      petalPassHtml({
        handle: u.handle || u.name,
        group: u.group || "",
        petalStyle: curPetal,
        role: u.role,
        createdAt: u.createdAt,
        verified: true,
        stats: stats
      }) +
      '<div class="row" style="justify-content:center;margin-top:.8rem">' +
      '<button type="button" class="btn btn-teal btn-sm" id="wd-download">收藏花瓣圖卡</button>' +
      '<button type="button" class="btn btn-sm btn-text" id="wd-logout">收起文牒（登出）</button>' +
      "</div>" +
      "</div>" +
      '<div class="wendie-form-col">' +
      '<p class="wendie-intro">這張花瓣文牒已在這台裝置上自動驗明，往後再進「荊卿」不必重新輸入口令。</p>' +
      (isWendie
        ? '<form class="wendie-form" id="wd-profile-form">' +
          '<input type="hidden" id="wd-petal" value="' + curPetal + '">' +
          '<label class="wd-field"><span>班級／雅集 <small>（換班後可看該班譯牆）</small></span>' +
          '<input id="wd-group" type="text" maxlength="30" value="' + esc(u.group || "") + '" placeholder="例如：八年甲班（留空為桃源同遊）"></label>' +
          '<div class="wd-field"><span>花瓣色澤</span><div class="petal-swatches">' + swatches + "</div></div>" +
          '<details class="wd-pass-change"><summary>修改口令</summary>' +
          '<div class="wd-pass-change-body">' +
          '<label class="wd-field"><span>原本的口令</span><input id="wd-old-pass" type="password" maxlength="64" autocomplete="current-password"></label>' +
          '<label class="wd-field"><span>新的口令（至少 4 字）</span><input id="wd-new-pass" type="password" maxlength="64" autocomplete="new-password"></label>' +
          "</div></details>" +
          '<div class="row"><button type="submit" class="btn btn-seal" id="wd-save">更新文牒</button><span class="empty" id="wd-ok"></span></div>' +
          '<div class="err" id="wd-err" role="alert"></div>' +
          "</form>"
        : '<p class="empty">你目前是以先生／站長身分登入，可直接進入「譯牆」管理各班階段、定本與全班統計。</p>') +
      "</div></div></article></div>";

    var m2 = modalRoot.firstChild;
    m2.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
    m2.addEventListener("click", function (e) { if (e.target === m2) modalRoot.innerHTML = ""; });

    m2.querySelector("#wd-download").addEventListener("click", function () {
      downloadPetalCard(u, stats);
    });
    m2.querySelector("#wd-logout").addEventListener("click", function () {
      if (!confirm("收起這張花瓣文牒並登出？")) return;
      logout().then(function () {
        modalRoot.innerHTML = "";
        if (onDone) onDone();
      });
    });

    if (isWendie) {
      var pForm = m2.querySelector("#wd-profile-form");
      var petalInput = m2.querySelector("#wd-petal");
      var groupInput = m2.querySelector("#wd-group");
      var oldPass = m2.querySelector("#wd-old-pass");
      var newPass = m2.querySelector("#wd-new-pass");
      var saveBtn = m2.querySelector("#wd-save");
      var okEl = m2.querySelector("#wd-ok");
      var errEl = m2.querySelector("#wd-err");
      var passCard = m2.querySelector(".petal-pass");
      var previewGroup = m2.querySelector("[data-preview-group]");

      m2.querySelectorAll("[data-petal]").forEach(function (b) {
        b.addEventListener("click", function () {
          petalInput.value = b.getAttribute("data-petal");
          m2.querySelectorAll("[data-petal]").forEach(function (x) { x.classList.toggle("on", x === b); });
          passCard.className = "petal-pass petal-" + petalStyleOf(petalInput.value) + " is-verified";
        });
      });
      groupInput.addEventListener("input", function () {
        previewGroup.textContent = groupInput.value.trim() || "桃源同遊";
      });

      pForm.addEventListener("submit", function (e) {
        e.preventDefault();
        errEl.textContent = "";
        okEl.textContent = "";
        saveBtn.disabled = true;
        var patch = { group: groupInput.value.trim(), petalStyle: petalInput.value };
        if (newPass.value.trim()) {
          patch.oldPassphrase = oldPass.value.trim();
          patch.newPassphrase = newPass.value.trim();
        }
        updateProfile(patch).then(function (r) {
          saveBtn.disabled = false;
          if (!r.ok) { errEl.textContent = r.error; return; }
          oldPass.value = "";
          newPass.value = "";
          okEl.textContent = "花瓣文牒已更新。";
          if (onDone) onDone();
        });
      });
    }
  }

  /* ---------- 譯牆 ---------- */

  function openWall(modalRoot, opts) {
    var data = opts.data;
    var getLocal = opts.getLocal;
    var state = { pid: opts.pid || data.order[0], group: null, info: null, view: null, busy: false, stats: null };

    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="譯牆"><article>' +
      '<header><h2>譯牆</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div id="wall-body"><p class="empty">讀取中……</p></div></article></div>';
    var m = modalRoot.firstChild;
    var bodyEl = m.querySelector("#wall-body");
    m.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
    m.addEventListener("click", function (e) { if (e.target === m) modalRoot.innerHTML = ""; });

    function groupQuery() {
      return state.info && state.info.me.isTeacher && state.group !== null ? "&group=" + encodeURIComponent(state.group) : "";
    }

    function load() {
      request("/wall/" + APP + "/state?" + groupQuery().slice(1)).then(function (d) {
        if (d.error === "unauthorized") {
          bodyEl.innerHTML = wendieAuthHtml("譯牆需持「花瓣文牒」進入。領一張自己的文牒或用名號口令登入，以後就自動記得你。");
          bindWendieAuth(bodyEl, load);
          return;
        }
        if (!d.ok) {
          bodyEl.innerHTML = '<p class="err">' + esc(errText(d.error)) + "</p>";
          return;
        }
        state.info = d;
        if (state.group === null) {
          state.group = d.group;
          if (d.me.isTeacher && !d.group && d.groups && d.groups.length) {
            state.group = d.groups[0];
            return load();
          }
        }
        loadPassage();
      });
    }

    function loadPassage() {
      request("/wall/" + APP + "/passage?pid=" + state.pid + groupQuery()).then(function (d) {
        if (!d.ok) {
          bodyEl.innerHTML = '<p class="err">' + esc(errText(d.error)) + "</p>";
          return;
        }
        state.view = d;
        render();
      });
    }

    function render() {
      var info = state.info, view = state.view, st = data.byId[state.pid];
      var me = info.me;
      var local = getLocal(state.pid);
      var mine = info.passages[state.pid] && info.passages[state.pid].mine;
      var html = "";
      html +=
        '<p class="empty wall-me">' +
        petalIconSvg(me.petalStyle || "peach", 16) + " " +
        esc(me.name) + "・" + esc(me.group || "桃源同遊") + (me.isTeacher ? "・先生" : "") +
        '　<button class="btn btn-text btn-sm" data-logout>收起文牒</button></p>';
      if (me.isTeacher) {
        var groups = info.groups || [];
        if (groups.indexOf(state.group) === -1) groups = [state.group].concat(groups);
        html +=
          '<div class="teacher-bar"><b>先生</b><label>班級／雅集 <select data-group>' +
          groups.map(function (g) {
            return '<option value="' + esc(g) + '"' + (g === state.group ? " selected" : "") + ">" + esc(g || "桃源同遊（未分班）") + "</option>";
          }).join("") +
          "</select></label>" +
          '<button class="btn btn-sm' + (view.phase === "submit" ? " btn-seal" : "") + '" data-phase="submit">封牆投稿</button>' +
          '<button class="btn btn-sm' + (view.phase === "vote" ? " btn-seal" : "") + '" data-phase="vote">開牆互評</button>' +
          '<button class="btn btn-sm' + (view.phase === "final" ? " btn-seal" : "") + '" data-phase="final">公布定本</button>' +
          '<button class="btn btn-sm btn-teal" data-export>匯出 CSV</button>' +
          '<button class="btn btn-sm' + (state.stats ? " btn-seal" : "") + '" data-stats>全班統計</button></div>';
        if (state.stats) {
          bodyEl.innerHTML = html + statsHtml(state.stats);
          return;
        }
      }
      html += '<div class="wall-tabs">' + data.stations.map(function (s) {
        var n = info.passages[s.id] ? info.passages[s.id].count : 0;
        return '<button data-pid="' + s.id + '" class="' + (s.id === state.pid ? "on" : "") + '">' + esc(s.name) + " · " + n + "</button>";
      }).join("") + "</div>";
      html += '<div class="phase-banner">' + esc(PHASE_TEXT[view.phase]) + "</div>";
      html += '<p class="original" style="margin:.6rem 0 .2rem">' + esc(st.original) + "</p>";

      if (view.phase === "submit" && !me.isTeacher) {
        if (local && local.passed && !local.peeked) {
          var same = mine && mine.text === local.text;
          html +=
            '<div class="row"><span class="grow empty">' +
            (mine ? "牆上是你的：「" + esc(mine.text) + "」" : "你還沒把這句推上牆。") +
            "</span>" +
            (same ? "" : '<button class="btn btn-seal btn-sm" data-push>' + (mine ? "換成遊戲裡最新的譯文" : "推上譯牆") + "</button>") +
            "</div>";
        } else if (!mine) {
          html += '<p class="empty">這句還沒在遊戲裡譯通（或看過官方對照才過）。先回去自己譯一次。</p>';
        }
        html += '<p class="empty">本組已交 ' + view.total + " 份。</p>";
      }

      if (view.phase !== "submit" || me.isTeacher) {
        if (view.phase === "vote" && !me.isTeacher) {
          html += '<p class="empty">這句還剩 ' + view.votesLeft + " 票。</p>";
        }
        html += '<div class="wall-cards">' + (view.cards.length ? view.cards.map(cardHtml).join("") : '<p class="empty">還沒有人交這一句。</p>') + "</div>";
      } else if (view.cards.length) {
        html += '<div class="wall-cards">' + view.cards.map(cardHtml).join("") + "</div>";
      }

      if (view.phase === "final" || me.isTeacher) {
        html +=
          '<dl class="ref" style="margin-top:.8rem"><dt>官方對照</dt><dd>' + esc(st.reference) + "</dd>" +
          "<dt>判分要點</dt><dd>" + esc(st.keypoints) + "</dd></dl>";
      }
      bodyEl.innerHTML = html;
    }

    function statsHtml(d) {
      var n = data.stations.length;
      var rows = d.students.map(function (st) {
        var done = st.passed.length;
        return "<tr><td>" + petalIconSvg(st.petalStyle || "peach", 14) + " " + esc(st.name) + "</td>" +
          '<td><span class="bar"><i style="width:' + (done / n) * 100 + '%"></i></span> ' + done + "/" + n + "</td>" +
          "<td>" + (st.coins == null ? "—" : st.coins) + "</td>" +
          "<td>" + (st.bonusBest == null ? "—" : st.bonusBest) + "</td>" +
          "<td>" + (st.mistakes == null ? "—" : st.mistakes) + "</td>" +
          "<td>" + st.pushed + "</td><td>" + st.notes + "</td>" +
          "<td>" + (st.updatedAt ? new Date(st.updatedAt * 1000).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "尚未回報") + "</td></tr>";
      }).join("");
      var perStation = data.stations.map(function (s) {
        var cnt = d.students.filter(function (x) { return x.passed.indexOf(s.id) !== -1; }).length;
        var ns = d.notes.filter(function (x) { return x.pid === s.id; });
        return '<details class="stats-station"><summary>' + esc(s.order + "・" + s.name) + "：譯通 " + cnt + "/" + d.students.length + " 人・到此一言 " + ns.length + " 則</summary>" +
          (ns.length ? "<ul>" + ns.map(function (x) {
            return '<li class="' + (x.hidden ? "is-hidden" : "") + '">' + esc(x.text) + " <small>—— " + esc(x.author) + "</small> " +
              '<button class="btn btn-sm btn-text" data-note-hide="' + x.id + '" data-hidden="' + (x.hidden ? "0" : "1") + '">' + (x.hidden ? "取消隱藏" : "隱藏") + "</button></li>";
          }).join("") + "</ul>" : '<p class="empty">還沒有人留言。</p>') + "</details>";
      }).join("");
      return '<p class="empty">金餅由參與者的遊戲回報，只供課堂參考。持文牒登入後玩，這裡就會即時彙整進度。</p>' +
        '<div class="stats-wrap"><table class="kw-table stats"><thead><tr><th>持牒人</th><th>譯通</th><th>金餅</th><th>搶答最佳</th><th>錯題</th><th>上譯牆</th><th>到此一言</th><th>最後更新</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="8">這一組還沒有文牒帳號。</td></tr>') + "</tbody></table></div>" +
        "<h4>各站進度與到此一言</h4>" + perStation;
    }

    function loadStats() {
      request("/wall/" + APP + "/teacher/stats?group=" + encodeURIComponent(state.group || "")).then(function (d) {
        if (!d.ok) { bodyEl.insertAdjacentHTML("afterbegin", '<p class="err">' + esc(errText(d.error)) + "</p>"); return; }
        state.stats = d;
        render();
      });
    }

    function cardHtml(c) {
      var me = state.info.me, view = state.view;
      var cls = "wall-card" + (c.mine ? " mine" : "") + (c.final ? " final" : "") + (c.hidden ? " is-hidden" : "");
      var html = '<div class="' + cls + '"><div class="text">' + esc(c.text) + "</div>";
      html += '<div class="by">' + petalIconSvg(c.petalStyle || "peach", 14) + " " + esc(c.author) + (c.mine ? "（你）" : "") + (c.hidden ? "・已隱藏" : "") + "</div>";
      if (typeof c.votes === "number") {
        var rs = c.reasons || {};
        html += '<div class="by">' + c.votes + " 票" + Object.keys(rs).map(function (k) { return "・" + esc(k) + " " + rs[k]; }).join("") + "</div>";
      }
      if (view.phase === "vote" && !me.isTeacher && !c.mine) {
        if (c.myVote) {
          html += '<div class="row"><button class="vote-seal voted" data-unvote="' + c.id + '">已投・' + esc(c.myVote) + "（收回）</button></div>";
        } else {
          html +=
            '<div class="row"><select data-reason="' + c.id + '">' +
            '<option value="">選理由</option>' + data.REASONS.map(function (r) { return "<option>" + esc(r) + "</option>"; }).join("") +
            '</select><button class="vote-seal" data-vote="' + c.id + '"' + (view.votesLeft > 0 ? "" : " disabled") + ">投一票</button></div>";
        }
      }
      if (me.isTeacher) {
        html +=
          '<div class="row"><button class="btn btn-sm" data-final="' + c.id + '">定為定本</button>' +
          '<button class="btn btn-sm btn-text" data-hide="' + c.id + '" data-hidden="' + (c.hidden ? "0" : "1") + '">' + (c.hidden ? "取消隱藏" : "隱藏") + "</button></div>";
      }
      return html + "</div>";
    }

    function act(promise) {
      state.busy = true;
      promise.then(function (d) {
        state.busy = false;
        if (d && d.ok === false) {
          var p = bodyEl.querySelector(".phase-banner");
          if (p) p.insertAdjacentHTML("afterend", '<p class="err">' + esc(errText(d.error)) + "</p>");
          return;
        }
        load();
      });
    }

    bodyEl.addEventListener("click", function (e) {
      if (state.busy) return;
      var t = e.target.closest("button");
      if (!t) return;
      if (t.hasAttribute("data-stats")) {
        if (state.stats) { state.stats = null; render(); } else loadStats();
        return;
      }
      if (t.hasAttribute("data-note-hide")) {
        state.busy = true;
        request("/wall/" + APP + "/teacher/note-hide", { noteId: t.getAttribute("data-note-hide"), hidden: t.getAttribute("data-hidden") === "1" })
          .then(function () { state.busy = false; loadStats(); });
        return;
      }
      if (t.hasAttribute("data-pid")) { state.pid = t.getAttribute("data-pid"); loadPassage(); return; }
      if (t.hasAttribute("data-logout")) { logout().then(function () { state.info = null; state.group = null; load(); }); return; }
      if (t.hasAttribute("data-push")) {
        var local = getLocal(state.pid);
        act(push(state.pid, local.text));
        return;
      }
      if (t.hasAttribute("data-vote")) {
        var id = t.getAttribute("data-vote");
        var sel = bodyEl.querySelector('select[data-reason="' + id + '"]');
        if (!sel.value) { sel.focus(); return act(Promise.resolve({ ok: false, error: "reason_required" })); }
        act(request("/wall/" + APP + "/votes", { translationId: id, reason: sel.value }));
        return;
      }
      if (t.hasAttribute("data-unvote")) {
        act(request("/wall/" + APP + "/votes", { translationId: t.getAttribute("data-unvote"), reason: null }));
        return;
      }
      if (t.hasAttribute("data-phase")) {
        act(request("/wall/" + APP + "/teacher/phase", { group: state.group, phase: t.getAttribute("data-phase") }));
        return;
      }
      if (t.hasAttribute("data-final")) {
        act(request("/wall/" + APP + "/teacher/final", { group: state.group, pid: state.pid, translationId: t.getAttribute("data-final") }));
        return;
      }
      if (t.hasAttribute("data-hide")) {
        act(request("/wall/" + APP + "/teacher/hide", { translationId: t.getAttribute("data-hide"), hidden: t.getAttribute("data-hidden") === "1" }));
        return;
      }
      if (t.hasAttribute("data-export")) {
        var tok = tokenForRequest();
        var headers = {};
        if (tok.value) headers["Authorization"] = "Bearer " + tok.value;
        fetch(authBase() + "/wall/" + APP + "/teacher/export?group=" + encodeURIComponent(state.group), {
          credentials: tok.kind === "platform" ? "omit" : "include",
          headers: headers
        })
          .then(function (r) { return r.blob(); })
          .then(function (b) {
            var a = document.createElement("a");
            a.href = URL.createObjectURL(b);
            a.download = "荊卿-譯牆-" + (state.group || "桃源同遊") + ".csv";
            a.click();
          });
      }
    });
    bodyEl.addEventListener("change", function (e) {
      if (e.target.hasAttribute("data-group")) {
        state.group = e.target.value;
        if (state.stats) { state.stats = null; load(); loadStats(); return; }
        load();
      }
    });

    load();
  }

  root.JingQingWendie = {
    PETALS: PETALS,
    petalIconSvg: petalIconSvg,
    refreshSession: refreshSession,
    session: session,
    onSession: function (fn) { listeners.push(fn); },
    register: registerWendie,
    login: loginWendie,
    logout: logout,
    push: push,
    notes: notes,
    postNote: postNote,
    syncProgress: syncProgress,
    openWendie: openWendie,
    openWall: openWall
  };
})(window);
