/**
 * 桃花源全站帳號（與荊卿十年同一套使用者名稱＋密碼）
 * 生產：https://peachblossom.shirlyspeaking.workers.dev
 * 本機：localhost → http://localhost:8788
 *
 * 登入票存在 peachblossom.token，並同步 jingqing.token，
 * 所以首頁登入後，荊卿十年不用再登一次。
 */
(function (root) {
  "use strict";

  var TOKEN_KEY = "peachblossom.token";
  var LEGACY_KEY = "jingqing.token";

  var ERR = {
    missing_fields: "帳號和密碼都要填。",
    wrong_password: "使用者名稱或密碼不對，請再看一次。",
    wrong_reset_code: "使用者名稱或重設碼不對。重設碼在老師發的帳號單上。",
    wrong_old_password: "原來的密碼不對。",
    password_too_short: "新密碼至少要 4 個字。",
    password_too_long: "新密碼最多 40 個字。",
    password_mismatch: "兩次輸入的新密碼不一樣。",
    account_disabled: "這個帳號停用了，請問老師。",
    too_many_attempts: "錯太多次了，請十分鐘後再試。",
    name_required: "請填名字。",
    forbidden: "只有老師帳號能用。",
    unauthorized: "請先登入。",
    network: "連不上登入服務。請檢查網路後再試。"
  };

  var session = { checked: false, user: null, offline: false };
  var listeners = [];

  function apiBase() {
    if (typeof root.PEACHBLOSSOM_ACCOUNT_BASE === "string" && root.PEACHBLOSSOM_ACCOUNT_BASE.trim()) {
      return root.PEACHBLOSSOM_ACCOUNT_BASE.trim().replace(/\/$/, "");
    }
    var h = root.location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return "http://" + h + ":8788";
    return "https://peachblossom.shirlyspeaking.workers.dev";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function errText(code) {
    return ERR[code] || "出了點問題（" + code + "）";
  }

  function getToken() {
    try {
      return localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_KEY) || "";
    } catch (e) {
      return "";
    }
  }

  function setToken(t) {
    try {
      if (t) {
        localStorage.setItem(TOKEN_KEY, t);
        localStorage.setItem(LEGACY_KEY, t);
      } else {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(LEGACY_KEY);
      }
    } catch (e) { /* 隱私模式 */ }
  }

  function notify() {
    listeners.forEach(function (fn) {
      try { fn(session); } catch (e) { /* 聽眾自己的錯 */ }
    });
  }

  function request(path, body) {
    var headers = {};
    var token = getToken();
    if (token) headers.Authorization = "Bearer " + token;
    var opt = { cache: "no-store", headers: headers };
    if (body !== undefined) {
      opt.method = "POST";
      headers["Content-Type"] = "application/json";
      opt.body = JSON.stringify(body);
    }
    return fetch(apiBase() + path, opt).then(
      function (r) {
        return r.json().then(
          function (d) { d._status = r.status; return d; },
          function () { return { ok: false, error: "http_" + r.status, _status: r.status }; }
        );
      },
      function () { return { ok: false, error: "network", _status: 0 }; }
    );
  }

  function refresh() {
    if (!getToken()) {
      session.checked = true;
      session.offline = false;
      session.user = null;
      notify();
      return Promise.resolve(session);
    }
    var legacyOnly = false;
    try { legacyOnly = !localStorage.getItem(TOKEN_KEY) && !!localStorage.getItem(LEGACY_KEY); } catch (e) { legacyOnly = false; }
    return request("/jq/session").then(function (d) {
      session.checked = true;
      session.offline = d._status === 0;
      if (d.ok && d.authenticated && d.user) {
        session.user = d.user;
        if (legacyOnly) setToken(getToken());
      } else if (d._status === 0) {
        /* 斷線時保留畫面上的人，避免閃成未登入 */
      } else {
        if ((d.ok && !d.authenticated) || d._status === 401) setToken("");
        session.user = null;
      }
      notify();
      return session;
    });
  }

  function login(username, password) {
    return request("/jq/login", { username: username, password: password }).then(function (d) {
      if (!d.ok) return { ok: false, error: errText(d.error) };
      setToken(d.token);
      return refresh().then(function () { return { ok: true, user: session.user }; });
    });
  }

  function logout() {
    var jobs = [request("/jq/logout", {}).catch(function () { return null; })];
    if (root.location.hostname !== "localhost" && root.location.hostname !== "127.0.0.1") {
      jobs.push(fetch("https://auth.peachspring.cc/auth/apps/peachspring-home/logout", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      }).catch(function () { return null; }));
    }
    return Promise.all(jobs).then(function () {
      setToken("");
      return refresh();
    });
  }

  function onChange(fn) {
    listeners.push(fn);
    return function () {
      listeners = listeners.filter(function (x) { return x !== fn; });
    };
  }

  function slipText(row) {
    return [
      "桃花源登入",
      "網址：https://peachspring.cc/",
      "姓名：" + (row.name || ""),
      row.group ? "班級：" + row.group : "",
      "帳號：" + row.username,
      "密碼：" + row.password,
      "重設碼：" + row.resetCode + "（忘了密碼時用，或請老師重設）"
    ].filter(Boolean).join("\n");
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    return ok;
  }

  function ensureStyles() {
    if (document.getElementById("pb-account-style")) return;
    var style = document.createElement("style");
    style.id = "pb-account-style";
    style.textContent = [
      "a.auth-btn{text-decoration:none;display:inline-flex;align-items:center}",
      ".pb-modal{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:20px;background:oklch(0.32 0.05 8 / 0.38)}",
      ".pb-sheet{width:min(440px,100%);background:oklch(0.99 0.008 8);color:oklch(0.305 0.06 8);border-radius:22px;padding:22px 22px 18px;box-shadow:0 24px 60px oklch(0.35 0.06 8 / 0.22);font-family:'Noto Sans TC',sans-serif}",
      ".pb-sheet h2{font-family:'Noto Serif TC','Noto Sans TC',serif;font-size:1.45rem;font-weight:700;margin:0 0 6px}",
      ".pb-sheet p{margin:0 0 12px;color:oklch(0.46 0.04 10);line-height:1.55}",
      ".pb-sheet label{display:block;font-size:.92rem;font-weight:600;margin:10px 0}",
      ".pb-sheet input{display:block;width:100%;margin-top:6px;border:1px solid oklch(0.82 0.03 10);border-radius:12px;padding:12px 14px;font:inherit;font-size:1.05rem;background:#fff;color:inherit}",
      ".pb-sheet input:focus{outline:2px solid oklch(0.72 0.12 12);border-color:transparent}",
      ".pb-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}",
      ".pb-go{border:none;border-radius:999px;padding:12px 18px;font:inherit;font-weight:700;cursor:pointer;color:#fff;background:oklch(0.55 0.16 12)}",
      ".pb-go:disabled{opacity:.6;cursor:progress}",
      ".pb-text{border:none;background:transparent;font:inherit;font-weight:600;color:oklch(0.45 0.08 12);cursor:pointer;padding:8px 4px}",
      ".pb-err{min-height:1.3em;margin:8px 0 0;color:oklch(0.48 0.16 25);font-weight:600}",
      ".pb-ok{margin:8px 0 0;color:oklch(0.42 0.08 150);font-weight:600}"
    ].join("");
    document.head.appendChild(style);
  }

  function closeModal() {
    var m = document.getElementById("pb-account-modal");
    if (m) m.remove();
    document.body.style.overflow = "";
  }

  function openModal(html, bind) {
    ensureStyles();
    closeModal();
    document.body.style.overflow = "hidden";
    var wrap = document.createElement("div");
    wrap.id = "pb-account-modal";
    wrap.className = "pb-modal";
    wrap.innerHTML = '<div class="pb-sheet" role="dialog" aria-modal="true">' + html + "</div>";
    wrap.addEventListener("click", function (e) { if (e.target === wrap) closeModal(); });
    document.body.appendChild(wrap);
    document.addEventListener("keydown", onEsc);
    bind(wrap.querySelector(".pb-sheet"));
    var first = wrap.querySelector("input");
    if (first) setTimeout(function () { first.focus(); }, 30);
  }

  function onEsc(e) {
    if (e.key === "Escape") {
      document.removeEventListener("keydown", onEsc);
      closeModal();
    }
  }

  function openLogin() {
    openModal(
      "<h2>登入桃花源</h2>" +
      "<p>用老師發給你的帳號和密碼。登入一次，裡面的應用都認得你。</p>" +
      '<div data-pane="login">' +
      '<label>使用者名稱<input id="pb-user" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="32" placeholder="例如 1a01"></label>' +
      '<label>密碼<input id="pb-pw" type="password" autocomplete="current-password" maxlength="40"></label>' +
      '<div class="pb-row"><button class="pb-go" id="pb-go" type="button">進入桃花源</button>' +
      '<button class="pb-text" id="pb-forgot" type="button">忘記密碼？</button>' +
      '<button class="pb-text" id="pb-close" type="button">關閉</button></div>' +
      '<p class="pb-err" id="pb-err" role="alert"></p></div>' +
      '<div data-pane="reset" hidden>' +
      "<p>用帳號單上的重設碼設一個新密碼。沒有重設碼，請老師幫你重設。</p>" +
      '<label>使用者名稱<input id="pb-rs-user" autocapitalize="off" spellcheck="false" maxlength="32"></label>' +
      '<label>重設碼<input id="pb-rs-code" autocapitalize="off" spellcheck="false" maxlength="12"></label>' +
      '<label>新密碼<input id="pb-rs-pw" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<label>再打一次<input id="pb-rs-pw2" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<div class="pb-row"><button class="pb-go" id="pb-rs-go" type="button">重設密碼</button>' +
      '<button class="pb-text" id="pb-back" type="button">回登入</button></div>' +
      '<p class="pb-err" id="pb-rs-err" role="alert"></p><p class="pb-ok" id="pb-rs-ok"></p></div>',
      function (sheet) {
        sheet.querySelector("#pb-close").addEventListener("click", closeModal);
        var user = sheet.querySelector("#pb-user");
        var pw = sheet.querySelector("#pb-pw");
        var btn = sheet.querySelector("#pb-go");
        var err = sheet.querySelector("#pb-err");
        function go() {
          err.textContent = "";
          if (!user.value.trim() || !pw.value) { err.textContent = errText("missing_fields"); return; }
          btn.disabled = true;
          login(user.value, pw.value).then(function (r) {
            btn.disabled = false;
            if (r.ok) closeModal();
            else err.textContent = r.error;
          });
        }
        btn.addEventListener("click", go);
        pw.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
        user.addEventListener("keydown", function (e) { if (e.key === "Enter") pw.focus(); });
        function show(name) {
          sheet.querySelectorAll("[data-pane]").forEach(function (p) {
            p.hidden = p.getAttribute("data-pane") !== name;
          });
        }
        sheet.querySelector("#pb-forgot").addEventListener("click", function () {
          sheet.querySelector("#pb-rs-user").value = user.value;
          show("reset");
          sheet.querySelector("#pb-rs-user").focus();
        });
        sheet.querySelector("#pb-back").addEventListener("click", function () { show("login"); user.focus(); });
        sheet.querySelector("#pb-rs-go").addEventListener("click", function () {
          var rerr = sheet.querySelector("#pb-rs-err");
          var rok = sheet.querySelector("#pb-rs-ok");
          var rsBtn = sheet.querySelector("#pb-rs-go");
          rerr.textContent = "";
          rok.textContent = "";
          var p1 = sheet.querySelector("#pb-rs-pw").value;
          var p2 = sheet.querySelector("#pb-rs-pw2").value;
          if (p1 !== p2) { rerr.textContent = errText("password_mismatch"); return; }
          rsBtn.disabled = true;
          request("/jq/reset", {
            username: sheet.querySelector("#pb-rs-user").value,
            resetCode: sheet.querySelector("#pb-rs-code").value,
            newPassword: p1
          }).then(function (d) {
            rsBtn.disabled = false;
            if (!d.ok) { rerr.textContent = errText(d.error); return; }
            user.value = sheet.querySelector("#pb-rs-user").value;
            pw.value = "";
            show("login");
            err.textContent = "";
            sheet.querySelector('[data-pane="login"] p').textContent = "密碼重設好了。用新密碼登入。";
            pw.focus();
          });
        });
      }
    );
  }

  function openPassword() {
    var u = session.user;
    if (!u) return openLogin();
    openModal(
      "<h2>改密碼</h2>" +
      "<p>帳號 <b>" + esc(u.username) + "</b>" + (u.group ? "・" + esc(u.group) : "") + "</p>" +
      '<label>原來的密碼<input id="pb-old" type="password" autocomplete="current-password" maxlength="40"></label>' +
      '<label>新密碼（至少 4 個字）<input id="pb-new" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<label>再打一次<input id="pb-new2" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<div class="pb-row"><button class="pb-go" id="pb-pw-go" type="button">儲存新密碼</button>' +
      '<button class="pb-text" id="pb-close" type="button">關閉</button></div>' +
      '<p class="pb-err" id="pb-err" role="alert"></p><p class="pb-ok" id="pb-ok"></p>',
      function (sheet) {
        sheet.querySelector("#pb-close").addEventListener("click", closeModal);
        sheet.querySelector("#pb-pw-go").addEventListener("click", function () {
          var err = sheet.querySelector("#pb-err");
          var ok = sheet.querySelector("#pb-ok");
          var btn = sheet.querySelector("#pb-pw-go");
          err.textContent = "";
          ok.textContent = "";
          var p1 = sheet.querySelector("#pb-new").value;
          var p2 = sheet.querySelector("#pb-new2").value;
          if (p1 !== p2) { err.textContent = errText("password_mismatch"); return; }
          btn.disabled = true;
          request("/jq/password", { oldPassword: sheet.querySelector("#pb-old").value, newPassword: p1 }).then(function (d) {
            btn.disabled = false;
            if (!d.ok) { err.textContent = errText(d.error); return; }
            ok.textContent = "密碼改好了。下次用新密碼登入。";
            ["#pb-old", "#pb-new", "#pb-new2"].forEach(function (s) { sheet.querySelector(s).value = ""; });
          });
        });
      }
    );
  }

  function renderBar() {
    var bar = document.getElementById("peachblossom-auth-bar");
    if (!bar) return;
    if (!session.checked) {
      bar.innerHTML = '<span class="auth-status">登入狀態檢查中…</span>';
      return;
    }
    if (session.user) {
      var u = session.user;
      var label = (u.name || u.username) + (u.group ? "・" + u.group : "");
      bar.innerHTML =
        '<button type="button" class="auth-btn" id="pb-bar-me" title="帳號 ' + esc(u.username) + '">' + esc(label) + "</button>" +
        (u.isTeacher ? '<a class="auth-btn" href="account/">簽發帳號</a>' : "") +
        '<button type="button" class="auth-btn auth-btn-out" id="pb-bar-out">登出</button>';
      var me = document.getElementById("pb-bar-me");
      if (me) me.addEventListener("click", openPassword);
      var out = document.getElementById("pb-bar-out");
      if (out) out.addEventListener("click", function () { logout(); });
      return;
    }
    var warn = session.offline
      ? '<span class="auth-status auth-warn">暫時連不上登入服務</span>'
      : "";
    bar.innerHTML = warn + '<button type="button" class="auth-btn auth-btn-in" id="pb-bar-in">登入</button>';
    var inn = document.getElementById("pb-bar-in");
    if (inn) inn.addEventListener("click", openLogin);
  }

  function mount() {
    ensureStyles();
    renderBar();
    onChange(renderBar);
    refresh().then(function () {
      var q = new URLSearchParams(root.location.search);
      if ((q.get("login") === "1" || root.location.hash === "#login") && !session.user) openLogin();
    });
  }

  root.PeachAccount = {
    apiBase: apiBase,
    getToken: getToken,
    setToken: setToken,
    request: request,
    refresh: refresh,
    login: login,
    logout: logout,
    onChange: onChange,
    errText: errText,
    slipText: slipText,
    copyText: copyText,
    esc: esc,
    openLogin: openLogin,
    session: function () { return session; }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})(window);
