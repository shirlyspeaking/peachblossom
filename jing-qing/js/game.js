(function () {
  "use strict";

  var D = window.JingQingData;
  var G = window.JingQingGrade;
  var W = window.JingQingWendie;
  var KEY = "jing-qing.v1";
  var START_POS = { x: 38, y: 74 };
  var FREE_ASKS = 3;
  var WINE_LOCK = 3;
  var NERVE_NEED = 6;
  var ZHU_NOTES = 8;
  var ZHU_NEED = 5;
  var BONUS_QUESTIONS = 8;
  var BONUS_SECONDS = 10;
  var NOTE_MAX = 60;
  var HELPER = "小司馬";
  var HELPER_IMG = "images/helper-sima.webp";
  var NARR = "史記";
  var JUDGE_PAGES_URL = "/api/jing-qing/judge";
  var JUDGE_WORKER_BASE = "https://peachblossom-enjoyread-quiz.shirlyspeaking.workers.dev";

  var app = document.getElementById("app");
  var modalRoot = document.getElementById("modal-root");

  var INTRO = {
    wei: [
      [HELPER, "我是司馬遷，後來寫《史記》的人。第一站：衛國濮陽，荊軻快三十歲，帶著竹簡和劍走進衛宮。"],
      [NARR, "@context"],
      [HELPER, "看看這幅漫畫：衛元君正別過臉去。我們先找到對應的《史記》原句，再替漫畫填上白話內容！"]
    ],
    yuci: [
      [HELPER, "兩年後，荊軻換上短褐、背著斗笠翻過太行山，來到趙國榆次。"],
      [NARR, "@context"],
      [HELPER, "論劍論到一半，蓋聶不說話了，只用眼睛死死瞪過來！"]
    ],
    handan: [
      [HELPER, "又過兩年，荊軻來到趙都邯鄲。他留起短鬚，袍子也舊了。"],
      [NARR, "@context"],
      [HELPER, "博局上兩枚棋子爭同一條路，魯句踐拍案大罵！"]
    ],
    gate: [
      [HELPER, "邯鄲之後一路向北，渡過易水來到燕國都城薊。荊軻披著厚斗篷站在城門口。"],
      [NARR, "@context"],
      [HELPER, "城門口的人朝他招手，喊著一個新的稱呼。"]
    ],
    tavern: [
      [HELPER, "在燕住久了，荊軻結識了狗屠與善擊筑的高漸離，天天在燕市喝酒唱歌。"],
      [NARR, "@context"],
      ["高漸離", "來，喝了這碗！我擊筑，你來和。"]
    ],
    books: [
      [HELPER, "市集上人人只見他喝酒。可酒散夜深，他總會一個人坐到書攤孤燈下。"],
      ["書販", "客人又來了？還是那一卷竹簡？"],
      [NARR, "@context"]
    ],
    tian: [
      [HELPER, "夜深了。荊軻快四十歲，鬢角見白。燕國處士田光先生，深夜為他敞開大門。"],
      [NARR, "@context"],
      ["田光", "這些年你走過的路，我都聽說了。"]
    ]
  };

  var NOTE_MATERIAL = {
    wei: ["青銅", "bronze"],
    yuci: ["石壁", "stone"],
    handan: ["木牆", "wood"],
    gate: ["城磚", "brick"],
    tavern: ["陶甕", "clay"],
    books: ["竹簡", "bamboo"],
    tian: ["石碑", "stele"]
  };

  /* ---------- 存檔 ---------- */

  function fresh() {
    return {
      v: 1,
      started: false,
      wine: 0,
      cards: [],
      progress: {},
      earned: {},
      spent: 0,
      bonusBest: null,
      notes: {},
      mistakes: {},
      pos: { x: START_POS.x, y: START_POS.y },
      seenAge: D.stations[0].age,
      msg: null
    };
  }

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 1) return Object.assign(fresh(), raw);
    } catch (e) { /* 存檔壞了就重來 */ }
    return fresh();
  }

  var S = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 隱私模式 */ }
    scheduleSync();
  }

  /* 持文牒登入時把進度摘要交給老師後台；內容沒變就不送 */
  var syncTimer = 0, lastSync = "";
  function scheduleSync() {
    if (!W.session.user) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () {
      var summary = {
        coins: coins(),
        passed: D.order.filter(passed),
        bonusBest: S.bonusBest,
        mistakes: Object.keys(S.mistakes).length
      };
      var key = JSON.stringify(summary);
      if (key === lastSync) return;
      W.syncProgress(summary).then(function (r) { if (r.ok) lastSync = key; });
    }, 2500);
  }

  function getStats() {
    return {
      passed: passedCount(),
      total: D.stations.length,
      coins: coins(),
      notes: Object.keys(S.notes).filter(function (k) { return !!S.notes[k]; }).length
    };
  }

  /* ---------- 錯題本 ---------- */

  function addMistake(cid) {
    if (!D.CARDS[cid]) return;
    S.mistakes[cid] = (S.mistakes[cid] || 0) + 1;
  }
  function clearMistake(cid) {
    if (!S.mistakes[cid]) return;
    S.mistakes[cid] -= 1;
    if (S.mistakes[cid] <= 0) delete S.mistakes[cid];
  }
  function mistakeIds() {
    return Object.keys(S.mistakes).sort(function (a, b) { return S.mistakes[b] - S.mistakes[a]; });
  }

  /* ---------- 朗讀 ---------- */

  var voice = null;
  function pickVoice() {
    if (!("speechSynthesis" in window)) return null;
    var vs = speechSynthesis.getVoices();
    return vs.filter(function (v) { return /^zh[-_](CN|TW|HK)?/i.test(v.lang) && !/HK|yue|Canton/i.test(v.lang + v.name); })
      .sort(function (a, b) { return (/CN/i.test(b.lang) ? 1 : 0) - (/CN/i.test(a.lang) ? 1 : 0); })[0] || null;
  }
  if ("speechSynthesis" in window) {
    voice = pickVoice();
    speechSynthesis.addEventListener && speechSynthesis.addEventListener("voiceschanged", function () { voice = pickVoice(); });
  }
  function speak(text) {
    if (!("speechSynthesis" in window)) { alert("這個瀏覽器不支援朗讀。"); return; }
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text);
    u.lang = voice ? voice.lang : "zh-CN";
    if (voice) u.voice = voice;
    u.rate = 0.75;
    speechSynthesis.speak(u);
  }
  function speakBtn(text, label) {
    return '<button class="speak" data-speak="' + esc(text) + '" title="朗讀" aria-label="朗讀' + esc(label || "") + '">🔊</button>';
  }

  /* ---------- 小工具 ---------- */

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function prog(id) { return S.progress[id] || (S.progress[id] = { passed: false, text: "", peeked: false, misses: 0 }); }
  function passed(id) { return !!(S.progress[id] && S.progress[id].passed); }
  function passedCount() { return D.order.filter(passed).length; }
  function allPassed() { return passedCount() === D.stations.length; }
  function nextStation() {
    for (var i = 0; i < D.stations.length; i++) if (!passed(D.stations[i].id)) return D.stations[i];
    return null;
  }
  function heroStation() { return nextStation() || D.stations[D.stations.length - 1]; }
  function hasCard(cid) { return S.cards.indexOf(cid) !== -1 || stationOfCardPassed(cid); }
  function stationOfCardPassed(cid) {
    return D.stations.some(function (s) { return passed(s.id) && (s.cards.indexOf(cid) !== -1 || s.bonusCard === cid); });
  }
  function giveCards(ids) {
    ids.forEach(function (c) { if (S.cards.indexOf(c) === -1) S.cards.push(c); });
  }
  function cnNum(n) {
    var d = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
    return n <= 10 ? d[n] : n;
  }
  function say(who, text) { S.msg = [who, text]; save(); }

  /* ---------- 金餅 ---------- */

  function coins() {
    var total = 0;
    Object.keys(S.earned).forEach(function (k) { total += S.earned[k]; });
    return total - S.spent;
  }

  function award(key, n) {
    if (!n || S.earned[key] != null) return 0;
    S.earned[key] = n;
    save();
    flashCoins(n);
    return n;
  }

  function flashCoins(n) {
    var el = document.createElement("div");
    el.className = "coin-pop";
    el.textContent = "＋" + n + " 金餅";
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 1600);
  }

  function coinHtml() {
    return '<span class="stat coin-stat" title="答對得金餅；親手一字一字打的譯文才算">' +
      '<span class="coin-icon" aria-hidden="true"></span>金餅 <b>' + coins() + "</b></span>";
  }

  /* ---------- 頂欄與花瓣文牒徽章 ---------- */

  function topbarHtml(extra) {
    var wine = "";
    for (var i = 0; i < WINE_LOCK; i++) wine += '<i class="' + (i < S.wine ? "on" : "") + '"></i>';
    var nerve = Math.min(passedCount(), NERVE_NEED);
    return (
      '<header class="topbar">' +
      '<button class="btn btn-text brand" data-act="cover" aria-label="回封面">荊卿</button>' +
      coinHtml() +
      '<span class="stat" title="酒意滿三格就譯不了句子；去易水茶棚喝茶醒酒">酒意 <span class="dots">' + wine + "</span></span>" +
      '<span class="stat" title="每譯通一句加一；田光先生要看到 ' + NERVE_NEED + ' 點膽識才開門">膽識 <b>' + nerve + "</b>/" + NERVE_NEED + "</span>" +
      (extra || "") +
      '<span class="spacer"></span>' +
      '<button class="btn btn-sm" data-act="book">譯簿 ' + passedCount() + "/" + D.stations.length + "</button>" +
      '<button class="btn btn-sm btn-teal" data-act="wall">譯牆</button>' +
      (view === "scene" ? '<a class="btn btn-sm btn-text" href="../index.html" style="text-decoration:none">桃花源</a>' : "") +
      authChipHtml() +
      "</header>"
    );
  }

  function authChipHtml() {
    var s = W.session;
    if (!s.checked) return '<span class="chip">驗牒中</span>';
    if (s.user) {
      var style = s.user.petalStyle || "peach";
      return (
        '<button class="petal-chip petal-' + style + '" data-act="wendie" title="檢視我的花瓣文牒">' +
        W.petalIconSvg(style, 16) +
        '<span class="petal-chip-name">' + esc(s.user.handle || s.user.name || "已持牒") + "</span>" +
        (s.user.group ? '<span class="petal-chip-group">' + esc(s.user.group) + "</span>" : "") +
        "</button>"
      );
    }
    if (s.offline) return '<span class="chip" title="文牒服務暫時連不上；遊戲照樣能玩">離線</span>';
    return (
      '<button class="petal-chip petal-empty" data-act="wendie">' +
      W.petalIconSvg("peach", 16) +
      "<span>花瓣文牒登入</span></button>"
    );
  }

  function syncBodyView() {
    document.body.classList.toggle("is-scene", view === "scene");
  }

  /* ---------- 封面 ---------- */

  var view = "cover";

  function renderCover() {
    view = "cover";
    syncBodyView();
    stopWalking();
    var ages = D.stations.map(function (s) { return '<img src="' + s.portrait + '" alt="' + esc(s.ageLabel) + '的荊軻">'; }).join("");
    var cont = S.started && !allPassed();
    var u = W.session.user;
    app.innerHTML =
      '<section class="cover" style="background-image:url(images/keyart.webp)"><div class="cover-inner">' +
      '<div class="cover-kicker">史記・刺客列傳　古風漫畫填空・花瓣文牒</div>' +
      "<h1>荊卿</h1>" +
      "<p>跟著年輕的司馬遷，從衛國濮陽走到燕國都城薊。七格主要情節大畫面漫畫：先看畫面從《史記》原卷找出對應原句，再把你的白話翻譯親手填進漫畫對話與旁白框！由 DeepSeek 判讀，只要主要字詞意思到位、句子合情合理即刻「通過」。領一張花瓣文牒即可自動持牒同行，將作品推上譯牆。</p>" +
      '<div class="cover-actions">' +
      '<button class="btn btn-seal" data-act="start">' + (cont ? "繼續上路" : allPassed() ? "再看一次地圖" : "跟司馬遷上路") + "</button>" +
      (S.started ? '<button class="btn" data-act="reset">從頭再來</button>' : "") +
      '<button class="btn btn-teal" data-act="wall">譯牆</button>' +
      (allPassed() ? '<button class="btn" data-act="bonus">限時搶答</button><button class="btn" data-act="scroll">譯卷</button>' : "") +
      authChipHtml() +
      "</div>" +
      (u
        ? '<p class="cover-wendie-note">' + W.petalIconSvg(u.petalStyle || "peach", 15) + " 已持「" + esc(u.handle || u.name) + "」花瓣文牒（" + esc(u.group || "桃源同遊") + "），此裝置自動免輸口令。</p>"
        : '<p class="cover-wendie-note">' + W.petalIconSvg("peach", 15) + ' 還沒領文牒？點「花瓣文牒登入」即可自行立名號、設口令，不需等待發放密碼。</p>') +
      '<div class="cover-ages">' + ages + "<small>約二十八歲 → 近四十歲（年齡是遊戲設定，史書沒有寫）</small></div>" +
      "</div></section>";
  }

  /* ---------- 地圖 ---------- */

  var walk = { target: null, keys: {}, raf: 0, last: 0, trailAcc: 0, after: null };

  function renderMap() {
    view = "map";
    syncBodyView();
    var hero = heroStation();
    var nxt = nextStation();
    var markers = D.stations.map(function (st) {
      var cls = "marker";
      if (passed(st.id)) cls += " done";
      else if (nxt && st.id === nxt.id) cls += " next";
      else cls += " locked";
      return '<button class="' + cls + '" data-go="' + st.id + '" style="left:' + st.map.x + "%;top:" + st.map.y + '%">' +
        '<span class="ring"></span><span class="label">' + st.order + "・" + esc(st.name) + "<small>" + esc(st.today) + "</small></span></button>";
    }).join("");
    markers += '<button class="marker tea" data-go="tea" style="left:' + D.TEA.map.x + "%;top:" + D.TEA.map.y + '%"><span class="ring"></span><span class="label">' + esc(D.TEA.name) + "<small>醒酒</small></span></button>";

    var timeline = D.stations.map(function (s) {
      return '<span class="' + (passed(s.id) ? "on" : s.id === hero.id && nxt ? "now" : "") + '"></span>';
    }).join("");
    var list = D.stations.map(function (st) {
      var done = passed(st.id);
      var isNext = nxt && st.id === nxt.id;
      return '<li><button data-go="' + st.id + '"><span class="' + (done ? "is-done" : isNext ? "is-next" : "") + '">' +
        st.order + "・" + esc(st.name) + '</span><span class="meta">' + (done ? "已通過" : esc(st.region)) + "</span></button></li>";
    }).join("");
    var held = S.cards.length
      ? '<div class="card-row">' + S.cards.map(function (c) { return '<span class="wcard">' + esc(D.CARDS[c].w) + "<small>" + esc(D.CARDS[c].mean) + "</small></span>"; }).join("") + "</div>"
      : '<p class="empty">還沒有字卡。在各站的小遊戲裡拿，或打開錦囊問小司馬。</p>';
    var guide = S.msg || defaultGuide();

    app.innerHTML =
      topbarHtml(allPassed() ? '<button class="btn btn-sm btn-seal" data-act="bonus">限時搶答</button>' : "") +
      '<main class="map-layout"><div>' +
      '<div class="map-frame" id="map" style="background-image:url(images/journey-map.webp)">' +
      markers +
      '<div class="avatar" id="avatar"><img src="' + hero.portrait + '" alt="' + esc(hero.ageLabel) + '的荊軻"></div>' +
      '<div class="prompt hidden" id="prompt"></div>' +
      "</div>" +
      '<p class="map-help">地圖照戰國時的方位畫：上北下南。點地面讓荊軻走過去，或用方向鍵、WASD；走近發光的圓圈按「進入」或 Enter。</p>' +
      "</div>" +
      '<aside class="side">' +
      '<section class="panel"><h3>荊軻</h3><div class="hero-card"><img src="' + hero.portrait + '" alt="">' +
      '<div><div class="hero-age">' + esc(hero.ageLabel) + "</div>" +
      '<div class="hero-meta">' + esc(hero.outfit) + "<br>" + (nxt ? "往 " + esc(nxt.region) + "・" + esc(nxt.name) : "七格漫畫都完成了") + "</div></div></div>" +
      '<div class="timeline">' + timeline + "</div></section>" +
      '<section class="panel helper-panel"><img class="helper-face" src="' + HELPER_IMG + '" alt="小司馬">' +
      "<div><h3>" + esc(guide[0]) + '說</h3><p class="helper-say">' + esc(guide[1]) + "</p></div></section>" +
      '<section class="panel"><h3>地點</h3><ul class="place-list">' + list + "</ul></section>" +
      '<section class="panel"><h3>字卡冊</h3>' + held +
      (mistakeIds().length ? '<p class="empty" style="margin:.5rem 0 0">錯題本有 ' + mistakeIds().length + ' 個字詞，打開「譯簿」複習；限時搶答會優先出。</p>' : "") + "</section>" +
      "</aside></main>";

    var map = document.getElementById("map");
    placeAvatar();
    map.addEventListener("click", function (e) {
      if (e.target.closest(".marker") || e.target.closest(".prompt")) return;
      var r = map.getBoundingClientRect();
      walkTo({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
    });
    updatePrompt();
    if (S.seenAge !== hero.age) showAgeShift(hero);
  }

  function defaultGuide() {
    var nxt = nextStation();
    if (!nxt) {
      return [HELPER, S.bonusBest == null
        ? "七格漫畫都通過了！按上面的「限時搶答」挑戰重要字詞，再打開譯卷看看你寫的荊軻小傳。"
        : "七格漫畫都通過了。可以再挑戰一次限時搶答，或把譯文推上譯牆。"];
    }
    if (!S.started || passedCount() === 0) return [HELPER, "跟我走：先到黃河邊的衛國濮陽，打開第一格「衛宮」漫畫！"];
    return [HELPER, "下一站：" + nxt.region + "・" + nxt.name + "（" + nxt.today + "）。走過去吧。"];
  }

  function stationPos(id) { return id === "tea" ? D.TEA.map : D.byId[id].map; }

  function placeAvatar() {
    var a = document.getElementById("avatar");
    if (!a) return;
    a.style.left = S.pos.x + "%";
    a.style.top = S.pos.y + "%";
  }

  function nearest() {
    var best = null, bestD = 5.2;
    D.order.concat(["tea"]).forEach(function (id) {
      var p = stationPos(id);
      var d = Math.hypot(p.x - S.pos.x, (p.y - S.pos.y) * 0.5625);
      if (d < bestD) { bestD = d; best = id; }
    });
    return best;
  }

  function updatePrompt() {
    var el = document.getElementById("prompt");
    if (!el) return;
    var id = nearest();
    if (!id) { el.classList.add("hidden"); return; }
    el.classList.remove("hidden");
    el.style.left = S.pos.x + "%";
    el.style.top = Math.max(6, S.pos.y - 9) + "%";
    if (id === "tea") {
      el.innerHTML = '<button class="btn btn-sm btn-teal" data-act="tea">喝碗熱茶醒酒</button>';
      return;
    }
    var st = D.byId[id];
    var label = passed(id) ? "回看 " + st.name : "進入 " + st.name;
    el.innerHTML = '<button class="btn btn-sm btn-seal" data-enter="' + id + '">' + esc(label) + "</button>";
  }

  function walkTo(p, after) {
    walk.target = { x: Math.max(3, Math.min(97, p.x)), y: Math.max(8, Math.min(95, p.y)) };
    walk.after = after || null;
    startLoop();
  }

  function startLoop() {
    if (walk.raf) return;
    walk.last = performance.now();
    walk.raf = requestAnimationFrame(stepWalk);
  }

  function stopWalking() {
    if (walk.raf) cancelAnimationFrame(walk.raf);
    walk.raf = 0;
    walk.target = null;
    walk.keys = {};
  }

  function stepWalk(ts) {
    walk.raf = 0;
    if (view !== "map") return;
    var dt = Math.min(0.05, (ts - walk.last) / 1000);
    walk.last = ts;
    var speed = 26;
    var dx = 0, dy = 0;
    var k = walk.keys;
    if (k.left || k.right || k.up || k.down) {
      walk.target = null;
      dx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      dy = ((k.down ? 1 : 0) - (k.up ? 1 : 0)) / 0.5625;
      var len = Math.hypot(dx, dy * 0.5625) || 1;
      dx = (dx / len) * speed * dt;
      dy = (dy / len) * speed * dt;
    } else if (walk.target) {
      var tx = walk.target.x - S.pos.x, ty = walk.target.y - S.pos.y;
      var dist = Math.hypot(tx, ty * 0.5625);
      var stepLen = speed * dt;
      if (dist <= stepLen) {
        S.pos.x = walk.target.x;
        S.pos.y = walk.target.y;
        walk.target = null;
        placeAvatar();
        updatePrompt();
        save();
        var after = walk.after;
        walk.after = null;
        if (after) after();
        return;
      }
      dx = (tx / dist) * stepLen;
      dy = (ty / dist) * stepLen;
    } else {
      save();
      return;
    }
    S.pos.x = Math.max(3, Math.min(97, S.pos.x + dx));
    S.pos.y = Math.max(8, Math.min(95, S.pos.y + dy));
    walk.trailAcc += Math.hypot(dx, dy * 0.5625);
    if (walk.trailAcc > 2.4) { walk.trailAcc = 0; dropTrail(); }
    placeAvatar();
    updatePrompt();
    walk.raf = requestAnimationFrame(stepWalk);
  }

  function dropTrail() {
    var map = document.getElementById("map");
    if (!map) return;
    var t = document.createElement("span");
    t.className = "trail";
    t.style.left = S.pos.x + "%";
    t.style.top = S.pos.y + "%";
    map.appendChild(t);
    setTimeout(function () { t.remove(); }, 1700);
  }

  var KEYMAP = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };

  document.addEventListener("keydown", function (e) {
    if (view !== "map" || modalRoot.firstChild) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
    var dir = KEYMAP[e.key];
    if (dir) {
      e.preventDefault();
      walk.keys[dir] = true;
      startLoop();
    } else if (e.key === "Enter") {
      var id = nearest();
      if (id === "tea") drinkTea();
      else if (id) tryEnter(id);
    }
  });
  document.addEventListener("keyup", function (e) {
    var dir = KEYMAP[e.key];
    if (dir) walk.keys[dir] = false;
  });

  function tryEnter(id) {
    var st = D.byId[id];
    if (passed(id)) return openScene(id, true);
    var nxt = nextStation();
    if (nxt && nxt.id !== id) {
      say(HELPER, "還沒說到" + st.name + "。故事要照順序：先去「" + nxt.name + "」。");
      return renderMap();
    }
    if (id === "tian" && passedCount() < NERVE_NEED) {
      say(HELPER, "田光先生要看見你的膽識：膽識到 " + NERVE_NEED + "，他才開門。");
      return renderMap();
    }
    if (id === "tavern") S.wine = Math.min(WINE_LOCK + 1, S.wine + 1);
    S.msg = null;
    save();
    openScene(id, false);
  }

  function drinkTea() {
    if (S.wine === 0) {
      say("茶棚老闆", "客人沒醉，茶錢省下吧。");
      return renderMap();
    }
    S.wine = 0;
    say("茶棚老闆", "易水邊一碗熱茶下肚，眼前的字不晃了。");
    renderMap();
  }

  /* ---------- 年齡變化 ---------- */

  function showAgeShift(hero) {
    var old = D.stations.filter(function (s) { return s.age === S.seenAge; })[0] || D.stations[0];
    var years = hero.age - old.age;
    S.seenAge = hero.age;
    save();
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true"><article class="age-shift">' +
      '<div class="years">' + (years > 0 ? cnNum(years) + "年後" : "") + "</div>" +
      '<div class="pair"><img class="old" src="' + old.portrait + '" alt="' + esc(old.ageLabel) + '的荊軻"><span class="arrow">→</span>' +
      '<img src="' + hero.portrait + '" alt="' + esc(hero.ageLabel) + '的荊軻"></div>' +
      "<h2>荊軻・" + esc(hero.ageLabel) + "</h2>" +
      '<p class="empty">' + esc(hero.outfit) + "</p>" +
      "<p>下一站：" + esc(hero.region) + "・" + esc(hero.name) + "（" + esc(hero.today) + "）。" + esc(hero.mood) + "。</p>" +
      '<button class="btn btn-seal" data-close>上路</button></article></div>';
    modalRoot.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
  }

  /* ---------- 漫畫填空場景 ---------- */

  var sc = null;

  function stepsFor(st, review) {
    if (review) return ["done"];
    var steps = ["intro"];
    if (st.game) steps.push("game");
    if (st.choice && st.choiceFirst) steps.push("choice");
    steps.push("translate");
    if (st.choice && !st.choiceFirst) steps.push("choice");
    steps.push("done");
    return steps;
  }

  function openScene(id, review) {
    stopWalking();
    view = "scene";
    syncBodyView();
    var p = prog(id);
    sc = {
      id: id,
      steps: stepsFor(D.byId[id], review),
      i: 0,
      lineIdx: 0,
      asks: 0,
      guessCredit: false,
      gloss: null,
      verdict: null, // { pass: true/false, hint: "..." }
      judging: false,
      foundOrig: review && p.passed,
      wrongClauses: [],
      g: {},
      typed: true,
      bg2: false,
      fx: "enter",
      review: review,
      notes: null,
      pushMsg: ""
    };
    renderScene();
  }

  function step() { return sc.steps[sc.i]; }
  function advance() {
    sc.i = Math.min(sc.steps.length - 1, sc.i + 1);
    sc.g = {};
    sc.gloss = null;
    if (step() === "translate") {
      sc.verdict = null;
      sc.judging = false;
      if (!sc.review) {
        sc.foundOrig = false;
        sc.wrongClauses = [];
      }
    }
    sc.typed = true;
    renderScene();
  }

  function lineHtml(who, text, kind) {
    var narr = who === NARR;
    var helper = who === HELPER;
    return '<div class="line' + (narr ? " narr" : "") + (helper ? " helper" : "") + (kind ? " " + kind : "") + '">' +
      (helper ? '<img class="line-face" src="' + HELPER_IMG + '" alt="">' : "") +
      '<span class="who">' + esc(narr ? "《史記》" : who) + "</span>" +
      (narr ? '<span class="quote">' + esc(text) + "</span>" : esc(text)) + "</div>";
  }

  function isPov(st, s) {
    if (!st.pov || st.pov.step !== s || sc.review) return false;
    if (s === "game") return !sc.g.done;
    if (s === "choice") {
      var real = st.choice.options.filter(function (o) { return o.real; })[0];
      return !(sc.g.picked && sc.g.picked[real.t]);
    }
    return true;
  }

  function originalHtml(st) {
    var text = st.original;
    var glow = st.glow.slice().sort(function (a, b) { return b[0].length - a[0].length; });
    var out = "";
    for (var i = 0; i < text.length;) {
      var hit = null;
      for (var j = 0; j < glow.length; j++) {
        if (text.substr(i, glow[j][0].length) === glow[j][0]) { hit = glow[j]; break; }
      }
      if (hit) {
        out += '<button class="glow' + (hasCard(hit[1]) ? " have" : "") + '" data-word="' + hit[1] + '" title="' + (hasCard(hit[1]) ? "看字卡" : "打開錦囊問小司馬") + '">' + esc(hit[0]) + "</button>";
        i += hit[0].length;
      } else {
        out += esc(text[i]);
        i += 1;
      }
    }
    return out;
  }

  function comicBubbleHtml(st, s) {
    var c = st.comic;
    var p = prog(st.id);
    var typeCls = "comic-bubble btype-" + (c.bubbleType || "narration") + " " + (c.bubblePos || "pos-tr");
    if (s === "done") {
      return (
        '<div class="' + typeCls + ' is-filled">' +
        '<div class="cb-head"><span class="cb-speaker">' + esc(c.bubbleSpeaker) + '</span>' +
        '<span class="cb-tag pass">漫畫已填入</span></div>' +
        '<div class="cb-orig-mini">' + esc(st.original) + speakBtn(st.reading || st.original, "原文") + "</div>" +
        '<div class="cb-fill-text">' + esc(p.text || "") + "</div>" +
        "</div>"
      );
    }

    if (s !== "translate") return "";

    if (st.id === "tavern" && S.wine >= WINE_LOCK) {
      return (
        '<div class="' + typeCls + ' is-warn">' +
        '<div class="cb-head"><span class="cb-speaker">' + esc(HELPER) + "</span></div>" +
        '<div class="cb-fill-text">酒意太濃，字都在晃！先回地圖去「易水茶棚」喝碗熱茶醒酒再來填漫畫。</div>' +
        '<div class="row" style="margin-top:.6rem"><button class="btn btn-seal" data-act="map">去易水茶棚</button></div>' +
        "</div>"
      );
    }

    if (!sc.foundOrig) {
      return (
        '<div class="' + typeCls + ' is-finding">' +
        '<div class="cb-head"><span class="cb-speaker">' + esc(c.bubbleSpeaker) + '</span><span class="cb-tag step">步驟一・找原句</span></div>' +
        '<div class="cb-blank-prompt">' + esc(c.findPrompt) + "</div>" +
        '<div class="cb-blank-slot">「　？　＿＿＿＿＿＿＿＿＿　」</div>' +
        "</div>"
      );
    }

    var draft = sc.g.draft != null ? sc.g.draft : (p.passed && sc.review ? p.text : "");
    var hasDraft = Boolean(draft && draft.trim());
    return (
      '<div class="' + typeCls + (sc.judging ? " is-judging" : "") + (hasDraft ? " has-draft" : "") + '">' +
      '<div class="cb-head">' +
      '<span class="cb-speaker">' + esc(c.bubbleSpeaker) + "</span>" +
      '<span class="cb-tag step">步驟二・填白話翻譯</span>' +
      '<button class="cb-mini-btn" data-act="refind" title="重新練習找原句">重選原句</button>' +
      "</div>" +
      '<div class="cb-orig">' + originalHtml(st) + speakBtn(st.reading || st.original, "原文") + "</div>" +
      '<div class="cb-word-tip">點發光的字可問小司馬（免費剩 ' + Math.max(0, FREE_ASKS - sc.asks) + " 次）</div>" +
      (sc.gloss ? '<div class="cb-gloss">' + sc.gloss + "</div>" : "") +
      '<div class="cb-fill-box' + (hasDraft ? " live" : "") + '">' +
      '<span class="cb-fill-label">' + (sc.judging ? "DeepSeek 判讀中……" : "漫畫內容預覽") + "</span>" +
      '<div class="cb-fill-text" id="comic-live-text">' +
      (hasDraft ? esc(draft) : '<span class="cb-placeholder">' + esc(c.fillPrompt) + "</span>") +
      "</div></div>" +
      "</div>"
    );
  }

  function comicVerdictHtml(st, s) {
    if (s === "done" && sc.verdict && sc.verdict.pass) {
      return (
        '<div class="verdict-stamp is-pass">通過</div>' +
        '<div class="verdict-banner is-pass">' +
        '<img src="' + HELPER_IMG + '" alt="小司馬">' +
        '<div><b>通過！</b><span>' + esc(sc.verdict.hint || "主要字詞意思到位，故事句子很合理！") + "</span></div>" +
        "</div>"
      );
    }
    if (s === "done" && !sc.review) {
      return '<div class="verdict-stamp is-pass">通過</div>';
    }
    if (s === "translate" && sc.verdict && !sc.verdict.pass) {
      return (
        '<div class="verdict-stamp is-fail">不通過</div>' +
        '<div class="verdict-banner is-fail">' +
        '<img src="' + HELPER_IMG + '" alt="小司馬">' +
        '<div><b>不通過</b><span>' + esc(sc.verdict.hint || "還有主要字詞的意思沒翻出來，再對照原句修一下！") + "</span></div>" +
        "</div>"
      );
    }
    return "";
  }

  function overlayStripHtml(st, s, pov) {
    var povHtml = pov ? '<div class="comic-pov-line"><b>荊軻（你）</b>：' + esc(st.pov.text) + "</div>" : "";
    if (s === "intro") {
      return '<div class="comic-overlay-strip">' + povHtml + introPanel(st) + "</div>";
    }
    if (s === "game") {
      return '<div class="comic-overlay-strip">' + povHtml + gamePanel(st) + "</div>";
    }
    if (s === "choice") {
      return '<div class="comic-overlay-strip">' + povHtml + choicePanel(st) + "</div>";
    }
    if (s === "translate" && !sc.foundOrig && !(st.id === "tavern" && S.wine >= WINE_LOCK)) {
      return '<div class="comic-overlay-strip is-find">' + findOriginalPanel(st) + "</div>";
    }
    return "";
  }

  function findOriginalPanel(st) {
    var c = st.comic;
    var wrong = sc.wrongClauses || [];
    var buttons = c.clauses.map(function (clause, idx) {
      var cls = "comic-clause" + (wrong.indexOf(idx) !== -1 ? " is-wrong" : "");
      return '<button class="' + cls + '" data-orig-clause="' + idx + '">' +
        '<span class="clause-num">' + cnNum(idx + 1) + "</span>" +
        '<span class="clause-txt">' + esc(clause) + "。</span></button>";
    }).join("");
    return (
      '<div class="find-head">' +
      '<h4>📜 從《史記・刺客列傳》原卷中，點出對應這格漫畫的原句</h4>' +
      (wrong.length ? '<p class="find-hint">' + esc(HELPER) + "提示：" + esc(c.wrongHint) + "</p>" : "") +
      "</div>" +
      '<div class="comic-clauses">' + buttons + "</div>"
    );
  }

  function bottomDockHtml(st, s) {
    var p = prog(st.id);
    if (s === "translate" && sc.foundOrig && !(st.id === "tavern" && S.wine >= WINE_LOCK)) {
      var draft = sc.g.draft != null ? sc.g.draft : (p.passed && sc.review ? p.text : "");
      return (
        '<div class="comic-dock is-input">' +
        '<div class="dock-inner">' +
        '<div class="dock-meta">' +
        '<span class="dock-badge">填入漫畫</span>' +
        '<span class="typed-pill' + (sc.typed ? "" : " bad") + '" id="typed-flag" title="' +
        (sc.typed ? "親手輸入答對得金餅" : "偵測到貼上，清空重打即可恢復金餅") + '">' +
        (sc.typed ? "✍ 親手輸入" : "✋ 貼上不計金餅") + "</span>" +
        (p.misses >= 3 && !sc.review ? '<button class="btn btn-sm btn-text dock-peek" data-act="peek">看對照</button>' : "") +
        "</div>" +
        '<input type="text" class="comic-input" id="answer" maxlength="90" value="' + esc(draft) +
        '" placeholder="' + esc(st.comic.placeholder || "輸入這格漫畫的白話翻譯……") +
        '" autocomplete="off" spellcheck="false"' + (sc.judging ? " disabled" : "") + ">" +
        '<button class="btn btn-seal dock-submit" data-act="submit"' + (sc.judging ? " disabled" : "") + ">" +
        (sc.judging ? "判讀中…" : "填入並判讀") + "</button>" +
        "</div></div>"
      );
    }

    if (s === "done") {
      var u = W.session.user;
      return (
        '<div class="comic-dock is-done">' +
        '<div class="dock-inner dock-actions">' +
        '<button class="btn" data-act="detail">📖 關鍵詞與官方對照</button>' +
        '<button class="btn" data-act="carve">🧱 到此一言</button>' +
        (!p.peeked
          ? (u
            ? '<button class="btn btn-teal" data-act="push">🏮 推上譯牆</button>'
            : '<button class="btn btn-teal" data-act="wendie">🌸 持花瓣文牒推上譯牆</button>')
          : "") +
        '<button class="btn" data-act="retranslate">✎ 重填這格</button>' +
        '<span class="dock-msg" id="push-msg">' + esc(sc.pushMsg || "") + "</span>" +
        '<span class="spacer"></span>' +
        (st.id === "tian"
          ? '<button class="btn btn-seal" data-act="bonus">限時搶答</button><button class="btn" data-act="scroll">打開譯卷</button>'
          : '<button class="btn btn-seal dock-next" data-act="map">回地圖・往下一格 →</button>') +
        "</div></div>"
      );
    }

    var stepLabel = s === "intro" ? "① 進入漫畫情節"
      : s === "game" ? "② 情節互動"
        : s === "choice" ? "② 歷史抉擇"
          : "③ 先從上方《史記》原卷點出對應原句，再於此處填入漫畫翻譯";
    return (
      '<div class="comic-dock is-guide">' +
      '<div class="dock-inner">' +
      '<button class="btn btn-sm" data-act="map">← 回地圖</button>' +
      '<span class="dock-guide-txt">' + esc(st.region) + "（" + esc(st.today) + "）・" + esc(stepLabel) + "</span>" +
      '<span class="spacer"></span>' +
      '<button class="btn btn-sm" data-act="jinnang">小司馬錦囊</button>' +
      "</div></div>"
    );
  }

  function renderScene() {
    var st = D.byId[sc.id];
    var s = step();
    var c = st.comic;
    var bg2 = sc.bg2 || (s === "done" && st.scene2);
    var stageCls = "stage comic-stage";
    if (st.id === "books" || st.id === "tavern") {
      if (S.wine >= WINE_LOCK) stageCls += " sway-hard";
      else if (S.wine >= 2) stageCls += " sway";
    }
    var pov = isPov(st, s);
    if (pov) stageCls += " pov";
    if (s === "done") stageCls += " is-passed";
    if (sc.fx) stageCls += " fx-" + sc.fx;
    sc.fx = null;

    var captionText = (s === "done" && c.afterCaption) ? c.afterCaption : c.narration;

    var stage =
      '<div class="' + stageCls + '" id="stage">' +
      '<div class="bg kb" style="background-image:url(' + st.scene + ')"></div>' +
      (st.scene2 ? '<div class="bg kb next' + (bg2 ? " show" : "") + '" id="bg2" style="background-image:url(' + st.scene2 + ')"></div>' : "") +
      '<div class="speed" id="speed"></div>' +
      '<img class="portrait" src="' + st.portrait + '" alt="' + esc(st.ageLabel) + '的荊軻">' +
      '<div class="comic-caption-box">' +
      '<div class="comic-chapter-tag">' + esc(c.chapter) + '<span>' + esc(st.ageLabel) + "</span></div>" +
      '<p class="comic-narration">' + esc(captionText) + "</p>" +
      "</div>" +
      '<div class="placeplate">' + esc(st.name) + "</div>" +
      (c.sfx && s !== "done" ? '<div class="comic-sfx">' + esc(c.sfx) + "</div>" : "") +
      comicBubbleHtml(st, s) +
      comicVerdictHtml(st, s) +
      (pov ? '<div class="pov-banner">第一人稱・此刻，你就是荊軻</div><div class="pov-vignette"></div>' : "") +
      '<button class="jinnang" data-act="jinnang" title="打開錦囊問小司馬"><img src="' + HELPER_IMG + '" alt=""><span>錦囊</span></button>' +
      overlayStripHtml(st, s, pov) +
      '<div class="dim" id="dim"></div>' +
      "</div>";

    app.innerHTML =
      topbarHtml('<button class="btn btn-sm" data-act="map">← 回地圖</button>') +
      '<main class="comic-page">' +
      '<div class="comic-canvas-shell">' + stage + "</div>" +
      bottomDockHtml(st, s) +
      "</main>";

    if (s === "game") mountGame(st);
    if (s === "translate" && sc.foundOrig && !sc.judging) {
      var input = document.getElementById("answer");
      if (input && !modalRoot.firstChild) {
        input.focus();
        var len = input.value.length;
        try { input.setSelectionRange(len, len); } catch (e) { /* ignore */ }
      }
    }
  }

  function introPanel(st) {
    var lines = INTRO[st.id].map(function (l) { return [l[0], l[1] === "@context" ? st.context : l[1]]; });
    var shown = lines.slice(0, sc.lineIdx + 1);
    var last = shown[shown.length - 1];
    var more = sc.lineIdx < lines.length - 1;
    var extra = "";
    if (st.id === "tavern" && !more) {
      extra = '<button class="btn" data-act="drink">再喝一碗（酒意 +1）</button>';
    }
    return (
      '<div class="overlay-dialog-row">' +
      '<div class="overlay-line-wrap">' + lineHtml(last[0], last[1]) + "</div>" +
      '<div class="overlay-actions">' +
      (more ? '<button class="btn btn-seal" data-act="line">繼續 ▶</button>' : '<button class="btn btn-seal" data-act="next">開始漫畫挑戰 ▶</button>') +
      extra +
      '<button class="btn btn-sm btn-text" data-act="skiptocomic">直接填空 →</button>' +
      "</div></div>"
    );
  }

  function choicePanel(st) {
    var c = st.choice;
    var picked = sc.g.picked || {};
    var real = c.options.filter(function (o) { return o.real; })[0];
    var gotReal = picked[real.t];
    var html = '<div class="overlay-task"><h4>' + esc(c.pin) + "　" + esc(c.prompt) + '</h4><div class="choices choices-inline">' +
      c.options.map(function (o, i) {
        var cls = "choice" + (picked[o.t] ? (o.real ? " real" : " fake") : "");
        return '<button class="' + cls + '" data-choice="' + i + '"' + (gotReal ? " disabled" : "") + ">" + esc(o.t) + "</button>";
      }).join("") + "</div>";
    if (sc.g.last != null) {
      var o = c.options[sc.g.last];
      html += lineHtml(o.real ? NARR : HELPER, o.real ? o.r : o.r + "　這不是史書寫的。再選一次。", o.real ? "ok" : "warn");
    }
    if (gotReal) html += '<div class="row"><button class="btn btn-seal" data-act="next">進入下一幕 ▶</button></div>';
    return html + "</div>";
  }

  function keywordTable(st) {
    var ids = st.cards.concat(st.bonusCard ? [st.bonusCard] : []);
    return '<table class="kw-table"><thead><tr><th>詞</th><th>讀音</th><th>本句意思</th><th>易錯點</th></tr></thead><tbody>' +
      ids.map(function (c) {
        var k = D.CARDS[c];
        return "<tr><td>" + esc(k.w) + speakBtn(k.say || k.w.replace(/（.*）/, ""), k.w) + "</td><td>" + esc(k.py) + "</td><td>" + esc(k.mean) + "</td><td>" + esc(k.note) + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function openDetailModal(st) {
    var p = prog(st.id);
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="關鍵詞與官方對照"><article>' +
      '<header><h2>' + esc(st.comic.chapter) + '・關鍵詞與對照</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      (st.after ? lineHtml(NARR, st.after) : "") +
      (st.afterNote ? lineHtml(HELPER, st.afterNote) : "") +
      '<dl class="ref"><dt>《史記》原句</dt><dd>' + esc(st.original) + speakBtn(st.reading || st.original, "原文") + "</dd>" +
      '<dt>你填入漫畫的翻譯' + (p.peeked ? "（對照過）" : "") + "</dt><dd>" + esc(p.text) + "</dd>" +
      "<dt>參考譯法</dt><dd>" + esc(st.reference) + "</dd>" +
      "<dt>主要字詞要點</dt><dd>" + esc(st.keypoints) + "</dd></dl>" +
      '<div class="task" style="margin-top:.8rem"><h4>關鍵詞卡</h4>' + keywordTable(st) + "</div>" +
      "</article></div>";
    bindClose();
  }

  /* ---------- 到此一言（彈窗不壓縮大漫畫） ---------- */

  function notesHtml(st) {
    var mat = NOTE_MATERIAL[st.id];
    var mine = S.notes[st.id] || "";
    var u = W.session.user;
    var list = sc.notes;
    var cards;
    if (!u) cards = mine ? [{ author: "你", petalStyle: "peach", text: mine, mine: true }] : [];
    else cards = list || [];
    return '<section class="carve-wall mat-' + mat[1] + '">' +
      "<h4>到此一言・刻在" + esc(mat[0]) + "上</h4>" +
      '<p class="carve-ask">走過' + esc(st.name) + "，你覺得這一段的荊軻是個怎樣的人？用一句話評他（" + NOTE_MAX + " 字內）。</p>" +
      '<div class="row"><input class="carve-input" id="note-input" maxlength="' + NOTE_MAX + '" value="' + esc(mine) + '" placeholder="例如：受了辱也不爭，能忍。">' +
      '<button class="btn btn-seal btn-sm" data-act="note">刻上去</button></div>' +
      '<p class="empty" id="note-msg">' + (u ? "刻上去以後，同班或同雅集的人都看得到。" : "沒持文牒只刻在你自己的裝置上；領一張花瓣文牒登入就能讓大家看見。") + "</p>" +
      '<div class="carvings">' + (cards.length
        ? cards.map(function (c) {
          return '<div class="carving' + (c.mine ? " mine" : "") + '"><span class="ct">' + esc(c.text) + '</span><span class="cb">' +
            W.petalIconSvg(c.petalStyle || "peach", 13) + " —— " + esc(c.author) + "</span></div>";
        }).join("")
        : '<p class="empty">' + (u && list === null ? "讀取牆上的刻字……" : "牆上還沒有字。") + "</p>") + "</div></section>";
  }

  function openCarveModal(st) {
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="到此一言"><article>' +
      '<header><h2>到此一言・' + esc(st.name) + '</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      notesHtml(st) +
      "</article></div>";
    bindClose();
    var m = modalRoot.firstChild;
    m.addEventListener("click", function (e) {
      if (e.target.closest('[data-act="note"]')) saveNote();
    });
    m.addEventListener("keydown", function (e) {
      if (e.target && e.target.id === "note-input" && e.key === "Enter" && !e.isComposing) saveNote();
    });
    loadNotes(st);
  }

  function loadNotes(st) {
    if (!W.session.user || sc.notes !== null) return;
    var id = sc.id;
    W.notes(st.id).then(function (r) {
      if (!sc || sc.id !== id) return;
      sc.notes = r.ok ? r.notes : [];
      var wall = modalRoot.querySelector(".carve-wall");
      if (wall) wall.outerHTML = notesHtml(st);
    });
  }

  function saveNote() {
    var st = D.byId[sc.id];
    var input = document.getElementById("note-input");
    if (!input) return;
    var text = input.value.trim();
    var msg = document.getElementById("note-msg");
    if (!text) { if (msg) msg.textContent = "先寫一句再刻。"; return; }
    S.notes[st.id] = text;
    save();
    if (!W.session.user) {
      var wall = modalRoot.querySelector(".carve-wall");
      if (wall) wall.outerHTML = notesHtml(st);
      return;
    }
    if (msg) msg.textContent = "刻字中……";
    W.postNote(st.id, text).then(function (r) {
      if (!r.ok) { if (msg) msg.textContent = r.error; return; }
      sc.notes = null;
      loadNotes(st);
    });
  }

  /* ---------- 小遊戲（浮貼於大漫畫下方，不壓縮圖畫） ---------- */

  function gamePanel(st) {
    var g = st.game;
    var html = '<div class="overlay-task"><h4>' + esc(g.prompt) + "</h4>";
    if (g.type === "pitch" || g.type === "quiz") {
      html += '<div class="choices choices-inline">' + g.options.map(function (o, i) {
        return '<button class="choice" data-pick="' + i + '"' + (sc.g.done ? " disabled" : "") + ">" + esc(o.t) + "</button>";
      }).join("") + "</div>";
      if (sc.g.last != null) {
        var o = g.options[sc.g.last];
        html += lineHtml(g.type === "pitch" ? "衛元君" : o.ok ? "燕人" : HELPER, o.r, g.type === "quiz" && !o.ok ? "warn" : "");
      }
      if (sc.g.done && g.outro) html += lineHtml(HELPER, g.outro);
    } else if (g.type === "stare") {
      html += '<div class="meter"><i id="stare-meter"></i></div>' +
        '<div class="row"><button class="btn btn-seal hold-btn" id="hold"' + (sc.g.done ? " disabled" : "") + ">按住・迎著他的眼睛</button>" +
        '<span class="empty" id="stare-msg">' + (sc.g.done ? "你沒有移開。他也沒有。" : "按住不放，約三秒。") + "</span></div>";
    } else if (g.type === "zhu") {
      html += '<div class="zhu-track" id="zhu"><div class="zhu-target"></div></div>' +
        '<div class="row"><button class="btn btn-seal" id="zhu-hit" disabled>和（空白鍵）</button>' +
        '<button class="btn" id="zhu-start"' + (sc.g.done ? " disabled" : "") + ">" + (sc.g.tries ? "再擊一次" : "擊筑") + "</button>" +
        '<span class="empty" id="zhu-msg">' + (sc.g.done ? "相樂也。" : "要和上 " + ZHU_NEED + " / " + ZHU_NOTES + " 拍。") + "</span></div>";
    } else if (g.type === "turn") {
      var on = sc.g.on || [];
      html += '<div class="tokens">' + g.tokens.map(function (t, i) {
        return '<button class="token' + (on.indexOf(i) !== -1 ? " on" : "") + '" data-token="' + i + '"' + (sc.g.done ? " disabled" : "") + ">" + esc(t) + "</button>";
      }).join("") + "</div>";
      if (sc.g.msg) html += lineHtml(sc.g.msg[0], sc.g.msg[1], sc.g.msg[2]);
    } else if (g.type === "ledger") {
      var mine = D.stations.filter(function (s) { return s.id !== "tian" && passed(s.id); });
      html += '<div class="ledger">' + mine.map(function (s, i) {
        return '<div style="animation-delay:' + i * 0.45 + 's">' + esc(s.ageLabel) + "・" + esc(s.name) + "：" + esc(prog(s.id).text) + "</div>";
      }).join("") + "</div>" +
        lineHtml("田光", "從衛到燕，十年。你自己的譯文裡，早已寫出他是怎樣的人。");
      sc.g.done = true;
    }
    if (sc.g.done) {
      html += '<div class="row"><span class="empty">得到字卡：' + st.cards.map(function (c) { return "「" + esc(D.CARDS[c].w) + "」"; }).join("") +
        '</span><span class="grow"></span><button class="btn btn-seal" data-act="next">進入漫畫填空 ▶</button></div>';
    }
    return html + "</div>";
  }

  function finishGame(st) {
    sc.g.done = true;
    giveCards(st.cards);
    award(st.id + ":game", 1);
    save();
    renderScene();
  }

  function mountGame(st) {
    var g = st.game;
    if (g.type === "ledger" && sc.g.done && !sc.g.given) {
      sc.g.given = true;
      giveCards(st.cards);
      save();
    }
    if (g.type === "stare" && !sc.g.done) mountStare(st);
    if (g.type === "zhu" && !sc.g.done) mountZhu(st);
  }

  function mountStare(st) {
    var btn = document.getElementById("hold");
    var meter = document.getElementById("stare-meter");
    var msg = document.getElementById("stare-msg");
    var speed = document.getElementById("speed");
    var level = 0, holding = false, raf = 0, last = 0;
    function tick(ts) {
      var dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      level += holding ? dt / 3 : -dt / 1.5;
      level = Math.max(0, level);
      meter.style.width = Math.min(100, level * 100) + "%";
      if (level >= 1) {
        speed.classList.remove("on");
        return finishGame(st);
      }
      if (!holding && level === 0) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
    }
    function down(e) {
      e.preventDefault();
      holding = true;
      speed.classList.add("on");
      msg.textContent = "蓋聶的眼睛壓過來……";
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    function up() {
      if (!holding) return;
      holding = false;
      speed.classList.remove("on");
      if (level < 1) msg.textContent = "你移開了。蓋聶：「看一眼？你再看我的眼睛。」";
    }
    btn.addEventListener("pointerdown", down);
    btn.addEventListener("pointerup", up);
    btn.addEventListener("pointerleave", up);
    btn.addEventListener("pointercancel", up);
    btn.addEventListener("keydown", function (e) { if ((e.key === " " || e.key === "Enter") && !e.repeat) down(e); });
    btn.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") up(); });
  }

  function mountZhu(st) {
    var track = document.getElementById("zhu");
    var hitBtn = document.getElementById("zhu-hit");
    var startBtn = document.getElementById("zhu-start");
    var msg = document.getElementById("zhu-msg");
    var TRAVEL = 2.2, GAP = 0.85, TARGET = 72, WINDOW = 7;
    var notes = [], t0 = 0, raf = 0, hits = 0, running = false;

    function begin() {
      running = true;
      hits = 0;
      sc.g.tries = (sc.g.tries || 0) + 1;
      startBtn.disabled = true;
      hitBtn.disabled = false;
      hitBtn.focus();
      track.querySelectorAll(".zhu-note").forEach(function (n) { n.remove(); });
      notes = [];
      for (var i = 0; i < ZHU_NOTES; i++) {
        var el = document.createElement("span");
        el.className = "zhu-note";
        el.style.left = "-5%";
        track.appendChild(el);
        notes.push({ el: el, start: i * GAP, state: "live" });
      }
      t0 = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function pos(n, now) { return ((now - t0) / 1000 - n.start) / TRAVEL * 100; }
    function frame(now) {
      var alive = false;
      notes.forEach(function (n) {
        var x = pos(n, now);
        n.el.style.left = x + "%";
        if (n.state === "live" && x > TARGET + WINDOW) { n.state = "miss"; n.el.classList.add("miss"); }
        if (x < 105) alive = true;
      });
      msg.textContent = "和上 " + hits + " 拍（要 " + ZHU_NEED + "）";
      if (alive) raf = requestAnimationFrame(frame);
      else end();
    }
    function hit() {
      if (!running) return;
      var now = performance.now();
      var best = null, bestD = WINDOW;
      notes.forEach(function (n) {
        if (n.state !== "live") return;
        var d = Math.abs(pos(n, now) - TARGET);
        if (d <= bestD) { bestD = d; best = n; }
      });
      if (best) { best.state = "hit"; best.el.classList.add("hit"); hits += 1; }
    }
    function end() {
      running = false;
      hitBtn.disabled = true;
      cancelAnimationFrame(raf);
      if (hits >= ZHU_NEED) {
        msg.textContent = "相樂也。";
        playWeepShift(st);
      } else {
        msg.textContent = "只和上 " + hits + " 拍。高漸離笑：「再來！」";
        startBtn.disabled = false;
      }
    }
    startBtn.addEventListener("click", begin);
    hitBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); hit(); });
    hitBtn.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); hit(); } });
    document.addEventListener("keydown", function onSpace(e) {
      if (!document.body.contains(hitBtn)) return document.removeEventListener("keydown", onSpace);
      if (e.key === " " && document.activeElement !== hitBtn) { e.preventDefault(); hit(); }
    });
  }

  function playWeepShift(st) {
    var dim = document.getElementById("dim");
    if (dim) dim.classList.add("on");
    setTimeout(function () {
      sc.bg2 = true;
      var bg2 = document.getElementById("bg2");
      if (bg2) bg2.classList.add("show");
      if (dim) dim.classList.remove("on");
      setTimeout(function () { finishGame(st); }, 900);
    }, 1800);
  }

  /* ---------- 步驟一：找原句 ---------- */

  function pickOriginalClause(idx) {
    var st = D.byId[sc.id];
    if (idx === st.comic.answer) {
      sc.foundOrig = true;
      sc.verdict = null;
      if (!sc.wrongClauses.length) award(st.id + ":find", 1);
      sc.fx = "found";
    } else {
      if (sc.wrongClauses.indexOf(idx) === -1) sc.wrongClauses.push(idx);
      sc.fx = "shake";
    }
    renderScene();
  }

  /* ---------- 步驟二：漫畫填空翻譯 ＋ DeepSeek 二元評分（通過／不通過） ---------- */

  function watchTyping(e) {
    if (!e.target || e.target.id !== "answer" || !sc) return;
    var t = e.inputType || "";
    var bulk = t === "insertText" && !e.isComposing && e.data && e.data.length > 4;
    if (/^insertFrom(Paste|Drop|Yank|PasteAsQuotation)$/.test(t) || t === "insertReplacementText" || bulk) markPasted();
  }
  function markPasted() {
    if (!sc.typed) return;
    sc.typed = false;
    var flag = document.getElementById("typed-flag");
    if (flag) {
      flag.className = "typed-pill bad";
      flag.textContent = "✋ 貼上不計金餅";
    }
  }
  app.addEventListener("beforeinput", watchTyping);
  app.addEventListener("paste", function (e) { if (e.target && e.target.id === "answer" && sc) markPasted(); });
  app.addEventListener("drop", function (e) { if (e.target && e.target.id === "answer" && sc) markPasted(); });
  app.addEventListener("input", function (e) {
    if (!e.target || e.target.id !== "answer" || !sc) return;
    sc.g.draft = e.target.value;
    var live = document.getElementById("comic-live-text");
    if (live) {
      var st = D.byId[sc.id];
      var val = e.target.value;
      var box = live.closest(".cb-fill-box");
      if (val && val.trim()) {
        live.textContent = val;
        if (box) box.classList.add("live");
      } else {
        live.innerHTML = '<span class="cb-placeholder">' + esc(st.comic.fillPrompt) + "</span>";
        if (box) box.classList.remove("live");
      }
    }
    if (!e.target.value.trim() && !sc.typed) {
      sc.typed = true;
      var flag = document.getElementById("typed-flag");
      if (flag) {
        flag.className = "typed-pill";
        flag.textContent = "✍ 親手輸入";
      }
    }
  });

  function postJsonWithTimeout(url, body, ms) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 12000) : 0;
    return fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

function cleanHint(text) {
    var s = String(text || "").trim();
    if (s.indexOf("」") !== -1 && (s.indexOf("「") === -1 || s.indexOf("」") < s.indexOf("「"))) {
      s = "「" + s;
    }
    return s;
  }

  function judgeWithDeepSeek(st, answer) {
    var payload = {
      original: st.original,
      reference: st.reference,
      keypoints: st.keypoints,
      comicSetup: st.comic.narration + "（說話者：" + st.comic.bubbleSpeaker + "）",
      answer: answer
    };

    return postJsonWithTimeout(JUDGE_PAGES_URL, payload, 12000)
      .then(function (d) {
        if (!d || typeof d.pass !== "boolean") throw new Error("bad_pages_response");
        return { pass: d.pass, hint: cleanHint(d.hint) };
      })
      .catch(function () {
        return postJsonWithTimeout(JUDGE_WORKER_BASE + "/jing-qing/judge", payload, 12000)
          .then(function (d) {
            if (!d || typeof d.pass !== "boolean") throw new Error("bad_worker_response");
            return { pass: d.pass, hint: cleanHint(d.hint) };
          });
      })
      .catch(function () {
        return postJsonWithTimeout(JUDGE_WORKER_BASE + "/rushi/judge", {
          original: st.original,
          reference: st.reference,
          answer: answer
        }, 12000).then(function (d) {
          if (!d || (typeof d.ok !== "boolean" && typeof d.score !== "number" && typeof d.pass !== "boolean")) throw new Error("bad_rushi_response");
          var reply = String(d.reply || d.hint || "");
          var pass = Boolean(d.pass === true || d.ok || /意思差不多|大致正確|意思對/.test(reply) || (typeof d.score === "number" && d.score >= 45));
          return { pass: pass, hint: cleanHint(pass && !d.ok && d.pass !== true ? "意思差不多，這句通過。" : reply) };
        });
      })
      .catch(function () {
        /* 僅在完全斷網時才退回本機關鍵詞判讀，仍只分通過／不通過 */
        var r = G.grade(st, answer);
        if (r.ok) return { pass: true, hint: "主要字詞意思到位，句子符合情節！" };
        var reply = r.reason === "reject"
          ? st.replies.reject
          : (st.replies[r.senseId] || [HELPER, "主要字詞意思還差一點，再看一次發光的字！"]);
        return { pass: false, hint: reply[1] };
      });
  }

  function submitAnswer() {
    if (!sc || sc.judging) return;
    var st = D.byId[sc.id];
    var box = document.getElementById("answer");
    if (!box) return;
    var text = box.value.trim();
    sc.g.draft = box.value;

    /* 空白與原封不動照抄原文直接即時擋下，不必浪費 API 呼叫 */
    var normText = G.norm(text);
    if (!normText) {
      sc.verdict = { pass: false, hint: "漫畫框還是空的喔，先寫一句白話翻譯！" };
      sc.fx = "shake";
      renderScene();
      return;
    }
    var origNorm = G.norm(st.original);
    if (origNorm && normText.indexOf(origNorm) !== -1) {
      sc.verdict = { pass: false, hint: "這還是文言原文，請用你自己的白話翻進漫畫！" };
      sc.fx = "shake";
      renderScene();
      return;
    }

    sc.judging = true;
    sc.verdict = null;
    renderScene();

    var targetId = sc.id;
    judgeWithDeepSeek(st, text).then(function (res) {
      if (!sc || sc.id !== targetId || step() !== "translate") return;
      sc.judging = false;
      var p = prog(st.id);
      if (res.pass) {
        var firstTry = !p.passed && p.misses === 0;
        p.passed = true;
        p.text = text;
        p.peeked = false;
        p.misses = 0;
        sc.verdict = {
          pass: true,
          hint: res.hint || "主要字詞意思到位，這格漫畫很有畫面感！"
        };
        if (sc.typed) award(st.id + ":tr", st.coins + (firstTry ? 1 : 0));
        else say(HELPER, "這格漫畫通過了，可是是貼上的，金餅不算。");
        save();
        if (sc.review) {
          sc.steps = ["done"];
          sc.i = 0;
          sc.fx = "pass";
          return renderScene();
        }
        sc.fx = "pass";
        return advance();
      }

      if (!p.passed) p.misses += 1;
      sc.guessCredit = true;
      save();
      sc.verdict = {
        pass: false,
        hint: res.hint || st.hints[Math.min(Math.max(0, p.misses - 1), st.hints.length - 1)]
      };
      sc.fx = "shake";
      renderScene();
    });
  }

  /* ---------- 錦囊 ---------- */

  function askWord(cid) {
    var k = D.CARDS[cid];
    var box = document.getElementById("answer");
    if (box) sc.g.draft = box.value;
    if (hasCard(cid)) {
      if (!passed(sc.id)) addMistake(cid);
      save();
      sc.gloss = "<b>" + esc(k.w) + "</b>（" + esc(k.py) + "）：" + esc(k.mean) + "。" + esc(k.note) + "。";
    } else if (sc.asks < FREE_ASKS) {
      addMistake(cid);
      sc.asks += 1;
      giveCards([cid]);
      save();
      sc.gloss = "小司馬：「" + esc(k.w) + "」在這句是「" + esc(k.mean) + "」。整句由你自己填進漫畫！";
    } else if (coins() > 0) {
      addMistake(cid);
      sc.asks += 1;
      S.spent += 1;
      giveCards([cid]);
      save();
      sc.gloss = "小司馬（收下 1 枚金餅）：「" + esc(k.w) + "」在這句是「" + esc(k.mean) + "」。";
    } else if (sc.guessCredit) {
      addMistake(cid);
      sc.guessCredit = false;
      sc.asks += 1;
      giveCards([cid]);
      save();
      sc.gloss = "小司馬：你試過了，這個我免費說：「" + esc(k.w) + "」在這句是「" + esc(k.mean) + "」。";
    } else {
      sc.gloss = "小司馬：你身上沒有金餅了。先猜一次送出看看，不通過我再免費告訴你一個字！";
    }
    renderScene();
  }

  function openJinnang() {
    var st = D.byId[sc.id];
    var s = step();
    var words = st.glow.map(function (g) {
      var have = hasCard(g[1]);
      return '<button class="wcard' + (have ? "" : " locked") + '" data-jword="' + g[1] + '">' + esc(g[0]) +
        "<small>" + (have ? esc(D.CARDS[g[1]].mean) : "點一下問") + "</small></button>";
    }).join("");
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="錦囊"><article class="jinnang-box">' +
      '<header><h2>錦囊・小司馬</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div class="jn-head"><img src="' + HELPER_IMG + '" alt=""><p>我是年輕的司馬遷。走遍天下打聽故事，錦囊裡裝著我記下的字義和背景。<br>' +
      "這一站前 " + FREE_ASKS + " 次問字免費，之後一次 1 枚金餅。你現在有 <b>" + coins() + "</b> 枚。</p></div>" +
      '<h4>當時的背景</h4><p class="jn-bg">' + esc(st.bg) + "</p>" +
      ((s === "translate" && sc.foundOrig) || s === "done" ? '<h4>這句的難字</h4><div class="card-row">' + words + "</div>" : "") +
      '<p class="gloss" id="jn-gloss"' + (sc.gloss ? "" : " hidden") + ">" + (sc.gloss || "") + "</p>" +
      "</article></div>";
    var m = modalRoot.firstChild;
    bindClose();
    m.addEventListener("click", function (e) {
      var b = e.target.closest("[data-jword]");
      if (!b) return;
      askWord(b.getAttribute("data-jword"));
      openJinnang();
    });
  }

  /* ---------- 限時搶答 ---------- */

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function openBonus() {
    if (!allPassed()) {
      say(HELPER, "七格漫畫都通過，限時搶答才會開。");
      return renderMap();
    }
    var pool = [];
    D.stations.forEach(function (st) {
      st.cards.forEach(function (c) { pool.push({ c: c, st: st }); });
    });
    var miss = mistakeIds();
    var first = [];
    miss.forEach(function (c) {
      var hit = pool.filter(function (q) { return q.c === c; })[0];
      if (hit && first.length < Math.ceil(BONUS_QUESTIONS / 2)) first.push(hit);
    });
    var rest = shuffle(pool.filter(function (q) { return first.indexOf(q) === -1; }));
    var qs = shuffle(first.concat(rest.slice(0, BONUS_QUESTIONS - first.length))).map(function (q) {
      var others = shuffle(Object.keys(D.CARDS).filter(function (k) { return D.CARDS[k].mean !== D.CARDS[q.c].mean; })).slice(0, 3);
      return { c: q.c, st: q.st, options: shuffle([q.c].concat(others)) };
    });
    var b = { i: 0, right: 0, left: BONUS_SECONDS, timer: 0, answered: null };
    var firstRun = S.bonusBest == null;

    function frame() {
      var q = qs[b.i];
      var k = D.CARDS[q.c];
      var sentence = esc(q.st.original).split(esc(k.w.replace(/（.*）/, ""))).join("<mark>" + esc(k.w.replace(/（.*）/, "")) + "</mark>");
      modalRoot.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" aria-label="限時搶答"><article class="bonus">' +
        "<header><h2>限時搶答・第 " + (b.i + 1) + " / " + qs.length + ' 題</h2><button class="btn btn-text" data-close>離開</button></header>' +
        '<div class="bonus-timer"><i id="bonus-bar" style="width:' + (b.left / BONUS_SECONDS) * 100 + '%"></i></div>' +
        '<p class="empty">' + esc(q.st.name) + "・" + esc(q.st.ageLabel) + (S.mistakes[q.c] ? '・<span class="miss-tag">錯題本</span>' : "") + "</p>" +
        '<p class="original">' + sentence + speakBtn(q.st.reading || q.st.original) + "</p>" +
        "<h4>「" + esc(k.w) + "」在這句是什麼意思？</h4>" +
        '<div class="choices">' + q.options.map(function (o) {
          var cls = "choice";
          if (b.answered) {
            if (o === q.c) cls += " real";
            else if (o === b.answered) cls += " fake";
          }
          return '<button class="' + cls + '" data-bopt="' + o + '"' + (b.answered ? " disabled" : "") + ">" + esc(D.CARDS[o].mean) + "</button>";
        }).join("") + "</div>" +
        (b.answered ? '<p class="gloss">' + esc(k.w) + "（" + esc(k.py) + "）：" + esc(k.note) + '</p><div class="row"><button class="btn btn-seal" data-bnext>' + (b.i + 1 < qs.length ? "下一題" : "看成績") + "</button></div>" : "") +
        '<p class="empty">答對 ' + b.right + " 題" + (firstRun ? "・第一次挑戰每題答對得 1 枚金餅" : "・重玩不再給金餅") + "</p>" +
        "</article></div>";
      var m = modalRoot.firstChild;
      m.querySelector("[data-close]").addEventListener("click", function () { clearInterval(b.timer); modalRoot.innerHTML = ""; rerender(); });
      m.addEventListener("click", function (e) {
        var o = e.target.closest("[data-bopt]");
        if (o && !b.answered) return answer(o.getAttribute("data-bopt"));
        if (e.target.closest("[data-bnext]")) {
          b.i += 1;
          if (b.i >= qs.length) return finish();
          b.answered = null;
          b.left = BONUS_SECONDS;
          start();
        }
      });
    }
    function start() {
      frame();
      clearInterval(b.timer);
      b.timer = setInterval(function () {
        b.left -= 0.1;
        var bar = document.getElementById("bonus-bar");
        if (bar) bar.style.width = Math.max(0, (b.left / BONUS_SECONDS) * 100) + "%";
        if (b.left <= 0) answer("__timeout__");
      }, 100);
    }
    function answer(o) {
      clearInterval(b.timer);
      b.answered = o;
      if (o === qs[b.i].c) { b.right += 1; clearMistake(o); }
      else addMistake(qs[b.i].c);
      save();
      frame();
    }
    function finish() {
      var got = 0;
      if (firstRun) got = award("bonus", b.right);
      S.bonusBest = Math.max(S.bonusBest || 0, b.right);
      save();
      modalRoot.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true"><article class="bonus" style="text-align:center">' +
        '<div class="years">答對 ' + b.right + " / " + qs.length + "</div>" +
        "<p>" + (firstRun ? "得到 " + got + " 枚金餅。" : "最佳成績：" + S.bonusBest + " 題。") + "你現在共有 " + coins() + " 枚金餅。</p>" +
        '<div class="row" style="justify-content:center"><button class="btn" data-again>再來一輪</button><button class="btn btn-seal" data-close>收起</button></div>' +
        "</article></div>";
      var m = modalRoot.firstChild;
      m.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; rerender(); });
      m.querySelector("[data-again]").addEventListener("click", openBonus);
    }
    start();
  }

  /* ---------- 譯簿、譯卷 ---------- */

  function openBook() {
    var items = D.stations.map(function (st) {
      var p = S.progress[st.id];
      var status = p && p.passed ? (p.peeked ? '<span class="status peek">對照過</span>' : '<span class="status pass">通過</span>') : '<span class="status">未通過</span>';
      var html = '<div class="book-item"><h4>' + st.order + "・" + esc(st.name) + " <small>" + esc(st.region) + "（" + esc(st.today) + "）・荊軻" + esc(st.ageLabel) + "</small>" + status + "</h4>" +
        '<p class="quote" style="margin:.2rem 0">' + esc(st.original) + "</p>";
      if (p && p.passed) {
        html += '<dl class="ref"><dt>你的漫畫翻譯</dt><dd>' + esc(p.text) + "</dd><dt>參考譯法</dt><dd>" + esc(st.reference) + "</dd>" +
          (S.notes[st.id] ? "<dt>到此一言</dt><dd>" + esc(S.notes[st.id]) + "</dd>" : "") + "</dl>" +
          '<div style="margin-top:.5rem">' + keywordTable(st) + "</div>";
      }
      return html + "</div>";
    }).join("");
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="譯簿"><article><header><h2>譯簿</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<p class="empty">參考譯法與關鍵詞卡要等你通過那一格漫畫才打開。金餅：' + coins() + " 枚。</p>" + mistakesHtml() + items + "</article></div>";
    bindClose();
  }

  function mistakesHtml() {
    var ids = mistakeIds();
    return '<section class="mistake-book"><h4>錯題本 <small>問過錦囊、搶答答錯、看過對照的字詞；限時搶答會優先出，答對一次就減一</small></h4>' +
      (ids.length
        ? '<table class="kw-table"><tbody>' + ids.map(function (c) {
          var k = D.CARDS[c];
          return "<tr><td>" + esc(k.w) + speakBtn(k.say || k.w.replace(/（.*）/, ""), k.w) + "</td><td>" + esc(k.py) + "</td><td>" + esc(k.mean) + "</td><td>" + esc(k.note) + '</td><td class="miss-n">×' + S.mistakes[c] + "</td></tr>";
        }).join("") + "</tbody></table>"
        : '<p class="empty">目前沒有錯題。</p>') + "</section>";
  }

  function openScroll() {
    var u = W.session.user;
    var lines = D.stations.map(function (st) {
      var p = S.progress[st.id];
      return "<li>" + esc(p && p.passed ? p.text : "（還沒填）") + '<span class="age">' + esc(st.ageLabel) + "・" + esc(st.name) + "</span>" +
        (S.notes[st.id] ? '<div class="note-line">評：' + esc(S.notes[st.id]) + "</div>" : "") + "</li>";
    }).join("");
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="譯卷"><article><header><h2>譯卷</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div class="scroll-sheet"><h3>荊軻小傳' + (u ? "・" + esc(u.handle || u.name) + "譯" : "") + "</h3><ol>" + lines + "</ol>" +
      '<p style="margin:.8rem 0 0;color:#7a6a4f">金餅 ' + coins() + " 枚" + (S.bonusBest != null ? "・限時搶答最佳 " + S.bonusBest + " 題" : "") + "。易水以後的風，是下一卷。</p></div>" +
      '<div class="row no-print" style="margin-top:.8rem"><button class="btn" data-print>列印／存成 PDF</button>' +
      (u ? '<button class="btn btn-teal" data-pushall>全部推上譯牆</button>' : '<button class="btn btn-teal" data-loginwall>持花瓣文牒推上譯牆</button>') +
      '<span class="empty" id="scroll-msg"></span></div></article></div>';
    bindClose();
    var m = modalRoot.firstChild;
    m.querySelector("[data-print]").addEventListener("click", function () { window.print(); });
    var all = m.querySelector("[data-pushall]");
    if (all) all.addEventListener("click", function () {
      var ids = D.order.filter(function (id) { return passed(id) && !prog(id).peeked; });
      var msg = m.querySelector("#scroll-msg");
      all.disabled = true;
      var ok = 0, fail = [];
      ids.reduce(function (pr, id) {
        return pr.then(function () {
          return W.push(id, prog(id).text).then(function (r) { if (r.ok) ok += 1; else fail.push(D.byId[id].name + "：" + r.error); });
        });
      }, Promise.resolve()).then(function () {
        msg.textContent = "推上 " + ok + " 句。" + (fail.length ? "沒推上：" + fail.join("；") : "");
        all.disabled = false;
      });
    });
    var lw = m.querySelector("[data-loginwall]");
    if (lw) lw.addEventListener("click", function () {
      W.openWendie(modalRoot, { getStats: getStats, onDone: openScroll });
    });
  }

  function bindClose() {
    var m = modalRoot.firstChild;
    m.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; if (view === "scene") renderScene(); });
    m.addEventListener("click", function (e) { if (e.target === m) { modalRoot.innerHTML = ""; if (view === "scene") renderScene(); } });
  }

  function openWall(pid) {
    W.openWall(modalRoot, {
      data: D,
      pid: pid,
      getLocal: function (id) { return S.progress[id] || null; }
    });
  }

  function openWendieModal() {
    W.openWendie(modalRoot, {
      getStats: getStats,
      onDone: rerender
    });
  }

  function rerender() {
    if (view === "cover") renderCover();
    else if (view === "map") renderMap();
    else renderScene();
  }

  /* ---------- 事件 ---------- */

  app.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t) return;
    var act = t.getAttribute("data-act");
    if (t.hasAttribute("data-go")) {
      var id = t.getAttribute("data-go");
      var p = stationPos(id);
      walkTo({ x: p.x, y: p.y + 2 }, function () { if (id === "tea") updatePrompt(); else tryEnter(id); });
      return;
    }
    if (t.hasAttribute("data-enter")) return tryEnter(t.getAttribute("data-enter"));
    if (t.hasAttribute("data-word")) return askWord(t.getAttribute("data-word"));
    if (t.hasAttribute("data-orig-clause")) return pickOriginalClause(Number(t.getAttribute("data-orig-clause")));
    if (t.hasAttribute("data-pick")) {
      var st = D.byId[sc.id];
      var i = Number(t.getAttribute("data-pick"));
      sc.g.last = i;
      if (st.game.type === "pitch" || st.game.options[i].ok) return finishGame(st);
      sc.g.missed = true;
      return renderScene();
    }
    if (t.hasAttribute("data-choice")) {
      var cst = D.byId[sc.id];
      var ci = Number(t.getAttribute("data-choice"));
      var opt = cst.choice.options[ci];
      sc.g.picked = sc.g.picked || {};
      if (opt.real && Object.keys(sc.g.picked).length === 0) award(cst.id + ":choice", 1);
      sc.g.picked[opt.t] = true;
      sc.g.last = ci;
      if (opt.real && cst.bonusCard) giveCards([cst.bonusCard]);
      if (opt.real && cst.scene2) sc.bg2 = true;
      if (!opt.real) sc.fx = "shake";
      save();
      return renderScene();
    }
    if (t.hasAttribute("data-token")) {
      var tst = D.byId[sc.id];
      var ti = Number(t.getAttribute("data-token"));
      var word = tst.game.tokens[ti];
      sc.g.on = sc.g.on || [];
      if (tst.game.answer.indexOf(word) !== -1) {
        if (sc.g.on.indexOf(ti) === -1) sc.g.on.push(ti);
        sc.g.msg = word === "雖"
          ? ["書販", "「雖」：雖然。前半說的是市上的他。", "ok"]
          : ["書販", "「然」：但是。後半才是他這個人。", "ok"];
        if (sc.g.on.length === tst.game.answer.length) return finishGame(tst);
      } else {
        sc.g.msg = [HELPER, "「" + word + "」不是轉彎的地方。找把前後兩半分開的字。", "warn"];
      }
      return renderScene();
    }
    switch (act) {
      case "start":
        S.started = true;
        save();
        return renderMap();
      case "reset":
        if (!confirm("從頭再來？譯簿、字卡、金餅都會清掉（已推上譯牆的不受影響）。")) return;
        S = fresh();
        S.started = true;
        save();
        return renderMap();
      case "cover": return renderCover();
      case "map": return renderMap();
      case "book": return openBook();
      case "wall": return openWall(sc && view === "scene" ? sc.id : null);
      case "scroll": return openScroll();
      case "bonus": return openBonus();
      case "jinnang": return openJinnang();
      case "wendie": return openWendieModal();
      case "line":
        sc.lineIdx += 1;
        return renderScene();
      case "next": return advance();
      case "skiptocomic": {
        var trIdx = sc.steps.indexOf("translate");
        if (trIdx !== -1) {
          sc.i = trIdx;
          sc.g = {};
          sc.gloss = null;
          sc.verdict = null;
          sc.foundOrig = false;
          sc.wrongClauses = [];
          sc.typed = true;
          return renderScene();
        }
        return advance();
      }
      case "refind":
        sc.foundOrig = false;
        sc.wrongClauses = [];
        sc.verdict = null;
        return renderScene();
      case "drink":
        S.wine = Math.min(WINE_LOCK + 1, S.wine + 1);
        save();
        sc.lineIdx = INTRO.tavern.length - 1;
        return renderScene();
      case "submit": return submitAnswer();
      case "detail": return openDetailModal(D.byId[sc.id]);
      case "carve": return openCarveModal(D.byId[sc.id]);
      case "peek": {
        var pst = D.byId[sc.id];
        var pp = prog(pst.id);
        pp.passed = true;
        pp.peeked = true;
        pp.text = pst.reference;
        pst.cards.forEach(addMistake);
        save();
        sc.verdict = { pass: true, hint: "已對照參考譯法（這格不計金餅，可隨時點「重填這格」自己再翻一次）。" };
        return advance();
      }
      case "retranslate":
        sc.steps = ["translate"];
        sc.i = 0;
        sc.review = true;
        sc.foundOrig = true;
        sc.verdict = null;
        sc.judging = false;
        sc.g = { draft: prog(sc.id).text || "" };
        sc.typed = true;
        return renderScene();
      case "note": return saveNote();
      case "push": {
        var msg = document.getElementById("push-msg");
        t.disabled = true;
        W.push(sc.id, prog(sc.id).text).then(function (r) {
          t.disabled = false;
          sc.pushMsg = r.ok ? "已推上譯牆！" : r.error;
          if (msg) msg.textContent = sc.pushMsg;
        });
        return;
      }
      case "tea": return drinkTea();
    }
  });

  app.addEventListener("keydown", function (e) {
    if (e.target && e.target.id === "answer" && e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      submitAnswer();
    }
  });

  document.addEventListener("click", function (e) {
    var sp = e.target.closest("[data-speak]");
    if (!sp) return;
    e.stopPropagation();
    speak(sp.getAttribute("data-speak"));
  }, true);

  modalRoot.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]");
    if (t && t.getAttribute("data-act") === "wendie") openWendieModal();
  });

  W.onSession(function () {
    if (sc) sc.notes = null;
    lastSync = "";
    scheduleSync();
    if (!modalRoot.firstChild || view === "cover") rerender();
  });
  W.refreshSession();
  renderCover();
})();
