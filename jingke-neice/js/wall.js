(function (root) {
  "use strict";

  var APP = "jingke-neice";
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
    wrong_password: "文牒號或口令不對，請再看一次。",
    name_required: "請填名字。",
    already_applied: "這個名字和班級已經申請過。請向老師領取上次的文牒。",
    apply_too_often: "申請太多次了，請一小時後再試。",
    apply_daily_full: "今天的文牒發完了，請明天再申請。",
    mail_failed: "文牒沒寄出去，請稍後再試。",
    mail_not_configured: "寄信還沒設定好，請先告訴老師。",
    too_many_attempts: "錯太多次了，請十五分鐘後再試。",
    note_too_long: "到此一言最多 60 字。",
    network: "連不上登入服務。遊戲照樣能玩，譯牆要等連上才能用。"
  };

  function authBase() {
    if (typeof root.PEACHBLOSSOM_AUTH_BASE === "string" && root.PEACHBLOSSOM_AUTH_BASE) {
      return root.PEACHBLOSSOM_AUTH_BASE.replace(/\/$/, "");
    }
    var h = root.location.hostname;
    if (h === "localhost" || h === "127.0.0.1") return "http://" + h + ":8787";
    return "https://auth.peachspring.cc";
  }

  /* 首頁登入的桃花源帳號。有這張票就不必再在這個 App 裡登入。 */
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

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function request(path, body) {
    var headers = {};
    var platform = platformToken();
    if (platform) headers.Authorization = "Bearer " + platform;
    var opt = { credentials: platform ? "omit" : "include", cache: "no-store", headers: headers };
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

  function refreshSession() {
    var hadPlatform = !!platformToken();
    return request("/auth/session").then(function (d) {
      if (hadPlatform && d._status === 200 && !d.authenticated) {
        clearPlatformToken();
        return refreshSession();
      }
      session.checked = true;
      session.offline = d._status === 0;
      session.user = d.authenticated ? d.user : null;
      listeners.forEach(function (fn) { fn(session); });
      return session;
    });
  }

  function login(pass, token) {
    return request("/auth/password/login", { pass: pass, token: token }).then(function (d) {
      if (!d.ok) return { ok: false, error: errText(d.error) };
      return refreshSession().then(function () { return { ok: true }; });
    });
  }

  function logout() {
    var jobs = [
      fetch(authBase() + "/auth/apps/" + APP + "/logout", { method: "POST", credentials: "include" }).catch(function () {})
    ];
    var platform = platformToken();
    if (platform) {
      jobs.push(fetch(accountBase() + "/jq/logout", {
        method: "POST",
        headers: { Authorization: "Bearer " + platform, "Content-Type": "application/json" },
        body: "{}"
      }).catch(function () {}));
    }
    return Promise.all(jobs).then(function () {
      clearPlatformToken();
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

  function loginFormHtml(msg) {
    return (
      '<div class="login-box">' +
      "<p>填老師發給你的<b>文牒號</b>和<b>口令</b>。大小寫和連字號都不影響，同一套可以一直用。</p>" +
      (msg ? '<p class="empty">' + esc(msg) + "</p>" : "") +
      '<div class="row"><input id="wall-pass" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="文牒號 ABCD" maxlength="14">' +
      '<input id="wall-token" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="口令 EFGH-JKMN" maxlength="20"></div>' +
      '<div class="row"><button class="btn btn-seal" id="wall-login">憑牒登入</button></div>' +
      '<div class="err" id="wall-err" role="alert"></div>' +
      '<hr style="border:0;border-top:1px dashed var(--line);margin:.8rem 0">' +
      "<p>第一次來？填名字和班級，文牒會寄到老師信箱。</p>" +
      '<div class="row"><input id="wall-name" type="text" maxlength="20" placeholder="名字">' +
      '<input id="wall-group" type="text" maxlength="20" placeholder="班級"></div>' +
      '<div class="row"><button class="btn" id="wall-apply">申請通關文牒</button></div>' +
      '<div class="err" id="wall-aerr" role="alert"></div>' +
      '<p class="empty" id="wall-aok"></p></div>'
    );
  }

  function bindLogin(container, onDone) {
    var pass = container.querySelector("#wall-pass");
    var token = container.querySelector("#wall-token");
    var btn = container.querySelector("#wall-login");
    var err = container.querySelector("#wall-err");
    function go() {
      err.textContent = "";
      btn.disabled = true;
      login(pass.value, token.value).then(function (r) {
        btn.disabled = false;
        if (r.ok) onDone();
        else err.textContent = r.error;
      });
    }
    btn.addEventListener("click", go);
    token.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
    var apply = container.querySelector("#wall-apply");
    apply.addEventListener("click", function () {
      var aerr = container.querySelector("#wall-aerr");
      var aok = container.querySelector("#wall-aok");
      aerr.textContent = "";
      aok.textContent = "";
      apply.disabled = true;
      request("/auth/pass/apply", {
        name: container.querySelector("#wall-name").value,
        group: container.querySelector("#wall-group").value,
        appName: "荊軻十年內測版"
      }).then(function (d) {
        apply.disabled = false;
        if (d.ok) aok.textContent = "已寄到老師信箱（" + (d.sentTo || "") + "）。請向老師領取文牒號和口令，之後用同一套登入。";
        else aerr.textContent = errText(d.error);
      });
    });
    setTimeout(function () { pass.focus(); }, 30);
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
        fetch(authBase() + "/wall/" + APP + "/teacher/export?group=" + encodeURIComponent(state.group), (function () {
          var platform = platformToken();
          var headers = {};
          if (platform) headers.Authorization = "Bearer " + platform;
          return { credentials: platform ? "omit" : "include", headers: headers };
        })())
          .then(function (r) { return r.blob(); })
          .then(function (b) {
            var a = document.createElement("a");
            a.href = URL.createObjectURL(b);
            a.download = "荊軻十年內測版-譯牆-" + (state.group || "未分班") + ".csv";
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
    openLogin: openLogin,
    openWall: openWall
  };
})(window);
