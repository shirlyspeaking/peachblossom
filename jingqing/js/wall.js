(function (root) {
  "use strict";

  var APP = "jingqing";
  var PHASE_TEXT = {
    submit: "投稿中：只看得到自己的譯文和全班交了幾份。老師按「開牆」後才能互看、投票。",
    vote: "互評中：每句可投 3 票，不能投自己，投票時選一個理由。票數要到定本階段才公布。",
    final: "定本：最高票（或老師指定）的譯文戴上「班級定本」框，和官方對照並列。"
  };
  var ERR = {
    unauthorized: "請先登入。",
    wall_closed: "這一班已經開牆，譯文不能再改。",
    not_passed: "這句還沒譯通，先在遊戲裡譯到過關再推上來。",
    too_long: "譯文最多 80 字。",
    blocked_words: "譯文裡有不適合的字眼。",
    self_vote: "不能投自己。",
    no_votes_left: "這句的 3 票已經用完。先收回一票再投。",
    not_voting: "現在不是投票階段。",
    reason_required: "投票時要選一個理由。",
    other_group: "只能投自己班上的譯文。",
    missing_fields: "每一格都要填。",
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
    no_such_user: "找不到這個帳號。",
    note_too_long: "到此一言最多 60 字。",
    network: "連不上登入服務。遊戲照樣能玩，譯牆要等連上才能用。"
  };

  var TOKEN_KEY = "peachblossom.token";
  var LEGACY_KEY = "jingqing.token";

  function authBase() {
    if (typeof root.JINGQING_API_BASE === "string" && root.JINGQING_API_BASE) {
      return root.JINGQING_API_BASE.replace(/\/$/, "");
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

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || localStorage.getItem(LEGACY_KEY) || ""; } catch (e) { return ""; }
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

  function authHeaders() {
    var h = {};
    var t = getToken();
    if (t) h.Authorization = "Bearer " + t;
    return h;
  }

  function request(path, body) {
    var opt = { cache: "no-store", headers: authHeaders() };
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

  var session = { checked: false, user: null, offline: false };
  var listeners = [];

  function notify() { listeners.forEach(function (fn) { fn(session); }); }

  function refreshSession() {
    if (!getToken()) {
      session.checked = true;
      session.offline = false;
      session.user = null;
      notify();
      return Promise.resolve(session);
    }
    return request("/jq/session").then(function (d) {
      session.checked = true;
      session.offline = d._status === 0;
      if (d.ok && !d.authenticated) setToken("");
      session.user = d.authenticated ? d.user : session.offline ? session.user : null;
      notify();
      return session;
    });
  }

  function login(username, password) {
    return request("/jq/login", { username: username, password: password }).then(function (d) {
      if (!d.ok) return { ok: false, error: errText(d.error) };
      setToken(d.token);
      return refreshSession().then(function () { return { ok: true }; });
    });
  }

  function logout() {
    return request("/jq/logout", {}).then(function () {
      setToken("");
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

  function pullSave() {
    return request("/wall/" + APP + "/save").then(function (d) {
      if (!d.ok) return { ok: false, state: null, savedAt: 0 };
      return { ok: true, state: d.state || null, savedAt: d.savedAt || (d.state && d.state.savedAt) || 0 };
    });
  }

  function pushSave(state) {
    return request("/wall/" + APP + "/save", { state: state }).then(function (d) { return { ok: !!d.ok }; });
  }

  function loginFormHtml(msg) {
    return (
      '<div class="login-box" data-mode="login">' +
      '<div class="login-pane" data-pane="login">' +
      "<p>填老師發給你的<b>使用者名稱</b>和<b>密碼</b>。</p>" +
      (msg ? '<p class="empty">' + esc(msg) + "</p>" : "") +
      '<label>使用者名稱<input id="wall-user" type="text" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="例如 jq01" maxlength="32"></label>' +
      '<label>密碼<input id="wall-pw" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" maxlength="40"></label>' +
      '<div class="row"><button class="btn btn-seal" id="wall-login">登入</button>' +
      '<button class="btn btn-text btn-sm" data-pane-go="reset">忘記密碼？</button></div>' +
      '<div class="err" id="wall-err" role="alert"></div></div>' +
      '<div class="login-pane" data-pane="reset" hidden>' +
      "<p>用帳號單上的<b>重設碼</b>設一個新密碼。沒有重設碼，請老師幫你重設。</p>" +
      '<label>使用者名稱<input id="rs-user" type="text" autocapitalize="off" spellcheck="false" maxlength="32"></label>' +
      '<label>重設碼<input id="rs-code" type="text" autocapitalize="off" spellcheck="false" maxlength="12"></label>' +
      '<label>新密碼<input id="rs-pw" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<label>再打一次新密碼<input id="rs-pw2" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<div class="row"><button class="btn btn-seal" id="rs-go">重設密碼</button>' +
      '<button class="btn btn-text btn-sm" data-pane-go="login">← 回登入</button></div>' +
      '<div class="err" id="rs-err" role="alert"></div><p class="empty" id="rs-ok"></p></div>' +
      "</div>"
    );
  }

  function showPane(container, name) {
    container.querySelectorAll("[data-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== name; });
    var first = container.querySelector('[data-pane="' + name + '"] input');
    if (first) first.focus();
  }

  function bindLogin(container, onDone) {
    var user = container.querySelector("#wall-user");
    var pw = container.querySelector("#wall-pw");
    var btn = container.querySelector("#wall-login");
    var err = container.querySelector("#wall-err");
    function go() {
      err.textContent = "";
      btn.disabled = true;
      login(user.value, pw.value).then(function (r) {
        btn.disabled = false;
        if (r.ok) onDone();
        else err.textContent = r.error;
      });
    }
    btn.addEventListener("click", go);
    pw.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
    user.addEventListener("keydown", function (e) { if (e.key === "Enter") pw.focus(); });
    container.addEventListener("click", function (e) {
      var t = e.target.closest("[data-pane-go]");
      if (!t) return;
      if (t.getAttribute("data-pane-go") === "reset") container.querySelector("#rs-user").value = user.value;
      showPane(container, t.getAttribute("data-pane-go"));
    });
    var rsBtn = container.querySelector("#rs-go");
    rsBtn.addEventListener("click", function () {
      var rerr = container.querySelector("#rs-err");
      var rok = container.querySelector("#rs-ok");
      rerr.textContent = "";
      rok.textContent = "";
      var p1 = container.querySelector("#rs-pw").value, p2 = container.querySelector("#rs-pw2").value;
      if (p1 !== p2) { rerr.textContent = errText("password_mismatch"); return; }
      rsBtn.disabled = true;
      request("/jq/reset", {
        username: container.querySelector("#rs-user").value,
        resetCode: container.querySelector("#rs-code").value,
        newPassword: p1
      }).then(function (d) {
        rsBtn.disabled = false;
        if (!d.ok) { rerr.textContent = errText(d.error); return; }
        user.value = container.querySelector("#rs-user").value;
        pw.value = "";
        showPane(container, "login");
        err.textContent = "";
        container.querySelector('[data-pane="login"] p').textContent = "密碼重設好了。用新密碼登入。";
      });
    });
    setTimeout(function () { user.focus(); }, 30);
  }

  function openLogin(modalRoot, onDone) {
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="登入"><article>' +
      '<header><h2>登入</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      loginFormHtml() +
      "</article></div>";
    var m = modalRoot.firstChild;
    m.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
    bindLogin(m, function () { modalRoot.innerHTML = ""; if (onDone) onDone(); });
  }

  /** 已登入：改名字、改密碼、登出；老師另有帳號管理 */
  function openAccount(modalRoot, onChange) {
    var u = session.user;
    if (!u) return openLogin(modalRoot, onChange);
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="我的帳號"><article>' +
      '<header><h2>我的帳號</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div class="login-box account-box">' +
      "<p>使用者名稱 <b>" + esc(u.username) + "</b>" + (u.group ? "・" + esc(u.group) : "") + (u.isTeacher ? "・老師" : "") + "</p>" +
      '<label>顯示名稱（譯牆上別人看到的名字）<input id="ac-name" type="text" maxlength="20" value="' + esc(u.name) + '"></label>' +
      '<div class="row"><button class="btn btn-sm" id="ac-name-go">改名字</button><span class="empty" id="ac-name-msg"></span></div>' +
      '<hr class="dash">' +
      '<label>原來的密碼<input id="ac-old" type="password" autocomplete="current-password" maxlength="40"></label>' +
      '<label>新密碼（至少 4 個字）<input id="ac-new" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<label>再打一次新密碼<input id="ac-new2" type="password" autocomplete="new-password" maxlength="40"></label>' +
      '<div class="row"><button class="btn btn-sm btn-seal" id="ac-pw-go">改密碼</button></div>' +
      '<div class="err" id="ac-err" role="alert"></div><p class="empty" id="ac-ok"></p>' +
      '<hr class="dash">' +
      '<div class="row">' + (u.isTeacher ? '<a class="btn btn-teal" href="../account/">簽發學生帳號</a><button class="btn btn-teal" id="ac-admin">本頁重設</button>' : "") +
      '<button class="btn" id="ac-logout">登出</button></div>' +
      '<div id="ac-admin-body"></div>' +
      "</div></article></div>";
    var m = modalRoot.firstChild;
    m.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
    m.querySelector("#ac-name-go").addEventListener("click", function () {
      var msg = m.querySelector("#ac-name-msg");
      request("/jq/profile", { name: m.querySelector("#ac-name").value }).then(function (d) {
        if (!d.ok) { msg.textContent = errText(d.error); return; }
        msg.textContent = "改好了。";
        refreshSession().then(function () { if (onChange) onChange(); });
      });
    });
    m.querySelector("#ac-pw-go").addEventListener("click", function () {
      var err = m.querySelector("#ac-err"), ok = m.querySelector("#ac-ok");
      err.textContent = "";
      ok.textContent = "";
      var p1 = m.querySelector("#ac-new").value, p2 = m.querySelector("#ac-new2").value;
      if (p1 !== p2) { err.textContent = errText("password_mismatch"); return; }
      request("/jq/password", { oldPassword: m.querySelector("#ac-old").value, newPassword: p1 }).then(function (d) {
        if (!d.ok) { err.textContent = errText(d.error); return; }
        ok.textContent = "密碼改好了。下次用新密碼登入。";
        ["#ac-old", "#ac-new", "#ac-new2"].forEach(function (s) { m.querySelector(s).value = ""; });
      });
    });
    m.querySelector("#ac-logout").addEventListener("click", function () {
      logout().then(function () { modalRoot.innerHTML = ""; if (onChange) onChange(); });
    });
    var adminBtn = m.querySelector("#ac-admin");
    if (adminBtn) adminBtn.addEventListener("click", function () { loadAdmin(m.querySelector("#ac-admin-body")); });
  }

  function loadAdmin(box) {
    box.innerHTML = '<p class="empty">讀取帳號……</p>';
    request("/jq/admin/users").then(function (d) {
      if (!d.ok) { box.innerHTML = '<p class="err">' + esc(errText(d.error)) + "</p>"; return; }
      box.innerHTML =
        '<p class="empty">一次加很多學生，請用首頁的「簽發帳號」。這裡可以改名字、重設密碼。新密碼只顯示這一次。</p>' +
        '<div class="stats-wrap"><table class="kw-table stats admin-users"><thead><tr><th>帳號</th><th>名字</th><th>班級</th><th>最後登入</th><th></th></tr></thead><tbody>' +
        d.users.map(function (x) {
          return '<tr data-u="' + esc(x.username) + '"><td>' + esc(x.username) + (x.role === "teacher" ? "（老師）" : "") + (x.locked ? "・鎖定中" : "") + "</td>" +
            '<td><input class="adm-name" maxlength="20" value="' + esc(x.name) + '"></td>' +
            '<td><input class="adm-group" maxlength="20" value="' + esc(x.group) + '"></td>' +
            "<td>" + (x.lastLoginAt ? new Date(x.lastLoginAt * 1000).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "未登入") + "</td>" +
            '<td><button class="btn btn-sm" data-adm-save>存</button><button class="btn btn-sm btn-seal" data-adm-reset>重設密碼</button><span class="adm-msg"></span></td></tr>';
        }).join("") + "</tbody></table></div>";
    });
    if (box.getAttribute("data-bound")) return;
    box.setAttribute("data-bound", "1");
    box.addEventListener("click", function (e) {
      var t = e.target.closest("button");
      if (!t) return;
      var tr = t.closest("tr");
      var username = tr.getAttribute("data-u");
      var msg = tr.querySelector(".adm-msg");
      if (t.hasAttribute("data-adm-save")) {
        request("/jq/admin/update", { username: username, name: tr.querySelector(".adm-name").value, group: tr.querySelector(".adm-group").value })
          .then(function (d) { msg.textContent = d.ok ? " 已存" : " " + errText(d.error); });
      }
      if (t.hasAttribute("data-adm-reset")) {
        if (!root.confirm("重設 " + username + " 的密碼？舊密碼會立刻失效。")) return;
        request("/jq/admin/reset", { username: username }).then(function (d) {
          msg.innerHTML = d.ok ? ' 新密碼 <b class="mono">' + esc(d.password) + '</b>・重設碼 <b class="mono">' + esc(d.resetCode) + "</b>" : " " + esc(errText(d.error));
        });
      }
    });
  }

  /** 譯牆：stations 依序成頁籤，localPassed 讓還沒推過的句子顯示「一鍵推上」 */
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
          bodyEl.innerHTML = loginFormHtml("譯牆要登入才看得到。登入後，你在遊戲裡譯通的句子可以推上全班的牆。");
          bindLogin(bodyEl, load);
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
        '<p class="empty">' + esc(me.name) + (me.group ? "・" + esc(me.group) : "") + (me.isTeacher ? "・老師" : "") +
        '　<button class="btn btn-text btn-sm" data-logout>登出</button></p>';
      if (me.isTeacher) {
        var groups = info.groups || [];
        if (groups.indexOf(state.group) === -1) groups = [state.group].concat(groups);
        html +=
          '<div class="teacher-bar"><b>老師</b><label>班級 <select data-group>' +
          groups.map(function (g) {
            return '<option value="' + esc(g) + '"' + (g === state.group ? " selected" : "") + ">" + esc(g || "（未分班）") + "</option>";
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
        html += '<p class="empty">全班已交 ' + view.total + " 份。</p>";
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
        return "<tr><td>" + esc(st.name) + "</td>" +
          '<td><span class="bar"><i style="width:' + (done / n) * 100 + '%"></i></span> ' + done + "/" + n + "</td>" +
          "<td>" + (st.coins == null ? "—" : st.coins) + "</td>" +
          "<td>" + (st.bonusBest == null ? "—" : st.bonusBest) + "</td>" +
          "<td>" + (st.mistakes == null ? "—" : st.mistakes) + "</td>" +
          "<td>" + st.pushed + "</td><td>" + st.notes + "</td>" +
          "<td>" + (st.updatedAt ? new Date(st.updatedAt * 1000).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "未登入玩過") + "</td></tr>";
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
      return '<p class="empty">金餅由學生的遊戲回報，只供課堂參考。學生要登入後玩，這裡才看得到進度。</p>' +
        '<div class="stats-wrap"><table class="kw-table stats"><thead><tr><th>學生</th><th>譯通</th><th>金餅</th><th>搶答最佳</th><th>錯題</th><th>上譯牆</th><th>到此一言</th><th>最後更新</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="8">這一班還沒有學生帳號。</td></tr>') + "</tbody></table></div>" +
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
      html += '<div class="by">' + esc(c.author) + (c.mine ? "（你）" : "") + (c.hidden ? "・已隱藏" : "") + "</div>";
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
        fetch(authBase() + "/wall/" + APP + "/teacher/export?group=" + encodeURIComponent(state.group), { headers: authHeaders() })
          .then(function (r) { return r.blob(); })
          .then(function (b) {
            var a = document.createElement("a");
            a.href = URL.createObjectURL(b);
            a.download = "荊卿十年-譯牆-" + (state.group || "未分班") + ".csv";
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

  root.JingqingWall = {
    refreshSession: refreshSession,
    session: session,
    onSession: function (fn) { listeners.push(fn); },
    login: login,
    logout: logout,
    push: push,
    notes: notes,
    postNote: postNote,
    syncProgress: syncProgress,
    pullSave: pullSave,
    pushSave: pushSave,
    openLogin: openLogin,
    openAccount: openAccount,
    openWall: openWall
  };
})(window);
