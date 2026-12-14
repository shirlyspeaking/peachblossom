(function () {
  "use strict";

  var D = window.JingqingData;
  var G = window.JingqingGrade;
  var W = window.JingqingWall;
  var KEY = "jingqing.v1";
  var START_POS = { x: 14, y: 84 };
  var FREE_ASKS = 3;
  var WINE_LOCK = 3;
  var ZHU_NOTES = 8;
  var ZHU_NEED = 5;

  var app = document.getElementById("app");
  var modalRoot = document.getElementById("modal-root");

  var INTRO = {
    wei: [
      ["宋意", "燈點上了。荊卿，從衛說起吧。那年你快三十，巷口的人都叫你慶卿。"],
      ["太史公", "@context"],
      ["宋意", "你帶著一卷竹簡、一把劍，去見衛元君。"]
    ],
    yuci: [
      ["宋意", "兩年後，你換上短褐，背著斗笠，一路游到榆次。"],
      ["太史公", "@context"],
      ["宋意", "論劍論到一半，蓋聶不說話了。他只是看著你。"]
    ],
    handan: [
      ["宋意", "又過兩年，邯鄲。你留起了短鬚，袍子也舊了。"],
      ["太史公", "@context"],
      ["宋意", "博局上兩枚棋子擠在同一條路上。魯句踐拍桌站起來。"]
    ],
    gate: [
      ["宋意", "邯鄲之後往北走。到薊城的時候，你已經三十好幾，披著北地的厚斗篷。"],
      ["太史公", "@context"],
      ["宋意", "城門口的人在喊你。聽聽他們喊什麼。"]
    ],
    tavern: [
      ["宋意", "在燕住久了，你有了兩個朋友：一個殺狗的，一個擊築的。"],
      ["太史公", "@context"],
      ["高漸離", "來，喝了這碗，我擊築，你來和。"]
    ],
    books: [
      ["宋意", "市上的人只看見你喝酒。可是酒散了，你常常一個人走到書攤前。"],
      ["書販", "客人又來了？還是那一卷？"],
      ["太史公", "@context"]
    ],
    tian: [
      ["宋意", "子時了。你快四十，鬢角見白。田光先生的門開著。"],
      ["太史公", "@context"],
      ["田光", "這幾夜你譯的句子，我都看過了。"]
    ]
  };

  /* ---------- 存檔 ---------- */

  function fresh() {
    return {
      v: 1,
      started: false,
      night: 1,
      tick: 0,
      wine: 0,
      rewindUsed: false,
      visited: [],
      held: [],
      progress: {},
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
  function nextStation() {
    for (var i = 0; i < D.stations.length; i++) if (!passed(D.stations[i].id)) return D.stations[i];
    return null;
  }
  function heroStation() { return nextStation() || D.stations[D.stations.length - 1]; }
  function hourIndex() { return Math.min(D.HOURS.length - 1, Math.floor(S.tick / D.TICKS_PER_HOUR)); }
  function nightOver() { return S.tick >= D.NIGHT_TICKS; }
  function isOpen(st) { return !nightOver() && st.hours.indexOf(hourIndex()) !== -1; }
  function hoursText(st) { return st.hours.map(function (h) { return D.HOURS[h]; }).join("、"); }
  function hasCard(cid) { return S.held.indexOf(cid) !== -1 || stationOfCardPassed(cid); }
  function stationOfCardPassed(cid) {
    return D.stations.some(function (s) { return passed(s.id) && (s.cards.indexOf(cid) !== -1 || s.bonusCard === cid); });
  }
  function giveCards(ids) {
    ids.forEach(function (c) { if (S.held.indexOf(c) === -1) S.held.push(c); });
  }
  function cnNum(n) {
    var d = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
    return n <= 10 ? d[n] : n;
  }
  function say(who, text) { S.msg = [who, text]; save(); }

  /* ---------- 頂欄 ---------- */

  function topbarHtml(extra) {
    var h = hourIndex();
    var hours = D.HOURS.map(function (name, i) {
      var cls = "hour";
      if (nightOver() || i < h) cls += " past";
      else if (i === h) cls += " now" + (S.tick % D.TICKS_PER_HOUR ? " half" : "");
      return '<span class="' + cls + '" title="' + name + '時">' + name + "</span>";
    }).join("");
    var wine = "";
    for (var i = 0; i < WINE_LOCK; i++) wine += '<i class="' + (i < S.wine ? "on" : "") + '"></i>';
    return (
      '<header class="topbar">' +
      '<button class="btn btn-text brand" data-act="cover" aria-label="回封面">荊卿十年</button>' +
      '<span class="night">第' + cnNum(S.night) + "夜</span>" +
      '<span class="hours" aria-label="時辰">' + hours + "</span>" +
      '<span class="stat" title="酒意滿三格就譯不了句子">酒意 <span class="dots">' + wine + "</span></span>" +
      '<span class="stat" title="每譯通一句加一">膽識 <b>' + passedCount() + "</b></span>" +
      (extra || "") +
      '<span class="spacer"></span>' +
      '<button class="btn btn-sm" data-act="book">譯簿 ' + passedCount() + "/" + D.stations.length + "</button>" +
      '<button class="btn btn-sm btn-teal" data-act="wall">譯牆</button>' +
      authChipHtml() +
      "</header>"
    );
  }

  function authChipHtml() {
    var s = W.session;
    if (!s.checked) return '<span class="chip">登入檢查中</span>';
    if (s.user) {
      return '<button class="chip auth-chip" data-act="logout" title="點一下登出">' + esc(s.user.name || "已登入") +
        (s.user.group ? "・" + esc(s.user.group) : "") + "</button>";
    }
    if (s.offline) return '<span class="chip" title="譯牆暫時連不上；遊戲照樣能玩">離線</span>';
    return '<button class="chip auth-chip" data-act="login">密碼登入</button>';
  }

  /* ---------- 封面 ---------- */

  var view = "cover";

  function renderCover() {
    view = "cover";
    stopWalking();
    var ages = D.stations.map(function (s) { return '<img src="' + s.portrait + '" alt="' + esc(s.ageLabel) + '的荊軻">'; }).join("");
    var cont = S.started && passedCount() < D.stations.length;
    app.innerHTML =
      '<section class="cover" style="background-image:url(images/keyart.webp)"><div class="cover-inner">' +
      '<div class="cover-kicker">史記・刺客列傳　譯文行路</div>' +
      "<h1>荊卿十年</h1>" +
      "<p>從衛走到燕。七個地方，七句原文，荊軻從快三十歲走到快四十歲。燕市的燈每夜只點五個時辰：每個地方只在某些時辰有人，走進去就耗去一個時辰。自己把句子譯通，荊軻才往下一站走；登入之後，譯文可以推上全班的譯牆，互相投票，選出班級定本。</p>" +
      '<div class="cover-actions">' +
      (cont
        ? '<button class="btn btn-seal" data-act="start">繼續・第' + cnNum(S.night) + "夜</button>"
        : '<button class="btn btn-seal" data-act="start">' + (passedCount() === D.stations.length ? "再看一次地圖" : "點燈，開始") + "</button>") +
      (S.started ? '<button class="btn" data-act="reset">從頭再來</button>' : "") +
      '<button class="btn btn-teal" data-act="wall">譯牆</button>' +
      (passedCount() === D.stations.length ? '<button class="btn" data-act="scroll">譯卷</button>' : "") +
      authChipHtml() +
      "</div>" +
      '<div class="cover-ages">' + ages + "<small>約二十八歲 → 近四十歲（年齡是遊戲設定，史書沒有寫）</small></div>" +
      "</div></section>";
  }

  /* ---------- 地圖 ---------- */

  var walk = { target: null, keys: {}, raf: 0, last: 0, trailAcc: 0, after: null };

  function renderMap() {
    view = "map";
    if (nightOver()) return endNight();
    var hero = heroStation();
    var nxt = nextStation();
    var markers = D.stations.map(function (st) {
      var cls = "marker";
      var done = passed(st.id);
      if (done) cls += " done";
      else if (nxt && st.id === nxt.id) cls += isOpen(st) ? " next" : " closed";
      else cls += " locked";
      if (!done && !isOpen(st)) cls += " closed";
      return '<button class="' + cls + '" data-go="' + st.id + '" style="left:' + st.map.x + "%;top:" + st.map.y + '%">' +
        '<span class="ring"></span><span class="label">' + st.order + "・" + esc(st.name) + "<small>" + hoursText(st) + "</small></span></button>";
    }).join("");
    markers += '<button class="marker tea" data-go="tea" style="left:' + D.TEA.map.x + "%;top:" + D.TEA.map.y + '%"><span class="ring"></span><span class="label">茶棚<small>醒酒</small></span></button>';

    var timeline = D.stations.map(function (s) {
      return '<span class="' + (passed(s.id) ? "on" : s.id === hero.id && nxt ? "now" : "") + '"></span>';
    }).join("");
    var list = D.stations.map(function (st) {
      var done = passed(st.id);
      var isNext = nxt && st.id === nxt.id;
      return '<li><button data-go="' + st.id + '"><span class="' + (done ? "is-done" : isNext ? "is-next" : "") + '">' +
        st.order + "・" + esc(st.name) + "</span><span class=\"meta\">" + (done ? "已譯通" : "開：" + hoursText(st)) + "</span></button></li>";
    }).join("");
    var held = S.held.length
      ? '<div class="card-row">' + S.held.map(function (c) { return '<span class="wcard">' + esc(D.CARDS[c].w) + "<small>" + esc(D.CARDS[c].mean) + "</small></span>"; }).join("") + "</div>"
      : '<p class="empty">還沒有字卡。在各站的小遊戲裡拿，或問宋意。</p>';
    var guide = S.msg || defaultGuide();

    app.innerHTML =
      topbarHtml(
        '<button class="btn btn-sm" data-act="wait" title="讓時間過去一個時辰">等候一時辰</button>' +
        '<button class="btn btn-sm" data-act="rewind"' + (S.rewindUsed || S.tick === 0 ? " disabled" : "") + ' title="每夜一次，倒退一個時辰">更漏</button>' +
        '<button class="btn btn-sm btn-text" data-act="endnight">結束這一夜</button>'
      ) +
      '<main class="map-layout"><div>' +
      '<div class="map-frame dusk" id="map" data-hour="' + hourIndex() + '" style="background-image:url(images/journey-map.webp)">' +
      markers +
      '<div class="avatar" id="avatar"><img src="' + hero.portrait + '" alt="' + esc(hero.ageLabel) + '的荊軻"></div>' +
      '<div class="prompt hidden" id="prompt"></div>' +
      "</div>" +
      '<p class="map-help">點地面讓荊軻走過去，或用方向鍵、WASD。走近發光的圓圈按「進入」或 Enter。也可以直接點右邊的地點清單。</p>' +
      "</div>" +
      '<aside class="side">' +
      '<section class="panel"><h3>荊軻</h3><div class="hero-card"><img src="' + hero.portrait + '" alt="">' +
      '<div><div class="hero-age">' + esc(hero.ageLabel) + "</div>" +
      '<div class="hero-meta">' + esc(hero.outfit) + "<br>" + (nxt ? "往 " + esc(nxt.region) + "・" + esc(nxt.name) : "七站都走完了") + "</div></div></div>" +
      '<div class="timeline">' + timeline + "</div></section>" +
      '<section class="panel"><h3>' + esc(guide[0]) + "說</h3><p style=\"margin:0;line-height:1.75;font-family:var(--serif)\">" + esc(guide[1]) + "</p></section>" +
      '<section class="panel"><h3>地點</h3><ul class="place-list">' + list + "</ul></section>" +
      '<section class="panel"><h3>今夜的字卡</h3>' + held + "</section>" +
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
    if (!nxt) return ["宋意", "七句都譯通了。打開譯卷看看你寫的荊軻小傳，或把譯文推上譯牆。"];
    var h = hourIndex();
    if (S.night >= 3) return ["宋意", "我直接說吧：下一站是" + nxt.name + "，只在" + hoursText(nxt) + "時有人。現在是" + D.HOURS[h] + "時。"];
    if (!isOpen(nxt)) {
      var later = nxt.hours.filter(function (x) { return x > h; });
      if (later.length) return ["宋意", nxt.name + "這時候沒人。等到" + D.HOURS[later[0]] + "時再去，或先去茶棚坐坐。"];
      return ["宋意", nxt.name + "今夜已經關了。這一夜就到這裡，明夜申時再從那裡說起。"];
    }
    if (S.night === 1 && S.tick === 0) return ["宋意", "一夜只點五個時辰。走進一個地方，就耗一個時辰。先到左下角的衛宮。"];
    return ["宋意", "下一站：" + nxt.name + "。它開著，走過去吧。"];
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
      el.innerHTML = '<button class="btn btn-sm btn-teal" data-act="tea">喝碗茶（半個時辰）</button>';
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

  /* ---------- 時間 ---------- */

  function tryEnter(id) {
    var st = D.byId[id];
    if (passed(id)) return openScene(id, true);
    var nxt = nextStation();
    if (nxt && nxt.id !== id) {
      say("宋意", "還沒說到" + st.name + "。故事要照順序：先去「" + nxt.name + "」。");
      return renderMap();
    }
    if (!isOpen(st)) {
      say("宋意", st.name + "只在" + hoursText(st) + "時有人。現在是" + D.HOURS[hourIndex()] + "時。可以按「等候一時辰」，或用更漏倒回去。");
      return renderMap();
    }
    if (id === "tian" && passedCount() < 6) {
      say("宋意", "田光先生要看見你的膽識：前面六句都譯通，他才開門。");
      return renderMap();
    }
    if (S.visited.indexOf(id) === -1) {
      S.visited.push(id);
      S.tick = Math.min(D.NIGHT_TICKS, S.tick + D.TICKS_PER_HOUR);
      if (id === "tavern") S.wine = Math.min(WINE_LOCK + 1, S.wine + 1);
    }
    S.msg = null;
    save();
    openScene(id, false);
  }

  function drinkTea() {
    if (S.wine === 0) {
      say("茶棚老闆", "客人沒醉，茶錢省下吧。");
      return renderMap();
    }
    S.tick = Math.min(D.NIGHT_TICKS, S.tick + 1);
    S.wine = 0;
    say("茶棚老闆", "一碗熱茶下肚，眼前的字不晃了。（過了半個時辰）");
    renderMap();
  }

  function endNight() {
    stopWalking();
    var candidates = S.held.filter(function (c) { return !stationOfCardPassed(c); });
    var body =
      "<p>燈芯燒完了。第" + cnNum(S.night) + "夜結束。人物會忘了你今夜來過，可是你記得他們；已經譯通的句子永遠留在譯簿裡。</p>";
    if (candidates.length) {
      body += "<p>竹簡匣只放得下三張字卡，帶到下一夜。其餘的字卡今夜就散了。</p>" +
        '<div class="box-pick">' + candidates.map(function (c, i) {
          return '<label><input type="checkbox" value="' + c + '"' + (i < 3 ? " checked" : "") + "><span class=\"wcard\">" +
            esc(D.CARDS[c].w) + "<small>" + esc(D.CARDS[c].mean) + "</small></span></label>";
        }).join("") + "</div>";
    }
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true"><article><header><h2>竹簡匣</h2></header>' + body +
      '<p class="err" id="box-err"></p><div class="row"><button class="btn btn-seal" id="next-night">點燈・第' + cnNum(S.night + 1) + "夜</button></div></article></div>";
    var m = modalRoot.firstChild;
    m.addEventListener("change", function () {
      var n = m.querySelectorAll("input:checked").length;
      m.querySelector("#box-err").textContent = n > 3 ? "最多三張。" : "";
    });
    m.querySelector("#next-night").addEventListener("click", function () {
      var keep = Array.prototype.map.call(m.querySelectorAll("input:checked"), function (x) { return x.value; });
      if (keep.length > 3) return;
      S.held = keep;
      S.night += 1;
      S.tick = 0;
      S.wine = 0;
      S.rewindUsed = false;
      S.visited = [];
      S.msg = null;
      save();
      modalRoot.innerHTML = "";
      renderMap();
    });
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
      '<h2>荊軻・' + esc(hero.ageLabel) + "</h2>" +
      '<p class="empty">' + esc(hero.outfit) + "</p>" +
      "<p>下一站：" + esc(hero.region) + "・" + esc(hero.name) + "。" + esc(hero.mood) + "。</p>" +
      '<button class="btn btn-seal" data-close>上路</button></article></div>';
    modalRoot.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
  }

  /* ---------- 場景 ---------- */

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
    var st = D.byId[id];
    sc = {
      id: id,
      steps: stepsFor(st, review),
      i: 0,
      lineIdx: 0,
      lines: [],
      asks: 0,
      needGuess: false,
      gloss: null,
      feedback: null,
      g: {},
      bg2: false,
      review: review
    };
    renderScene();
  }

  function step() { return sc.steps[sc.i]; }
  function advance() {
    sc.i = Math.min(sc.steps.length - 1, sc.i + 1);
    sc.g = {};
    sc.feedback = null;
    sc.gloss = null;
    renderScene();
  }

  function lineHtml(who, text, kind) {
    var narr = who === "太史公";
    return '<div class="line' + (narr ? " narr" : "") + (kind ? " " + kind : "") + '"><span class="who">' + esc(who) + "</span>" +
      (narr ? '<span class="quote">' + esc(text) + "</span>" : esc(text)) + "</div>";
  }

  function renderScene() {
    var st = D.byId[sc.id];
    var s = step();
    var bg2 = sc.bg2 || (s === "done" && st.scene2);
    var stageCls = "stage";
    if (st.id === "books" || st.id === "tavern") {
      if (S.wine >= WINE_LOCK) stageCls += " sway-hard";
      else if (S.wine >= 2) stageCls += " sway";
    }
    var stage =
      '<div class="' + stageCls + '" id="stage">' +
      '<div class="bg" style="background-image:url(' + st.scene + ')"></div>' +
      (st.scene2 ? '<div class="bg next' + (bg2 ? " show" : "") + '" id="bg2" style="background-image:url(' + st.scene2 + ')"></div>' : "") +
      '<div class="speed" id="speed"></div>' +
      '<img class="portrait" src="' + st.portrait + '" alt="' + esc(st.ageLabel) + '的荊軻">' +
      '<div class="nameplate"><b>荊軻</b><span>' + esc(st.ageLabel) + "</span></div>" +
      '<div class="placeplate">' + esc(st.name) + "</div>" +
      '<div class="dim" id="dim"></div></div>';

    var panel = "";
    if (s === "intro") panel = introPanel(st);
    else if (s === "game") panel = gamePanel(st);
    else if (s === "choice") panel = choicePanel(st);
    else if (s === "translate") panel = translatePanel(st);
    else panel = donePanel(st);

    app.innerHTML =
      topbarHtml() +
      '<main class="scene-wrap"><div>' + stage +
      '<p class="map-help">' + esc(st.region) + "・荊軻" + esc(st.ageLabel) + "：" + esc(st.outfit) + "</p></div>" +
      '<div class="dialog">' + panel +
      '<div class="row"><button class="btn btn-text" data-act="map">← 回地圖</button></div></div></main>';
    if (s === "game") mountGame(st);
  }

  function introPanel(st) {
    var lines = INTRO[st.id].map(function (l) { return [l[0], l[1] === "@context" ? st.context : l[1]]; });
    var shown = lines.slice(0, sc.lineIdx + 1);
    var more = sc.lineIdx < lines.length - 1;
    var extra = "";
    if (st.id === "tavern" && !more) {
      extra = '<button class="btn" data-act="drink">再喝一碗（酒意 +1）</button>';
    }
    return shown.map(function (l) { return lineHtml(l[0], l[1]); }).join("") +
      '<div class="row">' + (more ? '<button class="btn btn-seal" data-act="line">繼續</button>' : '<button class="btn btn-seal" data-act="next">繼續</button>') + extra + "</div>";
  }

  function choicePanel(st) {
    var c = st.choice;
    var picked = sc.g.picked || {};
    var real = c.options.filter(function (o) { return o.real; })[0];
    var gotReal = picked[real.t];
    var html = lineHtml("太史公", c.pin) + '<div class="task"><h4>' + esc(c.prompt) + "</h4><div class=\"choices\">" +
      c.options.map(function (o, i) {
        var cls = "choice" + (picked[o.t] ? (o.real ? " real" : " fake") : "");
        return '<button class="' + cls + '" data-choice="' + i + '"' + (gotReal ? " disabled" : "") + ">" + esc(o.t) + "</button>";
      }).join("") + "</div>";
    if (sc.g.last != null) {
      var o = c.options[sc.g.last];
      html += lineHtml(o.real ? "太史公" : "宋意", o.real ? o.r : o.r + "　這不是史書寫的。再選一次。", o.real ? "ok" : "warn");
    }
    if (gotReal) html += '<div class="row"><button class="btn btn-seal" data-act="next">繼續</button></div>';
    return html + "</div>";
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
        out += '<button class="glow' + (hasCard(hit[1]) ? " have" : "") + '" data-word="' + hit[1] + '" title="' + (hasCard(hit[1]) ? "看字卡" : "問宋意") + '">' + esc(hit[0]) + "</button>";
        i += hit[0].length;
      } else {
        out += esc(text[i]);
        i += 1;
      }
    }
    return out;
  }

  function translatePanel(st) {
    var p = prog(st.id);
    if (st.id === "tavern" && S.wine >= WINE_LOCK) {
      return lineHtml("宋意", "酒意太濃了，字都在晃。去右邊的茶棚喝碗熱茶，醒了再回來譯。今夜回來不再耗時辰。", "warn") +
        '<div class="row"><button class="btn btn-seal" data-act="map">去茶棚</button></div>';
    }
    var html = lineHtml(st.speaker === "燕人" || st.speaker === "書販" || st.speaker === "衛元君" ? "太史公" : st.speaker, st.original);
    html += '<div class="task"><h4>用你自己的話譯出這一句</h4><div class="original">' + originalHtml(st) + "</div>" +
      '<p class="empty" style="margin:0">發光的字可以點。有字卡就直接看；沒有就問宋意（這一站前 ' + FREE_ASKS + " 次直接答，已問 " + sc.asks + " 次）。</p>";
    if (sc.gloss) html += '<div class="gloss">' + sc.gloss + "</div>";
    html += '<textarea class="answer" id="answer" maxlength="80" placeholder="例如：他……">' + esc(sc.g.draft != null ? sc.g.draft : p.passed ? p.text : "") + "</textarea>" +
      '<div class="row"><button class="btn btn-seal" data-act="submit">送出譯文</button><span class="grow"></span>' +
      (p.misses >= 3 && !sc.review ? '<button class="btn btn-sm btn-text" data-act="peek">看官方對照（這句記為「對照過」，不能推上譯牆）</button>' : "") +
      "</div></div>";
    if (sc.feedback) html += lineHtml(sc.feedback[0], sc.feedback[1], "warn");
    if (p.misses > 0 && !sc.feedback_ok) {
      var hint = st.hints[Math.min(p.misses - 1, st.hints.length - 1)];
      html += lineHtml("宋意", "提示：" + hint);
    }
    return html;
  }

  function keywordTable(st) {
    var ids = st.cards.concat(st.bonusCard ? [st.bonusCard] : []);
    return '<table class="kw-table"><thead><tr><th>詞</th><th>讀音</th><th>本句意思</th><th>易錯點</th></tr></thead><tbody>' +
      ids.map(function (c) {
        var k = D.CARDS[c];
        return "<tr><td>" + esc(k.w) + "</td><td>" + esc(k.py) + "</td><td>" + esc(k.mean) + "</td><td>" + esc(k.note) + "</td></tr>";
      }).join("") + "</tbody></table>";
  }

  function donePanel(st) {
    var p = prog(st.id);
    var u = W.session.user;
    var html = "";
    if (st.after) html += lineHtml("太史公", st.after);
    if (st.afterNote) html += lineHtml("宋意", st.afterNote);
    html += '<dl class="ref"><dt>你的譯文' + (p.peeked ? "（對照過）" : "") + "</dt><dd>" + esc(p.text) + "</dd>" +
      "<dt>官方對照</dt><dd>" + esc(st.reference) + "</dd>" +
      "<dt>判分要點（意思到了約八成就過）</dt><dd>" + esc(st.keypoints) + "</dd></dl>";
    html += '<div class="task"><h4>關鍵詞卡</h4>' + keywordTable(st) + "</div>";
    html += '<div class="row">';
    if (!p.peeked) {
      html += u
        ? '<button class="btn btn-teal" data-act="push">推上譯牆</button>'
        : '<button class="btn btn-teal" data-act="login">登入後推上譯牆</button>';
    }
    html += '<button class="btn" data-act="retranslate">重譯這一句</button>';
    if (st.id === "tian") html += '<button class="btn btn-seal" data-act="scroll">打開譯卷</button>';
    else html += '<button class="btn btn-seal" data-act="map">回地圖・往下一站</button>';
    html += '</div><p class="empty" id="push-msg"></p>';
    return html;
  }

  /* ---------- 小遊戲 ---------- */

  function gamePanel(st) {
    var g = st.game;
    var html = '<div class="task"><h4>' + esc(g.prompt) + "</h4>";
    if (g.type === "pitch" || g.type === "quiz") {
      html += '<div class="choices">' + g.options.map(function (o, i) {
        return '<button class="choice" data-pick="' + i + '"' + (sc.g.done ? " disabled" : "") + ">" + esc(o.t) + "</button>";
      }).join("") + "</div>";
      if (sc.g.last != null) {
        var o = g.options[sc.g.last];
        html += lineHtml(g.type === "pitch" ? "衛元君" : o.ok ? "燕人" : "宋意", o.r, g.type === "quiz" && !o.ok ? "warn" : "");
      }
      if (sc.g.done && g.outro) html += lineHtml("宋意", g.outro);
    } else if (g.type === "stare") {
      html += '<div class="meter"><i id="stare-meter"></i></div>' +
        '<div class="row"><button class="btn btn-seal hold-btn" id="hold"' + (sc.g.done ? " disabled" : "") + ">按住・迎著他的眼睛</button>" +
        '<span class="empty" id="stare-msg">' + (sc.g.done ? "你沒有移開。他也沒有。" : "按住不放，約三秒。") + "</span></div>";
    } else if (g.type === "zhu") {
      html += '<div class="zhu-track" id="zhu"><div class="zhu-target"></div></div>' +
        '<div class="row"><button class="btn btn-seal" id="zhu-hit" disabled>和（空白鍵）</button>' +
        '<button class="btn" id="zhu-start"' + (sc.g.done ? " disabled" : "") + ">" + (sc.g.tries ? "再擊一次" : "擊築") + "</button>" +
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
        lineHtml("田光", "從衛到燕，十年。人人說你是酒徒、是被瞪走的、是不敢還口的。你自己的譯文裡，寫的不是這些。");
      sc.g.done = true;
    }
    if (sc.g.done) {
      html += '<p class="empty">得到字卡：' + st.cards.map(function (c) { return "「" + esc(D.CARDS[c].w) + "」"; }).join("") + "</p>" +
        '<div class="row"><button class="btn btn-seal" data-act="next">繼續</button></div>';
    }
    return html + "</div>";
  }

  function finishGame(st) {
    sc.g.done = true;
    giveCards(st.cards);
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

  /** 「已而」：歌還是那一支，燈轉暗約兩秒，畫面換成相泣 */
  function playWeepShift(st) {
    var dim = document.getElementById("dim");
    dim.classList.add("on");
    setTimeout(function () {
      sc.bg2 = true;
      var bg2 = document.getElementById("bg2");
      if (bg2) bg2.classList.add("show");
      dim.classList.remove("on");
      setTimeout(function () { finishGame(st); }, 900);
    }, 2000);
  }

  /* ---------- 翻譯 ---------- */

  function submitAnswer() {
    var st = D.byId[sc.id];
    var box = document.getElementById("answer");
    var text = box.value.trim();
    sc.g.draft = box.value;
    var r = G.grade(st, text);
    var p = prog(st.id);
    sc.needGuess = false;
    if (r.ok) {
      p.passed = true;
      p.text = text;
      p.peeked = false;
      p.misses = 0;
      sc.feedback = null;
      save();
      if (sc.review) {
        sc.steps = ["done"];
        sc.i = 0;
        return renderScene();
      }
      return advance();
    }
    if (!p.passed) p.misses += 1;
    save();
    var reply;
    if (r.reason === "empty") reply = st.replies.empty;
    else if (r.reason === "copy") reply = st.replies.copy;
    else if (r.reason === "reject") reply = st.replies.reject;
    else reply = st.replies[r.senseId] || ["宋意", "意思還差一點。再看看發光的字。"];
    sc.feedback = reply;
    renderScene();
  }

  function askWord(cid) {
    var k = D.CARDS[cid];
    var st = D.byId[sc.id];
    sc.g.draft = (document.getElementById("answer") || {}).value;
    if (hasCard(cid)) {
      sc.gloss = "<b>" + esc(k.w) + "</b>（" + esc(k.py) + "）：" + esc(k.mean) + "。" + esc(k.note) + "。";
    } else if (sc.asks < FREE_ASKS || !sc.needGuess) {
      if (sc.asks >= FREE_ASKS) sc.needGuess = true;
      sc.asks += 1;
      giveCards([cid]);
      save();
      sc.gloss = "宋意：「" + esc(k.w) + "」在這句是「" + esc(k.mean) + "」。只說這一個字，整句你自己來。";
    } else {
      sc.gloss = "宋意：這個字你先猜一次，送出看看。猜不中我再告訴你。";
    }
    if (st.id === "tian") sc.gloss = sc.gloss.replace(/^宋意/, "宋意");
    renderScene();
  }

  /* ---------- 譯簿、譯卷 ---------- */

  function openBook() {
    var items = D.stations.map(function (st) {
      var p = S.progress[st.id];
      var status = p && p.passed ? (p.peeked ? '<span class="status peek">對照過</span>' : '<span class="status pass">已譯通</span>') : '<span class="status">未譯</span>';
      var html = '<div class="book-item"><h4>' + st.order + "・" + esc(st.name) + " <small>" + esc(st.region) + "・荊軻" + esc(st.ageLabel) + "</small>" + status + "</h4>" +
        '<p class="quote" style="margin:.2rem 0">' + esc(st.original) + "</p>";
      if (p && p.passed) {
        html += '<dl class="ref"><dt>你的譯文</dt><dd>' + esc(p.text) + "</dd><dt>官方對照</dt><dd>" + esc(st.reference) + "</dd></dl>" +
          '<div style="margin-top:.5rem">' + keywordTable(st) + "</div>";
      }
      return html + "</div>";
    }).join("");
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="譯簿"><article><header><h2>譯簿</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<p class="empty">官方對照和關鍵詞卡要等你自己譯通才打開。</p>' + items + "</article></div>";
    bindClose();
  }

  function openScroll() {
    var u = W.session.user;
    var lines = D.stations.map(function (st) {
      var p = S.progress[st.id];
      return "<li>" + esc(p && p.passed ? p.text : "（還沒譯）") + '<span class="age">' + esc(st.ageLabel) + "・" + esc(st.name) + "</span></li>";
    }).join("");
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="譯卷"><article><header><h2>譯卷</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div class="scroll-sheet"><h3>荊軻小傳' + (u ? "・" + esc(u.name) + "譯" : "") + "</h3><ol>" + lines + "</ol>" +
      '<p style="margin:.8rem 0 0;color:#7a6a4f">易水以後的風，是下一卷。</p></div>' +
      '<div class="row no-print" style="margin-top:.8rem"><button class="btn" data-print>列印／存成 PDF</button>' +
      (u ? '<button class="btn btn-teal" data-pushall>全部推上譯牆</button>' : '<button class="btn btn-teal" data-loginwall>登入後推上譯牆</button>') +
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
    if (lw) lw.addEventListener("click", function () { W.openLogin(modalRoot, openScroll); });
  }

  function bindClose() {
    var m = modalRoot.firstChild;
    m.querySelector("[data-close]").addEventListener("click", function () { modalRoot.innerHTML = ""; });
    m.addEventListener("click", function (e) { if (e.target === m) modalRoot.innerHTML = ""; });
  }

  function openWall(pid) {
    W.openWall(modalRoot, {
      data: D,
      pid: pid,
      getLocal: function (id) { return S.progress[id] || null; }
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
    if (t.hasAttribute("data-pick")) {
      var st = D.byId[sc.id];
      var i = Number(t.getAttribute("data-pick"));
      sc.g.last = i;
      if (st.game.type === "pitch" || st.game.options[i].ok) return finishGame(st);
      return renderScene();
    }
    if (t.hasAttribute("data-choice")) {
      var cst = D.byId[sc.id];
      var ci = Number(t.getAttribute("data-choice"));
      sc.g.picked = sc.g.picked || {};
      sc.g.picked[cst.choice.options[ci].t] = true;
      sc.g.last = ci;
      if (cst.choice.options[ci].real && cst.bonusCard) giveCards([cst.bonusCard]);
      if (cst.choice.options[ci].real && cst.scene2) sc.bg2 = true;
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
        sc.g.msg = ["宋意", "「" + word + "」不是轉彎的地方。找把前後兩半分開的字。", "warn"];
      }
      return renderScene();
    }
    switch (act) {
      case "start":
        S.started = true;
        save();
        return renderMap();
      case "reset":
        if (!confirm("從頭再來？譯簿、字卡和夜數都會清掉（已推上譯牆的不受影響）。")) return;
        S = fresh();
        S.started = true;
        save();
        return renderMap();
      case "cover": return renderCover();
      case "map": return renderMap();
      case "book": return openBook();
      case "wall": return openWall(sc && view === "scene" ? sc.id : null);
      case "scroll": return openScroll();
      case "login": return W.openLogin(modalRoot, rerender);
      case "logout":
        if (confirm("登出？")) W.logout().then(rerender);
        return;
      case "line":
        sc.lineIdx += 1;
        return renderScene();
      case "next": return advance();
      case "drink":
        S.wine = Math.min(WINE_LOCK + 1, S.wine + 1);
        save();
        sc.lineIdx = INTRO.tavern.length - 1;
        return renderScene();
      case "submit": return submitAnswer();
      case "peek": {
        var pst = D.byId[sc.id];
        var pp = prog(pst.id);
        pp.passed = true;
        pp.peeked = true;
        pp.text = pst.reference;
        save();
        return advance();
      }
      case "retranslate":
        sc.steps = ["translate"];
        sc.i = 0;
        sc.review = true;
        sc.g = {};
        return renderScene();
      case "push": {
        var msg = document.getElementById("push-msg");
        t.disabled = true;
        W.push(sc.id, prog(sc.id).text).then(function (r) {
          t.disabled = false;
          msg.textContent = r.ok ? "已推上譯牆。老師開牆之前，別人看不到。" : r.error;
        });
        return;
      }
      case "wait":
        S.tick = Math.min(D.NIGHT_TICKS, S.tick + D.TICKS_PER_HOUR);
        S.msg = null;
        save();
        return renderMap();
      case "rewind":
        if (S.rewindUsed || S.tick === 0) return;
        S.tick = Math.max(0, S.tick - D.TICKS_PER_HOUR);
        S.rewindUsed = true;
        say("宋意", "更漏倒回一個時辰。今夜只能倒這一次。");
        return renderMap();
      case "endnight":
        if (!confirm("提早結束這一夜？")) return;
        S.tick = D.NIGHT_TICKS;
        save();
        return endNight();
      case "tea": return drinkTea();
    }
  });

  modalRoot.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act]");
    if (t && t.getAttribute("data-act") === "login") W.openLogin(modalRoot, rerender);
  });

  W.onSession(function () {
    if (!modalRoot.firstChild || view === "cover") rerender();
  });
  W.refreshSession();
  renderCover();
})();
