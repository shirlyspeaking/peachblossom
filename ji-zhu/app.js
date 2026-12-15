/* 擊築・七聲 主控制器：直接進入演奏、戰國賓客怒髮衝冠特效與本機藏音匣 */
(function (root) {
  "use strict";

  var DB_NAME = "ji_zhu_recordings_v1";
  var STORE_NAME = "recordings";

  // 兩段古韻示範（對應《史記・刺客列傳》易水送別）
  var DEMOS = {
    bianzhi: {
      name: "變徵悲聲",
      octave: 0,
      striker: "bamboo",
      steps: [
        [3, 0], [2, 460], [1, 900], [0, 1420],
        [3, 2100], [4, 2550], [3, 3050], [2, 3580], [1, 4120], [0, 4700]
      ]
    },
    yu: {
      name: "慷慨羽聲",
      octave: 1,
      striker: "bamboo",
      steps: [
        [5, 0], [5, 290], [4, 580], [5, 860], [6, 1140], [5, 1450],
        [4, 1840], [2, 2160], [4, 2480], [5, 2800], [5, 3140], [6, 3480], [5, 3860]
      ]
    }
  };

  var state = {
    octave: 0,
    striker: "bamboo",
    isSweeping: false,
    lastSweepIdx: -1,
    activeDemo: null,
    demoTimers: [],
    isRecording: false,
    recStartMs: 0,
    recTimerId: null,
    recordings: [],
    playingId: null,
    playingAudio: null,
    waveRafId: null
  };

  var el = {};
  var crowd = null;

  function $(id) {
    return document.getElementById(id);
  }

  function formatDuration(sec) {
    var s = Math.max(0, Math.round(sec || 0));
    var mm = String(Math.floor(s / 60)).padStart(2, "0");
    var ss = String(s % 60).padStart(2, "0");
    return mm + ":" + ss;
  }

  function formatDateTime(ts) {
    var d = new Date(ts);
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    return m + "/" + day + " " + hh + ":" + mm;
  }

  function showRecNotice(msg) {
    if (!msg) {
      el.recNotice.hidden = true;
      el.recNotice.textContent = "";
      return;
    }
    el.recNotice.textContent = msg;
    el.recNotice.hidden = false;
  }

  /* =========================
     IndexedDB 藏音匣保存層
     ========================= */
  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!root.indexedDB) {
        reject(new Error("瀏覽器不支援 IndexedDB"));
        return;
      }
      var req = root.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          var store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("開啟資料庫失敗")); };
    });
  }

  function dbGetAll() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, "readonly");
        var req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = function () {
          var list = req.result || [];
          list.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
          resolve(list);
        };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function dbPut(item) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put(item);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function dbDelete(id) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  /* =========================
     樂器面板建置與互動
     ========================= */
  function buildStringsBoard() {
    var scale = root.ZhuAudio.SCALE;
    el.stringsBoard.innerHTML = "";

    scale.forEach(function (note, idx) {
      var col = document.createElement("div");
      col.className = "note-col" + (note.isBian ? " is-bian" : "");
      col.setAttribute("data-note", String(idx));

      var lane = document.createElement("div");
      lane.className = "string-lane";
      lane.setAttribute("data-strike", String(idx));
      lane.setAttribute("title", "敲擊「" + note.name + "」弦");
      lane.innerHTML =
        '<div class="string-wire"></div>' +
        '<span class="string-hui" aria-hidden="true"></span>' +
        '<div class="strike-ripple"></div>' +
        '<div class="bamboo-flash"></div>';

      var pad = document.createElement("button");
      pad.type = "button";
      pad.className = "pad-btn";
      pad.setAttribute("data-strike", String(idx));
      pad.setAttribute("aria-label", note.name + "，簡譜 " + note.solfege + "，快捷鍵 " + note.key);
      pad.innerHTML =
        (note.isBian ? '<span class="pad-bian-tag">變調</span>' : "") +
        '<span class="pad-solfege">' + note.solfege + "</span>" +
        '<span class="pad-hanzi' + (note.name.length > 1 ? " pad-hanzi--two" : "") + '">' + note.name + "</span>" +
        '<span class="pad-kbd">' + note.key + "</span>";

      col.appendChild(lane);
      col.appendChild(pad);
      el.stringsBoard.appendChild(col);
    });
  }

  function triggerNote(idx, opts) {
    if (idx < 0 || idx >= root.ZhuAudio.SCALE.length) return;
    var usedOctave = (opts && typeof opts.octave === "number") ? opts.octave : state.octave;
    var res = root.ZhuAudio.strike(idx, {
      octave: usedOctave,
      striker: (opts && opts.striker) || state.striker,
      velocity: (opts && opts.velocity) || 0.92
    });
    if (!res) return;

    var col = el.stringsBoard.querySelector('.note-col[data-note="' + idx + '"]');
    if (col) {
      col.classList.remove("is-struck");
      void col.offsetWidth;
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

    var octLabel = usedOctave === -1 ? "低音區" : usedOctave === 1 ? "高音區" : "中音區";
    el.noteSeal.textContent = res.note.shortName;
    el.noteSeal.classList.remove("is-pop");
    void el.noteSeal.offsetWidth;
    el.noteSeal.classList.add("is-pop");
    setTimeout(function () { el.noteSeal.classList.remove("is-pop"); }, 160);

    el.noteName.textContent = res.note.name + "（" + res.note.solfege + "）";
    el.noteSub.textContent = res.note.trait + " ・ " + octLabel + " · " + Math.round(res.freq) + " Hz";

    if (crowd) {
      crowd.onStrike(idx, res.freq, res.note, usedOctave);
    }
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

    root.addEventListener("keydown", function (e) {
      if (!el.infoModal.hidden) return;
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

    document.querySelectorAll("[data-octave]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.octave = Number(btn.getAttribute("data-octave"));
        document.querySelectorAll("[data-octave]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });

    document.querySelectorAll("[data-striker]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.striker = btn.getAttribute("data-striker");
        document.querySelectorAll("[data-striker]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
      });
    });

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

    // 同步高亮對應音區鈕，讓學生直覺感受變徵（中音）與慷慨羽聲（高音衝冠）的對比
    state.octave = demo.octave;
    document.querySelectorAll("[data-octave]").forEach(function (b) {
      b.classList.toggle("is-active", Number(b.getAttribute("data-octave")) === demo.octave);
    });

    var lastDelay = 0;
    demo.steps.forEach(function (step) {
      var noteIdx = step[0];
      var delay = step[1];
      if (delay > lastDelay) lastDelay = delay;
      var tid = setTimeout(function () {
        triggerNote(noteIdx, { octave: demo.octave, striker: demo.striker, velocity: 0.9 });
      }, delay);
      state.demoTimers.push(tid);
    });

    var endTid = setTimeout(stopDemo, lastDelay + 650);
    state.demoTimers.push(endTid);
  }

  /* =========================
     雙層泥金流光聲浪儀
     ========================= */
  function startWaveVisualizer() {
    if (state.waveRafId) return;
    var canvas = el.waveCanvas;
    var ctx2d = canvas.getContext("2d");
    var dataArr = new Uint8Array(256);

    function draw() {
      var w = canvas.width;
      var h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);

      var analyser = root.ZhuAudio.getAnalyser();
      var grad = ctx2d.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, "rgba(207, 163, 82, 0.2)");
      grad.addColorStop(0.28, "#e9c472");
      grad.addColorStop(0.55, "#fff0c4");
      grad.addColorStop(0.8, "#de6555");
      grad.addColorStop(1, "rgba(207, 163, 82, 0.2)");

      function traceWave(scaleY) {
        ctx2d.beginPath();
        if (analyser) {
          if (dataArr.length !== analyser.fftSize) {
            dataArr = new Uint8Array(analyser.fftSize);
          }
          analyser.getByteTimeDomainData(dataArr);
          var sliceW = w / dataArr.length;
          for (var i = 0; i < dataArr.length; i++) {
            var v = (dataArr[i] - 128) / 128;
            var y = h / 2 + v * (h * scaleY);
            if (i === 0) ctx2d.moveTo(0, y);
            else ctx2d.lineTo(i * sliceW, y);
          }
        } else {
          ctx2d.moveTo(0, h / 2);
          ctx2d.lineTo(w, h / 2);
        }
      }

      ctx2d.save();
      ctx2d.lineWidth = 5.5;
      ctx2d.strokeStyle = "rgba(233, 196, 114, 0.16)";
      traceWave(0.95);
      ctx2d.stroke();
      ctx2d.restore();

      ctx2d.lineWidth = 2.1;
      ctx2d.strokeStyle = grad;
      traceWave(0.92);
      ctx2d.stroke();

      state.waveRafId = root.requestAnimationFrame(draw);
    }

    draw();
  }

  /* =========================
     藏音匣錄音與作品管理
     ========================= */
  function stopCurrentPlayback() {
    if (state.playingAudio) {
      state.playingAudio.pause();
      if (state.playingAudio._objectUrl) {
        URL.revokeObjectURL(state.playingAudio._objectUrl);
      }
      state.playingAudio = null;
    }
    state.playingId = null;
    document.querySelectorAll(".play-btn").forEach(function (b) {
      b.textContent = "播放";
    });
  }

  function startRecording() {
    showRecNotice("");
    stopCurrentPlayback();
    var withMic = Boolean(el.micCheckbox.checked);

    root.ZhuAudio.startRecording({ withMic: withMic }).then(function (info) {
      state.isRecording = true;
      state.recStartMs = Date.now();
      el.recToggleBtn.classList.add("is-recording");
      el.recBtnLabel.textContent = "停止並保存";
      el.recStateText.textContent = info.micActive ? "錄音中（築聲＋人聲）" : "錄音中（純築聲）";
      el.recStateText.classList.add("is-live");
      el.micCheckbox.disabled = true;

      if (info.micWarning) {
        showRecNotice(info.micWarning);
      }

      el.recTimer.textContent = "00:00";
      clearInterval(state.recTimerId);
      state.recTimerId = setInterval(function () {
        var elapsed = (Date.now() - state.recStartMs) / 1000;
        el.recTimer.textContent = formatDuration(elapsed);
      }, 250);
    }).catch(function () {
      showRecNotice("無法啟動錄音引擎，請先點擊任意琴鍵喚醒音訊後再試一次。");
    });
  }

  function stopAndSaveRecording() {
    clearInterval(state.recTimerId);
    state.recTimerId = null;
    state.isRecording = false;

    el.recToggleBtn.classList.remove("is-recording");
    el.recBtnLabel.textContent = "開始錄音";
    el.recStateText.textContent = "靜候起音";
    el.recStateText.classList.remove("is-live");
    el.micCheckbox.disabled = false;

    var result = root.ZhuAudio.stopRecording();
    el.recTimer.textContent = "00:00";

    if (!result || !result.blob || result.duration < 0.25) {
      showRecNotice("錄音時間太短，未保存。請按下「開始錄音」後敲幾下古築再停止。");
      return;
    }

    var seqNum = state.recordings.length + 1;
    var item = {
      id: "zhu_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      title: "易水清韻 #" + seqNum,
      createdAt: Date.now(),
      duration: result.duration,
      withMic: result.withMic,
      blob: result.blob
    };

    dbPut(item).then(function () {
      state.recordings.unshift(item);
      renderRecordings();
      showRecNotice("已保存「" + item.title + "」（" + formatDuration(item.duration) + "）至我的藏音匣。");
    }).catch(function () {
      state.recordings.unshift(item);
      renderRecordings();
      showRecNotice("本機瀏覽器限制離線資料庫寫入；錄音仍暫存於本頁，建議立即點「下載」保存。");
    });
  }

  function loadRecordings() {
    dbGetAll().then(function (list) {
      state.recordings = list;
      renderRecordings();
    }).catch(function () {
      state.recordings = [];
      renderRecordings();
    });
  }

  function renderRecordings() {
    var list = state.recordings;
    el.recCountBadge.textContent = list.length + " 首作品";
    el.recordingsList.innerHTML = "";

    if (!list.length) {
      var empty = document.createElement("div");
      empty.className = "rec-empty";
      empty.innerHTML = "尚未收錄任何作品。<br>點「<strong>開始錄音</strong>」再敲擊七聲，停止後即自動留存於此，重新整理亦不遺失。";
      el.recordingsList.appendChild(empty);
      return;
    }

    list.forEach(function (item) {
      var row = document.createElement("article");
      row.className = "rec-item";
      row.setAttribute("data-rec-id", item.id);

      var top = document.createElement("div");
      top.className = "rec-item-top";

      var titleWrap = document.createElement("div");
      titleWrap.className = "rec-title-wrap";

      var titleInput = document.createElement("input");
      titleInput.type = "text";
      titleInput.className = "rec-title-input";
      titleInput.value = item.title;
      titleInput.maxLength = 40;
      titleInput.setAttribute("aria-label", "錄音曲名");
      titleInput.addEventListener("change", function () {
        var clean = titleInput.value.trim() || item.title;
        titleInput.value = clean;
        item.title = clean;
        dbPut(item).catch(function () {});
      });

      titleWrap.appendChild(titleInput);

      var meta = document.createElement("div");
      meta.className = "rec-meta";
      if (item.withMic) {
        var micTag = document.createElement("span");
        micTag.className = "mic-tag";
        micTag.textContent = "含人聲";
        meta.appendChild(micTag);
      }
      var dateSpan = document.createElement("span");
      dateSpan.textContent = formatDateTime(item.createdAt);
      meta.appendChild(dateSpan);

      top.appendChild(titleWrap);
      top.appendChild(meta);

      var player = document.createElement("div");
      player.className = "rec-item-player";

      var playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "play-btn";
      playBtn.textContent = state.playingId === item.id ? "暫停" : "播放";

      var range = document.createElement("input");
      range.type = "range";
      range.className = "rec-range";
      range.min = "0";
      range.max = "1000";
      range.value = "0";
      range.setAttribute("aria-label", "播放進度");

      var durLabel = document.createElement("span");
      durLabel.className = "rec-dur";
      durLabel.textContent = "00:00 / " + formatDuration(item.duration);

      playBtn.addEventListener("click", function () {
        if (state.playingId === item.id && state.playingAudio) {
          stopCurrentPlayback();
          return;
        }
        stopCurrentPlayback();
        var url = URL.createObjectURL(item.blob);
        var audio = new Audio(url);
        audio._objectUrl = url;
        state.playingAudio = audio;
        state.playingId = item.id;
        playBtn.textContent = "暫停";

        audio.addEventListener("timeupdate", function () {
          var total = audio.duration && isFinite(audio.duration) ? audio.duration : item.duration;
          if (total > 0) {
            range.value = String(Math.round((audio.currentTime / total) * 1000));
          }
          durLabel.textContent = formatDuration(audio.currentTime) + " / " + formatDuration(total);
        });

        audio.addEventListener("ended", function () {
          range.value = "0";
          durLabel.textContent = "00:00 / " + formatDuration(item.duration);
          stopCurrentPlayback();
        });

        audio.play().catch(function () {
          stopCurrentPlayback();
          showRecNotice("播放被瀏覽器阻擋，請再點擊一次播放鍵。");
        });
      });

      range.addEventListener("input", function () {
        if (state.playingId === item.id && state.playingAudio) {
          var total = state.playingAudio.duration && isFinite(state.playingAudio.duration)
            ? state.playingAudio.duration
            : item.duration;
          if (total > 0) {
            state.playingAudio.currentTime = (Number(range.value) / 1000) * total;
          }
        }
      });

      var actions = document.createElement("div");
      actions.className = "rec-actions";

      var dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "mini-btn";
      dlBtn.textContent = "下載 WAV";
      dlBtn.addEventListener("click", function () {
        var url = URL.createObjectURL(item.blob);
        var a = document.createElement("a");
        a.href = url;
        var safeName = item.title.replace(/[\\/:*?"<>|]/g, "_");
        a.download = safeName + ".wav";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      });

      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "mini-btn mini-btn--danger";
      delBtn.textContent = "刪除";
      var delTimer = null;
      delBtn.addEventListener("click", function () {
        if (!delBtn.classList.contains("is-armed")) {
          delBtn.classList.add("is-armed");
          delBtn.textContent = "確認刪除？";
          delTimer = setTimeout(function () {
            delBtn.classList.remove("is-armed");
            delBtn.textContent = "刪除";
          }, 2600);
          return;
        }
        clearTimeout(delTimer);
        if (state.playingId === item.id) stopCurrentPlayback();
        dbDelete(item.id).catch(function () {}).then(function () {
          state.recordings = state.recordings.filter(function (r) { return r.id !== item.id; });
          renderRecordings();
          showRecNotice("已刪除「" + item.title + "」。");
        });
      });

      actions.appendChild(dlBtn);
      actions.appendChild(delBtn);

      player.appendChild(playBtn);
      player.appendChild(range);
      player.appendChild(durLabel);
      player.appendChild(actions);

      row.appendChild(top);
      row.appendChild(player);
      el.recordingsList.appendChild(row);
    });
  }

  function bindRecorderEvents() {
    el.recToggleBtn.addEventListener("click", function () {
      if (state.isRecording) {
        stopAndSaveRecording();
      } else {
        startRecording();
      }
    });
  }

  /* =========================
     典故彈窗事件
     ========================= */
  function bindModalEvents() {
    el.infoBtn.addEventListener("click", function () {
      el.infoModal.hidden = false;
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
      studio: $("studio"),
      infoBtn: $("info-btn"),
      infoModal: $("info-modal"),
      infoClose: $("info-close"),
      noteSeal: $("note-seal"),
      noteName: $("note-name"),
      noteSub: $("note-sub"),
      waveCanvas: $("wave-canvas"),
      stringsBoard: $("strings-board"),
      crowdStage: $("crowd-stage"),
      crowdList: $("crowd-list"),
      crowdCaption: $("crowd-caption"),
      crowdMeterFill: $("crowd-meter-fill"),
      crowdMeterText: $("crowd-meter-text"),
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

    if (root.ZhuCrowd) {
      crowd = root.ZhuCrowd.create({
        stageEl: el.crowdStage,
        listEl: el.crowdList,
        captionEl: el.crowdCaption,
        meterFillEl: el.crowdMeterFill,
        meterTextEl: el.crowdMeterText,
        onFigureTap: function (idx) {
          stopDemo();
          triggerNote(idx);
        }
      });
    }

    bindInstrumentEvents();
    bindRecorderEvents();
    bindModalEvents();
    startWaveVisualizer();
    loadRecordings();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
