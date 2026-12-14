/**
 * 擊築・七聲 — 主互動、桃花源密碼驗證、IndexedDB 錄音保存管理
 */
(function (root) {
  "use strict";

  var APP_ID = "ji-zhu";
  var DB_NAME = "ji-zhu-recordings-v1";
  var STORE_NAME = "takes";

  var AUTH_ERRORS = {
    wrong_password: "密碼不對，請再確認一次。",
    too_many_attempts: "嘗試次數過多，請十五分鐘後再試。",
    password_required: "請輸入通行密碼。",
    network: "無法連線至桃花源登入服務（auth.peachspring.cc），請確認網路後重試。"
  };

  // 古韻示範曲譜：[音階索引(0~6), 間隔毫秒, 力度]
  var DEMOS = {
    bianzhi: {
      label: "變徵悲聲",
      striker: "bamboo",
      octave: 0,
      steps: [
        [3, 0, 0.95],     // 變徵
        [4, 420, 0.82],   // 徵
        [3, 380, 0.95],   // 變徵
        [2, 460, 0.82],   // 角
        [0, 520, 0.9],    // 宮
        [3, 520, 1.0],    // 變徵
        [2, 360, 0.8],    // 角
        [1, 360, 0.78],   // 商
        [0, 520, 0.95]    // 宮
      ]
    },
    yu: {
      label: "慷慨羽聲",
      striker: "bamboo",
      octave: 0,
      steps: [
        [5, 0, 1.0],      // 羽
        [5, 220, 0.88],   // 羽
        [6, 220, 0.92],   // 變宮
        [5, 260, 1.0],    // 羽
        [4, 240, 0.88],   // 徵
        [2, 260, 0.85],   // 角
        [4, 220, 0.9],    // 徵
        [5, 240, 1.0],    // 羽
        [6, 220, 0.95],   // 變宮
        [5, 360, 1.0]     // 羽
      ]
    }
  };

  var state = {
    user: null,
    octave: 0,
    striker: "bamboo",
    isSweeping: false,
    lastSweepIdx: -1,
    demoTimers: [],
    activeDemo: null,
    recStartMs: 0,
    recTimerId: null,
    recUsedMic: false,
    takes: [],
    playingId: null,
    playingAudio: null,
    playingUrl: null,
    armedDeleteId: null
  };

  var el = {};

  function $(id) {
    return document.getElementById(id);
  }

  function authBase() {
    if (typeof root.PEACHBLOSSOM_AUTH_BASE === "string" && root.PEACHBLOSSOM_AUTH_BASE.trim()) {
      return root.PEACHBLOSSOM_AUTH_BASE.replace(/\/$/, "");
    }
    var h = root.location.hostname;
    if (h === "localhost" || h === "127.0.0.1") {
      return "http://" + h + ":8787";
    }
    return "https://auth.peachspring.cc";
  }

  function authRequest(path, body) {
    var opt = { credentials: "include", cache: "no-store", headers: {} };
    if (body !== undefined) {
      opt.method = "POST";
      opt.headers["Content-Type"] = "application/json";
      opt.body = JSON.stringify(body);
    }
    return fetch(authBase() + path, opt).then(
      function (res) {
        return res.json().then(
          function (data) {
            data._status = res.status;
            return data;
          },
          function () {
            return { ok: false, error: "http_" + res.status, _status: res.status };
          }
        );
      },
      function () {
        return { ok: false, error: "network", _status: 0 };
      }
    );
  }

  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function formatDuration(sec) {
    var total = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function formatDateTime(ts) {
    try {
      return new Intl.DateTimeFormat("zh-Hant", {
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).format(new Date(ts));
    } catch (_) {
      return new Date(ts).toLocaleString();
    }
  }

  function ownerKey() {
    return (state.user && (state.user.id || state.user.email || state.user.name)) || "local";
  }

  /* =========================
     IndexedDB 錄音保存層
     ========================= */
  var dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!root.indexedDB) {
        reject(new Error("瀏覽器不支援 IndexedDB"));
        return;
      }
      var req = root.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          var store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("owner", "owner", { unique: false });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("開啟錄音庫失敗")); };
    });
    return dbPromise;
  }

  function dbGetAllForOwner(owner) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, "readonly");
        var store = tx.objectStore(STORE_NAME);
        var idx = store.index("owner");
        var req = idx.getAll(owner);
        req.onsuccess = function () {
          var list = (req.result || []).slice().sort(function (a, b) {
            return b.createdAt - a.createdAt;
          });
          resolve(list);
        };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function dbPutTake(take) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(take);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function dbDeleteTake(id) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  /* =========================
     密碼門禁流程
     ========================= */
  function showGateForm(errMsg) {
    el.gateChecking.hidden = true;
    el.gateOffline.hidden = true;
    el.gateForm.hidden = false;
    el.gateError.textContent = errMsg || "";
    el.gateSubmit.disabled = false;
    setTimeout(function () { el.gatePassword.focus(); }, 30);
  }

  function showGateOffline(msg) {
    el.gateChecking.hidden = true;
    el.gateForm.hidden = true;
    el.gateOffline.hidden = false;
    el.gateOfflineMsg.textContent = msg;
  }

  function enterStudio(user) {
    state.user = user;
    el.authGate.hidden = true;
    el.studio.hidden = false;

    var label = user.name || user.email || "桃源訪客";
    if (user.group) label += " · " + user.group;
    el.userPill.textContent = label;

    loadTakes();
    startWaveLoop();
  }

  function checkSession() {
    el.authGate.hidden = false;
    el.studio.hidden = true;
    el.gateChecking.hidden = false;
    el.gateForm.hidden = true;
    el.gateOffline.hidden = true;

    authRequest("/auth/session").then(function (d) {
      if (d._status === 0) {
        showGateOffline(AUTH_ERRORS.network);
        return;
      }
      if (d.authenticated && d.user) {
        enterStudio(d.user);
      } else {
        showGateForm("");
      }
    });
  }

  function handleLoginSubmit(e) {
    e.preventDefault();
    var pw = el.gatePassword.value.trim();
    if (!pw) {
      el.gateError.textContent = AUTH_ERRORS.password_required;
      el.gatePassword.focus();
      return;
    }

    el.gateError.textContent = "";
    el.gateSubmit.disabled = true;

    authRequest("/auth/password/login", { password: pw }).then(function (d) {
      if (!d.ok) {
        el.gateSubmit.disabled = false;
        el.gateError.textContent = AUTH_ERRORS[d.error] || "登入失敗（" + (d.error || "未知錯誤") + "）";
        el.gatePassword.select();
        return;
      }
      el.gatePassword.value = "";
      checkSession();
    });
  }

  function handleLogout() {
    stopDemo();
    stopPlayback();
    if (root.ZhuAudio.isRecording()) {
      root.ZhuAudio.stopRecording();
      resetRecUi();
    }

    fetch(authBase() + "/auth/apps/" + APP_ID + "/logout", {
      method: "POST",
      credentials: "include"
    })
      .catch(function () {})
      .then(function () {
        state.user = null;
        state.takes = [];
        checkSession();
      });
  }

  /* =========================
     渲染七聲築面與互動
     ========================= */
  function buildStringsBoard() {
    var html = root.ZhuAudio.SCALE.map(function (note, idx) {
      var hanziCls = note.name.length > 1 ? "pad-hanzi pad-hanzi--two" : "pad-hanzi";
      var bianBadge = note.isBian ? '<span class="pad-bian-tag">變調</span>' : "";
      return (
        '<div class="note-col" data-note="' + idx + '">' +
          '<div class="string-lane" data-strike="' + idx + '" aria-hidden="true">' +
            '<span class="string-hui"></span>' +
            '<span class="string-wire"></span>' +
            '<span class="strike-ripple"></span>' +
            '<span class="bamboo-flash"></span>' +
          '</div>' +
          '<button type="button" class="pad-btn" data-strike="' + idx + '" aria-label="敲擊' + note.name + '音，簡譜 ' + note.solfege + '">' +
            bianBadge +
            '<span class="pad-solfege">' + note.solfege + '</span>' +
            '<span class="' + hanziCls + '">' + note.name + '</span>' +
            '<span class="pad-kbd">' + note.key + '</span>' +
          '</button>' +
        '</div>'
      );
    }).join("");

    el.stringsBoard.innerHTML = html;
  }

  function triggerNote(idx, opts) {
    if (idx < 0 || idx >= root.ZhuAudio.SCALE.length) return;
    var res = root.ZhuAudio.strike(idx, {
      octave: (opts && typeof opts.octave === "number") ? opts.octave : state.octave,
      striker: (opts && opts.striker) || state.striker,
      velocity: (opts && opts.velocity) || 0.92
    });
    if (!res) return;

    var col = el.stringsBoard.querySelector('.note-col[data-note="' + idx + '"]');
    if (col) {
      col.classList.remove("is-struck");
      void col.offsetWidth; // 重新觸發弦顫與波紋動畫
      col.classList.add("is-struck", "is-pressed");
      clearTimeout(col._pressTimer);
      col._pressTimer = setTimeout(function () {
        col.classList.remove("is-pressed");
      }, 145);
      clearTimeout(col._struckTimer);
      col._struckTimer = setTimeout(function () {
        col.classList.remove("is-struck");
      }, 430);
    }

    // 更新頂部音律屏
    var octLabel = state.octave === -1 ? "低音區" : state.octave === 1 ? "高音區" : "中音區";
    el.noteSeal.textContent = res.note.shortName;
    el.noteSeal.classList.remove("is-pop");
    void el.noteSeal.offsetWidth;
    el.noteSeal.classList.add("is-pop");
    setTimeout(function () { el.noteSeal.classList.remove("is-pop"); }, 160);

    el.noteName.textContent = res.note.name + "（" + res.note.solfege + "）";
    el.noteSub.textContent = res.note.trait + " ・ " + octLabel + " · " + Math.round(res.freq) + " Hz";
  }

  function noteIndexFromElement(target) {
    var hit = target && target.closest ? target.closest("[data-strike]") : null;
    if (!hit) return -1;
    return Number(hit.getAttribute("data-strike"));
  }

  function bindInstrumentEvents() {
    el.stringsBoard.addEventListener("pointerdown", function (e) {
      var idx = noteIndexFromElement(e.target);
      if (idx === -1) return;
      stopDemo();
      state.isSweeping = true;
      state.lastSweepIdx = idx;
      triggerNote(idx);
    });

    el.stringsBoard.addEventListener("pointermove", function (e) {
      if (!state.isSweeping) return;
      var under = document.elementFromPoint(e.clientX, e.clientY);
      var idx = noteIndexFromElement(under);
      if (idx !== -1 && idx !== state.lastSweepIdx) {
        state.lastSweepIdx = idx;
        triggerNote(idx, { velocity: 0.78 });
      }
    });

    function endSweep() {
      state.isSweeping = false;
      state.lastSweepIdx = -1;
    }

    root.addEventListener("pointerup", endSweep);
    root.addEventListener("pointercancel", endSweep);

    // 鍵盤快捷鍵（A-J 或 1-7）
    root.addEventListener("keydown", function (e) {
      if (el.studio.hidden || !el.infoModal.hidden) return;
      var tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.repeat) return;

      var k = e.key.toUpperCase();
      var scale = root.ZhuAudio.SCALE;
      for (var i = 0; i < scale.length; i++) {
        if (k === scale[i].key || k === scale[i].numKey) {
          e.preventDefault();
          stopDemo();
          triggerNote(i);
          return;
        }
      }
    });

    // 音區切換
    document.querySelectorAll("[data-octave]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.octave = Number(btn.getAttribute("data-octave"));
        document.querySelectorAll("[data-octave]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });

    // 擊弦材質切換
    document.querySelectorAll("[data-striker]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.striker = btn.getAttribute("data-striker");
        document.querySelectorAll("[data-striker]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });

    // 古韻示範
    document.querySelectorAll("[data-demo]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-demo");
        if (state.activeDemo === key) {
          stopDemo();
        } else {
          playDemo(key);
        }
      });
    });
  }

  function stopDemo() {
    state.demoTimers.forEach(clearTimeout);
    state.demoTimers = [];
    state.activeDemo = null;
    document.querySelectorAll("[data-demo]").forEach(function (b) {
      b.classList.remove("is-playing");
    });
  }

  function playDemo(key) {
    stopDemo();
    var demo = DEMOS[key];
    if (!demo) return;
    state.activeDemo = key;

    var activeBtn = document.querySelector('[data-demo="' + key + '"]');
    if (activeBtn) activeBtn.classList.add("is-playing");

    var elapsed = 0;
    demo.steps.forEach(function (step) {
      elapsed += step[1];
      var tid = setTimeout(function () {
        triggerNote(step[0], {
          octave: demo.octave,
          striker: demo.striker,
          velocity: step[2]
        });
      }, elapsed);
      state.demoTimers.push(tid);
    });

    var endTid = setTimeout(function () {
      stopDemo();
    }, elapsed + 520);
    state.demoTimers.push(endTid);
  }

  /* =========================
     音波光帶 Canvas 動畫
     ========================= */
  var waveLoopStarted = false;

  function startWaveLoop() {
    if (waveLoopStarted || !el.waveCanvas) return;
    waveLoopStarted = true;
    var canvas = el.waveCanvas;
    var ctx2d = canvas.getContext("2d");
    var dataArr = new Uint8Array(128);

    function draw() {
      var w = canvas.width;
      var h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);

      var analyser = root.ZhuAudio.getAnalyser();
      ctx2d.lineWidth = 2.2;
      var grad = ctx2d.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "rgba(212, 168, 87, 0.35)");
      grad.addColorStop(0.5, "#f5cf7a");
      grad.addColorStop(1, "rgba(224, 82, 69, 0.65)");
      ctx2d.strokeStyle = grad;

      ctx2d.beginPath();
      if (analyser) {
        if (dataArr.length !== analyser.fftSize) {
          dataArr = new Uint8Array(analyser.fftSize);
        }
        analyser.getByteTimeDomainData(dataArr);
        var sliceW = w / dataArr.length;
        for (var i = 0; i < dataArr.length; i++) {
          var v = (dataArr[i] - 128) / 128;
          var y = h / 2 + v * (h * 0.92);
          if (i === 0) ctx2d.moveTo(0, y);
          else ctx2d.lineTo(i * sliceW, y);
        }
      } else {
        ctx2d.moveTo(0, h / 2);
        ctx2d.lineTo(w, h / 2);
      }
      ctx2d.stroke();

      root.requestAnimationFrame(draw);
    }

    root.requestAnimationFrame(draw);
  }

  /* =========================
     錄音與保存功能
     ========================= */
  function showRecNotice(msg) {
    if (!msg) {
      el.recNotice.hidden = true;
      el.recNotice.textContent = "";
      return;
    }
    el.recNotice.hidden = false;
    el.recNotice.textContent = msg;
  }

  function resetRecUi() {
    clearInterval(state.recTimerId);
    state.recTimerId = null;
    el.recToggleBtn.classList.remove("is-recording");
    el.recBtnLabel.textContent = "開始錄音";
    el.recStateText.textContent = "待機中";
    el.recStateText.classList.remove("is-live");
    el.recTimer.textContent = "00:00";
    el.micCheckbox.disabled = false;
  }

  function toggleRecording() {
    showRecNotice("");
    if (root.ZhuAudio.isRecording()) {
      var res = root.ZhuAudio.stopRecording();
      resetRecUi();
      if (!res || !res.blob || res.duration < 0.15) {
        showRecNotice("錄音時間太短，未保存。請按下開始錄音後敲幾個音再停止。");
        return;
      }

      var seq = state.takes.length + 1;
      var take = {
        id: "take-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6),
        owner: ownerKey(),
        title: "擊築小曲 #" + seq,
        createdAt: Date.now(),
        duration: res.duration,
        withMic: state.recUsedMic || res.withMic,
        blob: res.blob
      };

      dbPutTake(take)
        .then(function () {
          state.takes.unshift(take);
          renderTakes();
          showRecNotice("已保存「" + take.title + "」到你的錄音匣！");
        })
        .catch(function () {
          // 若瀏覽器停用 IndexedDB，仍保留在當次列表供下載
          state.takes.unshift(take);
          renderTakes();
          showRecNotice("已錄製完成（此瀏覽器無法寫入本機資料庫，建議立即點「下載 WAV」保存）。");
        });
      return;
    }

    stopPlayback();
    var wantMic = !!el.micCheckbox.checked;
    el.micCheckbox.disabled = true;

    root.ZhuAudio.startRecording(wantMic).then(function (r) {
      state.recUsedMic = !!r.withMic;
      if (r.warning) showRecNotice(r.warning);

      state.recStartMs = Date.now();
      el.recToggleBtn.classList.add("is-recording");
      el.recBtnLabel.textContent = "停止並保存";
      el.recStateText.textContent = state.recUsedMic ? "錄音中（築聲＋人聲）" : "錄音中（純築聲）";
      el.recStateText.classList.add("is-live");
      el.recTimer.textContent = "00:00";

      clearInterval(state.recTimerId);
      state.recTimerId = setInterval(function () {
        var sec = (Date.now() - state.recStartMs) / 1000;
        el.recTimer.textContent = formatDuration(sec);
      }, 250);
    });
  }

  function loadTakes() {
    dbGetAllForOwner(ownerKey())
      .then(function (list) {
        state.takes = list;
        renderTakes();
      })
      .catch(function () {
        state.takes = [];
        renderTakes();
      });
  }

  function stopPlayback() {
    if (state.playingAudio) {
      state.playingAudio.pause();
      state.playingAudio.src = "";
      state.playingAudio = null;
    }
    if (state.playingUrl) {
      URL.revokeObjectURL(state.playingUrl);
      state.playingUrl = null;
    }
    state.playingId = null;
    syncPlaybackUi();
  }

  function syncPlaybackUi() {
    el.recordingsList.querySelectorAll("[data-play]").forEach(function (btn) {
      var id = btn.getAttribute("data-play");
      btn.textContent = id === state.playingId ? "暫停" : "播放";
    });
  }

  function togglePlayTake(id) {
    if (state.playingId === id && state.playingAudio) {
      stopPlayback();
      return;
    }

    var take = state.takes.find(function (t) { return t.id === id; });
    if (!take || !take.blob) return;

    stopPlayback();
    var url = URL.createObjectURL(take.blob);
    var audio = new Audio(url);
    state.playingId = id;
    state.playingAudio = audio;
    state.playingUrl = url;
    syncPlaybackUi();

    var row = el.recordingsList.querySelector('.rec-item[data-id="' + id + '"]');
    var range = row ? row.querySelector(".rec-range") : null;
    var durEl = row ? row.querySelector(".rec-dur") : null;

    audio.addEventListener("timeupdate", function () {
      var total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : take.duration;
      if (range && total > 0) {
        range.value = String(Math.min(1000, Math.round((audio.currentTime / total) * 1000)));
      }
      if (durEl) {
        durEl.textContent = formatDuration(audio.currentTime) + " / " + formatDuration(total);
      }
    });

    audio.addEventListener("ended", function () {
      if (range) range.value = "0";
      if (durEl) durEl.textContent = "00:00 / " + formatDuration(take.duration);
      stopPlayback();
    });

    audio.play().catch(function () {
      stopPlayback();
      showRecNotice("無法播放這段錄音，請試試下載 WAV 檔案。");
    });
  }

  function downloadTake(id) {
    var take = state.takes.find(function (t) { return t.id === id; });
    if (!take || !take.blob) return;
    var safeName = (take.title || "擊築錄音").replace(/[\\/:*?"<>|]/g, "_").trim() || "擊築錄音";
    var url = URL.createObjectURL(take.blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = safeName + ".wav";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function renameTake(id, newTitle) {
    var take = state.takes.find(function (t) { return t.id === id; });
    if (!take) return;
    var clean = String(newTitle || "").trim().slice(0, 40) || "未命名擊築曲";
    if (take.title === clean) return;
    take.title = clean;
    dbPutTake(take).catch(function () {});
  }

  function deleteTake(id) {
    if (state.armedDeleteId !== id) {
      state.armedDeleteId = id;
      renderTakes();
      return;
    }
    state.armedDeleteId = null;
    if (state.playingId === id) stopPlayback();
    state.takes = state.takes.filter(function (t) { return t.id !== id; });
    dbDeleteTake(id).catch(function () {});
    renderTakes();
  }

  function renderTakes() {
    el.recCountBadge.textContent = state.takes.length + " 首作品";

    if (!state.takes.length) {
      el.recordingsList.innerHTML =
        '<div class="rec-empty">目前還沒有錄音作品。<br>按上方「開始錄音」，敲一段變徵或羽聲再按「停止並保存」，作品就會存在這裡。</div>';
      return;
    }

    el.recordingsList.innerHTML = state.takes.map(function (t) {
      var isPlaying = t.id === state.playingId;
      var isArmed = t.id === state.armedDeleteId;
      return (
        '<article class="rec-item" data-id="' + escHtml(t.id) + '">' +
          '<div class="rec-item-top">' +
            '<div class="rec-title-wrap">' +
              '<input class="rec-title-input" type="text" maxlength="40" value="' + escHtml(t.title) + '" data-rename="' + escHtml(t.id) + '" aria-label="修改曲名">' +
            '</div>' +
            '<div class="rec-meta">' +
              (t.withMic ? '<span class="mic-tag">含人聲</span>' : "") +
              '<span>' + escHtml(formatDateTime(t.createdAt)) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="rec-item-player">' +
            '<button type="button" class="play-btn" data-play="' + escHtml(t.id) + '">' + (isPlaying ? "暫停" : "播放") + '</button>' +
            '<input type="range" class="rec-range" min="0" max="1000" value="0" data-seek="' + escHtml(t.id) + '" aria-label="播放進度">' +
            '<span class="rec-dur">00:00 / ' + formatDuration(t.duration) + '</span>' +
            '<div class="rec-actions">' +
              '<button type="button" class="mini-btn" data-download="' + escHtml(t.id) + '">下載 WAV</button>' +
              '<button type="button" class="mini-btn mini-btn--danger' + (isArmed ? " is-armed" : "") + '" data-delete="' + escHtml(t.id) + '">' + (isArmed ? "確定刪除？" : "刪除") + '</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join("");
  }

  function bindRecorderEvents() {
    el.recToggleBtn.addEventListener("click", toggleRecording);

    el.recordingsList.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      if (btn.hasAttribute("data-play")) {
        state.armedDeleteId = null;
        togglePlayTake(btn.getAttribute("data-play"));
        return;
      }
      if (btn.hasAttribute("data-download")) {
        state.armedDeleteId = null;
        downloadTake(btn.getAttribute("data-download"));
        return;
      }
      if (btn.hasAttribute("data-delete")) {
        deleteTake(btn.getAttribute("data-delete"));
      }
    });

    el.recordingsList.addEventListener("change", function (e) {
      if (e.target.hasAttribute("data-rename")) {
        renameTake(e.target.getAttribute("data-rename"), e.target.value);
      }
    });

    el.recordingsList.addEventListener("input", function (e) {
      if (e.target.hasAttribute("data-seek")) {
        var id = e.target.getAttribute("data-seek");
        if (state.playingId === id && state.playingAudio && Number.isFinite(state.playingAudio.duration)) {
          state.playingAudio.currentTime = (Number(e.target.value) / 1000) * state.playingAudio.duration;
        }
      }
    });
  }

  function bindModalEvents() {
    el.infoBtn.addEventListener("click", function () {
      el.infoModal.hidden = false;
      el.infoClose.focus();
    });
    el.infoClose.addEventListener("click", function () {
      el.infoModal.hidden = true;
    });
    el.infoModal.addEventListener("click", function (e) {
      if (e.target === el.infoModal) el.infoModal.hidden = true;
    });
    root.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !el.infoModal.hidden) {
        el.infoModal.hidden = true;
      }
    });
  }

  function init() {
    el = {
      authGate: $("auth-gate"),
      gateChecking: $("gate-checking"),
      gateForm: $("gate-form"),
      gatePassword: $("gate-password"),
      gateSubmit: $("gate-submit"),
      gateError: $("gate-error"),
      gateOffline: $("gate-offline"),
      gateOfflineMsg: $("gate-offline-msg"),
      gateRetry: $("gate-retry"),
      studio: $("studio"),
      userPill: $("user-pill"),
      logoutBtn: $("logout-btn"),
      infoBtn: $("info-btn"),
      infoModal: $("info-modal"),
      infoClose: $("info-close"),
      noteSeal: $("note-seal"),
      noteName: $("note-name"),
      noteSub: $("note-sub"),
      waveCanvas: $("wave-canvas"),
      stringsBoard: $("strings-board"),
      recToggleBtn: $("rec-toggle-btn"),
      recBtnLabel: $("rec-btn-label"),
      recTimer: $("rec-timer"),
      recStateText: $("rec-state-text"),
      micCheckbox: $("mic-checkbox"),
      recNotice: $("rec-notice"),
      recCountBadge: $("rec-count-badge"),
      recordingsList: $("recordings-list")
    };

    buildStringsBoard();
    bindInstrumentEvents();
    bindRecorderEvents();
    bindModalEvents();

    el.gateForm.addEventListener("submit", handleLoginSubmit);
    el.gateRetry.addEventListener("click", checkSession);
    el.logoutBtn.addEventListener("click", handleLogout);

    checkSession();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
