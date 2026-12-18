(function () {
  "use strict";

  var PA = window.PeachAccount;
  var SLIP_KEY = "peachblossom.issued.v1";
  var GROUP_KEY = "peachblossom.issue.group";
  var PREFIX_KEY = "peachblossom.issue.prefix";

  var EXTRA = {
    bad_username: "帳號只能用英數，2 到 20 個字。",
    username_taken: "這個帳號已經有人用了。",
    names_required: "請先寫至少一個名字。",
    too_many: "一次最多 20 人，請分批。",
    no_such_user: "找不到這個帳號。",
    username_exhausted: "這個開頭的編號用完了，換一個開頭。"
  };

  var users = [];
  var slips = loadSlips();
  var booted = false;
  var editing = null;

  function errText(code) {
    return EXTRA[code] || PA.errText(code);
  }

  function loadSlips() {
    try {
      var raw = sessionStorage.getItem(SLIP_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveSlips() {
    try { sessionStorage.setItem(SLIP_KEY, JSON.stringify(slips)); } catch (e) { /* 滿了就算了 */ }
  }

  function remembered(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch (e) { return fallback; }
  }

  function remember(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* 隱私模式 */ }
  }

  function toast(msg) {
    var t = document.getElementById("toast");
    t.hidden = false;
    t.textContent = msg;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 2400);
  }

  function when(ts) {
    if (!ts) return "還沒登入過";
    try {
      return new Date(ts * 1000).toLocaleString("zh-HK", {
        timeZone: "Asia/Hong_Kong",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (e) {
      return "";
    }
  }

  function looksLikeUsername(token) {
    return /^[A-Za-z0-9][A-Za-z0-9]{1,19}$/.test(token);
  }

  function parseLine(line) {
    var comma = line.split(/[,，\t]/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (comma.length >= 2 && looksLikeUsername(comma[1])) {
      return { name: comma[0], username: comma[1].toLowerCase() };
    }
    var bits = line.split(/\s+/);
    var last = bits[bits.length - 1] || "";
    if (bits.length >= 2 && looksLikeUsername(last)) {
      return { name: bits.slice(0, -1).join(" "), username: last.toLowerCase() };
    }
    return { name: line, username: "" };
  }

  function parseNames(text) {
    return text.split(/\r?\n/).map(function (s) { return s.trim(); }).filter(function (s) {
      return s && s.charAt(0) !== "#";
    }).map(parseLine);
  }

  function renderWho() {
    var u = PA.session().user;
    var who = document.getElementById("who");
    if (!u) { who.innerHTML = ""; return; }
    who.innerHTML =
      "<span>" + PA.esc(u.name || u.username) + "</span>" +
      '<button type="button" id="who-out">登出</button>';
    document.getElementById("who-out").addEventListener("click", function () { PA.logout(); });
  }

  function renderGate() {
    var s = PA.session();
    var app = document.getElementById("app");
    renderWho();
    if (!s.checked) {
      app.innerHTML = '<p class="hint">讀取中……</p>';
      return;
    }
    if (s.offline && !s.user) {
      app.innerHTML = '<section class="card gate"><h2>連不上登入服務</h2><p class="hint">請檢查網路後重新整理。</p></section>';
      return;
    }
    if (!s.user) {
      app.innerHTML =
        '<section class="card gate"><h2>老師登入</h2>' +
        '<p class="hint">用你的老師帳號登入，才能簽發學生的帳號和密碼。</p>' +
        '<label>使用者名稱<input id="gate-user" autocomplete="username" autocapitalize="off" spellcheck="false"></label>' +
        '<label>密碼<input id="gate-pw" type="password" autocomplete="current-password"></label>' +
        '<div class="row" style="margin-top:12px"><button class="primary" id="gate-go" type="button">登入</button></div>' +
        '<p class="status bad" id="gate-err" role="alert"></p></section>';
      var go = function () {
        var err = document.getElementById("gate-err");
        var btn = document.getElementById("gate-go");
        err.textContent = "";
        btn.disabled = true;
        PA.login(document.getElementById("gate-user").value, document.getElementById("gate-pw").value).then(function (r) {
          btn.disabled = false;
          if (!r.ok) err.textContent = r.error;
        });
      };
      document.getElementById("gate-go").addEventListener("click", go);
      document.getElementById("gate-pw").addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
      document.getElementById("gate-user").focus();
      return;
    }
    if (!s.user.isTeacher) {
      app.innerHTML =
        '<section class="card gate"><h2>這個頁面是老師用的</h2>' +
        "<p>你現在是「" + PA.esc(s.user.name || s.user.username) + "」。簽發帳號要換老師帳號登入。</p>" +
        '<p><a href="../">回桃花源</a></p></section>';
      return;
    }
    if (!booted) {
      booted = true;
      renderTool();
      loadUsers();
    }
  }

  function renderTool() {
    var app = document.getElementById("app");
    app.innerHTML =
      '<section class="card" id="composer">' +
      "<h2>加學生</h2>" +
      '<p class="hint">寫名字就會自動編成帳號。想指定帳號，在名字後面空一格，或用逗號：<b>陳大文, c03</b></p>' +
      '<div class="row">' +
      '<label class="grow">班級<input id="group" maxlength="20" placeholder="例如 中一甲" autocomplete="off" value="' + PA.esc(remembered(GROUP_KEY, "")) + '"></label>' +
      '<label>帳號開頭<input id="prefix" maxlength="12" placeholder="1a" autocomplete="off" value="' + PA.esc(remembered(PREFIX_KEY, "s")) + '" style="width:120px"></label>' +
      '<label>身分<select id="role"><option value="student">學生</option><option value="teacher">老師</option></select></label>' +
      "</div>" +
      '<div class="row" style="margin-top:12px">' +
      '<label class="grow">加一位<input id="one-name" maxlength="20" placeholder="名字，按 Enter 就簽發" autocomplete="off"></label>' +
      '<label>指定帳號（可空白）<input id="one-user" maxlength="20" placeholder="可空白" autocapitalize="off" spellcheck="false" autocomplete="off" style="width:160px"></label>' +
      '<button class="primary" id="one-go" type="button">加入這一位</button>' +
      "</div>" +
      '<label style="margin-top:14px">一次貼上一整班<textarea id="names" placeholder="王小明&#10;李小華&#10;陳大文, c03" autocomplete="off"></textarea></label>' +
      '<div class="row" style="margin-top:12px"><button class="primary" id="bulk-go" type="button">簽發上面這些帳號</button></div>' +
      '<p class="status" id="status" role="status"></p>' +
      "</section>" +
      '<section class="card" id="ticket-card">' +
      '<div class="roster-head"><h2>剛簽好的帳號</h2>' +
      '<div class="row no-print"><button type="button" id="copy-all">複製全部</button><button type="button" id="print">列印</button><button type="button" id="clear-slips">從這台電腦清掉</button></div></div>' +
      '<p class="hint no-print">密碼只出現這一次。請個別傳給學生，不要貼到群組。關掉這個分頁後，畫面上的密碼就不見了，只能重設。</p>' +
      '<div class="tickets" id="tickets"></div>' +
      "</section>" +
      '<section class="card" id="roster">' +
      '<div class="roster-head"><h2 id="roster-title">全部帳號</h2>' +
      '<input id="q" placeholder="搜尋名字或帳號" autocomplete="off"></div>' +
      '<div id="roster-body"><p class="hint">讀取中……</p></div>' +
      "</section>";

    document.getElementById("one-go").addEventListener("click", addOne);
    document.getElementById("one-name").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); document.getElementById("one-user").focus(); }
    });
    document.getElementById("one-user").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); addOne(); }
    });
    document.getElementById("bulk-go").addEventListener("click", addBulk);
    document.getElementById("copy-all").addEventListener("click", function () {
      if (!slips.length) { toast("還沒有剛簽好的帳號"); return; }
      PA.copyText(slips.map(PA.slipText).join("\n\n")).then(function (ok) {
        toast(ok ? "全部複製好了" : "複製失敗，請自己選取");
      });
    });
    document.getElementById("print").addEventListener("click", function () { window.print(); });
    document.getElementById("clear-slips").addEventListener("click", function () {
      slips = [];
      saveSlips();
      renderTickets();
    });
    document.getElementById("q").addEventListener("input", renderRoster);
    document.getElementById("group").addEventListener("change", function () { remember(GROUP_KEY, this.value.trim()); });
    document.getElementById("prefix").addEventListener("change", function () { remember(PREFIX_KEY, this.value.trim()); });
    document.getElementById("roster-body").addEventListener("click", onRosterClick);
    renderTickets();
    document.getElementById("one-name").focus();
  }

  function setStatus(msg, bad) {
    var el = document.getElementById("status");
    if (!el) return;
    el.textContent = msg || "";
    el.className = bad ? "status bad" : "status";
  }

  function currentGroup() {
    return document.getElementById("group").value.trim().slice(0, 20);
  }

  function currentPrefix() {
    return document.getElementById("prefix").value.trim();
  }

  function currentRole() {
    return document.getElementById("role").value === "teacher" ? "teacher" : "student";
  }

  function checkDrafts(drafts) {
    var ok = [];
    var failed = [];
    drafts.forEach(function (d) {
      if (!d.name) return;
      if (d.name.length > 20) failed.push(d.name + "：名字最多 20 個字");
      else ok.push(d);
    });
    return { ok: ok, failed: failed };
  }

  function addOne() {
    var name = document.getElementById("one-name").value.trim();
    var username = document.getElementById("one-user").value.trim();
    if (!name) { setStatus("先寫名字", true); document.getElementById("one-name").focus(); return; }
    issueDrafts([{ name: name, username: username }]).then(function (r) {
      if (r && r.created && r.created.length) {
        document.getElementById("one-name").value = "";
        document.getElementById("one-user").value = "";
        document.getElementById("one-name").focus();
      }
    });
  }

  function addBulk() {
    var drafts = parseNames(document.getElementById("names").value);
    if (!drafts.length) { setStatus("先貼上名字，一行一個", true); return; }
    issueDrafts(drafts).then(function (r) {
      if (r && r.created.length && !r.failed.length) {
        document.getElementById("names").value = "";
      }
    });
  }

  function issueDrafts(drafts) {
    var checked = checkDrafts(drafts);
    if (checked.failed.length && !checked.ok.length) {
      setStatus(checked.failed.join("；"), true);
      return Promise.resolve(null);
    }
    remember(GROUP_KEY, currentGroup());
    remember(PREFIX_KEY, currentPrefix());
    var buttons = [document.getElementById("one-go"), document.getElementById("bulk-go")];
    buttons.forEach(function (b) { b.disabled = true; });
    var created = [];
    var failed = checked.failed.slice();
    var group = currentGroup();
    var prefix = currentPrefix();
    var role = currentRole();
    var chunks = [];
    for (var i = 0; i < checked.ok.length; i += 8) chunks.push(checked.ok.slice(i, i + 8));

    var chain = Promise.resolve();
    chunks.forEach(function (chunk, idx) {
      chain = chain.then(function () {
        setStatus("正在簽發 " + Math.min((idx + 1) * 8, checked.ok.length) + " / " + checked.ok.length + "……");
        var names = chunk.map(function (d) {
          return d.username ? d.name + ", " + d.username : d.name;
        }).join("\n");
        return PA.request("/jq/admin/issue", { names: names, group: group, prefix: prefix, role: role }).then(function (d) {
          if (!d.ok) {
            failed.push(errText(d.error));
            return;
          }
          (d.created || []).forEach(function (row) { created.push(row); });
          (d.failed || []).forEach(function (row) {
            failed.push((row.name || row.username || "一位") + "：" + errText(row.error));
          });
        });
      });
    });

    return chain.then(function () {
      buttons.forEach(function (b) { b.disabled = false; });
      if (created.length) {
        slips = created.concat(slips).slice(0, 80);
        saveSlips();
        renderTickets();
        document.getElementById("ticket-card").scrollIntoView({ behavior: "smooth", block: "start" });
        PA.copyText(created.map(PA.slipText).join("\n\n")).then(function (ok) {
          toast(ok ? "新帳號已複製，可以直接貼給學生" : "帳號在上面，複製失敗請按複製");
        });
      }
      var classNote = group ? "" : "沒填班級，這批先放在「未分班」，可以之後改。";
      if (failed.length) setStatus("有 " + failed.length + " 筆沒簽成：" + failed.join("；") + (classNote ? " " + classNote : ""), true);
      else if (created.length) setStatus("簽好 " + created.length + " 個。密碼在上面，也已經複製。" + classNote);
      else setStatus("沒有簽出帳號", true);
      return loadUsers().then(function () { return { created: created, failed: failed }; });
    });
  }

  function renderTickets() {
    var box = document.getElementById("tickets");
    var card = document.getElementById("ticket-card");
    if (!box) return;
    card.hidden = slips.length === 0;
    box.innerHTML = slips.map(function (row, i) {
      return '<article class="ticket">' +
        "<h3>" + PA.esc(row.name) + "</h3>" +
        '<p class="meta">' + PA.esc(row.group || "未分班") + (row.role === "teacher" ? "・老師" : "") + "</p>" +
        '<p class="secret"><span>帳號</span><b>' + PA.esc(row.username) + "</b></p>" +
        '<p class="secret"><span>密碼</span><b>' + PA.esc(row.password) + "</b></p>" +
        '<p class="secret"><span>重設碼</span><b>' + PA.esc(row.resetCode) + "</b></p>" +
        '<div class="actions no-print"><button type="button" data-copy="' + i + '">複製這張</button></div>' +
        "</article>";
    }).join("");
    box.querySelectorAll("[data-copy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var row = slips[Number(btn.getAttribute("data-copy"))];
        PA.copyText(PA.slipText(row)).then(function (ok) { toast(ok ? "已複製 " + row.name : "複製失敗"); });
      });
    });
  }

  function loadUsers() {
    return PA.request("/jq/admin/users").then(function (d) {
      if (!d.ok) {
        if (d.error === "forbidden" || d.error === "unauthorized") {
          booted = false;
          PA.refresh();
        }
        var body = document.getElementById("roster-body");
        if (body) body.innerHTML = '<p class="status bad">' + PA.esc(errText(d.error)) + "</p>";
        return;
      }
      users = d.users || [];
      renderRoster();
    });
  }

  function renderRoster() {
    var body = document.getElementById("roster-body");
    var title = document.getElementById("roster-title");
    if (!body) return;
    var q = (document.getElementById("q").value || "").trim().toLowerCase();
    var list = users.filter(function (u) {
      if (!q) return true;
      return (u.name + " " + u.username + " " + u.group).toLowerCase().indexOf(q) !== -1;
    });
    if (title) title.textContent = "全部帳號・" + users.length;
    if (!list.length) {
      body.innerHTML = '<p class="hint">' + (users.length ? "沒有符合的帳號。" : "還沒有帳號。在上面寫名字，按簽發。") + "</p>";
      return;
    }
    var map = {};
    list.forEach(function (u) {
      var g = u.group || "未分班";
      (map[g] = map[g] || []).push(u);
    });
    var names = Object.keys(map).sort(function (a, b) {
      if (a === "未分班") return 1;
      if (b === "未分班") return -1;
      return a.localeCompare(b, "zh-Hant");
    });
    body.innerHTML = names.map(function (g) {
      return '<div class="klass"><h3>' + PA.esc(g) + "・" + map[g].length + "</h3>" +
        map[g].map(personHtml).join("") + "</div>";
    }).join("");
  }

  function personHtml(u) {
    var edit = editing === u.username
      ? '<div class="edit"><input class="edit-name" maxlength="20" value="' + PA.esc(u.name) + '" aria-label="名字">' +
        '<input class="edit-group" maxlength="20" value="' + PA.esc(u.group) + '" aria-label="班級">' +
        '<button type="button" data-save="' + PA.esc(u.username) + '">儲存</button></div>'
      : "";
    return '<div class="person" data-u="' + PA.esc(u.username) + '">' +
      '<div><div class="name">' + PA.esc(u.name) +
      (u.role === "teacher" ? '<span class="tag">老師</span>' : "") +
      (u.locked ? '<span class="tag">鎖定中</span>' : "") +
      '</div><div class="sub">' + PA.esc(when(u.lastLoginAt)) + "</div></div>" +
      '<div class="user">' + PA.esc(u.username) + "</div>" +
      '<div class="row">' +
      '<button class="danger" type="button" data-reset="' + PA.esc(u.username) + '">重設密碼</button>' +
      '<button type="button" data-edit="' + PA.esc(u.username) + '">改名字</button>' +
      "</div>" + edit + "</div>";
  }

  function onRosterClick(e) {
    var t = e.target.closest("button");
    if (!t) return;
    var reset = t.getAttribute("data-reset");
    var edit = t.getAttribute("data-edit");
    var save = t.getAttribute("data-save");
    if (reset) {
      t.disabled = true;
      PA.request("/jq/admin/reset", { username: reset }).then(function (d) {
        t.disabled = false;
        if (!d.ok) { toast(errText(d.error)); return; }
        var u = users.filter(function (x) { return x.username === reset; })[0] || { name: reset, group: "" };
        slips.unshift({
          name: u.name,
          username: d.username || reset,
          password: d.password,
          resetCode: d.resetCode,
          group: u.group,
          role: u.role
        });
        slips = slips.slice(0, 80);
        saveSlips();
        renderTickets();
        document.getElementById("ticket-card").hidden = false;
        document.getElementById("ticket-card").scrollIntoView({ behavior: "smooth", block: "start" });
        PA.copyText(PA.slipText(slips[0])).then(function (ok) {
          toast(ok ? u.name + " 的新密碼已複製" : "新密碼在最上面");
        });
        loadUsers();
      });
    }
    if (edit) {
      editing = editing === edit ? null : edit;
      renderRoster();
    }
    if (save) {
      var box = t.closest(".person");
      PA.request("/jq/admin/update", {
        username: save,
        name: box.querySelector(".edit-name").value,
        group: box.querySelector(".edit-group").value
      }).then(function (d) {
        if (!d.ok) { toast(errText(d.error)); return; }
        editing = null;
        toast("改好了");
        loadUsers();
      });
    }
  }

  PA.onChange(function (s) {
    if (!s.checked) return;
    if (!s.user || !s.user.isTeacher) {
      booted = false;
      renderGate();
      return;
    }
    renderWho();
    if (!booted) renderGate();
  });

  if (PA.session().checked) renderGate();
  else PA.refresh();
})();
