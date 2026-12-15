const APP_NAMES: Record<string, string> = {
  "peachspring-home": "桃花源",
  "font-admin": "字體後台",
  "shanhaijing-monopoly": "山海經大富翁",
  jingqing: "荊卿十年",
  "jing-qing": "荊卿",
};

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BASE_CSS = `
:root{--ink:#2f2a26;--paper:#f6efe4;--card:#fffaf3;--peach:#c8605a;--peach-soft:#f3d9d3;--line:#e3d3c0;--muted:#7c6f63}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;color:var(--ink);
background:radial-gradient(circle at 20% 10%,#fbe7e1 0,transparent 40%),radial-gradient(circle at 90% 90%,#f4e3cf 0,transparent 45%),var(--paper)}
h1{font-family:"Noto Serif TC",serif;font-weight:700;letter-spacing:.08em;margin:0 0 .4rem}
p{line-height:1.7}
button,input,select,textarea{font:inherit}
.btn{border:0;border-radius:8px;background:var(--peach);color:#fff;padding:.7rem 1.2rem;font-weight:700;cursor:pointer}
.btn:disabled{opacity:.55;cursor:default}
.btn-ghost{background:var(--card);color:var(--peach);border:1px solid var(--peach)}
.muted{color:var(--muted);font-size:.92rem}
.err{color:#a33b2c;min-height:1.4em;font-size:.95rem}
input[type=text],input[type=password],select,textarea{width:100%;border:1px solid var(--line);border-radius:8px;padding:.65rem .8rem;background:#fff}
`;

export function loginPageHtml(appId: string, returnTo: string): string {
  const appName = APP_NAMES[appId] || "桃花源";
  return `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>登入・${esc(appName)}</title>
<style>${BASE_CSS}
main{min-height:100vh;display:grid;place-items:center;padding:1.2rem}
.card{width:min(420px,100%);background:var(--card);border:1px solid var(--line);border-radius:14px;padding:2rem 1.6rem;box-shadow:0 18px 40px -24px rgba(80,40,30,.45)}
.pw{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:1.25rem;letter-spacing:.12em;text-transform:uppercase;text-align:center}
form{display:grid;gap:.8rem;margin-top:1.2rem}
.seal{display:inline-block;background:var(--peach);color:#fff;border-radius:6px;padding:.1rem .45rem;font-family:"Noto Serif TC",serif;font-size:.85rem;margin-left:.4rem;vertical-align:middle}
</style></head>
<body><main><div class="card">
<h1>登入 ${esc(appName)}<span class="seal">桃源</span></h1>
<p class="muted">輸入老師或站長發給你的密碼，格式像 <strong>ABCD-EFGH-JKMN</strong>。大小寫和連字號都不影響。</p>
<form id="f" autocomplete="off">
<input class="pw" id="pw" name="password" type="text" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required autofocus>
<button class="btn" id="go" type="submit">登入</button>
<div class="err" id="err" role="alert"></div>
</form>
<p class="muted">沒有密碼？請向老師或站長索取。</p>
</div></main>
<script>
(function(){
  var returnTo = ${JSON.stringify(returnTo)};
  var f = document.getElementById("f"), pw = document.getElementById("pw"), err = document.getElementById("err"), go = document.getElementById("go");
  var MSG = { wrong_password: "密碼不對，請再看一次。", too_many_attempts: "錯太多次了，請十五分鐘後再試。", password_required: "請輸入密碼。" };
  f.addEventListener("submit", function(e){
    e.preventDefault(); err.textContent = ""; go.disabled = true;
    fetch("/auth/password/login", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw.value }) })
      .then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
      .then(function(x){
        if (x.ok && x.d.ok) { location.href = returnTo; return; }
        err.textContent = MSG[x.d.error] || "登入失敗（" + (x.d.error || "未知") + "）"; go.disabled = false;
      })
      .catch(function(){ err.textContent = "連不上登入服務，請稍後再試。"; go.disabled = false; });
  });
})();
</script></body></html>`;
}

export function adminPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>桃花源・發密碼</title>
<style>${BASE_CSS}
main{width:min(1040px,100%);margin:0 auto;padding:1.6rem 1.1rem 4rem}
section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:1.2rem;margin-top:1rem}
h2{font-family:"Noto Serif TC",serif;font-size:1.15rem;margin:0 0 .8rem}
.row{display:grid;grid-template-columns:1fr 1fr 160px;gap:.7rem}
@media (max-width:720px){.row{grid-template-columns:1fr}}
textarea{min-height:140px}
table{width:100%;border-collapse:collapse;font-size:.93rem}
th,td{border-bottom:1px solid var(--line);padding:.45rem .4rem;text-align:left;vertical-align:middle}
th{font-weight:700;color:var(--muted)}
td.code,.pwd{font-family:ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em}
.pwd{font-size:1.05rem;font-weight:700;color:var(--peach)}
.tag{display:inline-block;border-radius:999px;padding:.05rem .5rem;font-size:.8rem;background:var(--peach-soft);color:var(--peach)}
.off{opacity:.5}
.mini{border:1px solid var(--line);background:#fff;border-radius:6px;padding:.25rem .55rem;cursor:pointer;font-size:.85rem;margin:.1rem}
.actions{display:flex;gap:.6rem;flex-wrap:wrap;margin-top:.8rem;align-items:center}
#login{max-width:420px}
.hidden{display:none}
.notice{background:#fff4e8;border:1px solid #f0cfa8;border-radius:8px;padding:.7rem .9rem;margin-top:.8rem}
</style></head>
<body><main>
<h1>桃花源・發密碼</h1>
<p class="muted">替學生和老師建立個人密碼。密碼只在建立或重設時顯示一次，請當場複製或下載，再私下發給本人。系統只存雜湊，之後查不回原密碼。</p>

<section id="login" class="hidden">
<h2>站長登入</h2>
<form id="lf"><input id="lpw" type="password" placeholder="站長密碼（ADMIN_PASSWORD）" required>
<div class="actions"><button class="btn" type="submit">登入</button><span class="err" id="lerr"></span></div></form>
</section>

<div id="app" class="hidden">
<section>
<h2>建立密碼</h2>
<div class="row">
<label>班級／組別<input id="group" type="text" placeholder="例如：八年甲班"></label>
<label>身分<select id="role"><option value="student">學生</option><option value="teacher">老師（可管譯牆）</option></select></label>
<span></span>
</div>
<label style="display:block;margin-top:.7rem">名字（一行一位，最多 60 位；可只寫座號或暱稱）<textarea id="names" placeholder="01 王小明&#10;02 李小華"></textarea></label>
<div class="actions"><button class="btn" id="create">產生密碼</button><span class="err" id="cerr"></span></div>
<div id="fresh" class="hidden notice">
<strong>新密碼（只顯示這一次）</strong>
<table><thead><tr><th>名字</th><th>班級</th><th>密碼</th></tr></thead><tbody id="freshBody"></tbody></table>
<div class="actions"><button class="btn btn-ghost" id="copy">複製全部</button><button class="btn btn-ghost" id="csv">下載 CSV</button></div>
</div>
</section>

<section>
<h2>所有密碼帳號</h2>
<div class="actions" style="margin-top:0"><label>篩選班級 <select id="filter"><option value="">全部</option></select></label><span class="muted" id="count"></span></div>
<table><thead><tr><th>名字</th><th>班級</th><th>身分</th><th>代碼</th><th>最近登入</th><th></th></tr></thead><tbody id="list"></tbody></table>
</section>

<section>
<h2>花瓣文牒帳號（參與者自行領取）</h2>
<p class="muted">在「荊卿」自行以文牒名號與口令立牒的參與者，不必事先發放密碼。這裡可協助改班、設為老師、重設口令或停用。</p>
<div class="actions" style="margin-top:0"><label>篩選班級 <select id="wfilter"><option value="">全部</option></select></label><span class="muted" id="wcount"></span></div>
<table><thead><tr><th>文牒名號</th><th>班級／雅集</th><th>花色</th><th>身分</th><th>最近登入</th><th></th></tr></thead><tbody id="wlist"></tbody></table>
</section>
</div>
</main>
<script>
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var accounts = [], wendies = [], fresh = [];
  var PETAL_NAMES = { peach: "灼桃", cinnabar: "絳英", ivory: "玉蘭", gold: "金桂", jade: "青蘋" };
  function esc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","'":"&#39;"}[c]; }); }
  function api(path, body){
    var opt = { credentials: "include", headers: {} };
    if (body !== undefined){ opt.method = "POST"; opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(path, opt).then(function(r){ return r.json().then(function(d){ d._status = r.status; return d; }); });
  }
  function when(t){ if(!t) return "—"; var d = new Date(t*1000); return d.toLocaleString("zh-TW", { hour12: false }); }
  function load(){
    api("/auth/admin/accounts").then(function(d){
      if (d._status === 403){ $("login").classList.remove("hidden"); $("app").classList.add("hidden"); return; }
      $("login").classList.add("hidden"); $("app").classList.remove("hidden");
      accounts = d.accounts || []; renderFilter(); render();
      api("/auth/admin/wendie").then(function(wd){
        wendies = (wd && wd.ok && wd.accounts) ? wd.accounts : [];
        renderWFilter(); renderWendies();
      });
    });
  }
  function renderFilter(){
    var cur = $("filter").value, groups = {};
    accounts.forEach(function(a){ groups[a.group_name] = 1; });
    $("filter").innerHTML = '<option value="">全部</option>' + Object.keys(groups).sort().map(function(g){
      return '<option value="'+esc(g)+'">'+esc(g || "（未分班）")+'</option>'; }).join("");
    $("filter").value = cur;
  }
  function renderWFilter(){
    var cur = $("wfilter").value, groups = {};
    wendies.forEach(function(a){ groups[a.group_name] = 1; });
    $("wfilter").innerHTML = '<option value="">全部</option>' + Object.keys(groups).sort().map(function(g){
      return '<option value="'+esc(g)+'">'+esc(g || "（桃源同遊）")+'</option>'; }).join("");
    $("wfilter").value = cur;
  }
  function render(){
    var g = $("filter").value;
    var rows = accounts.filter(function(a){ return !g || a.group_name === g; });
    $("count").textContent = "共 " + rows.length + " 位";
    $("list").innerHTML = rows.map(function(a){
      return '<tr class="'+(a.disabled_at ? "off" : "")+'"><td>'+esc(a.display_name)+'</td><td>'+esc(a.group_name)+'</td><td><span class="tag">'+(a.role === "teacher" ? "老師" : "學生")+'</span></td><td class="code">'+esc(a.code)+'</td><td>'+when(a.last_login_at)+'</td><td>'+
        '<button class="mini" data-act="reset" data-code="'+a.code+'">重設密碼</button>'+
        '<button class="mini" data-act="edit" data-code="'+a.code+'">改名／換班</button>'+
        (a.disabled_at ? '<button class="mini" data-act="enable" data-code="'+a.code+'">恢復</button>' : '<button class="mini" data-act="disable" data-code="'+a.code+'">停用</button>')+
        '<button class="mini" data-act="delete" data-code="'+a.code+'">刪除</button></td></tr>';
    }).join("");
  }
  function renderWendies(){
    var g = $("wfilter").value;
    var rows = wendies.filter(function(a){ return !g || a.group_name === g; });
    $("wcount").textContent = "共 " + rows.length + " 位";
    $("wlist").innerHTML = rows.length ? rows.map(function(a){
      return '<tr class="'+(a.disabled_at ? "off" : "")+'"><td>'+esc(a.handle)+'</td><td>'+esc(a.group_name || "桃源同遊")+'</td><td>'+esc(PETAL_NAMES[a.petal_style] || a.petal_style)+'</td><td><span class="tag">'+(a.role === "teacher" ? "老師" : "學生")+'</span></td><td>'+when(a.last_login_at)+'</td><td>'+
        '<button class="mini" data-wact="reset" data-id="'+a.id+'">重設口令</button>'+
        '<button class="mini" data-wact="edit" data-id="'+a.id+'">換班／身分</button>'+
        (a.disabled_at ? '<button class="mini" data-wact="enable" data-id="'+a.id+'">恢復</button>' : '<button class="mini" data-wact="disable" data-id="'+a.id+'">停用</button>')+
        '<button class="mini" data-wact="delete" data-id="'+a.id+'">刪除</button></td></tr>';
    }).join("") : '<tr><td colspan="6" class="muted">目前尚無人領取花瓣文牒。</td></tr>';
  }
  function showFresh(){
    $("fresh").classList.toggle("hidden", !fresh.length);
    $("freshBody").innerHTML = fresh.map(function(x){ return '<tr><td>'+esc(x.name)+'</td><td>'+esc(x.group)+'</td><td class="pwd">'+esc(x.password)+'</td></tr>'; }).join("");
  }
  $("lf").addEventListener("submit", function(e){
    e.preventDefault(); $("lerr").textContent = "";
    api("/auth/password/login", { password: $("lpw").value }).then(function(d){
      if (d.ok) { $("lpw").value = ""; load(); } else $("lerr").textContent = d.error === "too_many_attempts" ? "錯太多次，十五分鐘後再試。" : "密碼不對。";
    });
  });
  $("create").addEventListener("click", function(){
    $("cerr").textContent = ""; $("create").disabled = true;
    api("/auth/admin/accounts", { names: $("names").value, group: $("group").value, role: $("role").value }).then(function(d){
      $("create").disabled = false;
      if (!d.ok){ $("cerr").textContent = d.error === "names_required" ? "請至少輸入一個名字。" : "建立失敗：" + d.error; return; }
      fresh = d.created; $("names").value = ""; showFresh(); load();
    });
  });
  $("copy").addEventListener("click", function(){
    var text = fresh.map(function(x){ return x.name + "\\t" + x.group + "\\t" + x.password; }).join("\\n");
    navigator.clipboard.writeText(text).then(function(){ $("copy").textContent = "已複製"; setTimeout(function(){ $("copy").textContent = "複製全部"; }, 1500); });
  });
  $("csv").addEventListener("click", function(){
    var lines = [["名字","班級","密碼"]].concat(fresh.map(function(x){ return [x.name, x.group, x.password]; }));
    var csv = "\\ufeff" + lines.map(function(r){ return r.map(function(c){ return '"' + String(c).replace(/"/g,'""') + '"'; }).join(","); }).join("\\n");
    var a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "桃花源密碼.csv"; a.click();
  });
  $("filter").addEventListener("change", render);
  $("wfilter").addEventListener("change", renderWendies);
  $("list").addEventListener("click", function(e){
    var b = e.target.closest("button[data-act]"); if (!b) return;
    var code = b.getAttribute("data-code"), act = b.getAttribute("data-act");
    var acc = accounts.filter(function(a){ return a.code === code; })[0];
    if (act === "reset"){
      if (!confirm("重設「" + acc.display_name + "」的密碼？舊密碼會立刻失效。")) return;
      api("/auth/admin/accounts/" + code + "/reset", {}).then(function(d){
        if (d.ok){ fresh = [{ name: acc.display_name, group: acc.group_name, password: d.password }]; showFresh(); }
      });
    } else if (act === "edit"){
      var name = prompt("名字", acc.display_name); if (name === null) return;
      var group = prompt("班級", acc.group_name); if (group === null) return;
      api("/auth/admin/accounts/" + code + "/update", { name: name, group: group, role: acc.role }).then(load);
    } else if (act === "delete"){
      if (!confirm("刪除「" + acc.display_name + "」？他交過的譯文和投票也會一起刪掉。")) return;
      api("/auth/admin/accounts/" + code + "/delete", {}).then(load);
    } else {
      api("/auth/admin/accounts/" + code + "/" + act, {}).then(load);
    }
  });
  $("wlist").addEventListener("click", function(e){
    var b = e.target.closest("button[data-wact]"); if (!b) return;
    var id = b.getAttribute("data-id"), act = b.getAttribute("data-wact");
    var acc = wendies.filter(function(a){ return a.id === id; })[0];
    if (!acc) return;
    if (act === "reset"){
      var np = prompt("替「" + acc.handle + "」設定新口令（至少 4 字）：");
      if (!np) return;
      api("/auth/admin/wendie/" + id + "/reset", { passphrase: np }).then(function(d){
        if (!d.ok) alert("重設失敗：" + d.error); else alert("已更新口令。");
      });
    } else if (act === "edit"){
      var group = prompt("班級／雅集（留空表桃源同遊）", acc.group_name); if (group === null) return;
      var isT = confirm("是否設為老師（可管理譯牆）？按「確定」為老師，按「取消」為學生。");
      api("/auth/admin/wendie/" + id + "/update", { group: group, role: isT ? "teacher" : "student" }).then(load);
    } else if (act === "delete"){
      if (!confirm("刪除文牒「" + acc.handle + "」？其譯文與投票會一併刪除。")) return;
      api("/auth/admin/wendie/" + id + "/delete", {}).then(load);
    } else {
      api("/auth/admin/wendie/" + id + "/" + act, {}).then(load);
    }
  });
  load();
})();
</script></body></html>`;
}
