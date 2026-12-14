/**
 * 擊築・七聲 — Web Audio 合成與 WAV 錄音引擎
 * 模擬古代擊弦樂器「築」：竹尺／木槌擊弦瞬態 + 絲弦泛音 + 梧桐木腔共鳴 + 輕量空間殘響
 * 並以 PCM 直接封裝標準 16-bit WAV，跨 iOS / Android / 桌面瀏覽器皆可回放與下載
 */
(function (root) {
  "use strict";

  // D 宮先秦雅樂七聲音階（宮、商、角、變徵、徵、羽、變宮）
  var SCALE = [
    { id: "gong", name: "宮", shortName: "宮", solfege: "1", key: "A", numKey: "1", freq: 293.66, isBian: false, trait: "正聲 · 寬厚中正" },
    { id: "shang", name: "商", shortName: "商", solfege: "2", key: "S", numKey: "2", freq: 329.63, isBian: false, trait: "正聲 · 清越剛勁" },
    { id: "jue", name: "角", shortName: "角", solfege: "3", key: "D", numKey: "3", freq: 369.99, isBian: false, trait: "正聲 · 溫潤舒展" },
    { id: "bianzhi", name: "變徵", shortName: "變", solfege: "#4", key: "F", numKey: "4", freq: 415.3, isBian: true, trait: "變調 · 蒼涼激越" },
    { id: "zhi", name: "徵", shortName: "徵", solfege: "5", key: "G", numKey: "5", freq: 440.0, isBian: false, trait: "正聲 · 明亮開闊" },
    { id: "yu", name: "羽", shortName: "羽", solfege: "6", key: "H", numKey: "6", freq: 493.88, isBian: false, trait: "正聲 · 慷慨高昂" },
    { id: "biangong", name: "變宮", shortName: "變", solfege: "7", key: "J", numKey: "7", freq: 554.37, isBian: true, trait: "變調 · 幽微游移" }
  ];

  var ctx = null;
  var masterBus = null;
  var compressor = null;
  var analyser = null;
  var recordBus = null;
  var noiseBuffer = null;

  var recording = false;
  var recChunks = [];
  var recSampleRate = 44100;
  var recProcessor = null;
  var recSilence = null;
  var micStream = null;
  var micSource = null;

  function ensureContext() {
    if (!ctx) {
      var AudioCtx = root.AudioContext || root.webkitAudioContext;
      if (!AudioCtx) throw new Error("瀏覽器不支援 Web Audio");
      ctx = new AudioCtx();

      // 共鳴箱濾波 + 防破音壓縮器
      var bodyEq = ctx.createBiquadFilter();
      bodyEq.type = "peaking";
      bodyEq.frequency.value = 330;
      bodyEq.Q.value = 1.2;
      bodyEq.gain.value = 4.2;

      var warmth = ctx.createBiquadFilter();
      warmth.type = "lowshelf";
      warmth.frequency.value = 180;
      warmth.gain.value = 2.0;

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.14;

      analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;

      masterBus = ctx.createGain();
      masterBus.gain.value = 0.92;

      // 輕量古廳空間殘響（雙延遲回饋）
      var reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.2;

      var d1 = ctx.createDelay(0.5);
      d1.delayTime.value = 0.067;
      var fb1 = ctx.createGain();
      fb1.gain.value = 0.34;
      var lp1 = ctx.createBiquadFilter();
      lp1.type = "lowpass";
      lp1.frequency.value = 2600;

      var d2 = ctx.createDelay(0.5);
      d2.delayTime.value = 0.113;
      var fb2 = ctx.createGain();
      fb2.gain.value = 0.3;

      masterBus.connect(bodyEq);
      bodyEq.connect(warmth);
      warmth.connect(compressor);

      // 殘響支路
      warmth.connect(reverbSend);
      reverbSend.connect(d1);
      d1.connect(lp1);
      lp1.connect(fb1);
      fb1.connect(d1);
      lp1.connect(d2);
      d2.connect(fb2);
      fb2.connect(d2);
      d2.connect(compressor);

      compressor.connect(analyser);
      analyser.connect(ctx.destination);

      // 錄音獨立匯流排：樂器送入錄音匯流排，麥克風也只進錄音匯流排（不回送喇叭防嘯叫）
      recordBus = ctx.createGain();
      recordBus.gain.value = 1.0;
      compressor.connect(recordBus);

      // 預先產生短白噪音緩衝供竹尺擊打瞬態使用
      var len = Math.floor(ctx.sampleRate * 0.08);
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = noiseBuffer.getChannelData(0);
      for (var i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
      }
    }

    if (ctx.state === "suspended") {
      ctx.resume();
    }
    return ctx;
  }

  /**
   * 敲擊指定音階
   * @param {number} index 0..6
   * @param {{ octave?: number, striker?: "bamboo" | "wood", velocity?: number }} opts
   */
  function strike(index, opts) {
    var note = SCALE[index];
    if (!note) return null;

    var audioCtx = ensureContext();
    var now = audioCtx.currentTime;
    var octave = (opts && typeof opts.octave === "number") ? opts.octave : 0;
    var striker = (opts && opts.striker) || "bamboo";
    var velocity = (opts && typeof opts.velocity === "number") ? opts.velocity : 0.9;
    var freq = note.freq * Math.pow(2, octave);
    var isBamboo = striker === "bamboo";

    var voiceGain = audioCtx.createGain();
    voiceGain.gain.setValueAtTime(0.0001, now);
    voiceGain.gain.linearRampToValueAtTime(0.46 * velocity, now + 0.0045);
    var decay = isBamboo ? 1.85 : 2.2;
    voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + decay);

    // 1. 絲弦主體：三角波 + 經動態低通的鋸齒波，表現敲擊後從明亮泛音收斂為溫潤木韻
    var stringFilter = audioCtx.createBiquadFilter();
    stringFilter.type = "lowpass";
    stringFilter.frequency.setValueAtTime(Math.min(freq * (isBamboo ? 9.5 : 5.5), 9200), now);
    stringFilter.frequency.exponentialRampToValueAtTime(Math.max(freq * 1.9, 460), now + 0.55);
    stringFilter.Q.value = isBamboo ? 1.6 : 1.0;

    var oscFund = audioCtx.createOscillator();
    oscFund.type = "triangle";
    oscFund.frequency.setValueAtTime(freq * 1.007, now);
    oscFund.frequency.exponentialRampToValueAtTime(freq, now + 0.032);

    var oscBright = audioCtx.createOscillator();
    oscBright.type = "sawtooth";
    oscBright.frequency.setValueAtTime(freq * 1.005, now);
    oscBright.frequency.exponentialRampToValueAtTime(freq, now + 0.028);
    var brightGain = audioCtx.createGain();
    brightGain.gain.setValueAtTime(isBamboo ? 0.34 : 0.16, now);
    brightGain.gain.exponentialRampToValueAtTime(0.02, now + 0.45);

    // 2. 絲弦微失諧高次泛音（古弦特有金石質感）
    var oscHarm = audioCtx.createOscillator();
    oscHarm.type = "sine";
    oscHarm.frequency.setValueAtTime(freq * 2.004, now);
    var harmGain = audioCtx.createGain();
    harmGain.gain.setValueAtTime(isBamboo ? 0.24 : 0.14, now);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);

    var oscThird = audioCtx.createOscillator();
    oscThird.type = "sine";
    oscThird.frequency.setValueAtTime(freq * 3.01, now);
    var thirdGain = audioCtx.createGain();
    thirdGain.gain.setValueAtTime(isBamboo ? 0.11 : 0.04, now);
    thirdGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.28);

    oscFund.connect(stringFilter);
    oscBright.connect(brightGain);
    brightGain.connect(stringFilter);
    oscHarm.connect(harmGain);
    harmGain.connect(voiceGain);
    oscThird.connect(thirdGain);
    thirdGain.connect(voiceGain);
    stringFilter.connect(voiceGain);

    // 3. 竹尺／木槌擊弦瞬態（清脆的「嗒」擊打感）
    if (noiseBuffer) {
      var noiseSrc = audioCtx.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      var tapFilter = audioCtx.createBiquadFilter();
      tapFilter.type = "bandpass";
      tapFilter.frequency.value = isBamboo ? Math.min(2400 + index * 190, 4200) : 950;
      tapFilter.Q.value = isBamboo ? 3.2 : 1.8;

      var tapGain = audioCtx.createGain();
      tapGain.gain.setValueAtTime((isBamboo ? 0.68 : 0.42) * velocity, now);
      tapGain.gain.exponentialRampToValueAtTime(0.001, now + (isBamboo ? 0.032 : 0.048));

      noiseSrc.connect(tapFilter);
      tapFilter.connect(tapGain);
      tapGain.connect(masterBus);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.075);
    }

    // 4. 短促木腔敲擊共鳴點
    var woodKnock = audioCtx.createOscillator();
    woodKnock.type = "sine";
    woodKnock.frequency.setValueAtTime(isBamboo ? 540 : 290, now);
    woodKnock.frequency.exponentialRampToValueAtTime(isBamboo ? 220 : 140, now + 0.038);
    var knockGain = audioCtx.createGain();
    knockGain.gain.setValueAtTime((isBamboo ? 0.22 : 0.3) * velocity, now);
    knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    woodKnock.connect(knockGain);
    knockGain.connect(masterBus);

    voiceGain.connect(masterBus);

    oscFund.start(now);
    oscBright.start(now);
    oscHarm.start(now);
    oscThird.start(now);
    woodKnock.start(now);

    var stopAt = now + decay + 0.08;
    oscFund.stop(stopAt);
    oscBright.stop(stopAt);
    oscHarm.stop(now + 0.75);
    oscThird.stop(now + 0.35);
    woodKnock.stop(now + 0.06);

    return { note: note, freq: freq };
  }

  function getAnalyser() {
    return analyser;
  }

  /**
   * 開始錄音（預設只錄築聲，withMic=true 時同時混入麥克風人聲）
   */
  function startRecording(withMic) {
    var audioCtx = ensureContext();
    if (recording) return Promise.resolve({ ok: true, withMic: !!micStream });

    var setupMic = Promise.resolve({ micActive: false, warning: "" });
    if (withMic) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setupMic = Promise.resolve({
          micActive: false,
          warning: "此瀏覽器不支援麥克風錄音，已改為純錄製築聲。"
        });
      } else {
        setupMic = navigator.mediaDevices
          .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
          .then(function (stream) {
            micStream = stream;
            micSource = audioCtx.createMediaStreamSource(stream);
            var micGain = audioCtx.createGain();
            micGain.gain.value = 1.05;
            micSource.connect(micGain);
            micGain.connect(recordBus);
            return { micActive: true, warning: "" };
          })
          .catch(function () {
            return {
              micActive: false,
              warning: "未取得麥克風權限，已改為純錄製築聲。"
            };
          });
      }
    }

    return setupMic.then(function (res) {
      recChunks = [];
      recSampleRate = audioCtx.sampleRate;

      // 使用 ScriptProcessorNode 取得無編碼器相容問題的純淨 PCM 訊號
      recProcessor = audioCtx.createScriptProcessor(4096, 1, 1);
      recSilence = audioCtx.createGain();
      recSilence.gain.value = 0;

      recProcessor.onaudioprocess = function (e) {
        if (!recording) return;
        var input = e.inputBuffer.getChannelData(0);
        recChunks.push(new Float32Array(input));
      };

      recordBus.connect(recProcessor);
      recProcessor.connect(recSilence);
      recSilence.connect(audioCtx.destination);
      recording = true;

      return { ok: true, withMic: res.micActive, warning: res.warning };
    });
  }

  function cleanupMic() {
    if (micSource) {
      try { micSource.disconnect(); } catch (_) {}
      micSource = null;
    }
    if (micStream) {
      micStream.getTracks().forEach(function (t) { t.stop(); });
      micStream = null;
    }
  }

  function encodeWav(chunks, sampleRate) {
    var totalLen = 0;
    for (var i = 0; i < chunks.length; i++) totalLen += chunks[i].length;

    var buffer = new ArrayBuffer(44 + totalLen * 2);
    var view = new DataView(buffer);

    function writeStr(offset, str) {
      for (var j = 0; j < str.length; j++) {
        view.setUint8(offset + j, str.charCodeAt(j));
      }
    }

    writeStr(0, "RIFF");
    view.setUint32(4, 36 + totalLen * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, totalLen * 2, true);

    var offset = 44;
    for (var c = 0; c < chunks.length; c++) {
      var arr = chunks[c];
      for (var s = 0; s < arr.length; s++) {
        var clamped = Math.max(-1, Math.min(1, arr[s]));
        view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
        offset += 2;
      }
    }

    return {
      blob: new Blob([buffer], { type: "audio/wav" }),
      duration: totalLen / sampleRate
    };
  }

  function stopRecording() {
    if (!recording) return null;
    recording = false;

    if (recProcessor) {
      try { recordBus.disconnect(recProcessor); } catch (_) {}
      try { recProcessor.disconnect(); } catch (_) {}
      recProcessor.onaudioprocess = null;
      recProcessor = null;
    }
    if (recSilence) {
      try { recSilence.disconnect(); } catch (_) {}
      recSilence = null;
    }

    var hadMic = !!micStream;
    cleanupMic();

    var result = encodeWav(recChunks, recSampleRate);
    recChunks = [];
    result.withMic = hadMic;
    return result;
  }

  function isRecording() {
    return recording;
  }

  root.ZhuAudio = {
    SCALE: SCALE,
    ensureContext: ensureContext,
    strike: strike,
    getAnalyser: getAnalyser,
    startRecording: startRecording,
    stopRecording: stopRecording,
    isRecording: isRecording
  };
})(window);
