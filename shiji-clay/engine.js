(function () {
  const S = window.SHIJI_STORY;
  let IMG = "../shiji-clay/images/";
  let MAP = "clay-land.jpg";
  const ORDER = ["frames", "tasks", "choice", "cloze", "mute", "wall"];
  const SIMPLIFIED = {
    称: "稱", 迁: "遷", 听: "聽", 于: "於", 这: "這", 个: "個", 后: "後",
    里: "裡", 并: "並", 与: "與", 说: "說", 剑: "劍", 门: "門", 见: "見",
    来: "來", 过: "過", 为: "為", 还: "還", 对: "對", 时: "時", 乐: "樂",
    离: "離", 开: "開", 让: "讓", 应: "應", 欢: "歡", 实: "實", 经: "經",
    刚: "剛", 吓: "嚇", 随: "隨", 着: "著", 从: "從", 会: "會", 东: "東",
    战: "戰", 国: "國", 赵: "趙", 齐: "齊", 书: "書", 虽: "雖", 无: "無"
  };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }
  function norm(s) {
    return [...String(s ?? "")].map((ch) => SIMPLIFIED[ch] || ch).join("");
  }
  function reduceMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function mount(cfg) {
    IMG = cfg.images || "../shiji-clay/images/";
    MAP = cfg.map || "clay-land.jpg";
    const root = cfg.root;
    const key = "clay-shiji:" + cfg.id + ":v1";
    let state = load();
    const ui = {
      screen: state.pov ? null : "intro",
      stationId: null,
      step: "frames",
      frame: 0,
      sub: 0,
      tries: 0,
      draft: "",
      draft2: "",
      wallDraft: "",
      feedback: "",
      good: false,
      showRef: false,
      helpOpen: false,
      helpReply: "",
      helpCount: 0,
      choiceResult: null,
      crowd: false,
      holding: false,
      heldIds: {},
      passage: false,
      note: "",
      review: false,
      gain: 0,
      inVolume: false,
      back: "map",
      bIndex: 0,
      bLeft: 10000,
      bStreak: 0,
      bLocked: false,
      holdTimer: 0,
      tick: 0
    };
    if (state.pov) goFront(false);

    function fresh() {
      return { pov: null, done: [], texts: {}, quotes: {}, picks: {}, walls: {}, misses: {}, coins: 0, bonusPlayed: false, bonusCoins: 0 };
    }
    function load() {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return fresh();
        const s = JSON.parse(raw);
        s.done = Array.isArray(s.done) ? s.done : [];
        s.texts = s.texts || {};
        s.quotes = s.quotes || {};
        s.picks = s.picks || {};
        s.walls = s.walls || {};
        s.misses = s.misses || {};
        s.coins = Number(s.coins) || 0;
        s.bonusCoins = Number(s.bonusCoins) || 0;
        s.bonusPlayed = !!s.bonusPlayed;
        return s;
      } catch (e) {
        return fresh();
      }
    }
    function save() {
      try { localStorage.setItem(key, JSON.stringify(state)); } catch (e) { /* private mode */ }
    }
    function clearTimers() {
      clearTimeout(ui.holdTimer);
      clearTimeout(ui.after);
      clearInterval(ui.tick);
    }
    function placeById(id) {
      return S.places.find((p) => p.id === id);
    }
    function station() {
      return S.stations[ui.stationId];
    }
    function placeComplete(place) {
      return place.stations.every((id) => state.done.includes(id));
    }
    function allRequired() {
      return cfg.required.every((id) => state.done.includes(id));
    }
    function mapPlaces() {
      if (cfg.home === "tavern") return S.places.filter((p) => p.id !== "ji");
      return S.places;
    }
    function passedPlace(place) {
      if (placeComplete(place)) return true;
      const idx = cfg.chain.indexOf(place.id);
      if (idx < 0) return false;
      for (let k = idx + 1; k < cfg.chain.length; k++) {
        if (placeComplete(placeById(cfg.chain[k]))) return true;
      }
      return false;
    }
    function placeStarted(place) {
      return place.stations.some((id) => state.done.includes(id));
    }
    function lockReason(place) {
      if (placeComplete(place) || placeStarted(place)) return "";
      if (cfg.home === "tavern") {
        if (place.id === "linzi" || place.id === "puyang") return "";
        if (place.id === "yewang" && !placeComplete(placeById("puyang"))) return "先走過濮陽。";
        if ((place.id === "yuci" || place.id === "handan") && !passedPlace(placeById("yewang"))) {
          return "先看野王。衛被挪走之後，路才往西。";
        }
        return "";
      }
      const idx = cfg.chain.indexOf(place.id);
      if (idx <= 0) return "";
      let blocker = null;
      for (let i = 0; i < idx; i++) {
        const prev = placeById(cfg.chain[i]);
        if (passedPlace(prev)) continue;
        blocker = prev;
        if (placeStarted(prev)) break;
      }
      if (!blocker) return "";
      if (placeStarted(blocker)) return blocker.name + "還有一幕沒走完。";
      return "先走到" + blocker.name + "。";
    }
    function followingPlace(place) {
      const idx = cfg.chain.indexOf(place.id);
      if (idx < 0) return null;
      for (let k = idx + 1; k < cfg.chain.length; k++) {
        const nxt = placeById(cfg.chain[k]);
        if (!placeComplete(nxt)) return nxt;
      }
      return null;
    }
    function nextTravel() {
      for (const id of cfg.chain) {
        if (id === "linzi") continue;
        const place = placeById(id);
        if (placeComplete(place)) continue;
        if (lockReason(place)) return null;
        return place;
      }
      return null;
    }
    function beginJourney() {
      if (cfg.chain[0] === "linzi" && state.done.length === 0) {
        enterPlace(placeById("linzi"));
        return;
      }
      goFront(true);
    }
    function jing() { return state.pov === "jing"; }
    function goFront(doRender) {
      clearTimers();
      ui.review = false;
      if (!state.pov) ui.screen = "intro";
      else if (cfg.home === "hall" && !ui.inVolume) ui.screen = "hall";
      else if (cfg.home === "tavern") ui.screen = "tavern";
      else ui.screen = "map";
      if (doRender !== false) render();
    }
    function snapshot() {
      const a = root.querySelector("#answer");
      const q = root.querySelector("#quote");
      const w = root.querySelector("#wall");
      if (a) ui.draft = a.value;
      if (q) ui.draft2 = q.value;
      if (w) ui.wallDraft = w.value;
    }

    function gradeText(raw, task) {
      const text = norm(raw.trim());
      if (text.length < 2) return { ok: false, reason: "先寫一句白話。" };
      const line = norm(task.line || "").replace(/\s/g, "");
      if (text.replace(/\s/g, "") === line) return { ok: false, reason: "這是原文。請寫成自己的白話。" };
      for (const f of task.forbid || []) {
        const hit = new RegExp(f.re).test(text);
        const spared = f.unless && new RegExp(f.unless).test(text);
        if (hit && !spared) return { ok: false, reason: f.hint };
      }
      const missing = (task.senses || []).filter((s) => !s.any.some((k) => text.includes(norm(k))));
      if (missing.length) return { ok: false, reason: missing[0].hint };
      return { ok: true };
    }

    function award(n) {
      const gain = Number(n) || 0;
      if (gain) state.coins += gain;
      ui.gain = gain;
      save();
    }
    function rememberMiss(task, ok) {
      if (!task.missKey) return;
      if (ok) delete state.misses[task.missKey];
      else state.misses[task.missKey] = true;
    }

    function openStation(id, back) {
      clearTimers();
      const st = S.stations[id];
      ui.stationId = id;
      ui.back = back || "map";
      ui.frame = 0;
      ui.sub = 0;
      ui.tries = 0;
      ui.draft = "";
      ui.draft2 = "";
      ui.wallDraft = "";
      ui.feedback = "";
      ui.good = false;
      ui.showRef = false;
      ui.helpOpen = false;
      ui.helpReply = "";
      ui.choiceResult = null;
      ui.crowd = false;
      ui.holding = false;
      ui.heldIds = {};
      ui.gain = 0;
      ui.pending = false;
      ui.screen = "station";
      ui.step = (st.order || ORDER)[0];
      if (!ui.review && stationHasSaved(st)) {
        const gap = firstGap(st);
        if (gap) {
          ui.step = gap.step;
          ui.sub = gap.sub;
        }
      }
      if (id === "market" && !ui.review) pluck();
      if (ui.step === "tasks") beginTask(ui.sub);
      else showStep(ui.step);
    }
    function stationHasSaved(st) {
      if (st.tasks && st.tasks.some((t) => state.texts[t.id])) return true;
      if (st.cloze && state.texts[st.cloze.id]) return true;
      if (state.walls[st.id]) return true;
      return state.picks[st.id] != null;
    }
    function rememberedPick(st) {
      if (!st.choice) return null;
      if (state.picks[st.id] != null) return state.picks[st.id];
      const passed = !!(st.cloze && state.texts[st.cloze.id]) || !!state.walls[st.id] || state.done.includes(st.id);
      if (!passed) return null;
      const i = st.choice.options.findIndex((opt) => !opt.fake);
      return i >= 0 ? i : null;
    }
    function firstGap(st) {
      const order = (st.order || ORDER).filter((step) => stepExists(st, step));
      for (const step of order) {
        if (step === "frames") continue;
        if (step === "tasks") {
          const i = st.tasks.findIndex((t) => !state.texts[t.id]);
          if (i >= 0) return { step, sub: i };
        } else if (step === "choice") {
          if (rememberedPick(st) == null) return { step, sub: 0 };
        } else if (step === "cloze") {
          if (!state.texts[st.cloze.id]) return { step, sub: 0 };
        } else if (step === "wall") {
          if (!state.walls[st.id]) return { step, sub: 0 };
        }
      }
      return null;
    }
    function showStep(step) {
      const st = station();
      ui.step = step;
      ui.feedback = "";
      ui.good = false;
      ui.showRef = false;
      ui.tries = 0;
      ui.gain = 0;
      ui.pending = false;
      ui.choiceResult = null;
      ui.draft = "";
      ui.draft2 = "";
      if (step === "choice") {
        const i = rememberedPick(st);
        if (i != null) ui.choiceResult = st.choice.options[i];
      } else if (step === "cloze" && st.cloze && state.texts[st.cloze.id]) {
        ui.draft = state.texts[st.cloze.id];
        ui.draft2 = state.quotes[st.cloze.id] || st.cloze.refQuote || "";
        ui.pending = true;
        ui.good = true;
      } else if (step === "wall") {
        ui.wallDraft = state.walls[st.id] || "";
      }
      render();
    }
    function stepExists(st, step) {
      if (step === "frames") return !!(st.frames && st.frames.length);
      if (step === "tasks") return !!(st.tasks && st.tasks.length);
      if (step === "choice") return !!st.choice;
      if (step === "cloze") return !!st.cloze;
      if (step === "mute") return !!st.mute;
      if (step === "wall") return !!st.wall;
      return false;
    }
    function goNext() {
      const st = station();
      const order = st.order || ORDER;
      if (ui.step === "tasks" && st.tasks && ui.sub < st.tasks.length - 1) {
        beginTask(ui.sub + 1);
        return;
      }
      const i = order.indexOf(ui.step);
      for (let j = i + 1; j < order.length; j++) {
        if (stepExists(st, order[j])) {
          ui.sub = 0;
          if (order[j] === "tasks") beginTask(0);
          else showStep(order[j]);
          return;
        }
      }
      finishStation(st.id);
    }
    function goBack() {
      const st = station();
      if (!st) return;
      if (ui.step === "frames" && ui.frame > 0) {
        ui.frame -= 1;
        render();
        return;
      }
      if (ui.step === "tasks" && ui.sub > 0) {
        beginTask(ui.sub - 1);
        return;
      }
      const order = (st.order || ORDER).filter((step) => stepExists(st, step));
      const i = order.indexOf(ui.step);
      if (i <= 0) return;
      const prev = order[i - 1];
      if (prev === "frames") {
        ui.step = "frames";
        ui.frame = (st.frames && st.frames.length ? st.frames.length : 1) - 1;
        render();
        return;
      }
      if (prev === "tasks") {
        beginTask(st.tasks.length - 1);
        return;
      }
      showStep(prev);
    }
    function canGoBack() {
      const st = station();
      if (!st) return false;
      if (ui.step === "frames" && ui.frame > 0) return true;
      if (ui.step === "tasks" && ui.sub > 0) return true;
      const order = (st.order || ORDER).filter((step) => stepExists(st, step));
      return order.indexOf(ui.step) > 0;
    }
    function backBtn() {
      return canGoBack() ? '<button class="btn ghost" type="button" data-act="back">上一頁</button>' : "";
    }
    function beginTask(index) {
      const task = station().tasks[index];
      ui.sub = index;
      ui.step = "tasks";
      ui.tries = 0;
      ui.showRef = false;
      ui.draft = "";
      ui.feedback = "";
      ui.good = false;
      ui.gain = 0;
      ui.pending = false;
      if (ui.review) {
        ui.holding = false;
        render();
        return;
      }
      const saved = state.texts[task.id];
      if (saved) {
        ui.draft = saved;
        ui.pending = true;
        ui.good = true;
        ui.holding = false;
        render();
        return;
      }
      if (task.holdMs && !ui.heldIds[task.id]) {
        ui.holding = true;
        render();
        const ms = reduceMotion() ? 400 : task.holdMs;
        clearTimeout(ui.holdTimer);
        ui.holdTimer = setTimeout(() => {
          ui.holding = false;
          ui.heldIds[task.id] = true;
          render();
        }, ms);
        return;
      }
      ui.holding = false;
      render();
    }
    function finishStation(id) {
      const place = S.places.find((p) => p.stations.includes(id));
      if (ui.review) {
        const nxt = place.stations[place.stations.indexOf(id) + 1];
        if (nxt) {
          openStation(nxt, ui.back);
          return;
        }
        ui.review = false;
        ui.screen = ui.back === "tavern" ? "tavern" : "map";
        ui.note = "";
        render();
        return;
      }
      if (!state.done.includes(id)) state.done.push(id);
      save();
      const next = place.stations.find((sid) => !state.done.includes(sid));
      if (next) {
        openStation(next, ui.back);
        return;
      }
      const nxtPlace = followingPlace(place);
      if (nxtPlace && !lockReason(nxtPlace)) {
        ui.review = false;
        enterPlace(nxtPlace);
        return;
      }
      if (allRequired() && !state.bonusPlayed) {
        startBonus();
        return;
      }
      ui.screen = ui.back === "tavern" ? "tavern" : "map";
      ui.note = "";
      render();
    }
    function currentTask() {
      const st = station();
      if (!st || ui.step !== "tasks") return null;
      return st.tasks[ui.sub];
    }
    function submitTask() {
      snapshot();
      const task = currentTask();
      const result = gradeText(ui.draft, task);
      if (!result.ok) {
        ui.tries += 1;
        ui.good = false;
        ui.feedback = result.reason;
        rememberMiss(task, false);
        if (ui.tries >= 2) ui.showRef = true;
        save();
        render();
        return;
      }
      const already = !!state.texts[task.id];
      state.texts[task.id] = ui.draft.trim();
      rememberMiss(task, true);
      if (already) save();
      else award(task.coin);
      ui.good = true;
      ui.feedback = "譯通了。";
      ui.pending = true;
      render();
    }
    function acceptRef(task, textId) {
      const already = !!state.texts[textId];
      state.texts[textId] = (ui.draft || "").trim() || "（對照參考譯法）";
      if (station().cloze && station().cloze.id === textId) state.quotes[textId] = state.quotes[textId] || station().cloze.refQuote;
      if (task.missKey) state.misses[task.missKey] = true;
      if (already) save();
      else award(task.coinAfterRef ?? 1);
      ui.showRef = false;
      goNext();
    }
    function submitCloze() {
      snapshot();
      const c = station().cloze;
      const quote = norm(ui.draft2).replace(/[「」『』！。，、\s]/g, "");
      const earlier = c.wrongEarlier && quote.includes(norm(c.wrongEarlier)) && !c.quoteAny.some((k) => quote.includes(k));
      if (!c.quoteAny.some((k) => quote.includes(k))) {
        ui.tries += 1;
        ui.good = false;
        ui.feedback = earlier ? c.earlierHint : "這一句還不對。再在原文裡找找「目攝」。";
        if (ui.tries >= 2) ui.showRef = true;
        render();
        return;
      }
      const result = gradeText(ui.draft, c);
      if (!result.ok) {
        ui.tries += 1;
        ui.good = false;
        ui.feedback = result.reason;
        if (ui.tries >= 2) ui.showRef = true;
        render();
        return;
      }
      const already = !!state.texts[c.id];
      state.texts[c.id] = ui.draft.trim();
      state.quotes[c.id] = ui.draft2.trim();
      if (already) save();
      else award(c.coin);
      ui.good = true;
      ui.feedback = "這一句找到了，也譯通了。";
      ui.pending = true;
      render();
    }
    function enterPlace(place) {
      const reason = lockReason(place);
      if (reason) { ui.note = reason; render(); return; }
      ui.review = placeComplete(place);
      const next = ui.review ? place.stations[0] : place.stations.find((id) => !state.done.includes(id));
      if (next) openStation(next, cfg.home === "tavern" ? "tavern" : "map");
    }
    function resumeFinale() {
      if (!(placeComplete(placeById("yuci")) && placeComplete(placeById("handan")))) return;
      const next = ["market", "deep", "tian"].find((id) => !state.done.includes(id));
      if (next) openStation(next, "tavern");
      else if (!state.bonusPlayed) startBonus();
      else { ui.screen = "end"; render(); }
    }
    function startBonus() {
      clearTimers();
      ui.screen = "bonus";
      ui.bIndex = 0;
      ui.bLeft = 10000;
      ui.bStreak = 0;
      ui.bLocked = false;
      ui.feedback = "";
      render();
      armTimer();
    }
    function armTimer() {
      clearInterval(ui.tick);
      ui.tick = setInterval(() => {
        ui.bLeft -= 100;
        const bar = root.querySelector(".timer span");
        const num = root.querySelector(".timer-num");
        if (bar) bar.style.transform = "scaleX(" + Math.max(0, ui.bLeft / 10000) + ")";
        if (num) num.textContent = String(Math.max(0, Math.ceil(ui.bLeft / 1000)));
        if (ui.bLeft <= 0) answerBonus(-1);
      }, 100);
    }
    function answerBonus(index) {
      if (ui.bLocked) return;
      ui.bLocked = true;
      clearInterval(ui.tick);
      const item = S.bonus[ui.bIndex];
      const ok = index === item.a;
      if (ok) {
        ui.bStreak += 1;
        state.coins += 1;
        state.bonusCoins += 1;
        ui.feedback = "＋1 金餅";
        ui.good = true;
      } else {
        ui.bStreak = 0;
        ui.feedback = "這一詞是：「" + item.options[item.a] + "」。";
        ui.good = false;
      }
      if (ui.bStreak === 4) {
        state.coins += 2;
        state.bonusCoins += 2;
        ui.feedback += " 連續四題，再加 2。";
      }
      save();
      render();
      ui.after = setTimeout(() => {
        ui.bIndex += 1;
        ui.feedback = "";
        ui.bLocked = false;
        if (ui.bIndex >= S.bonus.length) {
          state.bonusPlayed = true;
          save();
          ui.screen = "end";
          render();
          return;
        }
        ui.bLeft = 10000;
        render();
        armTimer();
      }, ok ? 500 : 900);
    }
    function pluck() {
      try {
        const ctx = new AudioContext();
        [392, 494, 587].forEach((freq, i) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = "triangle";
          o.frequency.value = freq;
          const t = ctx.currentTime + i * 0.18;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.06, t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
          o.connect(g).connect(ctx.destination);
          o.start(t);
          o.stop(t + 0.6);
        });
      } catch (e) { /* autoplay or missing audio */ }
    }
    function segment(line, helps) {
      const dict = Object.assign({}, S.GLOSS, helps || {});
      const keys = Object.keys(dict).sort((a, b) => b.length - a.length);
      const out = [];
      let i = 0;
      while (i < line.length) {
        const hit = keys.find((k) => line.startsWith(k, i));
        if (hit) {
          out.push({ t: hit, g: dict[hit] });
          i += hit.length;
        } else {
          let j = i + 1;
          while (j < line.length && !keys.some((k) => line.startsWith(k, j))) j += 1;
          out.push({ t: line.slice(i, j), g: null });
          i = j;
        }
      }
      return out;
    }

    function coins() {
      const n = Math.min(8, state.coins);
      const beads = Array.from({ length: n }, () => '<i class="bead"></i>').join("");
      return '<div class="coin" aria-label="金餅 ' + state.coins + '"><span class="beads">' + beads + '</span><b>' + state.coins + '</b></div>';
    }
    function header() {
      return (
        '<header class="top"><button class="brand" type="button" data-act="front">' +
        '<p class="kicker">' + esc(cfg.kicker) + '</p><h1>' + esc(cfg.title) + '</h1></button>' +
        '<div class="top-actions"><button class="btn ghost" type="button" data-act="passage">原文</button>' +
        coins() + "</div></header>"
      );
    }
    function homeBlossom() {
      return '<a class="home-blossom" href="../index.html" aria-label="回到桃花源"><img src="../shiji-clay/images/home-blossom.png" alt=""></a>';
    }
    function siblings() {
      const items = [
        ["route", "慶卿行路", "../qingqing-route/"],
        ["night", "燕市一夜", "../yanshi-night/"],
        ["hall", "太史行", "../taishi-road/"]
      ];
      return '<nav class="siblings" aria-label="另外兩種走法">' + items.map((it) => {
        const here = it[0] === cfg.id ? ' aria-current="page"' : "";
        return '<a href="' + it[2] + '"' + here + ">" + it[1] + "</a>";
      }).join("") + "</nav>";
    }
    function passageLayer() {
      if (!ui.passage) return "";
      return '<div class="passage" role="dialog" aria-modal="true" aria-label="刺客列傳這一段"><article class="panel"><p class="tiny">《史記・刺客列傳》</p><p>' +
        esc(S.passage) + '</p><div class="row"><button class="btn primary" type="button" data-act="close-passage">闔上</button></div></article></div>';
    }
    function routeCord() {
      const pts = ["puyang", "yewang", "yuci", "handan", "ji"].map(placeById);
      let html = "";
      for (let i = 0; i < pts.length - 1; i++) {
        for (let s = 1; s <= 5; s++) {
          const t = s / 6;
          const x = pts[i].x + (pts[i + 1].x - pts[i].x) * t;
          const y = pts[i].y + (pts[i + 1].y - pts[i].y) * t;
          html += '<i class="cord" style="left:' + x.toFixed(1) + "%;top:" + y.toFixed(1) + '%"></i>';
        }
      }
      return html;
    }
    function mapBoard(places, withMover) {
      const dong = state.done.includes("yewang");
      const from = placeById("puyang");
      const to = placeById("yewang");
      const mapAlt = cfg.map
        ? "墨線地形，北在上。西邊暗色是秦，中間一列山是太行，底下橫著的是河。"
        : "黏土地形，北在上。西邊紅土是秦，中間一列山是太行，底下橫著的是河。";
      return '<div class="map-wrap"><img class="map-photo" src="' + IMG + MAP + '" alt="' + mapAlt + '">' +
        '<span class="region" style="left:18%;top:16%">秦</span>' +
        '<span class="region" style="left:62%;top:20%">太行</span>' +
        '<span class="region" style="left:22%;top:93%">河</span>' +
        (dong ? '<span class="dongjun-wash"></span><p class="dongjun">東郡</p>' : "") +
        routeCord() +
        (withMover ? '<span class="mover" id="mover" style="left:' + from.x + "%;top:" + from.y + '%" data-x="' + to.x + '" data-y="' + to.y + '"></span>' : "") +
        (places ? pins(places) : "") +
        "</div>";
    }
    function pins(places) {
      return places.map((p) => {
        const reason = lockReason(p);
        const done = placeComplete(p);
        const open = !reason && !done;
        const cls = "pin" + (done ? " done" : "") + (open ? " open" : "") + (reason ? " locked" : "");
        const sub = done ? "再看" : (placeStarted(p) && !reason ? "還沒走完" : p.stateName);
        return '<button class="' + cls + '" type="button" style="left:' + p.x + "%;top:" + p.y + '%" data-place="' + p.id + '"' +
          (reason ? ' aria-disabled="true"' : "") + '><span class="dot"></span><span class="tag"><span class="pname">' + esc(p.name) +
          "</span><small>" + esc(sub) + "</small></span></button>";
      }).join("");
    }
    function legend(places) {
      const lis = places.map((p) => {
        const reason = lockReason(p);
        const done = placeComplete(p);
        const label = done ? "再看" : (reason || (placeStarted(p) ? "還沒走完" : "可進入"));
        return '<li><button type="button" class="' + (reason ? "locked" : "") + '" data-place="' + p.id + '"' + (reason ? ' aria-disabled="true"' : "") + ">" +
          esc(p.name) + "・" + esc(p.stateName) + "<small>" + esc(p.today) + "　" + esc(p.note) + '</small><span class="status">' + esc(label) + "</span></button></li>";
      }).join("");
      let extra = "";
      if (allRequired() && !state.bonusPlayed) extra = '<button class="btn primary" type="button" data-act="bonus">限時字詞</button>';
      else if (state.bonusPlayed) extra = '<button class="btn" type="button" data-act="end">看譯卷</button>';
      const geo = cfg.map
        ? "西邊暗色是秦，中間的山是太行，底下是河。金珠從濮陽到野王，再往西到榆次，折回邯鄲，再北上薊。臨淄在東邊，是祖籍。"
        : "西邊紅土是秦，中間的山是太行，底下是河。金珠從濮陽到野王，再往西到榆次，折回邯鄲，再北上薊。臨淄在東邊，是祖籍。";
      return '<aside class="panel"><h2>六處</h2><p class="hint">' + geo + "</p>" +
        (ui.note ? '<p class="feedback">' + esc(ui.note) + "</p>" : "") +
        '<ol class="place-list">' + lis + "</ol>" + extra +
        '<div class="row"><button class="btn ghost" type="button" data-act="reset">重走</button></div></aside>';
    }
    function roadHint() {
      let html = "";
      const showLinzi = (cfg.chain.includes("linzi") || cfg.home === "tavern") && !placeComplete(placeById("linzi"));
      if (showLinzi) {
        html += '<p class="feedback">臨淄還沒看過。它在東邊，不在金珠上。</p><div class="row"><button class="btn primary" type="button" data-place="linzi">去看臨淄</button></div>';
      }
      let nxt = nextTravel();
      if (!nxt && cfg.home === "tavern" && placeComplete(placeById("puyang")) && !placeComplete(placeById("yewang"))) {
        nxt = placeById("yewang");
      }
      if (nxt) {
        html += '<p class="feedback">下一處是' + esc(nxt.name) + '。</p><div class="row"><button class="btn primary" type="button" data-place="' + nxt.id + '">進入' + esc(nxt.name) + "</button></div>";
      }
      return html;
    }
    function mapScreen() {
      const places = mapPlaces();
      const shelf = cfg.home === "hall" ? '<div class="row"><button class="btn ghost" type="button" data-act="shelf">回到書架</button></div>' : "";
      const backTown = cfg.home === "tavern" ? '<div class="row"><button class="btn ghost" type="button" data-act="tavern">回到酒肆</button></div>' : "";
      return header() + '<div class="home-grid"><div>' + roadHint() + mapBoard(places, false) + shelf + backTown +
        '</div>' + legend(places) + "</div>" + siblings();
    }
    function tavernLine() {
      const yuci = placeComplete(placeById("yuci"));
      const handan = placeComplete(placeById("handan"));
      if (state.done.includes("tian")) return jing() ? "田光說你不是普通人。譯卷可以交出來了。" : "田光說他不是普通人。譯卷可以交出來了。";
      if (state.done.includes("market")) return "你聽見了嗎。樂完，不久就哭了。";
      if (yuci && handan) return jing() ? "兩次你都走了。這一夜可以唱了。" : "兩次他都走了。這一夜可以唱了。";
      if (placeComplete(placeById("puyang")) && !placeComplete(placeById("yewang"))) return "衛國那兩句譯通了。下一處是野王，不是直接到榆次。";
      if (placeComplete(placeById("puyang"))) return "衛國那兩句譯通了。榆次和邯鄲，是兩次離開的地方。";
      return jing()
        ? "築先別響。你從衛走到這張桌子。那些話譯通了，歌才唱得下去。"
        : "築先別響。從衛走到這張桌子的那些話，譯通了，歌才唱得下去。";
    }
    function tavernScreen() {
      const places = mapPlaces();
      const ready = placeComplete(placeById("yuci")) && placeComplete(placeById("handan"));
      const sung = state.done.includes("market");
      const img = sung ? "market-weep.jpg" : "market-joy.jpg";
      let listen = "";
      if (ready && !state.bonusPlayed) {
        const label = !state.done.includes("market") ? "聽這一夜" : "繼續這一夜";
        listen = '<button class="btn primary" type="button" data-act="finale">' + label + "</button>";
      } else if (state.bonusPlayed) {
        listen = '<button class="btn primary" type="button" data-act="end">看譯卷</button>';
      }
      return header() + '<figure class="stage banner' + (sung ? "" : " silent") + '"><img src="' + IMG + img +
        '" alt="燕市夜裡，屠狗者、高漸離和荊軻"><figcaption>' + esc(tavernLine()) + "</figcaption></figure>" +
        (listen ? '<div class="row">' + listen + "</div>" : "") +
        '<div class="home-grid"><div>' + roadHint() + mapBoard(places, false) + "</div>" + legend(places) + "</div>" + siblings();
    }
    function hallScreen() {
      const cards = S.volumes.map((v) => {
        const done = v.open && allRequired() && state.bonusPlayed;
        const mid = v.open && state.done.length && !done;
        const status = !v.open ? "未開卷" : done ? "已交出譯卷" : mid ? "走到一半" : "可開卷";
        const lines = v.lines ? '<ol class="lines">' + v.lines.map((line) => "<li>" + esc(line) + "</li>").join("") + "</ol>" : "<p>" + esc(v.teaser) + "</p>";
        const btn = v.open ? '<button class="btn primary" type="button" data-act="volume">走進這一卷</button>' : '<button class="btn" type="button" disabled>還鎖著</button>';
        return '<article class="drawer' + (v.open ? "" : " locked") + '"><p class="from">' + esc(v.from) + '</p><h2>' + esc(v.title) +
          '</h2><p class="tiny">' + status + "</p>" + lines + btn + "</article>";
      }).join("");
      const places = mapPlaces();
      return header() + '<div class="home-grid"><div>' + mapBoard(places, false) +
        '</div>' + legend(places) + '</div><section class="plaque" style="margin-top:.8rem"><h2>列傳架</h2><p class="lede">' +
        esc(cfg.blurb) + '</p></section><div class="shelf" style="margin-top:.8rem">' + cards + "</div>" + siblings();
    }
    function introScreen() {
      const shopAlt = cfg.map ? "墨線：少年在兵器鋪裡低頭" : "黏土定格：少年與鑄劍的老人在兵器鋪";
      return '<section class="layout split"><figure class="stage"><img src="' + IMG + 'yuci-shop.jpg" alt="' + shopAlt + '"></figure>' +
        '<section class="plaque"><p class="kicker">' + esc(cfg.kicker) + '</p><h1>' + esc(cfg.title) + '</h1><p class="lede">' +
        esc(cfg.intro) + '</p><p class="hint">材料只到田光說「知其非庸人也」。易水還不在這一版。</p><div class="row"><button class="btn primary" type="button" data-act="start">開始</button></div></section></section>';
    }
    function povScreen() {
      return header() + '<section class="plaque"><h2>你站在哪裡</h2><p class="lede">故事和原文不變。變的是鏡頭，還有牆上那一句問法。</p><div class="shelf"><article class="drawer"><h2>我跟著他走</h2><p>你是抄書的青簡。他不是《史記》裡的人。荊軻的事你看得見，也評得了。</p><button class="btn primary" type="button" data-pov="follow">選這個</button></article>' +
        '<article class="drawer"><h2>我就是荊軻</h2><p>史書仍寫「荊軻」。你把那句譯成白話。瞪視打在自己身上。</p><button class="btn primary" type="button" data-pov="jing">選這個</button></article></div></section>';
    }
    function helpBlock(line, helps) {
      if (!ui.helpOpen) return '<div class="row"><button class="btn ghost" type="button" data-act="help">問青簡</button></div>';
      const bits = segment(line, helps).map((part) => part.g
        ? '<button class="word" type="button" data-gloss="' + esc(part.g) + '">' + esc(part.t) + "</button>"
        : '<span class="plain">' + esc(part.t) + "</span>").join("");
      return '<div class="help"><img src="' + IMG + 'qingjian.jpg" alt=""><div><p class="who">青簡</p><p class="tiny">我不是書裡的人。一次只解一個詞。</p><div class="words">' +
        bits + '</div><p>' + esc(ui.helpReply || "點原文裡一個詞。") + "</p></div></div>";
    }
    function taskBlock(task) {
      if (ui.holding) {
        return '<p class="canon">' + esc(task.holdText || "已而。") + '</p><p class="hint">這一拍先不要跳。原文用「已而」把樂和泣接在一起。</p>';
      }
      const who = task.voice === "speech" ? task.speaker + "說" : "史記";
      if (ui.review) {
        const saved = state.texts[task.id];
        return '<p class="who">' + esc(who) + '</p><p class="canon"><span class="seal">史記</span>' + esc(task.line) +
          '</p><p class="hint">你當時的白話</p><p>' + esc(saved || "這一句當時沒留下。") +
          '</p><div class="row"><button class="btn primary" type="button" data-act="next">繼續</button></div>';
      }
      let body = '<p class="who">' + esc(who) + '</p><p class="canon"><span class="seal">史記</span>' + esc(task.line) + "</p><p>" + esc(task.prompt) + "</p>";
      if (ui.pending && state.texts[task.id] && !ui.feedback) body += '<p class="hint">這是你留下的回答，不用重寫。</p>';
      body += '<label class="hint" for="answer">你的白話</label><textarea id="answer">' + esc(ui.draft) + "</textarea>";
      if (ui.feedback) body += '<p class="feedback' + (ui.good ? " good" : "") + '" tabindex="-1">' + esc(ui.feedback) + (ui.gain ? ' <span class="gain">＋' + ui.gain + " 金餅</span>" : "") + "</p>";
      if (ui.showRef) body += '<div class="ref"><p class="tiny">參考譯法</p><p>' + esc(task.ref) + "</p></div>";
      body += '<div class="row">';
      if (ui.pending) body += '<button class="btn primary" type="button" data-act="next">繼續</button>';
      else body += '<button class="btn primary" type="button" data-act="submit">送出</button>';
      if (ui.showRef) body += '<button class="btn" type="button" data-act="ref">對照後繼續</button>';
      body += "</div>";
      body += helpBlock(task.line, task.helps);
      return body;
    }
    function frameScreen(st) {
      const frame = st.frames[ui.frame];
      const last = ui.frame >= st.frames.length - 1;
      const cap = jing() && frame.capJing ? frame.capJing : frame.cap;
      let visual;
      if (frame.map) {
        visual = mapBoard(null, true);
      } else {
        const cls = "stage" + (frame.eyes ? " eyes" : "") + (frame.grade === "dusk" ? " dusk" : "");
        visual = '<figure class="' + cls + '"><img src="' + IMG + frame.img + '" alt=""><figcaption>' + esc(cap) + "</figcaption></figure>";
      }
      const label = last ? (st.tasks ? "聽他說" : "繼續") : "下一幕";
      const place = S.places.find((p) => p.stations.includes(st.id));
      const replay = ui.review ? '<p class="stamp real">再看，不再記金餅</p>' : "";
      return visual + '<section class="panel">' + replay + '<p class="tiny">' + esc(place ? place.name : "") + "</p>" +
        (frame.map ? "<p>" + esc(cap) + "</p>" : "") +
        '<div class="row"><button class="btn primary" type="button" data-act="frame">' + label + "</button>" + backBtn() +
        '<button class="btn ghost" type="button" data-act="leave">離開這一站</button></div></section>';
    }
    function choiceScreen(st) {
      const c = st.choice;
      if (ui.review) {
        const picked = rememberedPick(st);
        const real = (picked != null && c.options[picked]) || c.options.find((opt) => !opt.fake) || c.options[0];
        const img = real.image ? '<figure class="stage"><img src="' + IMG + real.image + '" alt=""><figcaption>' + esc(real.result) + "</figcaption></figure>" : "";
        return img + '<section class="panel"><p class="stamp real">原文的做法</p><p class="hint">你當時選了「' + esc(real.text) +
          '」</p><p>' + esc(real.result) +
          '</p><div class="row"><button class="btn primary" type="button" data-act="next">繼續</button>' + backBtn() + "</div></section>";
      }
      if (ui.choiceResult) {
        const opt = ui.choiceResult;
        const img = opt.image ? '<figure class="stage"><img src="' + IMG + opt.image + '" alt=""><figcaption>' + esc(opt.result) + "</figcaption></figure>" : "";
        const remembered = !opt.fake && !ui.gain;
        return img + '<section class="panel"><p class="stamp' + (opt.fake ? "" : " real") + '">' + (opt.fake ? "非原文" : "原文的做法") +
          '</p>' + (remembered ? '<p class="hint">你當時選了「' + esc(opt.text) + '」，不用重選。</p>' : "") +
          '<p>' + esc(opt.result) + "</p>" + (ui.gain ? '<p class="gain">＋' + ui.gain + " 金餅</p>" : "") +
          '<div class="row">' + (opt.fake
            ? '<button class="btn primary" type="button" data-act="rechoose">再選</button>'
            : '<button class="btn primary" type="button" data-act="next">繼續</button>') + backBtn() + "</div></section>";
      }
      const opts = c.options.map((opt, i) => '<button class="chip" type="button" data-choice="' + i + '">' + esc(opt.text) + "</button>").join("");
      return '<section class="panel"><p class="who">這時要回應</p><p class="canon"><span class="seal">史記</span>' + esc(c.lead) +
        "</p><p>" + esc(c.prompt) + '</p><div class="row" style="flex-direction:column;align-items:stretch">' + opts +
        '</div><p class="tiny">沒有印的是這一夜可以試的做法。選完會標明哪一個才是原文。</p><div class="row">' + backBtn() + "</div></section>";
    }
    function clozeScreen(st) {
      const c = st.cloze;
      if (ui.review) {
        const saved = state.texts[c.id];
        const quote = state.quotes[c.id] || c.refQuote;
        return '<section class="panel"><p class="who">蓋聶說</p><p class="canon"><span class="seal">史記</span>' + esc(quote) +
          '</p><p class="hint">你當時的白話</p><p>' + esc(saved || "這一句當時沒留下。") +
          '</p><div class="row"><button class="btn primary" type="button" data-act="next">繼續</button>' + backBtn() + "</div></section>";
      }
      let body = '<p class="who">蓋聶說</p><p>' + esc(c.prompt) + "</p>";
      if (ui.pending && state.texts[c.id] && !ui.feedback) body += '<p class="hint">這是你留下的回答，不用重寫。</p>';
      body += '<label class="hint" for="quote">原文那一句</label><input id="quote" type="text" value="' + esc(ui.draft2) + '">';
      body += '<label class="hint" for="answer">白話</label><textarea id="answer">' + esc(ui.draft) + "</textarea>";
      if (ui.feedback) body += '<p class="feedback' + (ui.good ? " good" : "") + '">' + esc(ui.feedback) + (ui.gain ? ' <span class="gain">＋' + ui.gain + " 金餅</span>" : "") + "</p>";
      if (ui.showRef) body += '<div class="ref"><p class="tiny">原文</p><p>' + esc(c.refQuote) + '</p><p class="tiny">參考譯法</p><p>' + esc(c.ref) + "</p></div>";
      body += '<div class="row">';
      if (ui.pending) body += '<button class="btn primary" type="button" data-act="next">繼續</button>';
      else body += '<button class="btn primary" type="button" data-act="cloze">送出</button>';
      if (ui.showRef) body += '<button class="btn" type="button" data-act="ref-cloze">對照後繼續</button>';
      body += backBtn() + "</div>";
      body += helpBlock(c.refQuote, c.helps);
      return '<section class="panel">' + body + "</section>";
    }
    function muteScreen() {
      if (ui.review) {
        return '<figure class="stage"><img src="' + IMG + 'market-weep.jpg" alt=""><figcaption>旁若無人</figcaption></figure><section class="panel"><p>嘴在動，沒有聲音。</p><div class="row"><button class="btn primary" type="button" data-act="next">繼續</button>' + backBtn() + "</div></section>";
      }
      const said = ui.crowd ? "<p>嘴在動，沒有聲音。屠狗者和高漸離還在。</p>" : "<p>街上還有人。</p>";
      const btn = ui.crowd
        ? '<button class="btn primary" type="button" data-act="next">繼續</button>'
        : '<button class="btn primary" type="button" data-act="crowd">點路人</button>';
      return '<figure class="stage"><img src="' + IMG + 'market-weep.jpg" alt=""><figcaption>旁若無人</figcaption></figure><section class="panel">' + said + '<div class="row">' + btn + backBtn() + "</div></section>";
    }
    function wallScreen(st) {
      if (ui.review) {
        const saved = state.walls[st.id];
        return '<section class="panel"><p class="tiny">到此一言</p><p>' + esc(saved || "這面牆當時沒有刻字。") +
          '</p><div class="row"><button class="btn primary" type="button" data-act="next">繼續</button>' + backBtn() + "</div></section>";
      }
      const prompt = jing() ? st.wall.jing : st.wall.follow;
      const seeds = st.wall.seeds.map((s) => '<p class="carved old">' + esc(s) + "</p>").join("");
      const carved = !!state.walls[st.id];
      return '<section class="panel"><p class="tiny">到此一言・前人題壁，不是《史記》</p><div class="wall-face">' + seeds +
        (carved ? '<p class="hint">這是你刻過的，不用重刻。</p>' : "") +
        '<label class="tiny" for="wall">' + esc(prompt) + '</label><textarea id="wall" maxlength="40">' + esc(ui.wallDraft) + "</textarea></div>" +
        (ui.feedback ? '<p class="feedback">' + esc(ui.feedback) + "</p>" : "") +
        '<div class="row">' + (carved
          ? '<button class="btn primary" type="button" data-act="next">下一頁</button>'
          : '<button class="btn primary" type="button" data-act="carve">刻下</button>') + backBtn() + "</div></section>";
    }
    function lastImg(st) {
      if (!st.frames) return "";
      const frame = [...st.frames].reverse().find((f) => f.img);
      return frame ? frame.img : "";
    }
    function stationScreen() {
      const st = station();
      const place = S.places.find((p) => p.stations.includes(st.id));
      let main = "";
      let visual = "";
      if (ui.step === "frames") main = frameScreen(st);
      else if (ui.step === "tasks") {
        const task = st.tasks[ui.sub];
        const img = task.image || lastImg(st);
        if (img) visual = '<figure class="stage' + (ui.holding ? " hold" : "") + '"><img src="' + IMG + img + '" alt=""></figure>';
        const warn = st.warn && state.misses.mu ? '<p class="feedback">' + esc(st.warn) + "</p>" : "";
        const skip = st.canSkip ? '<button class="btn ghost" type="button" data-act="skip">先往前走</button>' : "";
        main = '<section class="panel"><p class="tiny">' + esc(place.name) + "</p>" + warn + taskBlock(task) +
          '<div class="row">' + skip + backBtn() + '<button class="btn ghost" type="button" data-act="leave">離開這一站</button></div></section>';
      } else if (ui.step === "choice") {
        if (!(ui.choiceResult && ui.choiceResult.image) && lastImg(st)) {
          visual = '<figure class="stage"><img src="' + IMG + lastImg(st) + '" alt=""></figure>';
        }
        main = choiceScreen(st);
      } else if (ui.step === "cloze" || ui.step === "wall") {
        if (lastImg(st)) visual = '<figure class="stage"><img src="' + IMG + lastImg(st) + '" alt=""></figure>';
        main = ui.step === "cloze" ? clozeScreen(st) : wallScreen(st);
      } else if (ui.step === "mute") main = muteScreen();
      const split = !!visual;
      return header() + '<div class="layout' + (split ? " split" : "") + '">' + visual + main + "</div>";
    }
    function bonusScreen() {
      const item = S.bonus[ui.bIndex];
      if (!item) return header();
      const opts = item.options.map((op, i) => '<button class="chip" type="button" data-bonus="' + i + '"' + (ui.bLocked ? " disabled" : "") + ">" + esc(op) + "</button>").join("");
      return header() + '<section class="plaque"><p class="kicker">限時字詞</p><h2>第 ' + (ui.bIndex + 1) + " / " + S.bonus.length + '</h2><p class="lede">' +
        esc(item.ask) + '</p><div class="timer" aria-hidden="true"><span style="transform:scaleX(' + (ui.bLeft / 10000) + ')"></span></div><p class="timer-num">' +
        Math.ceil(ui.bLeft / 1000) + '</p><div class="row" style="flex-direction:column;align-items:stretch">' + opts + "</div>" +
        (ui.feedback ? '<p class="feedback' + (ui.good ? " good" : "") + '">' + esc(ui.feedback) + "</p>" : "") +
        '<button class="btn ghost" type="button" data-act="skip-bonus">跳過，去結算</button></section>';
    }
    function endScreen() {
      const lines = S.recap.map((r) => "<li><b>" + esc(r.label) + "</b>　" + esc(state.texts[r.id] || "（這一句還沒留下）") + "</li>").join("");
      const walls = Object.keys(state.walls).map((id) => "<li>" + esc(state.walls[id]) + "</li>").join("");
      return header() + '<section class="plaque"><p class="kicker">譯卷</p><h2>這一夜留下的</h2><p>金餅 ' + state.coins + "，其中限時字詞 " + (state.bonusCoins || 0) +
        '。</p><ol class="end-list">' + lines + "</ol>" + (walls ? "<h2>到此一言</h2><ul>" + walls + "</ul>" : "") +
        "<p>易水以後的風，是下一卷。在太史行的架子上，那一卷還沒開。</p>" +
        '<div class="row"><button class="btn ghost" type="button" data-act="front">回到這一版的開頭</button><button class="btn ghost" type="button" data-act="reset">重走</button></div></section>' +
        siblings();
    }

    function render() {
      const screen = ui.screen;
      let html = "";
      if (screen === "intro") html = introScreen();
      else if (screen === "pov") html = povScreen();
      else if (screen === "hall") html = hallScreen();
      else if (screen === "tavern") html = tavernScreen();
      else if (screen === "map") html = mapScreen();
      else if (screen === "station") html = stationScreen();
      else if (screen === "bonus") html = bonusScreen();
      else if (screen === "end") html = endScreen();
      root.innerHTML = homeBlossom() + html + passageLayer();
      const mover = root.querySelector("#mover");
      if (mover) {
        requestAnimationFrame(() => requestAnimationFrame(() => {
          mover.style.left = mover.getAttribute("data-x") + "%";
          mover.style.top = mover.getAttribute("data-y") + "%";
        }));
      }
      const live = root.querySelector(".feedback");
      if (live) live.focus();
      bind();
    }
    function bind() {
      root.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", onAct));
      root.querySelectorAll("[data-pov]").forEach((el) => el.addEventListener("click", () => {
        state.pov = el.getAttribute("data-pov");
        save();
        beginJourney();
      }));
      root.querySelectorAll("[data-place]").forEach((el) => el.addEventListener("click", () => {
        const place = placeById(el.getAttribute("data-place"));
        if (place) enterPlace(place);
      }));
      root.querySelectorAll("[data-choice]").forEach((el) => el.addEventListener("click", () => {
        const pick = Number(el.getAttribute("data-choice"));
        const opt = station().choice.options[pick];
        ui.choiceResult = opt;
        ui.gain = 0;
        if (!opt.fake) {
          const already = state.picks[station().id] != null;
          state.picks[station().id] = pick;
          if (already) save();
          else award(station().choice.coin);
        }
        render();
      }));
      root.querySelectorAll("[data-bonus]").forEach((el) => el.addEventListener("click", () => {
        answerBonus(Number(el.getAttribute("data-bonus")));
      }));
      root.querySelectorAll("[data-gloss]").forEach((el) => el.addEventListener("click", () => {
        ui.helpCount += 1;
        const prefix = ui.helpCount > 3 ? "先在心裡猜過了？ " : "";
        ui.helpReply = prefix + el.getAttribute("data-gloss");
        snapshot();
        render();
      }));
    }
    function onAct(ev) {
      const act = ev.currentTarget.getAttribute("data-act");
      if (act === "passage") { ui.passage = true; snapshot(); render(); return; }
      if (act === "close-passage") { ui.passage = false; render(); return; }
      if (act === "front") { ui.inVolume = false; goFront(true); return; }
      if (act === "start") { ui.screen = state.pov ? null : "pov"; if (state.pov) beginJourney(); else render(); return; }
      if (act === "map") { ui.screen = "map"; ui.note = ""; render(); return; }
      if (act === "tavern") { ui.screen = "tavern"; render(); return; }
      if (act === "shelf") { ui.inVolume = false; ui.screen = "hall"; render(); return; }
      if (act === "volume") { ui.inVolume = true; ui.screen = "map"; render(); return; }
      if (act === "finale") { resumeFinale(); return; }
      if (act === "bonus") { startBonus(); return; }
      if (act === "end") { ui.screen = "end"; render(); return; }
      if (act === "reset") {
        if (!window.confirm("重走會清掉這一版的金餅、譯文和題壁。")) return;
        clearTimers();
        state = fresh();
        save();
        ui.inVolume = false;
        ui.screen = "intro";
        render();
        return;
      }
      if (act === "back") { goBack(); return; }
      if (act === "leave") {
        clearTimers();
        ui.review = false;
        ui.screen = ui.back === "tavern" ? "tavern" : "map";
        render();
        return;
      }
      if (act === "skip") { finishStation(station().id); return; }
      if (act === "frame") {
        const st = station();
        if (ui.frame < st.frames.length - 1) { ui.frame += 1; render(); }
        else goNext();
        return;
      }
      if (act === "help") { snapshot(); ui.helpOpen = !ui.helpOpen; render(); return; }
      if (act === "submit") { ui.pending = false; submitTask(); return; }
      if (act === "cloze") { ui.pending = false; submitCloze(); return; }
      if (act === "next") { ui.pending = false; goNext(); return; }
      if (act === "ref") { acceptRef(currentTask(), currentTask().id); return; }
      if (act === "ref-cloze") { acceptRef(station().cloze, station().cloze.id); return; }
      if (act === "rechoose") { ui.choiceResult = null; render(); return; }
      if (act === "crowd") { ui.crowd = true; render(); return; }
      if (act === "carve") {
        snapshot();
        const text = ui.wallDraft.trim();
        if (!text) { ui.feedback = "先刻一個字。"; render(); return; }
        const already = !!state.walls[station().id];
        state.walls[station().id] = text;
        if (already) save();
        else award(1);
        goNext();
        return;
      }
      if (act === "skip-bonus") {
        clearTimers();
        state.bonusPlayed = true;
        save();
        ui.screen = "end";
        render();
      }
    }

    window.ClayEngine = window.ClayEngine || {};
    window.ClayEngine.gradeText = gradeText;
    render();
  }

  window.ClayEngine = { mount };
})();
