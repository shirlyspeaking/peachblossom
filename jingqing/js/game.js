(function () {
  "use strict";

  var D = window.JingqingData;
  var G = window.JingqingGrade;
  var W = window.JingqingWall;
  var KEY = "jingqing.v2";
  var OLD_KEY = "jingqing.v1";
  var START_POS = { x: 38, y: 74 };
  var FREE_ASKS = 3;
  var WINE_LOCK = 3;
  var NERVE_NEED = 6;
  var ZHU_NOTES = 8;
  var ZHU_NEED = 5;
  var BONUS_QUESTIONS = 8;
  var BONUS_SECONDS = 10;
  var BONUS_COINS = 2;
  var START_LIVES = 3;
  var MAX_LIVES = 5;
  var HEART_PRICE = 10;
  var HELPER = "小司馬";
  var HELPER_IMG = "images/helper-sima.webp";
  var NARR = "史記";
  var JUDGE_PAGES = "/api/jingqing/judge";
  var JUDGE_WORKER = "https://peachblossom-enjoyread-quiz.shirlyspeaking.workers.dev";

  var app = document.getElementById("app");
  var modalRoot = document.getElementById("modal-root");

  var INTRO = {
    wei: [
      [HELPER, "我是司馬遷，就是後來寫《史記》的人。二十歲那年，我背著錦囊走遍天下，到處打聽荊軻的故事。第一站：他的故鄉，衛國濮陽。"],
      [NARR, "@context"],
      [HELPER, "那年荊軻快三十，帶著一卷竹簡、一把劍，去見衛國的國君衛元君。"]
    ],
    yuci: [
      [HELPER, "兩年後，荊軻換上短褐、背著斗笠，往西翻過太行山，游到榆次。"],
      [NARR, "@context"],
      [HELPER, "論劍論到一半，蓋聶不說話了。他只是瞪著荊軻。"]
    ],
    handan: [
      [HELPER, "又過兩年，荊軻往東出了太行山，到趙國都城邯鄲。他留起短鬚，袍子也舊了。"],
      [NARR, "@context"],
      [HELPER, "博局上兩枚棋子擠在同一條路上。魯句踐拍桌站起來。"]
    ],
    gate: [
      [HELPER, "邯鄲之後一路往北，渡過易水，就是燕國都城薊。荊軻已經三十好幾，披著北地的厚斗篷。"],
      [NARR, "@context"],
      [HELPER, "城門口的人在喊他。聽聽他們喊什麼。"]
    ],
    tavern: [
      [HELPER, "在燕住久了，荊軻有了兩個朋友：一個殺狗的，一個擊筑的。"],
      [NARR, "@context"],
      ["高漸離", "來，喝了這碗，我擊筑，你來和。"]
    ],
    books: [
      [HELPER, "市上的人只看見他喝酒。可是酒散了，他常常一個人走到書攤前。"],
      ["書販", "客人又來了？還是那一卷？"],
      [NARR, "@context"]
    ],
    tian: [
      [HELPER, "夜深了。荊軻快四十，鬢角見白。燕國的處士田光先生，門開著。"],
      [NARR, "@context"],
      ["田光", "這些年你走過的路，我都聽說了。"]
    ]
  };

  /* ---------- 存檔 ---------- */

  function fresh() {
    return {
      v: 2,
      started: false,
      wine: 0,
      cards: [],
      progress: {},
      earned: {},
      spent: 0,
      bonusBest: null,
      notes: {},
      finalNote: null,
      mistakes: {},
      pos: { x: START_POS.x, y: START_POS.y },
      seenAge: D.stations[0].age,
      lives: START_LIVES,
      bonusRounds: 0,
      bonusLast: [],
      autoWalk: null,
      msg: null
    };
  }

  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(KEY));
      if (raw && raw.v === 2) return Object.assign(fresh(), raw);
      var old = JSON.parse(localStorage.getItem(OLD_KEY));
      if (old && old.v === 1) {
        var s = fresh();
        s.started = !!old.started;
        s.progress = old.progress || {};
        s.cards = old.held || [];
        s.seenAge = old.seenAge || s.seenAge;
        return s;
      }
    } catch (e) { /* 存檔壞了就重來 */ }
    return fresh();
  }

  var S = load();
  var applyingCloud = false;
  function save() {
    if (!applyingCloud) S.savedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 隱私模式 */ }
    if (applyingCloud) return;
    scheduleSync();
    scheduleCloud();
  }

  /* 登入帳號上的整份存檔。同一帳號換裝置打開，以較新的那一份為準。 */
  var cloudTimer = 0;
  var cloudFor = "";
  var cloudReady = false;
  function meaningfulSave(s) {
    if (!s) return false;
    if (s.started || s.savedAt) return true;
    if (s.progress && Object.keys(s.progress).length) return true;
    if (s.notes && Object.keys(s.notes).length) return true;
    return false;
  }
  function scheduleCloud() {
    if (applyingCloud || !W.session.user) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(function () {
      if (!W.session.user) return;
      W.pushSave(S);
    }, 800);
  }
  function applyCloudState(remote) {
    applyingCloud = true;
    stopWalking();
    S = Object.assign(fresh(), remote);
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 隱私模式 */ }
    applyingCloud = false;
    sc = null;
    if (view === "cover") renderCover();
    else renderMap();
  }
  function finishCloudGate() {
    cloudReady = true;
    if (view === "cover") renderCover();
  }
  function reconcileCloud() {
    var u = W.session.user;
    if (!u) {
      cloudFor = "";
      finishCloudGate();
      return;
    }
    var id = u.username || u.name || "user";
    if (cloudFor === id) return;
    cloudFor = id;
    cloudReady = false;
    var seenAt = S.savedAt || 0;
    W.pullSave().then(function (d) {
      if (!W.session.user || (W.session.user.username || W.session.user.name || "user") !== id) return;
      if (!d.ok) { cloudFor = ""; finishCloudGate(); return; }
      var remoteAt = (d.state && d.state.savedAt) || d.savedAt || 0;
      var localAt = S.savedAt || 0;
      var touched = localAt !== seenAt;
      if (!touched && d.state && (remoteAt > seenAt || !meaningfulSave(S))) applyCloudState(d.state);
      else if (meaningfulSave(S) && localAt >= remoteAt) scheduleCloud();
      finishCloudGate();
    });
  }

  /* 登入時把進度摘要交給老師後台；內容沒變就不送 */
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
  /** 破音字用同音字代讀（例：說→稅），避免語音念成 shuō */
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

  /** 每個來源只給一次；回傳實際給了幾枚 */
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

  /* ---------- 生命・商店 ---------- */

  function heartsHtml() {
    var h = "";
    var n = Math.max(START_LIVES, S.lives);
    for (var i = 0; i < n; i++) h += '<i class="heart' + (i < S.lives ? " full" : "") + '" aria-hidden="true"></i>';
    return '<button class="stat hearts" id="hearts" data-act="shop" title="生命：每錯一次空一顆，全空就要從頭開始。點這裡去商店買愛心" aria-label="生命 ' + S.lives + ' 顆">' + h + "</button>";
  }

  /** 答錯一次扣一顆愛心；重譯已通過的句子不扣。回傳是否已經沒命 */
  function loseLife() {
    if (sc && sc.review) return false;
    S.lives = Math.max(0, S.lives - 1);
    save();
    var el = document.getElementById("hearts");
    if (el) {
      el.outerHTML = heartsHtml();
      var fresh = document.getElementById("hearts");
      fresh.classList.add("hurt");
    }
    if (S.lives <= 0) {
      setTimeout(showGameOver, 1100);
      return true;
    }
    return false;
  }

  function lifeNote() {
    if (sc && sc.review) return "";
    if (S.lives <= 0) return "三顆愛心都空了。";
    return "空了一顆愛心，還剩 " + S.lives + " 顆" + (S.lives === 1 && coins() >= HEART_PRICE ? "；可以去商店用金餅買。" : "。");
  }

  function showGameOver() {
    if (S.lives > 0) return;
    stopWalking();
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="生命用完"><article class="gameover">' +
      '<div class="years">愛心全空</div>' +
      '<div class="hearts-big"><i class="heart"></i><i class="heart"></i><i class="heart"></i></div>' +
      "<p>三條命都用完了。荊軻這一路要從衛國濮陽重新走起：譯簿、字卡、金餅都會清空。</p>" +
      '<div class="row" style="justify-content:center"><button class="btn btn-seal" id="restart">從頭開始</button></div>' +
      "</article></div>";
    modalRoot.querySelector("#restart").addEventListener("click", function () {
      modalRoot.innerHTML = "";
      restartGame();
    });
  }

  function restartGame() {
    S = fresh();
    S.started = true;
    save();
    sc = null;
    renderMap();
  }

  function openShop() {
    var full = S.lives >= MAX_LIVES;
    var afford = coins() >= HEART_PRICE;
    var hearts = "";
    for (var i = 0; i < MAX_LIVES; i++) hearts += '<i class="heart' + (i < S.lives ? " full" : "") + '"></i>';
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="商店"><article class="shop">' +
      '<header><h2>燕市・雜貨鋪</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div class="shop-row"><div class="shop-item"><div class="hearts-big">' + hearts + "</div>" +
      "<h4>生命愛心</h4><p>一顆 <b>" + HEART_PRICE + "</b> 枚金餅。最多帶 " + MAX_LIVES + " 顆。</p>" +
      '<button class="btn btn-seal" id="buy-heart"' + (full || !afford ? " disabled" : "") + ">" +
      (full ? "愛心已滿" : afford ? "買一顆（−" + HEART_PRICE + " 金餅）" : "金餅不夠") + "</button></div>" +
      '<div class="shop-info"><p>你有 <span class="coin-icon" aria-hidden="true"></span> <b>' + coins() + "</b> 枚金餅、<b>" + S.lives + "</b> 顆愛心。</p>" +
      '<p class="empty" id="shop-msg"></p></div></div>' +
      "</article></div>";
    bindClose();
    var b = modalRoot.querySelector("#buy-heart");
    b.addEventListener("click", function () {
      if (S.lives >= MAX_LIVES || coins() < HEART_PRICE) return;
      S.spent += HEART_PRICE;
      S.lives += 1;
      save();
      openShop();
      var msg = document.getElementById("shop-msg");
      if (msg) msg.textContent = "買好了。愛心 +1。";
      var top = document.getElementById("hearts");
      if (top) top.outerHTML = heartsHtml();
      var coinEl = app.querySelector(".coin-stat b");
      if (coinEl) coinEl.textContent = coins();
    });
  }

  /* ---------- 頂欄 ---------- */

  function topbarHtml(extra) {
    var wine = "";
    for (var i = 0; i < WINE_LOCK; i++) wine += '<i class="' + (i < S.wine ? "on" : "") + '"></i>';
    var nerve = Math.min(passedCount(), NERVE_NEED);
    return (
      '<header class="topbar">' +
      '<button class="btn btn-text brand" data-act="cover" aria-label="回封面">荊卿十年</button>' +
      heartsHtml() +
      coinHtml() +
      '<span class="stat">酒意 <span class="dots">' + wine + "</span></span>" +
      '<span class="stat">膽識 <b>' + nerve + "</b>/" + NERVE_NEED + "</span>" +
      (extra || "") +
      '<span class="spacer"></span>' +
      '<button class="btn btn-sm btn-shop" data-act="shop">商店</button>' +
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
      return '<button class="chip auth-chip" data-act="account">' + esc(s.user.name || s.user.username) +
        (s.user.group ? "・" + esc(s.user.group) : "") + "</button>";
    }
    if (s.offline) return '<span class="chip">離線</span>';
    return '<button class="chip auth-chip" data-act="login">登入</button>';
  }

  /* ---------- 封面 ---------- */

  var view = "cover";

  function renderCover() {
    view = "cover";
    stopWalking();
    document.documentElement.classList.remove("inner");
    var ages = D.stations.map(function (s) { return '<img src="' + s.portrait + '" alt="' + esc(s.ageLabel) + '的荊軻">'; }).join("");
    var cont = S.started && !allPassed();
    var waitingCloud = !W.session.checked || (W.session.user && !cloudReady);
    app.innerHTML =
      '<section class="cover" style="background-image:url(images/keyart.webp?v=20261217c)"><div class="cover-inner">' +
      '<div class="cover-kicker">史記・刺客列傳　譯文行路</div>' +
      "<h1>荊卿十年</h1>" +
      '<ul class="cover-rules">' +
      '<li><span class="heart full"></span><b>生命</b>開局 ' + START_LIVES + " 顆，答錯少一顆，用完從頭再走。</li>" +
      '<li><span class="coin-icon"></span><b>金餅</b>譯對就得；' + HEART_PRICE + " 枚換一顆生命，也能請小司馬解字。</li>" +
      "</ul>" +
      '<div class="cover-actions">' +
      (waitingCloud
        ? '<button class="btn btn-seal" type="button" disabled>正在讀取存檔……</button>'
        : '<button class="btn btn-seal" data-act="start">' + (cont ? "繼續上路" : allPassed() ? "再看一次地圖" : "跟司馬遷上路") + "</button>") +
      (S.started ? '<button class="btn" data-act="reset">從頭再來</button>' : "") +
      '<button class="btn btn-teal" data-act="wall">譯牆</button>' +
      (S.started ? '<button class="btn" data-act="shop">商店</button>' : "") +
      (allPassed() ? '<button class="btn" data-act="bonus">限時搶答</button><button class="btn" data-act="scroll">譯卷</button>' : "") +
      authChipHtml() +
      "</div>" +
      '<div class="cover-ages">' + ages + "</div>" +
      "</div></section>";
  }

  /* ---------- 地圖 ---------- */

  var walk = { target: null, keys: {}, raf: 0, last: 0, trailAcc: 0, after: null };

  // Waypoints (map %) between consecutive stations, keyed by the leg's destination.
  // 榆次→邯鄲 shares the painted road with 衛→榆次, so it runs as a parallel lane.
  var ROUTE_LEGS = {
    yuci: { via: [[45.6, 70.6], [43.2, 68.6], [38.2, 67.2], [33.2, 64.2], [28.2, 60.2], [23.2, 55.4], [19.4, 50.4]] },
    handan: { via: [[19.4, 50.4], [23.2, 55.4], [28.2, 60.2], [33.2, 64.2], [38.2, 67.2], [43.2, 68.6], [48, 67.4], [52.2, 64.6], [55.4, 60.4]], lane: 9 },
    gate: { via: [[61.4, 51.2], [64.2, 47.4], [66.2, 43.8], [68.1, 40.4]] },
    tavern: { via: [[75, 40.2], [83, 40], [88.4, 38.4]] },
    books: { via: [[86.4, 31.6], [75.5, 26], [67, 23]] },
    tian: { via: [[69, 17.6], [78.5, 16.2], [84, 18.2]] }
  };
  var TEA_LEG = [[76, 41.6], [81.6, 47.2], [84, 52]];

  function smoothPath(pts) {
    var d = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += " C" + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + " " + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) +
        " " + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + " " + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) +
        " " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return d;
  }

  function laneShift(pts, off) {
    return pts.map(function (p, i) {
      var a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      var w = Math.min(1, i, pts.length - 1 - i);
      return [p[0] - (dy / len) * off * w, p[1] + (dx / len) * off * w];
    });
  }

  function routeSvg(nxt) {
    var px = function (p) { return [p[0] * 12.8, p[1] * 7.2]; };
    var paths = "";
    D.stations.forEach(function (st, i) {
      var leg = ROUTE_LEGS[st.id];
      if (!leg || i === 0) return;
      var prev = D.stations[i - 1];
      var pts = [[prev.map.x, prev.map.y]].concat(leg.via, [[st.map.x, st.map.y]]).map(px);
      if (leg.lane) pts = laneShift(pts, leg.lane);
      var state = passed(st.id) ? "done" : nxt && st.id === nxt.id && passed(prev.id) ? "next" : "todo";
      var d = smoothPath(pts);
      paths += '<path class="leg-halo leg-' + state + '" d="' + d + '"/><path class="leg leg-' + state + '" d="' + d + '"/>';
    });
    var gate = D.stations.filter(function (s) { return s.id === "gate"; })[0];
    if (gate) {
      var tea = [[gate.map.x, gate.map.y]].concat(TEA_LEG, [[D.TEA.map.x, D.TEA.map.y]]).map(px);
      paths = '<path class="leg-tea" d="' + smoothPath(tea) + '"/>' + paths;
    }
    return '<svg class="map-route" viewBox="0 0 1280 720" preserveAspectRatio="none" aria-hidden="true">' + paths + "</svg>";
  }

  function renderMap() {
    view = "map";
    document.documentElement.classList.add("inner");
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
        st.order + "・" + esc(st.name) + '</span><span class="meta">' + (done ? "已譯通" : esc(st.region)) + "</span></button></li>";
    }).join("");
    var held = S.cards.length
      ? '<div class="card-row">' + S.cards.map(function (c) { return '<span class="wcard">' + esc(D.CARDS[c].w) + "<small>" + esc(D.CARDS[c].mean) + "</small></span>"; }).join("") + "</div>"
      : '<p class="empty">還沒有字卡。</p>';
    var guide = S.msg || defaultGuide();

    app.innerHTML =
      topbarHtml(allPassed() ? '<button class="btn btn-sm btn-seal" data-act="bonus">限時搶答</button><button class="btn btn-sm btn-seal" data-act="final">到此一言</button>' : "") +
      '<main class="map-layout"><div>' +
      '<div class="map-frame" id="map" style="background-image:url(images/journey-map.webp?v=20261216d)">' +
      routeSvg(nxt) +
      '<span class="geo-label geo-qin" style="left:5%;top:27%">秦<small>咸陽在西</small></span>' +
      '<span class="river-label" style="left:73.4%;top:49.8%;transform:translate(-50%,-50%) rotate(12deg)">易水</span>' +
      '<span class="river-label river-he" style="left:91%;top:68.4%;transform:translate(-50%,-50%) rotate(-11deg)">黃河</span>' +
      markers +
      '<div class="avatar" id="avatar"><img src="' + hero.portrait + '" alt="' + esc(hero.ageLabel) + '的荊軻"></div>' +
      '<div class="prompt hidden" id="prompt"></div>' +
      "</div>" +
      "</div>" +
      '<aside class="side">' +
      '<section class="panel"><h3>荊軻</h3><div class="hero-card"><img src="' + hero.portrait + '" alt="">' +
      '<div><div class="hero-age">' + esc(hero.ageLabel) + "</div>" +
      '<div class="hero-meta">' + (nxt ? "往 " + esc(nxt.region) + "・" + esc(nxt.name) : "七站都走完了") + "</div></div></div>" +
      '<div class="timeline">' + timeline + "</div></section>" +
      '<section class="panel helper-panel"><img class="helper-face" src="' + HELPER_IMG + '" alt="小司馬">' +
      "<div><h3>" + esc(guide[0]) + '說</h3><p class="helper-say">' + esc(guide[1]) + "</p></div></section>" +
      '<section class="panel"><h3>地點</h3><ul class="place-list">' + list + "</ul></section>" +
      '<section class="panel"><h3>字卡冊</h3>' + held +
      "</section>" +
      "</aside></main>";

    fitScene();
    var map = document.getElementById("map");
    placeAvatar();
    var heroImg = map.querySelector(".avatar img");
    if (heroImg && !heroImg.complete) heroImg.addEventListener("load", function () { placeAvatar(); updatePrompt(); });
    map.addEventListener("click", function (e) {
      if (e.target.closest(".marker") || e.target.closest(".prompt")) return;
      var r = map.getBoundingClientRect();
      walkTo({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
    });
    updatePrompt();
    var auto = S.autoWalk && nxt && S.autoWalk === nxt.id ? nxt : null;
    if (S.autoWalk) { S.autoWalk = null; save(); }
    var go = auto ? function () { autoWalkTo(auto); } : null;
    if (S.lives <= 0) showGameOver();
    else if (S.seenAge !== hero.age) showAgeShift(hero, go);
    else if (go) go();
  }

  /** 剛譯通一站：記下下一站，回到地圖時荊軻自己沿路走過去 */
  function markAutoWalk() {
    var n = nextStation();
    S.autoWalk = n ? n.id : null;
  }

  function routePoints(st) {
    var leg = ROUTE_LEGS[st.id];
    var end = [st.map.x, st.map.y + 2];
    if (!leg) return [end];
    var pts = leg.via.slice();
    if (leg.lane) {
      var idx = D.order.indexOf(st.id);
      var prev = D.stations[idx - 1];
      var px = [[prev.map.x, prev.map.y]].concat(pts, [[st.map.x, st.map.y]]).map(function (p) { return [p[0] * 12.8, p[1] * 7.2]; });
      pts = laneShift(px, leg.lane).slice(1, -1).map(function (p) { return [p[0] / 12.8, p[1] / 7.2]; });
    }
    return pts.concat([end]);
  }

  function autoWalkTo(st) {
    if (view !== "map") return;
    var pts = routePoints(st);
    say(HELPER, "荊軻收拾行囊，沿著朱紅的路往「" + st.name + "」走去……");
    var guide = app.querySelector(".helper-say");
    if (guide) guide.textContent = S.msg[1];
    var mk = app.querySelector('.marker[data-go="' + st.id + '"]');
    if (mk) mk.classList.add("arriving");
    (function next(i) {
      if (view !== "map") return;
      if (i >= pts.length) {
        S.msg = [HELPER, "到了「" + st.name + "」。"];
        save();
        if (guide) guide.textContent = S.msg[1];
        if (mk) mk.classList.remove("arriving");
        return;
      }
      walkTo({ x: pts[i][0], y: pts[i][1] }, function () { next(i + 1); });
    })(0);
  }

  function defaultGuide() {
    var nxt = nextStation();
    if (!nxt) {
      return [HELPER, S.finalNote ? "十年走完了。" : "十年走完了。荊軻是個怎樣的人？寫在竹簡上吧。"];
    }
    if (!S.started || passedCount() === 0) return [HELPER, "第一站：黃河邊的衛國濮陽。"];
    return [HELPER, "下一站：" + nxt.region + "・" + nxt.name + "。"];
  }

  function stationPos(id) { return id === "tea" ? D.TEA.map : D.byId[id].map; }

  function placeAvatar() {
    var a = document.getElementById("avatar");
    if (!a) return;
    a.style.left = S.pos.x + "%";
    a.style.top = S.pos.y + "%";
    var h = a.offsetHeight;
    var topPx = (S.pos.y / 100) * a.parentNode.clientHeight;
    var lift = h ? Math.min(92, ((topPx - 6) / h) * 100) : 92;
    avatarLow = lift < 92;
    avatarLift = Math.max(0, lift);
    a.style.transform = avatarLow ? "translate(-50%," + (-avatarLift).toFixed(1) + "%)" : "";
  }
  var avatarLow = false, avatarLift = 92;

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
    var a = document.getElementById("avatar");
    if (avatarLow && a) {
      el.style.top = ((a.offsetTop + a.offsetHeight * (1 - avatarLift / 100)) / a.parentNode.clientHeight * 100 + 1) + "%";
      el.style.transform = "translate(-50%, 0)";
    } else {
      el.style.top = Math.max(6, S.pos.y - 9) + "%";
      el.style.transform = "";
    }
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
    if (S.lives <= 0) return showGameOver();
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

  function showAgeShift(hero, after) {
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
      "<p>下一站：" + esc(hero.region) + "・" + esc(hero.name) + "</p>" +
      '<button class="btn btn-seal" data-close>上路</button></article></div>';
    modalRoot.querySelector("[data-close]").addEventListener("click", function () {
      modalRoot.innerHTML = "";
      if (after) after();
    });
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
    if (st.fill) steps.push("fill");
    steps.push("done");
    return steps;
  }

  function preloadArt(id) {
    var a = ART[id];
    Object.keys(a).forEach(function (k) {
      [].concat(a[k]).forEach(function (url) { new Image().src = url; });
    });
  }

  function openScene(id, review) {
    stopWalking();
    preloadArt(id);
    view = "scene";
    sc = {
      id: id,
      steps: stepsFor(D.byId[id], review),
      i: 0,
      lineIdx: 0,
      asks: 0,
      guessCredit: false,
      gloss: null,
      feedback: null,
      g: {},
      typed: true,
      bg2: false,
      fx: "enter",
      review: review,
      art: null,
      failed: false,
      shown: {},
      hist: {}
    };
    renderScene();
    cue();
    if (step() === "done") openReview(D.byId[id]);
  }

  function step() { return sc.steps[sc.i]; }
  function advance() {
    if (sc.i >= sc.steps.length - 1) return;
    sc.hist[sc.i] = { g: sc.g, feedback: sc.feedback, typed: sc.typed, holdPass: sc.holdPass, bg2: sc.bg2 };
    sc.i += 1;
    sc.g = {};
    sc.feedback = null;
    sc.gloss = null;
    sc.typed = true;
    sc.holdPass = false;
    sc.judging = false;
    sc.failed = false;
    renderScene();
    cue();
    if (step() === "done") openReview(D.byId[sc.id]);
  }

  function canGoBack() {
    return sc.i > 0 || (step() === "intro" && sc.lineIdx > 0);
  }

  function goBack() {
    if (sc.judging) return;
    if (step() === "intro" && sc.lineIdx > 0) {
      sc.lineIdx -= 1;
      return renderScene();
    }
    if (sc.i === 0) return renderMap();
    sc.i -= 1;
    var h = sc.hist[sc.i] || {};
    sc.g = h.g || {};
    sc.feedback = h.feedback || null;
    sc.typed = h.typed !== false;
    sc.holdPass = !!h.holdPass;
    sc.bg2 = !!h.bg2;
    sc.gloss = null;
    sc.failed = false;
    if (step() === "intro") sc.lineIdx = introLines(D.byId[sc.id]).length - 1;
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

  /** 每一句新內容配一張圖：序幕三句、小遊戲、找原文、翻譯、填空（問／答）、譯通 */
  var B = "images/beats/";
  var ART = {
    wei: { intro: [B + "wei-1.webp", B + "wei-2.webp", B + "wei-3.webp"], game: "images/scene-wei.webp", translate: "images/scene-wei-2.webp", done: B + "wei-done.webp" },
    yuci: { intro: [B + "yuci-1.webp", B + "yuci-2.webp", B + "yuci-3.webp"], game: "images/scene-yuci.webp", translate: B + "yuci-tr.webp", choice: "images/scene-yuci-gone.webp", done: B + "yuci-done.webp" },
    handan: { intro: [B + "handan-1.webp", "images/scene-handan.webp", B + "handan-3.webp"], choice: B + "handan-choice.webp", translate: "images/scene-handan-2.webp", done: B + "handan-done.webp" },
    gate: { intro: [B + "gate-1.webp", B + "gate-2.webp", "images/scene-gate.webp"], game: "images/scene-gate-2.webp", translate: B + "gate-tr.webp", fill: B + "gate-fill.webp", fill2: B + "gate-fill2.webp", done: B + "gate-done.webp" },
    tavern: { intro: [B + "tavern-1.webp", B + "tavern-2.webp", B + "tavern-3.webp"], game: "images/scene-tavern-joy.webp", game2: "images/scene-tavern-weep.webp", translate: "images/scene-tavern-weep.webp", fill: B + "tavern-fill.webp", fill2: B + "tavern-fill2.webp", done: B + "tavern-done.webp" },
    books: { intro: [B + "books-1.webp", "images/scene-books.webp", B + "books-3.webp"], game: B + "books-game.webp", translate: "images/scene-books-2.webp", fill: B + "books-fill.webp", fill2: B + "books-fill2.webp", done: B + "books-done.webp" },
    tian: { intro: ["images/scene-tian.webp", B + "tian-2.webp", B + "tian-3.webp"], game: B + "tian-game.webp", translate: "images/scene-tian-2.webp", done: B + "tian-done.webp" }
  };
  var NARRATED = ["燕人", "書販", "衛元君"];

  function introLines(st) {
    return INTRO[st.id].map(function (l) { return [l[0], l[1] === "@context" ? st.context : l[1]]; });
  }

  function artFor(st, s) {
    var a = ART[st.id];
    if (s === "intro") return a.intro[Math.min(sc.lineIdx, a.intro.length - 1)];
    if (s === "game") return (sc.bg2 && a.game2) || a.game || st.scene;
    if (s === "fill") return (sc.g.picked != null && a.fill2) || a.fill || st.scene;
    return a[s] || (s === "done" ? st.scene2 || st.scene : st.scene);
  }

  /** 漫畫框裡的那一句：《史記》、小司馬用旁白框；人物開口用對話泡泡 */
  function bubbleFor(st, s) {
    if (s === "intro") {
      var l = introLines(st)[sc.lineIdx];
      return { who: l[0], html: esc(l[1]) };
    }
    if (s === "game") {
      if (isPov(st, s)) return { who: "荊軻（你）", html: esc(st.pov.text), pov: true };
      if (st.game.type === "ledger") return { who: "田光", html: "從衛到燕，十年。人人說你是酒徒、是被瞪走的、是不敢還口的。你自己的譯文裡，寫的不是這些。" };
      return { who: HELPER, html: esc(st.game.prompt) };
    }
    if (s === "choice") return { who: NARR, html: esc(st.choice.pin) };
    if (s === "translate") {
      var who = NARRATED.indexOf(st.speaker) !== -1 ? NARR : st.speaker;
      return { who: who, html: originalHtml(st) + speakBtn(st.reading || st.original, "原文"), original: true };
    }
    if (s === "fill") {
      if (sc.g.picked != null) return { who: "荊軻", html: esc(st.fill.original) + "。", original: true };
      return { who: st.fill.asker, html: esc(st.fill.ask.split("從原文")[0]) };
    }
    if (st.after) return { who: NARR, html: esc(st.after) };
    return { who: HELPER, html: esc(st.afterNote || "") };
  }

  function bubbleHtml(b) {
    var cap = b.who === NARR || b.who === HELPER;
    var cls = "bubble" + (cap ? " caption" : " say") + (b.who === "荊軻" || b.pov ? " tail-left" : " tail-right") +
      (b.who === NARR ? " narr" : "") + (b.pov ? " pov-say" : "") + (b.original ? " is-original" : "");
    return '<div class="' + cls + '" id="bubble">' +
      (b.original ? '<span class="seal">待譯</span>' : "") +
      '<span class="who">' + (b.who === HELPER ? '<img src="' + HELPER_IMG + '" alt="">' : "") + esc(b.who === NARR ? "《史記》" : b.who) + "</span>" +
      '<div class="says">' + b.html + "</div></div>";
  }

  function renderScene() {
    var st = D.byId[sc.id];
    var s = step();
    document.documentElement.classList.add("inner");
    var art = artFor(st, s);
    var prevArt = sc.art;
    sc.art = art;
    var stageCls = "stage";
    if (st.id === "books" || st.id === "tavern") {
      if (S.wine >= WINE_LOCK) stageCls += " sway-hard";
      else if (S.wine >= 2) stageCls += " sway";
    }
    var pov = isPov(st, s);
    if (pov) stageCls += " pov";
    if (sc.fx === "enter" || sc.fx === "pass") stageCls += " fx-" + sc.fx;
    var dialogCls = "dialog" + (sc.failed ? " fail" : "") + (sc.fx === "shake" ? " fx-shake" : "");
    sc.fx = null;
    var stage =
      '<div class="' + stageCls + '" id="stage">' +
      (prevArt && prevArt !== art ? '<div class="bg prev" style="background-image:url(' + prevArt + ')"></div>' : "") +
      '<div class="bg kb' + (prevArt && prevArt !== art ? " fade-in" : "") + '" id="bg" style="background-image:url(' + art + ')"></div>' +
      '<div class="speed" id="speed"></div>' +
      '<img class="portrait" src="' + st.portrait + '" alt="' + esc(st.ageLabel) + '的荊軻">' +
      '<div class="nameplate"><b>荊軻</b><span>' + esc(st.ageLabel) + "</span></div>" +
      '<div class="placeplate">' + esc(st.name) + "</div>" +
      bubbleHtml(bubbleFor(st, s)) +
      (s === "done" && !sc.review ? '<div class="stamp">譯通</div>' : "") +
      (pov ? '<div class="pov-banner">第一人稱・此刻，你就是荊軻</div><div class="pov-vignette"></div>' : "") +
      '<button class="jinnang" data-act="jinnang"><img src="' + HELPER_IMG + '" alt=""><span>錦囊</span></button>' +
      '<div class="dim" id="dim"></div></div>';

    var panel = "";
    if (s === "intro") panel = introPanel(st);
    else if (s === "game") panel = gamePanel(st);
    else if (s === "choice") panel = choicePanel(st);
    else if (s === "translate") panel = translatePanel(st);
    else if (s === "fill") panel = fillPanel(st);
    else panel = donePanel(st);

    app.innerHTML =
      topbarHtml() +
      '<main class="scene-wrap"><div class="scene-col">' + stage +
      '<section class="' + dialogCls + '" id="dialog"><div class="dialog-main">' + panel + "</div>" +
      '<nav class="dialog-nav">' +
      (canGoBack() ? '<button class="btn btn-sm" data-act="back">← 上一步</button>' : "") +
      '<button class="btn btn-text btn-sm" data-act="map">回地圖</button></nav></section></div></main>';
    fitScene();
    if (s === "game") mountGame(st);
  }

  function fitScene() {
    var bar = app.querySelector(".topbar");
    if (bar) document.documentElement.style.setProperty("--topbar-h", bar.offsetHeight + "px");
  }
  window.addEventListener("resize", function () {
    if (view === "cover") return;
    fitScene();
    if (view === "map") { placeAvatar(); updatePrompt(); }
  });

  /** 換圖但不重畫整個場景（擊筑由樂轉泣用） */
  function swapArt(url) {
    var stage = document.getElementById("stage");
    var cur = document.getElementById("bg");
    if (!stage || !cur) return;
    sc.art = url;
    cur.removeAttribute("id");
    var next = document.createElement("div");
    next.className = "bg kb fade-in";
    next.id = "bg";
    next.style.backgroundImage = "url(" + url + ")";
    cur.insertAdjacentElement("afterend", next);
  }

  /** 三個關鍵時刻切到主角視角：對視蓋聶、博局被罵、擊筑和歌 */
  function isPov(st, s) {
    if (!st.pov || st.pov.step !== s || sc.review) return false;
    if (s === "game") return !sc.g.done;
    if (s === "choice") {
      var real = st.choice.options.filter(function (o) { return o.real; })[0];
      return !(sc.g.picked && sc.g.picked[real.t]);
    }
    return true;
  }

  function introPanel(st) {
    var lines = introLines(st);
    var more = sc.lineIdx < lines.length - 1;
    var dots = lines.map(function (l, i) { return '<i class="' + (i <= sc.lineIdx ? "on" : "") + '"></i>'; }).join("");
    var extra = "";
    if (st.id === "tavern" && !more) {
      extra = '<button class="btn" data-act="drink">再喝一碗（酒意 +1）</button>';
    }
    return '<div class="intro-foot"><span class="beat-dots" aria-label="第 ' + (sc.lineIdx + 1) + " / " + lines.length + ' 句">' + dots + "</span>" +
      '<div class="row">' + (more ? '<button class="btn btn-seal" data-act="line">繼續</button>' : '<button class="btn btn-seal" data-act="next">繼續</button>') + extra + "</div></div>";
  }

  function choicePanel(st) {
    var c = st.choice;
    var picked = sc.g.picked || {};
    var real = c.options.filter(function (o) { return o.real; })[0];
    var gotReal = picked[real.t];
    var html = '<div class="task"><h4>' + esc(c.prompt) + '</h4><div class="choices">' +
      c.options.map(function (o, i) {
        var cls = "choice" + (picked[o.t] ? (o.real ? " real" : " fake") : "");
        return '<button class="' + cls + '" data-choice="' + i + '"' + (gotReal ? " disabled" : "") + ">" + esc(o.t) + "</button>";
      }).join("") + "</div>";
    if (sc.g.last != null) {
      var o = c.options[sc.g.last];
      html += lineHtml(o.real ? NARR : HELPER, o.real ? o.r : o.r + "　這不是史書寫的。" + (sc.g.lifeNote || "") + "再選一次。", o.real ? "ok" : "warn");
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
        var btn = '<button class="glow' + (hasCard(hit[1]) ? " have" : "") + '" data-word="' + hit[1] + '">' + esc(hit[0]) + "</button>";
        out += sc.shown[hit[1]]
          ? '<span class="gw">' + btn + '<span class="gw-note">' + esc(D.CARDS[hit[1]].mean) + "</span></span>"
          : btn;
        i += hit[0].length;
      } else {
        out += esc(text[i]);
        i += 1;
      }
    }
    return out;
  }

  function answerBoxHtml(value, placeholder) {
    return '<div class="answer-wrap"><textarea class="answer" id="answer" rows="2" maxlength="80" placeholder="' + esc(placeholder) + '" autocomplete="off" spellcheck="false">' + esc(value) + "</textarea>" +
      '<p class="typed-flag" id="typed-flag"' + (sc.typed ? " hidden" : "") + ">" + PASTE_NOTE + "</p></div>";
  }

  function translatePanel(st) {
    var p = prog(st.id);
    if (st.id === "tavern" && S.wine >= WINE_LOCK) {
      return lineHtml(HELPER, "酒意太濃了，字都在晃。回地圖去易水茶棚喝碗熱茶，醒了再回來譯。", "warn") +
        '<div class="row"><button class="btn btn-seal" data-act="map">去茶棚</button></div>';
    }
    var html = '<div class="task task-translate">' +
      '<div class="answer-row">' + answerBoxHtml(sc.g.draft != null ? sc.g.draft : p.passed ? p.text : "", "把框裡的原文譯成白話……") +
      '<div class="answer-btns"><button class="btn btn-seal" data-act="' + (sc.holdPass ? "next" : "submit") + '"' + (sc.judging ? " disabled" : "") + ">" +
      (sc.judging ? "評閱中……" : sc.holdPass ? "繼續" : "送出譯文") + "</button>" +
      (p.misses >= 3 && !sc.review && !sc.holdPass ? '<button class="btn btn-sm btn-text" data-act="peek">看官方對照</button>' : "") +
      "</div></div>";
    if (sc.gloss) html += '<div class="gloss">' + esc(sc.gloss) + "</div>";
    if (sc.feedback) html += lineHtml(sc.feedback[0], sc.feedback[1], sc.holdPass ? "ok" : "warn");
    return html + "</div>";
  }

  function fillPanel(st) {
    var f = st.fill;
    var html = '<div class="task">';
    if (sc.g.picked == null) {
      html += '<h4>哪一句是回答？</h4><div class="clauses">' +
        f.passage.map(function (c, i) {
          var cls = "clause" + (sc.g.wrong && sc.g.wrong.indexOf(i) !== -1 ? " fake" : "");
          return '<button class="' + cls + '" data-clause="' + i + '">' + esc(c) + "</button>";
        }).join('<span class="punc">，</span>') + '<span class="punc">。</span></div>';
    }
    if (sc.g.wrong && sc.g.picked == null) html += lineHtml(HELPER, f.wrong + (sc.g.lifeNote ? "　" + sc.g.lifeNote : ""), "warn");
    if (sc.g.picked != null) {
      if (sc.g.fillDone) {
        if (sc.g.fillVerdict) html += lineHtml(HELPER, sc.g.fillVerdict, "ok");
        html += '<div class="answer-row"><dl class="ref ref-inline"><dt>你的譯文</dt><dd>' + esc(sc.g.fillText) + "</dd><dt>參考譯文</dt><dd>" + esc(f.reference) + "</dd></dl>" +
          '<div class="answer-btns"><button class="btn btn-seal" data-act="next">繼續</button></div></div>';
      } else {
        html += '<div class="answer-row">' + answerBoxHtml(sc.g.draft || "", "把荊軻這一句譯成白話……") +
          '<div class="answer-btns"><button class="btn btn-seal" data-act="fillsubmit"' + (sc.judging ? " disabled" : "") + ">" +
          (sc.judging ? "評閱中……" : "送出") + "</button>" +
          ((sc.g.fillMiss || 0) >= 2 ? '<button class="btn btn-sm btn-text" data-act="fillpeek">看參考譯文</button>' : "") + "</div></div>";
        if (sc.feedback) html += lineHtml(sc.feedback[0], sc.feedback[1], "warn");
      }
    }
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

  function donePanel(st) {
    var p = prog(st.id);
    var html = "";
    if (st.afterNote) html += lineHtml(HELPER, st.afterNote);
    html += '<div class="row"><button class="btn btn-seal" data-act="review">展卷溫習</button>';
    if (!p.peeked) {
      html += W.session.user
        ? '<button class="btn btn-teal" data-act="push">推上譯牆</button>'
        : '<button class="btn btn-teal" data-act="login">登入後推上譯牆</button>';
    }
    html += '<button class="btn" data-act="retranslate">重譯這一句</button>';
    if (st.id === "tian") html += '<button class="btn btn-seal" data-act="final">到此一言</button><button class="btn" data-act="bonus">限時搶答</button><button class="btn" data-act="scroll">譯卷</button>';
    else html += '<button class="btn" data-act="map">往下一站</button>';
    html += '<span class="empty" id="push-msg"></span></div>';
    return html;
  }

  /* ---------- 展卷溫習：線裝書 ---------- */

  function openReview(st) {
    var p = prog(st.id);
    if (!p.passed) return;
    var u = W.session.user;
    var ids = st.cards.concat(st.bonusCard ? [st.bonusCard] : []);
    var words = ids.map(function (c) {
      var k = D.CARDS[c];
      return "<p><b>" + esc(k.w) + "</b>　" + esc(k.mean) + "。</p>";
    }).join("");
    var verdict = p.peeked ? "對照過，不另評。" : esc(p.verdict || "通過") + (p.verdictHint ? "。" + esc(p.verdictHint) : "");
    var acts = '<button class="btn btn-seal" data-rv="close">' + (st.id === "tian" ? "闔上" : "闔上，往下一站") + "</button>";
    if (st.id === "tian") acts = '<button class="btn btn-seal" data-rv="final">到此一言</button>' + acts;
    if (!p.peeked) acts += u ? '<button class="btn btn-teal" data-rv="push">推上譯牆</button>' : '<button class="btn btn-teal" data-rv="login">登入後推上譯牆</button>';
    acts += '<button class="btn" data-rv="retranslate">重譯這一句</button>';
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="展卷溫習"><article class="guji">' +
      '<div class="guji-book"><div class="guji-page">' +
      '<h3 class="guji-title">荊卿十年　卷' + cnNum(st.order) + "　" + esc(st.name) + "</h3>" +
      '<p class="guji-orig">' + esc(st.original) + "</p>" +
      '<p><span class="guji-tag">譯</span>' + esc(p.text) + "</p>" +
      '<p><span class="guji-tag">對照</span>' + esc(st.reference) + "</p>" +
      '<p><span class="guji-tag">評</span>' + verdict + "</p>" +
      '<div class="guji-words"><span class="guji-tag">字詞</span>' + words + "</div>" +
      (st.afterNote ? '<p class="guji-after"><span class="guji-tag">按</span>' + esc(st.afterNote) + "</p>" : "") +
      "</div></div>" +
      '<div class="row guji-acts">' + acts + '<span class="empty" id="rv-msg"></span></div>' +
      "</article></div>";
    var m = modalRoot.firstChild;
    var close = function () { modalRoot.innerHTML = ""; if (view === "scene") renderScene(); };
    m.addEventListener("click", function (e) {
      if (e.target === m) return close();
      var b = e.target.closest("[data-rv]");
      if (!b) return;
      var a = b.getAttribute("data-rv");
      if (a === "close") {
        modalRoot.innerHTML = "";
        return st.id === "tian" || sc.review ? renderScene() : renderMap();
      }
      if (a === "final") return openFinal();
      if (a === "login") return W.openLogin(modalRoot, function () { openReview(st); });
      if (a === "retranslate") { modalRoot.innerHTML = ""; return retranslate(); }
      if (a === "push") {
        var msg = m.querySelector("#rv-msg");
        b.disabled = true;
        W.push(st.id, p.text).then(function (r) {
          b.disabled = false;
          msg.textContent = r.ok ? "已推上譯牆。" : r.error;
        });
      }
    });
  }

  function retranslate() {
    sc.steps = ["translate"];
    sc.i = 0;
    sc.review = true;
    sc.g = {};
    sc.shown = {};
    sc.typed = true;
    renderScene();
  }

  /* ---------- 到此一言：竹簡 ---------- */

  var TRAIT_MAX = 24;
  var SLIP_CHARS = 13;

  function finalText(n) {
    return n.trait + "——「" + D.byId[n.q].original.replace(/。$/, "") + "」";
  }

  function parseFinal(text) {
    var m = String(text || "").match(/^([\s\S]+)——「([\s\S]+)」$/);
    return m ? { trait: m[1], quote: m[2] } : null;
  }

  function chunk(s, n) {
    var out = [];
    for (var i = 0; i < s.length; i += n) out.push(s.slice(i, i + n));
    return out;
  }

  function slipsHtml(trait, quote, author, small) {
    var slips = [];
    if (trait) slips = slips.concat(chunk("荊軻，" + trait.replace(/[。．.]$/, "") + "。", SLIP_CHARS));
    if (quote) slips = slips.concat(chunk("「" + quote + "」", SLIP_CHARS));
    while (slips.length < (small ? 0 : 5)) slips.push("");
    if (author) slips.push(author + "　書");
    return '<div class="jiandu' + (small ? " small" : "") + '">' + slips.map(function (t, i) {
      return '<span class="slip' + (author && i === slips.length - 1 ? " sign" : "") + '">' + esc(t) + "</span>";
    }).join("") + "</div>";
  }

  function openFinal() {
    if (!allPassed()) return;
    var u = W.session.user;
    var me = u ? u.name || u.username : "";
    var draft = S.finalNote ? { trait: S.finalNote.trait, q: S.finalNote.q } : { trait: "", q: null };
    var classNotes = null;
    function quoteOf(q) { return q ? D.byId[q].original.replace(/。$/, "") : ""; }
    function preview() {
      var box = modalRoot.querySelector("#fn-slips");
      if (box) box.innerHTML = slipsHtml(draft.trait, quoteOf(draft.q), S.finalNote ? me : "");
    }
    function classHtml() {
      if (!u) return "";
      if (classNotes === null) return '<p class="empty">讀取同學的竹簡……</p>';
      var list = classNotes.map(function (n) { return { p: parseFinal(n.text), n: n }; }).filter(function (x) { return x.p && !x.n.mine; });
      if (!list.length) return "";
      return '<h4>同學的竹簡</h4><div class="class-slips">' + list.map(function (x) {
        return slipsHtml(x.p.trait, x.p.quote, x.n.author, true);
      }).join("") + "</div>";
    }
    function render() {
      modalRoot.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" aria-label="到此一言"><article class="final-box">' +
        '<header><h2>到此一言</h2><button class="btn btn-text" data-close>關閉</button></header>' +
        '<div class="final-grid"><div class="final-form">' +
        "<h4>十年走完，荊軻是個怎樣的人？</h4>" +
        '<input class="fn-input" id="fn-trait" maxlength="' + TRAIT_MAX + '" value="' + esc(draft.trait) + '" placeholder="例如：受辱能忍，深沉好書" autocomplete="off">' +
        "<h4>哪一句原文是證據？</h4>" +
        '<div class="fn-quotes">' + D.stations.map(function (st) {
          return '<button class="choice' + (draft.q === st.id ? " real-pick" : "") + '" data-q="' + st.id + '">' + esc(st.original) + "</button>";
        }).join("") + "</div>" +
        '<div class="row"><button class="btn btn-seal" data-fn-save>書於竹簡</button><span class="empty" id="fn-msg"></span></div>' +
        '</div><div class="fn-slips" id="fn-slips"></div></div>' +
        '<div id="fn-class">' + classHtml() + "</div>" +
        "</article></div>";
      preview();
      var m = modalRoot.firstChild;
      bindClose();
      var input = m.querySelector("#fn-trait");
      input.addEventListener("input", function () { draft.trait = input.value.trim(); preview(); });
      input.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) saveFinal(); });
      m.addEventListener("click", function (e) {
        var q = e.target.closest("[data-q]");
        if (q) {
          draft.q = q.getAttribute("data-q");
          m.querySelectorAll("[data-q]").forEach(function (b) { b.classList.toggle("real-pick", b === q); });
          preview();
          sfxClack();
          return;
        }
        if (e.target.closest("[data-fn-save]")) saveFinal();
      });
    }
    function saveFinal() {
      var msg = modalRoot.querySelector("#fn-msg");
      if (!draft.trait) { msg.textContent = "先寫荊軻是個怎樣的人。"; return; }
      if (!draft.q) { msg.textContent = "再選一句原文作證。"; return; }
      S.finalNote = { trait: draft.trait, q: draft.q };
      save();
      sfxBrush();
      preview();
      if (!u) { msg.textContent = "書好了。"; return; }
      msg.textContent = "書寫中……";
      W.postNote("tian", finalText(S.finalNote)).then(function (r) {
        msg.textContent = r.ok ? "書好了，同學看得到。" : r.error;
        if (r.ok) loadClass();
      });
    }
    function loadClass() {
      if (!u) return;
      W.notes("tian").then(function (r) {
        classNotes = r.ok ? r.notes : [];
        var box = modalRoot.querySelector("#fn-class");
        if (box) box.innerHTML = classHtml();
      });
    }
    render();
    loadClass();
  }

  /* ---------- 小遊戲 ---------- */

  function gamePanel(st) {
    var g = st.game;
    var html = '<div class="task">';
    if (g.type === "pitch" || g.type === "quiz") {
      html += '<div class="choices">' + g.options.map(function (o, i) {
        return '<button class="choice" data-pick="' + i + '"' + (sc.g.done ? " disabled" : "") + ">" + esc(o.t) + "</button>";
      }).join("") + "</div>";
      if (sc.g.last != null) {
        var o = g.options[sc.g.last];
        html += lineHtml(g.type === "pitch" ? "衛元君" : o.ok ? "燕人" : HELPER, o.r + (g.type === "quiz" && !o.ok && sc.g.lifeNote ? "（" + sc.g.lifeNote + "）" : ""), g.type === "quiz" && !o.ok ? "warn" : "");
      }
      if (sc.g.done && g.outro) html += lineHtml(HELPER, g.outro);
    } else if (g.type === "stare") {
      html += '<div class="meter"><i id="stare-meter"></i></div>' +
        '<div class="row"><button class="btn btn-seal hold-btn" id="hold"' + (sc.g.done ? " disabled" : "") + ">按住・迎著他的眼睛</button>" +
        '<span class="empty" id="stare-msg">' + (sc.g.done ? "你沒有移開。他也沒有。" : "") + "</span></div>";
    } else if (g.type === "zhu") {
      html += '<p class="zhu-mode" id="zhu-mode">' + "宮・商・角・徵・羽" + "</p>" +
        '<div class="zhu-track" id="zhu"><div class="zhu-target"></div></div>' +
        '<div class="row"><button class="btn btn-seal" id="zhu-hit" disabled>和（空白鍵）</button>' +
        '<button class="btn" id="zhu-start"' + (sc.g.done ? " disabled" : "") + ">" + (sc.g.tries ? "再擊一次" : "擊筑") + "</button>" +
        '<span class="empty" id="zhu-msg">' + (sc.g.done ? "相樂也。" : "") + "</span></div>";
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
      }).join("") + "</div>";
      sc.g.done = true;
    }
    if (sc.g.done) {
      html += '<div class="row"><button class="btn btn-seal" data-act="next">繼續</button>' +
        '<span class="empty">得到字卡：' + st.cards.map(function (c) { return "「" + esc(D.CARDS[c].w) + "」"; }).join("") + "</span></div>";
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
    var level = 0, holding = false, raf = 0, last = 0, drawn = false, beat = 0;
    function tick(ts) {
      var dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      level += holding ? dt / 3 : -dt / 1.5;
      level = Math.max(0, level);
      meter.style.width = Math.min(100, level * 100) + "%";
      if (holding) {
        beat -= dt;
        if (beat <= 0) { sfxHeart(level > 0.6); beat = 0.95 - level * 0.5; }
      }
      if (level >= 1) {
        speed.classList.remove("on");
        sfxClash();
        setTimeout(sfxSword, 250);
        return finishGame(st);
      }
      if (!holding && level === 0) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
    }
    function down(e) {
      e.preventDefault();
      holding = true;
      beat = 0;
      if (!drawn) { drawn = true; sfxSword(); beat = 0.5; }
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

  /* 五音：宮商角徵羽。宮定在 C4，往上一個八度記「清」 */
  var WUYIN = { 宮: 261.63, 商: 293.66, 角: 329.63, 徵: 392.0, 羽: 440.0, 清宮: 523.25, 清商: 587.33, 清角: 659.25 };
  /** 意氣風發用宮調或角調（疏泄、平衡）；轉入低落用徵調（提振陽氣） */
  var ZHU_MODES = {
    宮: { name: "宮調", mood: "意氣風發・宮調平和", tune: ["宮", "商", "角", "徵", "角", "商", "宮", "徵"] },
    角: { name: "角調", mood: "意氣風發・角調舒展", tune: ["角", "徵", "羽", "清宮", "羽", "徵", "角", "羽"] },
    徵: { name: "徵調", mood: "已而相泣・徵調提振", tune: ["徵", "羽", "清宮", "清商", "清宮", "羽", "徵", "清角"] }
  };
  var ZHU_GAPS = [0.5, 0.62, 0.78, 0.95, 1.15, 1.4];
  var audioCtx = null;

  function pluck(freq, low) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      var t = audioCtx.currentTime;
      var out = audioCtx.createGain();
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(low ? 0.32 : 0.42, t + 0.008);
      out.gain.exponentialRampToValueAtTime(0.0001, t + (low ? 1.9 : 1.4));
      var lp = audioCtx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(low ? 2200 : 3800, t);
      lp.frequency.exponentialRampToValueAtTime(600, t + 1.2);
      out.connect(lp).connect(audioCtx.destination);
      [[1, "triangle", 1], [2, "sine", 0.35], [3, "sine", 0.12]].forEach(function (h) {
        var o = audioCtx.createOscillator();
        var g = audioCtx.createGain();
        o.type = h[1];
        o.frequency.value = freq * h[0];
        g.gain.value = h[2];
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + 2);
      });
      var len = Math.floor(audioCtx.sampleRate * 0.03);
      var buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var noise = audioCtx.createBufferSource();
      noise.buffer = buf;
      var bp = audioCtx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = freq * 3;
      var ng = audioCtx.createGain();
      ng.gain.value = 0.25;
      noise.connect(bp).connect(ng).connect(audioCtx.destination);
      noise.start(t);
    } catch (e) { /* 沒有聲音也能玩 */ }
  }

  /* ---------- 音效：論劍、博局 ---------- */

  function ac() {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function noiseBurst(t, dur, type, freq, q, gain) {
    var c = ac();
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    var g = c.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination);
    src.start(t);
    return f;
  }

  function tone(t, type, f0, f1, dur, gain) {
    var c = ac();
    var o = c.createOscillator();
    var g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function sfx(fn) {
    try { fn(ac().currentTime + 0.01); } catch (e) { /* 沒有聲音也能玩 */ }
  }

  /** 劍出鞘：一陣刮擦，接著金屬長鳴 */
  function sfxSword() {
    sfx(function (t) {
      var f = noiseBurst(t, 0.32, "bandpass", 2500, 2.5, 0.5);
      f.frequency.exponentialRampToValueAtTime(7000, t + 0.3);
      [[1, 0.16], [2.76, 0.09], [5.4, 0.05], [8.93, 0.025]].forEach(function (p) {
        tone(t + 0.26, "sine", 980 * p[0], 980 * p[0], 1.6, p[1]);
      });
    });
  }

  /** 兩劍相擊 */
  function sfxClash() {
    sfx(function (t) {
      noiseBurst(t, 0.09, "highpass", 3000, 0.7, 0.7);
      [[1, 0.2], [2.4, 0.12], [4.1, 0.07], [6.7, 0.04]].forEach(function (p) {
        tone(t, "triangle", 1240 * p[0], 1240 * p[0] * 0.995, 0.9, p[1]);
      });
    });
  }

  /** 心跳：對視時一聲聲壓上來 */
  function sfxHeart(strong) {
    sfx(function (t) {
      var g = strong ? 0.75 : 0.5;
      tone(t, "sine", 70, 38, 0.16, g);
      tone(t + 0.2, "sine", 62, 34, 0.18, g * 0.75);
    });
  }

  /** 棋子落在博局上 */
  function sfxClack() {
    sfx(function (t) {
      noiseBurst(t, 0.05, "bandpass", 1900, 5, 0.9);
      tone(t, "sine", 820, 560, 0.07, 0.25);
    });
  }

  /** 擲骰 */
  function sfxDice() {
    sfx(function (t) {
      var at = 0;
      for (var i = 0; i < 6; i++) {
        at += 0.05 + Math.random() * 0.09 * (1 + i * 0.25);
        noiseBurst(t + at, 0.035, "bandpass", 2400 + Math.random() * 1600, 6, 0.6 - i * 0.07);
        tone(t + at, "sine", 1300 + Math.random() * 500, 900, 0.04, 0.12);
      }
    });
  }

  /** 拍桌 */
  function sfxSlam() {
    sfx(function (t) {
      tone(t, "sine", 120, 42, 0.32, 0.9);
      noiseBurst(t, 0.18, "lowpass", 700, 0.8, 0.9);
      noiseBurst(t + 0.02, 0.05, "bandpass", 1800, 4, 0.35);
    });
  }

  /** 毛筆落在竹簡上 */
  function sfxBrush() {
    sfx(function (t) {
      var f = noiseBurst(t, 0.5, "bandpass", 900, 1.2, 0.35);
      f.frequency.exponentialRampToValueAtTime(2600, t + 0.45);
    });
  }

  /** 進到某一句時配的聲音 */
  function cue() {
    if (!sc || sc.review) return;
    var id = sc.id, s = step();
    if (id === "yuci") {
      if (s === "intro" && sc.lineIdx === 1) { sfxClash(); setTimeout(sfxClash, 380); setTimeout(sfxClash, 640); }
      if (s === "intro" && sc.lineIdx === 2) sfxSword();
    } else if (id === "handan") {
      if (s === "intro" && sc.lineIdx === 0) sfxDice();
      if (s === "intro" && sc.lineIdx === 1) { sfxClack(); setTimeout(sfxClack, 320); setTimeout(sfxClack, 560); }
      if (s === "intro" && sc.lineIdx === 2) sfxSlam();
      if (s === "choice") { sfxDice(); setTimeout(sfxClack, 650); }
    }
  }

  function mountZhu(st) {
    var track = document.getElementById("zhu");
    var hitBtn = document.getElementById("zhu-hit");
    var startBtn = document.getElementById("zhu-start");
    var msg = document.getElementById("zhu-msg");
    var modeEl = document.getElementById("zhu-mode");
    var TRAVEL = 2.2, TARGET = 72, WINDOW = 7;
    var LOW_FROM = ZHU_NOTES - 3;
    var notes = [], t0 = 0, raf = 0, hits = 0, running = false, joy = null, phase = "";

    function setPhase(p) {
      if (phase === p) return;
      phase = p;
      var m = ZHU_MODES[p === "low" ? "徵" : joy];
      modeEl.textContent = m.mood;
      track.classList.toggle("low", p === "low");
    }

    function begin() {
      running = true;
      hits = 0;
      sc.g.tries = (sc.g.tries || 0) + 1;
      joy = Math.random() < 0.5 ? "宮" : "角";
      phase = "";
      setPhase("joy");
      startBtn.disabled = true;
      hitBtn.disabled = false;
      hitBtn.focus();
      track.querySelectorAll(".zhu-note, .zhu-tone").forEach(function (n) { n.remove(); });
      notes = [];
      var at = 0;
      for (var i = 0; i < ZHU_NOTES; i++) {
        var el = document.createElement("span");
        el.className = "zhu-note";
        el.style.left = "-5%";
        track.appendChild(el);
        notes.push({ el: el, start: at, state: "live", idx: i });
        var gap = ZHU_GAPS[Math.floor(Math.random() * ZHU_GAPS.length)];
        if (i >= LOW_FROM - 1) gap += 0.25;
        at += gap;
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
        if (n.state === "live" && x > TARGET - 25) setPhase(n.idx >= LOW_FROM ? "low" : "joy");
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
      if (!best) return;
      best.state = "hit";
      hits += 1;
      var low = best.idx >= LOW_FROM;
      var mode = ZHU_MODES[low ? "徵" : joy];
      var tone = mode.tune[(low ? best.idx - LOW_FROM : best.idx) % mode.tune.length];
      pluck(WUYIN[tone], low);
      best.el.classList.add("hit");
      best.el.textContent = tone.replace("清", "");
      var pop = document.createElement("span");
      pop.className = "zhu-tone" + (low ? " low" : "");
      pop.textContent = tone.replace("清", "");
      track.appendChild(pop);
      setTimeout(function () { pop.remove(); }, 900);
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
      swapArt(artFor(st, "game"));
      dim.classList.remove("on");
      setTimeout(function () { finishGame(st); }, 900);
    }, 2000);
  }

  /* ---------- 翻譯 ---------- */

  var PASTE_NOTE = "半句以上是貼上的，這句譯對也沒有金餅；清空自己打一遍就回來。";
  var PASTE_WORD_MAX = 5;

  /** 只貼一個詞（五個字以內）不算；半句以上一次塞進來，才算不是親手譯的 */
  function bulkLen(text) {
    return String(text || "").replace(/[\s\u3000-\u303f\uff00-\uff0f\uff1a-\uff20.,;:!?'"()\[\]…—「」『』《》〈〉、]/g, "").length;
  }
  function onAnswer(e) { return !!(e.target && e.target.id === "answer" && sc); }
  function watchTyping(e) {
    if (!onAnswer(e) || e.inputType !== "insertText" || e.isComposing) return;
    if (bulkLen(e.data) > PASTE_WORD_MAX) markPasted();
  }
  function markPasted() {
    if (!sc.typed) return;
    sc.typed = false;
    var flag = document.getElementById("typed-flag");
    if (flag) flag.hidden = false;
  }
  app.addEventListener("beforeinput", watchTyping);
  app.addEventListener("paste", function (e) {
    if (onAnswer(e) && bulkLen(e.clipboardData && e.clipboardData.getData("text")) > PASTE_WORD_MAX) markPasted();
  });
  app.addEventListener("drop", function (e) {
    if (onAnswer(e) && bulkLen(e.dataTransfer && e.dataTransfer.getData("text")) > PASTE_WORD_MAX) markPasted();
  });
  app.addEventListener("input", function (e) {
    if (!onAnswer(e)) return;
    sc.g.draft = e.target.value;
    if (!e.target.value.trim() && !sc.typed) {
      sc.typed = true;
      var flag = document.getElementById("typed-flag");
      if (flag) flag.hidden = true;
    }
  });

  function postJson(url, body, ms) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 14000) : 0;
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

  /** 只收「通過／不通過」。舊接口若只回分數，60 分或評語已說差不多，都算通過。 */
  function tidyHint(s) {
    s = String(s || "").trim();
    if (s.indexOf("」") !== -1 && (s.indexOf("「") === -1 || s.indexOf("」") < s.indexOf("「"))) s = "「" + s;
    return s;
  }

  function asVerdict(d) {
    if (!d) throw new Error("bad_response");
    if (typeof d.pass === "boolean") {
      return {
        pass: d.pass,
        hint: tidyHint(d.hint || (d.pass ? "順序和關鍵詞都對，通過。" : "順序或關鍵詞還不對，再看這句在說什麼。"))
      };
    }
    if (typeof d.score === "number") {
      var reply = tidyHint(d.reply || "");
      var pass = d.ok === true || /意思差不多|大致正確|意思對/.test(reply) || d.score >= 45;
      var failHint = reply.replace(/原文是[^。]{0,40}。?/g, "").replace(/[，,]\s*$/, "").trim();
      return {
        pass: pass,
        hint: pass ? (d.ok === true && reply ? reply : "意思差不多，這句通過。") : (failHint || "意思還不對，再看這句在說什麼。")
      };
    }
    if (d.ok === false) throw new Error(d.error || "bad_response");
    throw new Error("bad_response");
  }

  var RUBRIC =
    "你是文言文翻譯評閱員，評閱13到14歲學生把一句《史記》譯成白話。結果只分兩種：通過 (pass: true) 或不通過 (pass: false)，不要打分數。" +
    "通過要同時做到：一、整句順序和主客關係正確（誰對誰做了什麼、事情先後，都跟原文一致）；二、關鍵詞都譯出來，或譯成接近、合理的意思（同義改寫、口語說法都算）。" +
    "不必逐字對應參考譯文，少掉次要修飾也可以通過。" +
    "參考譯法只是其中一種合理理解：學生對字詞的解釋只要與參考譯法相近，或是課本、注本常見而說得通的另一種講法（例如「術」譯成劍術、本領或治國之術），都算譯對。" +
    "不通過：主客顛倒、順序錯亂、關鍵詞漏譯或譯錯、意思說反、離題，或整句仍是文言原文。" +
    "hint 用繁體中文。通過時 12 字以內肯定，不要寫出參考譯文。不通過時 20 字以內點出最關鍵的一個問題，不要寫出整句正確答案。" +
    '只回 JSON：{"pass":true,"hint":"..."}';

  /** Pages 評閱連不上時，直接請 DeepSeek 用同一套標準判 */
  function judgeViaChat(payload) {
    return postJson(JUDGE_WORKER + "/chat", {
      articleTitle: "《史記・刺客列傳》翻譯評閱",
      articleContent: RUBRIC,
      messages: [{
        role: "user",
        content: "原文：" + payload.original + "\n參考譯法（僅供對照意思，勿要求逐字相同、勿複述）：" + (payload.reference || "（無）") +
          "\n學生譯文：" + payload.answer + "\n請依上面的評閱標準判定，只回 JSON。"
      }]
    }, 16000).then(function (d) {
      var m = String(d && d.answer || "").match(/\{[\s\S]*\}/);
      return asVerdict(m ? JSON.parse(m[0]) : null);
    });
  }

  function judgeMeaning(original, reference, answer) {
    var payload = { original: original, reference: reference, answer: answer };
    return postJson(JUDGE_PAGES, payload, 14000).then(asVerdict).catch(function () {
      return judgeViaChat(payload);
    }).catch(function () {
      return postJson(JUDGE_WORKER + "/rushi/judge", payload, 14000).then(asVerdict);
    });
  }

  function blockedLocally(puzzle, text) {
    var normText = G.norm(text);
    if (!normText) return "empty";
    var orig = G.norm(puzzle.original);
    if (orig && normText.indexOf(orig) !== -1) return "copy";
    return "";
  }

  function submitAnswer() {
    if (!sc || sc.judging || sc.holdPass) return;
    var st = D.byId[sc.id];
    var box = document.getElementById("answer");
    if (!box) return;
    var text = box.value.trim();
    sc.g.draft = box.value;
    var blocked = blockedLocally(st, text);
    if (blocked === "empty") {
      sc.feedback = st.replies.empty;
      sc.fx = "shake";
      sc.failed = true;
      return renderScene();
    }
    if (blocked === "copy") {
      sc.feedback = st.replies.copy;
      sc.fx = "shake";
      sc.failed = true;
      return renderScene();
    }
    sc.judging = true;
    sc.feedback = [HELPER, "小司馬正在看這句的意思。"];
    renderScene();
    var targetId = sc.id;
    judgeMeaning(st.original, st.reference, text).then(function (res) {
      if (!sc || sc.id !== targetId || step() !== "translate") return;
      sc.judging = false;
      var p = prog(st.id);
      if (res.pass) {
        var firstTry = !p.passed && p.misses === 0;
        p.passed = true;
        p.text = text;
        p.peeked = false;
        p.misses = 0;
        p.verdict = "通過";
        p.verdictHint = res.hint || "順序和關鍵詞都對，通過。";
        sc.feedback = [HELPER, "通過。" + p.verdictHint + (sc.typed ? "" : "不過這句有半句以上是貼上的，這次沒有金餅喔；下次自己打一遍就能拿。")];
        sc.holdPass = true;
        sc.failed = false;
        if (!sc.review) markAutoWalk();
        if (sc.typed) award(st.id + ":tr", st.coins + (firstTry ? 1 : 0));
        save();
        if (sc.review) {
          sc.holdPass = false;
          sc.steps = ["done"];
          sc.i = 0;
          sc.fx = "pass";
          renderScene();
          return openReview(st);
        }
        sc.fx = "pass";
        return renderScene();
      }
      if (!p.passed) p.misses += 1;
      p.verdict = "不通過";
      p.verdictHint = res.hint || "順序或關鍵詞還不對，再看這句在說什麼。";
      sc.guessCredit = true;
      save();
      loseLife();
      sc.feedback = [HELPER, "不通過。" + p.verdictHint + (sc.review ? "" : "（" + lifeNote() + "）")];
      sc.fx = "shake";
      sc.failed = true;
      renderScene();
    }).catch(function () {
      if (!sc || sc.id !== targetId) return;
      sc.judging = false;
      sc.feedback = [HELPER, "評閱這時連不上，你的譯文還在。請再送一次。"];
      sc.fx = "shake";
      renderScene();
    });
  }

  function submitFill() {
    if (!sc || sc.judging) return;
    var st = D.byId[sc.id];
    var f = st.fill;
    var box = document.getElementById("answer");
    if (!box) return;
    var text = box.value.trim();
    sc.g.draft = box.value;
    var blocked = blockedLocally(f, text);
    if (blocked === "empty") {
      sc.feedback = [HELPER, "荊軻還沒開口。寫一句白話。"];
      sc.fx = "shake";
      sc.failed = true;
      return renderScene();
    }
    if (blocked === "copy") {
      sc.feedback = [HELPER, "這還是原文。用你自己的話說。"];
      sc.fx = "shake";
      sc.failed = true;
      return renderScene();
    }
    sc.judging = true;
    sc.feedback = [HELPER, "小司馬正在看這句的意思。"];
    renderScene();
    var targetId = sc.id;
    judgeMeaning(f.original, f.reference, text).then(function (res) {
      if (!sc || sc.id !== targetId || step() !== "fill") return;
      sc.judging = false;
      if (res.pass) {
        sc.g.fillDone = true;
        sc.g.fillText = text;
        sc.g.fillVerdict = "通過。" + (res.hint || "順序和關鍵詞都對，通過。") + (sc.typed ? "" : "不過這句有半句以上是貼上的，這次沒有金餅喔。");
        sc.feedback = null;
        sc.failed = false;
        if (sc.typed && !sc.g.fillPeek) award(st.id + ":fill", 1);
        sc.fx = "pass";
        return renderScene();
      }
      sc.g.fillMiss = (sc.g.fillMiss || 0) + 1;
      loseLife();
      sc.feedback = [HELPER, "不通過。" + (res.hint || "順序或關鍵詞還不對，再看這句在說什麼。") + (sc.review ? "" : "（" + lifeNote() + "）")];
      sc.fx = "shake";
      sc.failed = true;
      renderScene();
    }).catch(function () {
      if (!sc || sc.id !== targetId) return;
      sc.judging = false;
      sc.feedback = [HELPER, "評閱這時連不上，你的譯文還在。請再送一次。"];
      sc.fx = "shake";
      renderScene();
    });
  }

  function pickClause(i) {
    var f = D.byId[sc.id].fill;
    if (i === f.answer) {
      sc.g.picked = i;
      sc.failed = false;
      if (!sc.g.wrong) award(sc.id + ":find", 1);
    } else {
      sc.g.wrong = (sc.g.wrong || []).concat([i]);
      loseLife();
      sc.g.lifeNote = lifeNote();
      sc.fx = "shake";
      sc.failed = true;
    }
    renderScene();
  }

  /* ---------- 錦囊 ---------- */

  function askWord(cid) {
    var k = D.CARDS[cid];
    sc.g.draft = (document.getElementById("answer") || {}).value;
    sc.gloss = null;
    var reveal = true;
    if (sc.shown[cid]) {
      reveal = true;
    } else if (hasCard(cid)) {
      if (!passed(sc.id)) addMistake(cid);
      save();
    } else if (sc.asks < FREE_ASKS) {
      addMistake(cid);
      sc.asks += 1;
      giveCards([cid]);
      save();
    } else if (coins() > 0) {
      addMistake(cid);
      sc.asks += 1;
      S.spent += 1;
      giveCards([cid]);
      save();
      sc.gloss = "小司馬收下 1 枚金餅。";
    } else if (sc.guessCredit) {
      addMistake(cid);
      sc.guessCredit = false;
      sc.asks += 1;
      giveCards([cid]);
      save();
    } else {
      reveal = false;
      sc.gloss = "小司馬：沒有金餅了。先猜一次，送出看看；猜不中，我再免費說一個。";
    }
    if (reveal) {
      sc.shown[cid] = true;
      sc.lastWord = cid;
    }
    renderScene();
  }

  function jnGloss(k) {
    return "<b>" + esc(k.w) + "</b>（" + esc(k.py) + "）：" + esc(k.mean) + "。" + esc(k.note) + "。";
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
      '<div class="jn-head"><img src="' + HELPER_IMG + '" alt=""><p>前 ' + FREE_ASKS + " 次問字免費，之後一次 1 枚金餅。你有 <b>" + coins() + "</b> 枚。</p></div>" +
      "<h4>當時的背景</h4><p class=\"jn-bg\">" + esc(st.bg) + "</p>" +
      (s === "translate" || s === "done" ? "<h4>這句的難字</h4><div class=\"card-row\">" + words + "</div>" : "") +
      (sc.lastWord ? '<p class="gloss">' + jnGloss(D.CARDS[sc.lastWord]) + "</p>" : "") +
      (sc.gloss ? '<p class="gloss">' + esc(sc.gloss) + "</p>" : "") +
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
      say(HELPER, "七站都譯通，限時搶答才會開。");
      return renderMap();
    }
    var pool = [];
    D.stations.forEach(function (st) {
      st.cards.concat(st.bonusCard ? [st.bonusCard] : []).forEach(function (c) {
        if (D.CARDS[c] && !pool.some(function (q) { return q.c === c; })) pool.push({ c: c, st: st });
      });
    });
    var last = S.bonusLast || [];
    var unseen = pool.filter(function (q) { return last.indexOf(q.c) === -1; });
    if (unseen.length < BONUS_QUESTIONS) unseen = unseen.concat(shuffle(pool.filter(function (q) { return last.indexOf(q.c) !== -1; })).slice(0, BONUS_QUESTIONS - fresh.length));
    var miss = mistakeIds();
    var first = shuffle(unseen.filter(function (q) { return miss.indexOf(q.c) !== -1; })).slice(0, Math.ceil(BONUS_QUESTIONS / 2));
    var rest = shuffle(unseen.filter(function (q) { return first.indexOf(q) === -1; }));
    var qs = shuffle(first.concat(rest.slice(0, BONUS_QUESTIONS - first.length))).map(function (q, i) {
      var kind = (i + (S.bonusRounds || 0)) % 2 ? "word" : "mean";
      var differs = function (k) { return k !== q.c && D.CARDS[k].mean !== D.CARDS[q.c].mean && D.CARDS[k].w !== D.CARDS[q.c].w; };
      var near = kind === "word" ? shuffle(q.st.cards.filter(differs)) : [];
      var others = near.concat(shuffle(Object.keys(D.CARDS).filter(function (k) { return differs(k) && near.indexOf(k) === -1; }))).slice(0, 3);
      return { c: q.c, st: q.st, options: shuffle([q.c].concat(others)), kind: kind };
    });
    S.bonusLast = qs.map(function (q) { return q.c; });
    save();
    var b = { i: 0, right: 0, left: BONUS_SECONDS, timer: 0, answered: null };
    var round = (S.bonusRounds || 0) + 1;

    function frame() {
      var q = qs[b.i];
      var k = D.CARDS[q.c];
      var sentence = q.kind === "word" ? esc(q.st.original) : esc(q.st.original).split(esc(k.w.replace(/（.*）/, ""))).join('<mark>' + esc(k.w.replace(/（.*）/, "")) + "</mark>");
      modalRoot.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" aria-label="限時搶答"><article class="bonus">' +
        "<header><h2>限時搶答・第 " + round + " 輪・" + (b.i + 1) + " / " + qs.length + ' 題</h2><button class="btn btn-text" data-close>離開</button></header>' +
        '<div class="bonus-timer"><i id="bonus-bar" style="width:' + (b.left / BONUS_SECONDS) * 100 + '%"></i></div>' +
        '<p class="empty">' + esc(q.st.name) + "・" + esc(q.st.ageLabel) + (S.mistakes[q.c] ? '・<span class="miss-tag">錯題本</span>' : "") + "</p>" +
        '<p class="original">' + sentence + speakBtn(q.st.reading || q.st.original) + "</p>" +
        (q.kind === "word" ? "<h4>這句裡，哪個字詞是「" + esc(k.mean) + "」的意思？</h4>" : "<h4>「" + esc(k.w) + "」在這句是什麼意思？</h4>") +
        '<div class="choices">' + q.options.map(function (o) {
          var cls = "choice";
          if (b.answered) {
            if (o === q.c) cls += " real";
            else if (o === b.answered) cls += " fake";
          }
          return '<button class="' + cls + '" data-bopt="' + o + '"' + (b.answered ? " disabled" : "") + ">" + esc(q.kind === "word" ? D.CARDS[o].w : D.CARDS[o].mean) + "</button>";
        }).join("") + "</div>" +
        (b.answered ? '<p class="gloss">' + esc(k.w) + "（" + esc(k.py) + "）：" + esc(k.note) + '</p><div class="row"><button class="btn btn-seal" data-bnext>' + (b.i + 1 < qs.length ? "下一題" : "看成績") + "</button></div>" : "") +
        "<p class=\"empty\">答對 " + b.right + " 題</p>" +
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
      S.bonusRounds = round;
      var got = award("bonus:" + round, b.right * BONUS_COINS);
      S.bonusBest = Math.max(S.bonusBest || 0, b.right);
      save();
      modalRoot.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true"><article class="bonus" style="text-align:center">' +
        '<div class="years">答對 ' + b.right + " / " + qs.length + "</div>" +
        "<p>第 " + round + " 輪得到 " + got + " 枚金餅（最佳 " + S.bonusBest + " 題）。你現在共有 " + coins() + " 枚金餅。下一輪會換一批題目。</p>" +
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
      var status = p && p.passed ? (p.peeked ? '<span class="status peek">對照過</span>' : '<span class="status pass">已譯通</span>') : '<span class="status">未譯</span>';
      var html = '<div class="book-item"><h4>' + st.order + "・" + esc(st.name) + " <small>" + esc(st.region) + "（" + esc(st.today) + "）・荊軻" + esc(st.ageLabel) + "</small>" + status + "</h4>" +
        '<p class="quote" style="margin:.2rem 0">' + esc(st.original) + "</p>";
      if (p && p.passed) {
        html += '<dl class="ref"><dt>你的譯文</dt><dd>' + esc(p.text) + "</dd><dt>官方對照</dt><dd>" + esc(st.reference) + "</dd></dl>" +
          '<div style="margin-top:.5rem">' + keywordTable(st) + "</div>";
      }
      return html + "</div>";
    }).join("");
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="譯簿"><article><header><h2>譯簿</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      mistakesHtml() + items + "</article></div>";
    bindClose();
  }

  function mistakesHtml() {
    var ids = mistakeIds();
    return '<section class="mistake-book"><h4>錯題本</h4>' +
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
      return "<li>" + esc(p && p.passed ? p.text : "（還沒譯）") + '<span class="age">' + esc(st.ageLabel) + "・" + esc(st.name) + "</span></li>";
    }).join("");
    modalRoot.innerHTML =
      '<div class="modal" role="dialog" aria-modal="true" aria-label="譯卷"><article><header><h2>譯卷</h2><button class="btn btn-text" data-close>關閉</button></header>' +
      '<div class="scroll-sheet"><h3>荊軻小傳' + (u ? "・" + esc(u.name) + "譯" : "") + "</h3><ol>" + lines + "</ol>" +
      (S.finalNote ? '<p class="note-line">到此一言：' + esc(finalText(S.finalNote)) + "</p>" : "") +
      '<p style="margin:.8rem 0 0;color:#7a6a4f">金餅 ' + coins() + " 枚" + (S.bonusBest != null ? "・限時搶答最佳 " + S.bonusBest + " 題" : "") + "。易水以後的風，是下一卷。</p></div>" +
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
    if (t.hasAttribute("data-clause")) return pickClause(Number(t.getAttribute("data-clause")));
    if (t.hasAttribute("data-pick")) {
      var st = D.byId[sc.id];
      var i = Number(t.getAttribute("data-pick"));
      sc.g.last = i;
      if (st.game.type === "pitch" || st.game.options[i].ok) { sc.failed = false; return finishGame(st); }
      sc.g.missed = true;
      loseLife();
      sc.g.lifeNote = lifeNote();
      sc.fx = "shake";
      sc.failed = true;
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
      if (cst.id === "handan") { if (opt.real) sfxClack(); else sfxSlam(); }
      if (opt.real && cst.bonusCard) giveCards([cst.bonusCard]);
      if (opt.real) sc.failed = false;
      else {
        loseLife();
        sc.g.lifeNote = lifeNote();
        sc.fx = "shake";
        sc.failed = true;
      }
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
        sc.failed = false;
        sc.g.msg = word === "雖"
          ? ["書販", "「雖」：雖然。前半說的是市上的他。", "ok"]
          : ["書販", "「然」：但是。後半才是他這個人。", "ok"];
        if (sc.g.on.length === tst.game.answer.length) return finishGame(tst);
      } else {
        loseLife();
        sc.g.msg = [HELPER, "「" + word + "」不是轉彎的地方。找把前後兩半分開的字。（" + lifeNote() + "）", "warn"];
        sc.fx = "shake";
        sc.failed = true;
      }
      return renderScene();
    }
    switch (act) {
      case "start":
        if (!W.session.checked || (W.session.user && !cloudReady)) return;
        S.started = true;
        save();
        return renderMap();
      case "reset":
        if (!confirm("從頭再來？譯簿、字卡、金餅都會清掉，愛心回到 " + START_LIVES + " 顆（已推上譯牆的不受影響）。")) return;
        return restartGame();
      case "cover": return renderCover();
      case "map": return renderMap();
      case "book": return openBook();
      case "wall": return openWall(sc && view === "scene" ? sc.id : null);
      case "scroll": return openScroll();
      case "bonus": return openBonus();
      case "jinnang": return openJinnang();
      case "login": return W.openLogin(modalRoot, rerender);
      case "account": return W.openAccount(modalRoot, rerender);
      case "shop": return openShop();
      case "line":
        sc.lineIdx += 1;
        renderScene();
        return cue();
      case "next": return advance();
      case "drink":
        S.wine = Math.min(WINE_LOCK + 1, S.wine + 1);
        save();
        sc.lineIdx = INTRO.tavern.length - 1;
        return renderScene();
      case "submit": return submitAnswer();
      case "fillsubmit": return submitFill();
      case "fillpeek": {
        sc.g.fillPeek = true;
        sc.g.fillDone = true;
        sc.g.fillText = "（看了參考譯文）";
        sc.feedback = null;
        return renderScene();
      }
      case "peek": {
        var pst = D.byId[sc.id];
        var pp = prog(pst.id);
        pp.passed = true;
        pp.peeked = true;
        pp.text = pst.reference;
        pst.cards.forEach(addMistake);
        markAutoWalk();
        save();
        return advance();
      }
      case "retranslate": return retranslate();
      case "back": return goBack();
      case "review": return openReview(D.byId[sc.id]);
      case "final": return openFinal();
      case "push": {
        var msg = document.getElementById("push-msg");
        t.disabled = true;
        W.push(sc.id, prog(sc.id).text).then(function (r) {
          t.disabled = false;
          msg.textContent = r.ok ? "已推上譯牆。" : r.error;
        });
        return;
      }
      case "tea": return drinkTea();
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
    if (t && t.getAttribute("data-act") === "login") W.openLogin(modalRoot, rerender);
  });

  W.onSession(function () {
    lastSync = "";
    scheduleSync();
    reconcileCloud();
    if (!modalRoot.firstChild || view === "cover") rerender();
  });
  W.refreshSession();
  renderCover();
})();
