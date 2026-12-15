/* 易水聽築・戰國 Q 版賓客群像（隨音高怒髮衝冠 / 變徵垂淚特效） */
(function (root) {
  "use strict";

  // 7 位戰國賓客俠士，一一對應 7 根琴弦（宮、商、角、變徵、徵、羽、變宮）
  var FIGURES = [
    {
      name: "白衣賓客",
      role: "宮",
      robe: "#dfd6c4",
      robeShade: "#b4a892",
      trim: "#c89b44",
      belt: "#942b22",
      hatType: "xiao",
      hatMain: "#2b241f",
      hatGold: "#e7c06f",
      beard: false,
      sword: false
    },
    {
      name: "墨袍俠士",
      role: "商",
      robe: "#2b2625",
      robeShade: "#181413",
      trim: "#d8ae58",
      belt: "#b83c30",
      hatType: "gao",
      hatMain: "#1f1916",
      hatGold: "#f0cc7c",
      beard: false,
      sword: true
    },
    {
      name: "燕國文士",
      role: "角",
      robe: "#265f4d",
      robeShade: "#173d31",
      trim: "#e3bf72",
      belt: "#241914",
      hatType: "jinxian",
      hatMain: "#231c18",
      hatGold: "#e6be6c",
      beard: true,
      sword: false
    },
    {
      name: "荊卿俠客",
      role: "變徵",
      robe: "#f0e8d7",
      robeShade: "#c7bca6",
      trim: "#bd362a",
      belt: "#bd362a",
      hatType: "hero",
      hatMain: "#1e1614",
      hatGold: "#f6d482",
      beard: false,
      sword: true,
      isCenter: true
    },
    {
      name: "少年劍客",
      role: "徵",
      robe: "#963b22",
      robeShade: "#632312",
      trim: "#ebc474",
      belt: "#271b14",
      hatType: "xiao",
      hatMain: "#30231b",
      hatGold: "#efc773",
      beard: false,
      sword: true
    },
    {
      name: "石青樂客",
      role: "羽",
      robe: "#24577d",
      robeShade: "#153752",
      trim: "#ebd08b",
      belt: "#a9342a",
      hatType: "gao",
      hatMain: "#1b242c",
      hatGold: "#efd083",
      beard: false,
      sword: false
    },
    {
      name: "燕國公子",
      role: "變宮",
      robe: "#5f3982",
      robeShade: "#3d2257",
      trim: "#f0ca75",
      belt: "#d8aa4e",
      hatType: "jinxian",
      hatMain: "#231829",
      hatGold: "#f6d482",
      beard: false,
      sword: false
    }
  ];

  // 低音宮 (~146.8 Hz) 到 高音變宮 (~1108.7 Hz) 的對數音高正規化
  var LOG_MIN = Math.log2(146.83);
  var LOG_MAX = Math.log2(1108.73);

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function hatSvg(f) {
    if (f.hatType === "hero") {
      return (
        '<path d="M36 45 L40 28 Q50 23 60 28 L64 45 Z" fill="' + f.hatMain + '" stroke="' + f.hatGold + '" stroke-width="1.6"/>' +
        '<rect x="33" y="42" width="34" height="5.5" rx="2.5" fill="' + f.hatGold + '"/>' +
        '<line x1="25" y1="36" x2="75" y2="36" stroke="' + f.hatGold + '" stroke-width="2.2" stroke-linecap="round"/>' +
        '<circle cx="24" cy="36" r="2.6" fill="#d94639" stroke="' + f.hatGold + '" stroke-width="1"/>' +
        '<circle cx="76" cy="36" r="2.6" fill="#d94639" stroke="' + f.hatGold + '" stroke-width="1"/>' +
        '<circle cx="50" cy="35" r="3.2" fill="#d94639" stroke="' + f.hatGold + '" stroke-width="1"/>'
      );
    }
    if (f.hatType === "jinxian") {
      return (
        '<path d="M36 45 L38 30 Q50 24 62 30 L64 45 Z" fill="' + f.hatMain + '" stroke="' + f.hatGold + '" stroke-width="1.5"/>' +
        '<path d="M40 33 Q50 29 60 33" stroke="' + f.hatGold + '" stroke-width="1.2" fill="none" opacity="0.85"/>' +
        '<path d="M39 38 Q50 34 61 38" stroke="' + f.hatGold + '" stroke-width="1.2" fill="none" opacity="0.85"/>' +
        '<rect x="34" y="42" width="32" height="5" rx="2.4" fill="' + f.hatGold + '"/>'
      );
    }
    if (f.hatType === "gao") {
      return (
        '<path d="M38 45 L41 26 L59 26 L62 45 Z" fill="' + f.hatMain + '" stroke="' + f.hatGold + '" stroke-width="1.5"/>' +
        '<rect x="35" y="42" width="30" height="5" rx="2.4" fill="' + f.hatGold + '"/>' +
        '<line x1="30" y1="35" x2="70" y2="35" stroke="' + f.hatGold + '" stroke-width="1.8" stroke-linecap="round"/>'
      );
    }
    // 戰國小冠（白衣賓客／少年劍客）
    return (
      '<path d="M39 45 Q41 31 50 30 Q59 31 61 45 Z" fill="' + f.hatMain + '" stroke="' + f.hatGold + '" stroke-width="1.5"/>' +
      '<rect x="36" y="42" width="28" height="4.8" rx="2.3" fill="' + f.hatGold + '"/>' +
      '<line x1="31" y1="37" x2="69" y2="37" stroke="' + f.hatGold + '" stroke-width="1.7" stroke-linecap="round"/>'
    );
  }

  function buildFigureSvg(f, idx) {
    var swordSvg = f.sword
      ? '<g class="chibi-sword">' +
          '<line x1="74" y1="114" x2="86" y2="85" stroke="#d9ae58" stroke-width="3.2" stroke-linecap="round"/>' +
          '<line x1="79" y1="94" x2="87" y2="98" stroke="#f5d68a" stroke-width="3.2" stroke-linecap="round"/>' +
          '<circle cx="87" cy="83.5" r="2.8" fill="#c94336" stroke="#f5d68a" stroke-width="1"/>' +
        "</g>"
      : "";

    var beardSvg = f.beard
      ? '<path d="M44 82 Q50 93 56 82 Q50 86 44 82 Z" fill="#2b211b"/>'
      : "";

    return (
      '<svg class="chibi-svg" viewBox="0 0 100 132" aria-hidden="true">' +
        // 怒髮高音背光火焰氣場
        '<g class="chibi-aura">' +
          '<path d="M50 8 C66 28 84 48 80 84 C77 104 65 118 50 120 C35 118 23 104 20 84 C16 48 34 28 50 8 Z" fill="url(#auraGrad-' + idx + ')"/>' +
          '<path class="aura-flame" d="M27 52 Q20 34 32 22 Q29 38 38 46 Z" fill="#f5c667" opacity="0.72"/>' +
          '<path class="aura-flame" d="M73 52 Q80 34 68 22 Q71 38 62 46 Z" fill="#e65947" opacity="0.75"/>' +
          '<circle class="aura-spark spark-1" cx="22" cy="36" r="2.2" fill="#ffe19a"/>' +
          '<circle class="aura-spark spark-2" cx="79" cy="30" r="2" fill="#ff9884"/>' +
          '<circle class="aura-spark spark-3" cx="50" cy="10" r="2.4" fill="#fff0bd"/>' +
        "</g>" +
        '<defs>' +
          '<radialGradient id="auraGrad-' + idx + '" cx="50%" cy="55%" r="54%">' +
            '<stop offset="0%" stop-color="#ff694e" stop-opacity="0.72"/>' +
            '<stop offset="52%" stop-color="#e5a943" stop-opacity="0.34"/>' +
            '<stop offset="100%" stop-color="#e5a943" stop-opacity="0"/>' +
          "</radialGradient>" +
        "</defs>" +

        // 整體身軀（彈跳單位）
        '<g class="chibi-body-group">' +
          swordSvg +

          // 戰國曲裾深衣身軀
          '<path d="M31 86 Q50 81 69 86 L76 121 Q50 126 24 121 Z" fill="' + f.robe + '" stroke="' + f.trim + '" stroke-width="1.5"/>' +
          // 右側暗面立體陰影
          '<path d="M52 84 L69 86 L76 121 Q63 124 52 124 Z" fill="' + f.robeShade + '" opacity="0.38"/>' +
          // 交領右衽（經典戰國 Y 形衣領）
          '<path d="M39 85 L52 103 L61 85" fill="none" stroke="' + f.trim + '" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<path d="M48 97 L36 122" fill="none" stroke="' + f.trim + '" stroke-width="1.8" opacity="0.85"/>' +
          // 寬大雙袖
          '<path class="chibi-arm chibi-arm--l" d="M32 88 Q18 96 20 111 Q28 113 35 106" fill="' + f.robe + '" stroke="' + f.trim + '" stroke-width="1.5"/>' +
          '<path class="chibi-arm chibi-arm--r" d="M68 88 Q82 96 80 111 Q72 113 65 106" fill="' + f.robe + '" stroke="' + f.trim + '" stroke-width="1.5"/>' +
          // 玉帶與懸玉佩
          '<rect x="30" y="103" width="40" height="5.5" rx="2.5" fill="' + f.belt + '" stroke="' + f.hatGold + '" stroke-width="1"/>' +
          '<circle cx="50" cy="105.8" r="2.8" fill="' + f.hatGold + '"/>' +
          '<path d="M50 109 L50 117" stroke="' + f.hatGold + '" stroke-width="1.6"/>' +
          '<rect x="47.5" y="114.5" width="5" height="5" rx="1.2" transform="rotate(45 50 117)" fill="#62cfa8" stroke="' + f.hatGold + '" stroke-width="0.9"/>' +

          // 頭部群組
          '<g class="chibi-head-group">' +
            // 怒髮衝冠！9 束隨音高直衝天際的筆墨髮絲（預設收在冠下，音越高越直立伸長！）
            '<g class="chibi-spiky-hair">' +
              '<path class="hair-spike hs-1" d="M32 54 Q20 34 15 16 Q26 30 37 46 Z" fill="#181210" stroke="#47382e" stroke-width="0.7"/>' +
              '<path class="hair-spike hs-2" d="M37 48 Q29 24 27 8 Q36 24 43 44 Z" fill="#140f0d" stroke="#47382e" stroke-width="0.7"/>' +
              '<path class="hair-spike hs-3" d="M43 46 Q39 18 39 3 Q45 20 48 44 Z" fill="#120d0b" stroke="#5a4536" stroke-width="0.8"/>' +
              '<path class="hair-spike hs-4" d="M47 45 Q50 14 50 0 Q53 18 53 45 Z" fill="#0f0b09" stroke="#6c513e" stroke-width="0.8"/>' +
              '<path class="hair-spike hs-5" d="M52 44 Q55 20 61 3 Q61 18 57 46 Z" fill="#120d0b" stroke="#5a4536" stroke-width="0.8"/>' +
              '<path class="hair-spike hs-6" d="M57 44 Q64 24 73 8 Q71 24 63 48 Z" fill="#140f0d" stroke="#47382e" stroke-width="0.7"/>' +
              '<path class="hair-spike hs-7" d="M63 46 Q74 30 85 16 Q80 34 68 54 Z" fill="#181210" stroke="#47382e" stroke-width="0.7"/>' +
            "</g>" +

            // 平時垂落耳際的古風鬢髮
            '<path class="chibi-base-hair" d="M26 60 Q25 42 50 40 Q75 42 74 60 L72 74 Q68 62 66 56 Q50 51 34 56 Q32 62 28 74 Z" fill="#1a1310"/>' +

            // 圓潤 Q 版臉龐
            '<ellipse cx="50" cy="66" rx="21.5" ry="19.5" fill="#f7dec2" stroke="#9b7352" stroke-width="1.2"/>' +
            // 雙耳
            '<circle cx="28.5" cy="66" r="3.6" fill="#f2d2b0" stroke="#9b7352" stroke-width="1"/>' +
            '<circle cx="71.5" cy="66" r="3.6" fill="#f2d2b0" stroke="#9b7352" stroke-width="1"/>' +
            // 熱血腮紅（高音漸紅）
            '<ellipse class="chibi-blush" cx="36.5" cy="71.5" rx="4.6" ry="2.6" fill="#e55a4a"/>' +
            '<ellipse class="chibi-blush" cx="63.5" cy="71.5" rx="4.6" ry="2.6" fill="#e55a4a"/>' +

            // 表情層 A：平靜傾聽
            '<g class="face-calm">' +
              '<path d="M36 65 Q40 62 44 65" fill="none" stroke="#2c1d15" stroke-width="2.1" stroke-linecap="round"/>' +
              '<path d="M56 65 Q60 62 64 65" fill="none" stroke="#2c1d15" stroke-width="2.1" stroke-linecap="round"/>' +
              '<path d="M46 74 Q50 76.5 54 74" fill="none" stroke="#7d4a34" stroke-width="1.8" stroke-linecap="round"/>' +
            "</g>" +

            // 表情層 B：變徵垂淚涕泣
            '<g class="face-weep">' +
              '<path d="M35 61 L44 58" fill="none" stroke="#2c1d15" stroke-width="1.9" stroke-linecap="round"/>' +
              '<path d="M65 61 L56 58" fill="none" stroke="#2c1d15" stroke-width="1.9" stroke-linecap="round"/>' +
              '<path d="M36 66 Q40 69 44 66" fill="none" stroke="#2c1d15" stroke-width="2.1" stroke-linecap="round"/>' +
              '<path d="M56 66 Q60 69 64 66" fill="none" stroke="#2c1d15" stroke-width="2.1" stroke-linecap="round"/>' +
              '<path class="tear-drop tear-l" d="M38 68 Q35.5 74 38 77 Q40.5 74 38 68 Z" fill="#89d6ff"/>' +
              '<path class="tear-drop tear-r" d="M62 68 Q59.5 74 62 77 Q64.5 74 62 68 Z" fill="#89d6ff"/>' +
              '<path d="M45 76 Q50 72.5 55 76" fill="none" stroke="#7d4a34" stroke-width="1.8" stroke-linecap="round"/>' +
            "</g>" +

            // 表情層 C：激昂瞋目・怒髮衝冠
            '<g class="face-fierce">' +
              // 倒豎劍眉
              '<path d="M33 56.5 L45 61.5" fill="none" stroke="#1b110c" stroke-width="2.5" stroke-linecap="round"/>' +
              '<path d="M67 56.5 L55 61.5" fill="none" stroke="#1b110c" stroke-width="2.5" stroke-linecap="round"/>' +
              // 瞋目大圓眼＋金光瞳仁
              '<circle cx="40" cy="65.5" r="4.6" fill="#fffdf8" stroke="#1d120c" stroke-width="1.5"/>' +
              '<circle cx="60" cy="65.5" r="4.6" fill="#fffdf8" stroke="#1d120c" stroke-width="1.5"/>' +
              '<circle cx="40.5" cy="65.5" r="2.3" fill="#180f0a"/>' +
              '<circle cx="59.5" cy="65.5" r="2.3" fill="#180f0a"/>' +
              '<circle cx="41.4" cy="64.3" r="0.9" fill="#ffe9a6"/>' +
              '<circle cx="60.4" cy="64.3" r="0.9" fill="#ffe9a6"/>' +
              // 慷慨高歌／怒喝之口
              '<path class="fierce-mouth" d="M43.5 75.5 Q50 71 56.5 75.5 Q55 81 50 81 Q45 81 43.5 75.5 Z" fill="#9c2a21" stroke="#3c1510" stroke-width="1.2"/>' +
              '<path d="M45.5 75.2 L54.5 75.2" stroke="#fff8ef" stroke-width="1.5" stroke-linecap="round"/>' +
            "</g>" +

            // 額角怒氣青筋印（超高音時閃現）
            '<g class="chibi-vein">' +
              '<path d="M63 51 L65 54 L68 53" fill="none" stroke="#d93f32" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M67 48 L66 51 L69 51" fill="none" stroke="#d93f32" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
            "</g>" +

            beardSvg +

            // 頭頂戰國高冠／小冠（被怒髮衝頂起飛！）
            '<g class="chibi-crown">' +
              hatSvg(f) +
            "</g>" +
          "</g>" +
        "</g>" +
      "</svg>"
    );
  }

  function createCrowdStage(opts) {
    var stageEl = opts.stageEl;
    var listEl = opts.listEl;
    var captionEl = opts.captionEl;
    var meterFillEl = opts.meterFillEl;
    var meterTextEl = opts.meterTextEl;
    var onFigureTap = opts.onFigureTap;

    if (!stageEl || !listEl) return null;

    var figures = [];
    var globalEnergy = 0; // 0..1 整體激昂衝冠值
    var targetEnergy = 0;
    var globalPitch = 0;
    var weepTimer = null;
    var isWeeping = false;
    var rafId = null;
    var lastFrame = 0;

    listEl.innerHTML = "";

    FIGURES.forEach(function (f, idx) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chibi-card" + (f.isCenter ? " is-center" : "");
      btn.setAttribute("data-chibi", String(idx));
      btn.setAttribute("aria-label", f.name + "（點擊試擊" + f.role + "聲）");
      btn.innerHTML =
        buildFigureSvg(f, idx) +
        '<span class="chibi-name">' + f.name + "</span>";

      btn.addEventListener("pointerdown", function () {
        if (typeof onFigureTap === "function") {
          onFigureTap(idx);
        }
      });

      listEl.appendChild(btn);
      figures.push({
        el: btn,
        rage: 0,
        targetRage: 0,
        hop: 0
      });
    });

    function setCaption(text, mode) {
      if (!captionEl) return;
      captionEl.textContent = text;
      stageEl.classList.remove("mode-weep", "mode-fierce", "mode-max");
      if (mode) stageEl.classList.add(mode);
    }

    function applyVisuals() {
      var e = clamp(globalEnergy, 0, 1);
      if (meterFillEl) {
        meterFillEl.style.width = Math.round(e * 100) + "%";
      }
      if (meterTextEl) {
        if (isWeeping) {
          meterTextEl.textContent = "垂淚悲聲";
        } else if (e >= 0.8) {
          meterTextEl.textContent = "怒髮衝冠！！";
        } else if (e >= 0.52) {
          meterTextEl.textContent = "髮盡上指冠";
        } else if (e >= 0.24) {
          meterTextEl.textContent = "漸入激昂";
        } else {
          meterTextEl.textContent = "靜聽雅樂";
        }
      }

      for (var i = 0; i < figures.length; i++) {
        var fig = figures[i];
        var r = clamp(fig.rage, 0, 1);
        var el = fig.el;
        el.style.setProperty("--rage", r.toFixed(3));
        el.style.setProperty("--hop", fig.hop.toFixed(3));

        // 怒髮衝冠：髮絲高度、冠飛高度、憤慨抖動
        var hairScale = (0.12 + r * 1.15).toFixed(3);
        var crownLift = (-r * 25 - (r > 0.72 ? (r - 0.72) * 28 : 0)).toFixed(2);
        var crownTilt = (r > 0.55 ? (i % 2 === 0 ? -1 : 1) * (r - 0.5) * 14 : 0).toFixed(2);
        el.style.setProperty("--hair-scale", hairScale);
        el.style.setProperty("--crown-lift", crownLift + "px");
        el.style.setProperty("--crown-tilt", crownTilt + "deg");

        el.classList.toggle("is-weeping", isWeeping && r < 0.35);
        el.classList.toggle("is-fierce", !isWeeping && r >= 0.34);
        el.classList.toggle("is-max-rage", !isWeeping && r >= 0.74);
      }
    }

    function step(now) {
      if (!lastFrame) lastFrame = now;
      var dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;

      // 自然平息衰減（大約 2 秒緩慢平復，讓高潮有餘韻）
      targetEnergy = Math.max(0, targetEnergy - dt * 0.38);
      globalEnergy += (targetEnergy - globalEnergy) * Math.min(1, dt * 11);

      var anyActive = globalEnergy > 0.008 || isWeeping;
      for (var i = 0; i < figures.length; i++) {
        var fig = figures[i];
        fig.targetRage = Math.max(0, fig.targetRage - dt * 0.42);
        fig.rage += (fig.targetRage - fig.rage) * Math.min(1, dt * 13);
        fig.hop = Math.max(0, fig.hop - dt * 4.8);
        if (fig.rage > 0.008 || fig.hop > 0.008) anyActive = true;
      }

      applyVisuals();

      if (anyActive) {
        rafId = root.requestAnimationFrame(step);
      } else {
        rafId = null;
        lastFrame = 0;
        globalEnergy = 0;
        if (!isWeeping) {
          setCaption("易水之濱 ・ 賓客白衣冠以聽", "");
        }
        applyVisuals();
      }
    }

    function ensureLoop() {
      if (!rafId) {
        lastFrame = 0;
        rafId = root.requestAnimationFrame(step);
      }
    }

    function onStrike(noteIdx, freq, noteInfo, octave) {
      var pitchNorm = clamp((Math.log2(freq) - LOG_MIN) / (LOG_MAX - LOG_MIN), 0, 1);
      globalPitch = pitchNorm;

      // 彩蛋：在低音區或中音區單獨敲到「變徵（#4）」時觸發「為變徵之聲，士皆垂淚涕泣」
      var isBianzhiWeep = noteInfo && noteInfo.id === "bianzhi" && octave <= 0;

      if (isBianzhiWeep) {
        isWeeping = true;
        clearTimeout(weepTimer);
        weepTimer = setTimeout(function () {
          isWeeping = false;
        }, 1500);
        targetEnergy = Math.max(0.14, targetEnergy * 0.45);
        for (var w = 0; w < figures.length; w++) {
          figures[w].targetRage = Math.min(0.22, figures[w].targetRage * 0.4);
          figures[w].hop = w === noteIdx ? 0.35 : 0.12;
        }
        setCaption("「為變徵之聲，士皆垂淚涕泣……」", "mode-weep");
        ensureLoop();
        return;
      }

      // 一般與高音：音越高越怒髮衝冠！
      isWeeping = false;
      clearTimeout(weepTimer);

      // 基礎衝冠強度直接跟音高掛鉤，加上連擊些微疊加
      var comboBoost = Math.min(0.2, globalEnergy * 0.24);
      var intensity = clamp(Math.pow(pitchNorm, 0.92) * 0.95 + comboBoost, 0.12, 1);
      targetEnergy = Math.max(targetEnergy * 0.65 + intensity * 0.55, intensity);
      targetEnergy = clamp(targetEnergy, 0, 1);

      // 依序波浪激起 7 位小人兒（對應位置的小人領頭衝冠！）
      for (var i = 0; i < figures.length; i++) {
        (function (figIdx) {
          var dist = Math.abs(figIdx - noteIdx);
          var delay = dist * 28;
          var localTarget = clamp(intensity * (1.06 - dist * 0.065), 0.1, 1);
          setTimeout(function () {
            figures[figIdx].targetRage = Math.max(figures[figIdx].targetRage * 0.5, localTarget);
            figures[figIdx].hop = clamp(0.35 + localTarget * 0.75 - dist * 0.06, 0.18, 1);
            ensureLoop();
          }, delay);
        })(i);
      }

      if (targetEnergy >= 0.8) {
        setCaption("「怒髮衝冠！！眾士皆起，冠飛雲霄！」", "mode-max");
      } else if (targetEnergy >= 0.52) {
        setCaption("「復為慷慨羽聲，士皆瞋目，髮盡上指冠！」", "mode-fierce");
      } else if (targetEnergy >= 0.28) {
        setCaption("「風蕭蕭兮易水寒，賓客側耳凝神」", "");
      } else {
        setCaption("「築聲低迴蒼茫，白衣賓客頷首傾聽」", "");
      }

      ensureLoop();
    }

    // 初始呈現平靜狀態
    applyVisuals();

    return {
      onStrike: onStrike,
      getEnergy: function () { return globalEnergy; },
      getPitch: function () { return globalPitch; }
    };
  }

  root.ZhuCrowd = {
    create: createCrowdStage
  };
})(window);
