(function () {
    'use strict';

    var SETTINGS_KEY = 'copybook-settings';
    var settings = {};
    try {
        settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {};
    } catch (_) {
        settings = {};
    }

    /* ---- Theme Picker（左側下拉） ---- */
    var appReady = false;
    var themeSelect = document.getElementById('themeSelect');
    var THEMES = ['jun', 'ru', 'ding'];
    var LEGACY_THEMES = { silk: 'jun', longquan: 'ru', qinglv: 'ru', pink: 'jun', green: 'ru', blue: 'ru', silver: 'ding' };

    function applyTheme(name) {
        if (LEGACY_THEMES[name]) name = LEGACY_THEMES[name];
        if (THEMES.indexOf(name) < 0) name = 'jun';
        document.body.setAttribute('data-theme', name);
        if (themeSelect && themeSelect.value !== name) themeSelect.value = name;
        settings.theme = name;
        if (appReady) renderNow();
    }

    (function initTheme() {
        var saved = settings.theme;
        if (!saved) {
            try { saved = localStorage.getItem('copybook-theme'); } catch (_) {}
        }
        applyTheme(saved || 'jun');
    })();

    if (themeSelect) {
        themeSelect.addEventListener('change', function () {
            applyTheme(themeSelect.value);
            saveSettings();
        });
    }

    /* ---- 落英（左側下拉） ---- */
    var petalsLayer = document.getElementById('petals');
    var petalsSelect = document.getElementById('petalsSelect');
    var btnPetals = document.getElementById('btnPetals');
    var PETAL_IMG_COUNT = 9;
    var fallingPetals = [];
    var petalFrame = 0;
    var petalLastT = 0;
    var petalClock = 0;
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function rand(min, max) {
        return min + Math.random() * (max - min);
    }

    function petalImg(cls, w) {
        var img = document.createElement('img');
        img.className = 'petal ' + cls;
        img.src = 'petals/petal-' + (1 + Math.floor(Math.random() * PETAL_IMG_COUNT)) + '.webp';
        img.alt = '';
        img.draggable = false;
        img.style.width = w.toFixed(1) + 'px';
        return img;
    }

    // 落英只在字帖左右兩側的留白帶飄動（工具列之下、字帖之外）
    var petalZones = { L: null, R: null };

    function updatePetalZones() {
        var page = preview && preview.querySelector('.page');
        var toolbar = document.querySelector('.preview-toolbar');
        if (!page || !previewWrap) {
            petalZones.L = petalZones.R = null;
            return;
        }
        var wrap = previewWrap.getBoundingClientRect();
        var pr = page.getBoundingClientRect();
        var toolbarShown = toolbar && toolbar.offsetParent !== null;
        var top = Math.max(0, toolbarShown ? toolbar.getBoundingClientRect().bottom : wrap.top);
        var lw = pr.left - wrap.left;
        var rw = wrap.right - pr.right;
        petalZones.L = lw >= 36 ? { left: wrap.left, width: lw, top: top } : null;
        petalZones.R = rw >= 36 ? { left: pr.right, width: rw, top: top } : null;
    }

    function resetFallingPetal(p, initial) {
        var vh = window.innerHeight;
        // 大小混合：小的像在遠處，較淡、較慢；大的像在近處
        var r = Math.random();
        p.baseW = r < 0.35 ? rand(16, 21) : r < 0.75 ? rand(23, 29) : rand(31, 38);
        p.depth = 0.6 + 0.4 * (p.baseW - 16) / 22;
        p.el.style.width = p.baseW.toFixed(1) + 'px';
        p.el.style.opacity = (0.5 + 0.4 * p.depth).toFixed(2);
        p.u = rand(0.3, 0.7);
        p.y = initial ? rand(0, 1) * vh : -rand(30, 90);
        p.t = rand(0, 60);
        p.fall = rand(13, 24) * p.depth;
        p.fallVar = rand(0.25, 0.6);
        p.fallFreq = rand(0.02, 0.06);
        // 主擺動＋副擺動疊加，頻率比各不相同，路徑不會重複
        p.amp1 = rand(0.5, 1);
        p.freq1 = rand(0.05, 0.11);
        p.amp2 = rand(0.1, 0.3);
        p.freq2 = p.freq1 * rand(1.6, 3.1);
        p.ph1 = rand(0, Math.PI * 2);
        p.ph2 = rand(0, Math.PI * 2);
        p.vx = 0;
        p.tiltBase = rand(-50, 50);
        p.tiltAmp = rand(15, 40);
        p.flipFreq = rand(0.05, 0.16);
        p.flipAmp = rand(30, 70);
        p.flipPhase = rand(0, Math.PI * 2);
        p.spin = rand(-8, 8);
    }

    function buildPetals() {
        if (!petalsLayer || petalsLayer.childElementCount) return;
        if (reduceMotion) {
            buildStillPetals();
            return;
        }
        // 左側比右側略少
        for (var f = 0; f < 11; f++) {
            var p = { baseW: 30, side: f < 5 ? 'L' : 'R' };
            p.el = petalImg('petal--fall', p.baseW);
            resetFallingPetal(p, true);
            petalsLayer.appendChild(p.el);
            fallingPetals.push(p);
        }
    }

    // 系統要求減少動態時，改為靜態散落在頁面四周
    function buildStillPetals() {
        var spots = [
            [3, 18], [6, 46], [2, 72], [8, 88], [12, 8],
            [94, 14], [97, 38], [91, 62], [96, 84], [88, 94],
            [30, 96], [62, 97], [48, 3], [76, 5]
        ];
        for (var i = 0; i < spots.length; i++) {
            var still = petalImg('petal--still', rand(20, 32));
            still.style.left = spots[i][0] + '%';
            still.style.top = spots[i][1] + '%';
            still.style.opacity = rand(0.45, 0.75).toFixed(2);
            still.style.transform = 'rotate(' + Math.round(rand(0, 360)) + 'deg)';
            petalsLayer.appendChild(still);
        }
    }

    function stepPetals(now) {
        petalFrame = 0;
        if (!fallingPetals.length || document.body.classList.contains('petals-off')) return;
        var dt = petalLastT ? Math.min(0.05, (now - petalLastT) / 1000) : 0;
        petalLastT = now;
        if (!document.body.classList.contains('pdf-modal-open')) {
            petalClock += dt;
            var t = petalClock;
            var vh = window.innerHeight;
            for (var i = 0; i < fallingPetals.length; i++) {
                var p = fallingPetals[i];
                var zone = petalZones[p.side];
                if (!zone) {
                    p.el.style.visibility = 'hidden';
                    continue;
                }
                p.el.style.visibility = p.y < zone.top - p.baseW * 0.3 ? 'hidden' : '';
                p.t += dt;
                var a1 = p.t * p.freq1 * Math.PI * 2 + p.ph1;
                var a2 = p.t * p.freq2 * Math.PI * 2 + p.ph2;
                var swing = Math.cos(a1);
                var pace = 1 + p.fallVar * Math.sin(p.t * p.fallFreq * Math.PI * 2);
                p.y += p.fall * pace * (0.5 + 0.7 * Math.abs(swing)) * dt;
                // 擺幅依留白帶寬度縮放，花瓣不會飄進字帖或工具列
                var room = Math.max(0, zone.width / 2 - p.baseW * 0.6);
                var x = zone.left + zone.width * p.u - p.baseW * 0.5 +
                    room * 0.75 * (p.amp1 * Math.sin(a1) + p.amp2 * Math.sin(a2));
                var tilt = p.tiltBase + p.tiltAmp * swing + p.spin * p.t;
                var flip = p.flipAmp * Math.sin(p.t * p.flipFreq * Math.PI * 2 + p.flipPhase);
                p.el.style.transform =
                    'translate3d(' + x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) rotate(' +
                    tilt.toFixed(1) + 'deg) rotateX(' + flip.toFixed(1) + 'deg)';
                if (p.y > vh + 60) {
                    resetFallingPetal(p, false);
                    p.y = zone.top - rand(30, 90);
                }
            }
        }
        petalFrame = requestAnimationFrame(stepPetals);
    }

    function startPetals() {
        if (petalFrame || !fallingPetals.length) return;
        petalLastT = 0;
        petalFrame = requestAnimationFrame(stepPetals);
    }

    function applyPetals(on) {
        if (on) buildPetals();
        document.body.classList.toggle('petals-off', !on);
        if (on) startPetals();
        if (btnPetals) btnPetals.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (petalsSelect) petalsSelect.value = on ? 'on' : 'off';
        settings.petals = on;
    }

    applyPetals(settings.petals !== false);
    if (petalsSelect) {
        petalsSelect.value = settings.petals === false ? 'off' : 'on';
        petalsSelect.addEventListener('change', function () {
            applyPetals(petalsSelect.value !== 'off');
            saveSettings();
        });
    }
    if (btnPetals) {
        btnPetals.addEventListener('click', function () {
            applyPetals(btnPetals.getAttribute('aria-pressed') !== 'true');
            saveSettings();
        });
    }

    /* ---- Controls ---- */
    var textInput = document.getElementById('textInput');
    var autoStrokeChars = document.getElementById('autoStrokeChars');
    var strokeHint = document.getElementById('strokeHint');
    var fontPreset = document.getElementById('fontPreset');
    var gridType = document.getElementById('gridType');
    var cellShape = document.getElementById('cellShape');
    var pageShape = document.getElementById('pageShape');
    var layoutDirection = document.getElementById('layoutDirection');
    var copyStyle = document.getElementById('copyStyle');
    var fontSize = document.getElementById('fontSize');
    var fontSizeValue = document.getElementById('fontSizeValue');
    var pageSize = document.getElementById('pageSize');
    var bgTiles = document.querySelectorAll('.bg-tile');
    var bgUploadThumb = document.getElementById('bgUploadThumb');
    var previewWrap = document.getElementById('previewWrap');
    var panel = document.getElementById('panel');
    var panelBackdrop = document.getElementById('panelBackdrop');
    var btnPanelOpen = document.getElementById('btnPanelOpen');
    var btnPanelClose = document.getElementById('btnPanelClose');
    var currentBg = 'none';
    var currentMode = 'free';
    var PAPER_WIDTH_PX = { a4: 793.7, a4l: 1122.5 };
    /* A4 高 = 寬 × 297/210；橫式反之 */
    var PAPER_HEIGHT_PX = { a4: 1122.5, a4l: 793.7 };
    var DEFAULT_LINE_HEIGHT = 1.15;
    var DEFAULT_CHARS_PER_LINE = 12;
    var DEFAULT_LINES_PER_PAGE = 12;
    var DEFAULT_CHARS_PER_COLUMN = 12;
    var DEFAULT_COLS_PER_PAGE = 10;
    var DEFAULT_STROKE_LINES_PER_PAGE = 10;
    var STROKE_CELLS_PER_LINE = 12;
    var BRUSH_FONT_STACK = "'YShiPenShutiTC', 'Kaiti TC', 'STKaiti', 'KaiTi', serif";
    var PHOTO_BGS = {
        plum: 'backgrounds/\u6885\u82b1.jpg?v=6',
        orchid: 'backgrounds/\u862d\u82b1.jpg?v=5',
        bamboo: 'backgrounds/\u7af9\u5b50.jpg?v=5',
        chrysanthemum: 'backgrounds/\u83ca\u82b1.jpg?v=5',
        peony: 'backgrounds/\u7261\u4e39.jpg?v=5',
        waterlily: 'backgrounds/\u7761\u84ee.jpg?v=1'
    };
    var preview = document.getElementById('preview');
    var pdfButtons = [document.getElementById('btnPdf'), document.getElementById('btnPdfMobile')].filter(Boolean);
    var pdfPreviewModal = document.getElementById('pdfPreviewModal');
    var pdfPreviewPages = document.getElementById('pdfPreviewPages');
    var pdfPreviewSub = document.getElementById('pdfPreviewSub');
    var pdfPreviewClose = document.getElementById('pdfPreviewClose');
    var pdfPreviewCancel = document.getElementById('pdfPreviewCancel');
    var pdfPreviewDownload = document.getElementById('pdfPreviewDownload');
    var pendingPdf = null;
    var pdfModalCanAct = false;
    var pdfModalBusy = false;
    var btnPng = document.getElementById('btnPng');
    var bgImageInput = document.getElementById('bgImageInput');
    var btnBgImageUpload = document.getElementById('btnBgImageUpload');
    var btnBgImageClear = document.getElementById('btnBgImageClear');
    var uploadedBgUrl = '';

    function loadImageFromFile(file) {
        if (typeof createImageBitmap === 'function') {
            return createImageBitmap(file);
        }
        return new Promise(function (resolve, reject) {
            var url = URL.createObjectURL(file);
            var img = new Image();
            img.onload = function () {
                URL.revokeObjectURL(url);
                resolve(img);
            };
            img.onerror = function () {
                URL.revokeObjectURL(url);
                reject(new Error('無法讀取圖片'));
            };
            img.src = url;
        });
    }

    /**
     * 上傳背景：優先保留原圖像素。
     * 僅當最長邊超過 5120px 才縮小，避免再壓成低解析正方形 JPEG。
     */
    function prepareUploadBg(file) {
        return loadImageFromFile(file).then(function (img) {
            var srcW = img.width || img.naturalWidth || 0;
            var srcH = img.height || img.naturalHeight || 0;
            var maxSide = 5120;
            var tooBig = srcW > maxSide || srcH > maxSide;
            function closeImg() {
                if (img.close) {
                    try {
                        img.close();
                    } catch (_) {}
                }
            }
            if (!tooBig || !srcW || !srcH) {
                closeImg();
                return URL.createObjectURL(file);
            }
            var scale = maxSide / Math.max(srcW, srcH);
            var w = Math.max(1, Math.round(srcW * scale));
            var h = Math.max(1, Math.round(srcH * scale));
            var canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext('2d');
            if (!ctx) {
                closeImg();
                throw new Error('無法處理圖片');
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);
            closeImg();
            return new Promise(function (resolve, reject) {
                canvas.toBlob(
                    function (blob) {
                        if (!blob) reject(new Error('無法產生背景圖'));
                        else resolve(URL.createObjectURL(blob));
                    },
                    'image/jpeg',
                    0.96
                );
            });
        });
    }

    var debounceTimer = null;
    var DEBOUNCE_MS = 320;

    /** 筆畫分解描紅：每格一筆（path），由 hanzi-writer-data 提供 SVG path */
    var strokePathLayout = null;

    /**
     * hanzi-writer path 外層縱向平移（數值愈小（愈負）則字形愈偏上）。
     */
    var STROKE_PATH_TRANSLATE_Y = -46;

    /**
     * 僅筆順第一格樣例字：在 path 共用平移上再下移（正值＝視覺下移），不影響累進格。
     */
    var STROKE_SAMPLE_TRANSLATE_EXTRA_Y = 14;

    function setStatus() {}

    function escapeSvgText(s) {
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    }

    function escapeSvgAttr(s) {
        return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    }

    /** 豎排時需順時針旋轉 90° 的括號／書名號（呈 ︽︾ 等直排方向） */
    var VERTICAL_ROTATE_PUNCT = {
        '《': 1, '》': 1,
        '〈': 1, '〉': 1,
        '「': 1, '」': 1,
        '『': 1, '』': 1,
        '【': 1, '】': 1,
        '〔': 1, '〕': 1,
        '〖': 1, '〗': 1,
        '（': 1, '）': 1,
        '［': 1, '］': 1,
        '｛': 1, '｝': 1
    };

    function needsVerticalPunctRotate(ch) {
        return !!VERTICAL_ROTATE_PUNCT[ch];
    }

    /* 窗形格子時由 render() 設定：字的上限與筆順字形的縮放 */
    var glyphCapU = 0;
    var strokeShapeScale = 1;

    /** 字在 100 單位格內的字級；標準墨色略大於描紅 */
    function glyphUnits(fs, reference) {
        var u = reference
            ? Math.min(80, Math.max(46, Math.round(54 + (fs - 24) * 0.72)))
            : Math.min(78, Math.max(44, Math.round(50 + (fs - 24) * 0.72)));
        return glyphCapU ? Math.min(u, glyphCapU) : u;
    }

    function strokeShapeGroup(inner) {
        if (strokeShapeScale === 1) return inner;
        return '<g transform="translate(512,512) scale(' + strokeShapeScale + ') translate(-512,-512)">' + inner + '</g>';
    }

    function verticalSvgTextTransform(ch, verticalLayout) {
        if (!verticalLayout || !needsVerticalPunctRotate(ch)) return '';
        return ' transform="rotate(90 50 50)"';
    }

    /**
     * 描紅：SVG 空心字（fill=none + 實線 stroke），字心鏤空、格線可透出；
     * 比 -webkit-text-stroke 跨瀏覽器與 html2canvas 匯出更穩定。
     */
    function buildHongSvgChar(ch, fontFamily, fs, verticalLayout) {
        var fontSizeU = glyphUnits(fs, false);
        var strokeWU = Math.max(0.7, Math.min(2.4, fontSizeU / 38));
        var ff = escapeSvgAttr(fontFamily);
        var body = escapeSvgText(ch);
        var attrs =
            'x="50" y="54" font-size="' + fontSizeU + '" font-family="' + ff + '" ' +
            'text-anchor="middle" dominant-baseline="middle" ' +
            'fill="none" stroke="rgb(210, 70, 88)" stroke-opacity="0.95" ' +
            'stroke-width="' + strokeWU.toFixed(2) + '" stroke-linejoin="round" stroke-linecap="round"' +
            verticalSvgTextTransform(ch, verticalLayout);
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" ' +
            'width="100%" height="100%" aria-hidden="true" focusable="false">' +
            '<text ' + attrs + '>' + body + '</text></svg>'
        );
    }

    /**
     * 淺粉色描紅：SVG 實心字（fill + stroke=none），與紅色鏤空描紅區隔；
     * 列印／html2canvas 與紅色描紅同樣穩定。
     */
    function buildLightPinkSolidSvgChar(ch, fontFamily, fs, verticalLayout) {
        var fontSizeU = glyphUnits(fs, false);
        var ff = escapeSvgAttr(fontFamily);
        var body = escapeSvgText(ch);
        var attrs =
            'x="50" y="54" font-size="' + fontSizeU + '" font-family="' + ff + '" ' +
            'text-anchor="middle" dominant-baseline="middle" ' +
            'fill="rgb(224, 122, 158)" fill-opacity="0.98" stroke="none"' +
            verticalSvgTextTransform(ch, verticalLayout);
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" ' +
            'width="100%" height="100%" aria-hidden="true" focusable="false">' +
            '<text ' + attrs + '>' + body + '</text></svg>'
        );
    }

    function buildReferenceFontSvgChar(ch, fontFamily, fs, verticalLayout) {
        var fontSizeU = glyphUnits(fs, true);
        var ff = escapeSvgAttr(fontFamily);
        var body = escapeSvgText(ch);
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" ' +
            'width="100%" height="100%" aria-hidden="true" focusable="false">' +
            '<text x="50" y="54" font-size="' +
            fontSizeU +
            '" font-family="' +
            ff +
            '" text-anchor="middle" dominant-baseline="middle" fill="currentColor"' +
            verticalSvgTextTransform(ch, verticalLayout) +
            '>' +
            body +
            '</text></svg>'
        );
    }

    /**
     * 筆順第一格樣例：一律黑色實心；版型與 buildStrokePathsSvg 同 viewBox／縱向平移，字級對齊 path。
     */
    function buildStrokeWorksheetSampleSvg(ch, fontFamily, fs) {
        var vb = '0 0 1024 1024';
        var ty = STROKE_PATH_TRANSLATE_Y + STROKE_SAMPLE_TRANSLATE_EXTRA_Y;
        var ff = escapeSvgAttr(fontFamily);
        var body = escapeSvgText(ch);
        var fsN = fs || 36;
        var fz = Math.round(Math.max(688, Math.min(806, 726 + (fsN - 36) * 2.35)));
        var yTxt = 550;
        var textAttrs = 'fill="#1a1719" stroke="none"';
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
            vb +
            '" preserveAspectRatio="xMidYMid meet" ' +
            'width="100%" height="100%" aria-hidden="true" focusable="false">' +
            strokeShapeGroup(
                '<g transform="translate(0,' +
                ty +
                ')">' +
                '<text x="512" y="' +
                yTxt +
                '" font-size="' +
                fz +
                '" font-family="' +
                ff +
                '" text-anchor="middle" dominant-baseline="middle" ' +
                textAttrs +
                '>' +
                body +
                '</text></g>'
            ) +
            '</svg>'
        );
    }

    /**
     * 筆順累進格：path 樣式與「字帖版本」一致（描紅空心／淺粉實心／標準實心），筆畫略加粗便於辨識。
     */
    function buildStrokePathsSvg(pathDs, fs, hongMode, lightPinkHongMode) {
        var vb = '0 0 1024 1024';
        var sw = Math.max(13, Math.min(46, Math.round(((fs || 36) + 4) * 0.72)));
        var ty = STROKE_PATH_TRANSLATE_Y;
        var parts = '';
        var i;
        if (hongMode) {
            for (i = 0; i < pathDs.length; i++) {
                parts +=
                    '<path d="' +
                    escapeSvgAttr(pathDs[i]) +
                    '" fill="none" stroke="rgb(210, 70, 88)" stroke-opacity="0.96" stroke-width="' +
                    sw +
                    '" stroke-linecap="round" stroke-linejoin="round"/>';
            }
        } else if (lightPinkHongMode) {
            var pc = 'rgb(224, 122, 158)';
            var ow = Math.max(12, Math.round(sw * 0.48));
            for (i = 0; i < pathDs.length; i++) {
                parts +=
                    '<path d="' +
                    escapeSvgAttr(pathDs[i]) +
                    '" fill="' +
                    pc +
                    '" fill-opacity="1" fill-rule="nonzero" stroke="' +
                    pc +
                    '" stroke-opacity="1" stroke-width="' +
                    ow +
                    '" stroke-linecap="round" stroke-linejoin="round"/>';
            }
        } else {
            var dk = '#2a2428';
            var dow = Math.max(12, Math.round(sw * 0.48));
            for (i = 0; i < pathDs.length; i++) {
                parts +=
                    '<path d="' +
                    escapeSvgAttr(pathDs[i]) +
                    '" fill="' +
                    dk +
                    '" fill-opacity="1" fill-rule="nonzero" stroke="' +
                    dk +
                    '" stroke-opacity="1" stroke-width="' +
                    dow +
                    '" stroke-linecap="round" stroke-linejoin="round"/>';
            }
        }
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
            vb +
            '" preserveAspectRatio="xMidYMid meet" ' +
            'width="100%" height="100%" aria-hidden="true" focusable="false">' +
            strokeShapeGroup(
                '<g transform="translate(0,' +
                ty +
                ')">' +
                '<g transform="translate(512,512) scale(0.82,-0.82) translate(-512,-512)">' +
                parts +
                '</g>' +
                '</g>'
            ) +
            '</svg>'
        );
    }

    function isStrokeMode() {
        return currentMode === 'stroke' &&
            !!(strokePathLayout && strokePathLayout.rows && strokePathLayout.rows.length > 0);
    }

    function getFontFamily() {
        var value = fontPreset && fontPreset.value ? fontPreset.value.trim() : '';
        return value || BRUSH_FONT_STACK;
    }

    function whenBrushFontReady(done) {
        var finish = typeof done === 'function' ? done : function () {};
        if (!document.fonts || !document.fonts.load) {
            finish();
            return;
        }
        var settled = false;
        function once() {
            if (settled) return;
            settled = true;
            finish();
        }
        document.fonts.load('36px "YShiPenShutiTC"').then(function () {
            if (document.fonts.check('36px "YShiPenShutiTC"')) {
                once();
                return;
            }
            return document.fonts.ready.then(once);
        }).catch(once);
        setTimeout(once, 20000);
    }

    function parseHanziChars(text) {
        var out = [];
        // 保留輸入順序與重複字；支援多行輸入（換行會被略過，不會中斷解析）
        var chars = stringToChars(String(text || ''));
        for (var i = 0; i < chars.length; i++) {
            var ch = chars[i];
            if (!/[\u3400-\u9FFF\uF900-\uFAFF]/.test(ch)) continue;
            out.push(ch);
        }
        return out;
    }

    function clearStrokePathLayout() {
        strokePathLayout = null;
    }

    async function fetchHanziWriterData(ch) {
        var url = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/' + encodeURIComponent(ch) + '.json';
        var res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) throw new Error('找不到「' + ch + '」的筆畫資料（字庫無此字）');
        var data = await res.json();
        if (!data || !Array.isArray(data.strokes) || data.strokes.length === 0) {
            throw new Error('「' + ch + '」筆畫資料不完整');
        }
        return data;
    }

    async function buildStrokePathLayoutRows(chars) {
        var blocks = [];
        var totalCells = 0;
        var missing = [];
        var results = await Promise.all(chars.map(function (ch) {
            return fetchHanziWriterData(ch).catch(function () { return null; });
        }));
        for (var ci = 0; ci < chars.length; ci++) {
            var ch = chars[ci];
            var data = results[ci];
            if (!data) {
                if (missing.indexOf(ch) < 0) missing.push(ch);
                continue;
            }
            var strokes = data.strokes;
            var cells = [{ kind: 'ref', ch: ch, total: strokes.length, pathDs: strokes }];
            for (var si = 0; si < strokes.length; si++) {
                cells.push({
                    kind: 'stroke',
                    ch: ch,
                    index: si + 1,
                    total: strokes.length,
                    pathDs: strokes.slice(0, si + 1)
                });
            }
            totalCells += cells.length;
            blocks.push(cells);
        }

        // 一行最多 12 格；筆畫很多的字自動折到下一行
        var maxCols = STROKE_CELLS_PER_LINE;
        var rows = [];
        for (var i = 0; i < blocks.length; i++) {
            var block = blocks[i];
            if (!block.length) continue;
            for (var start = 0; start < block.length; start += maxCols) {
                rows.push(block.slice(start, start + maxCols));
            }
        }

        return { rows: rows, cpl: maxCols, charsPerRow: 1, missing: missing };
    }

    function chunkLayoutRows(rows, lpp, padEmpty) {
        var n = Math.max(1, Math.min(20, parseInt(lpp, 10) || 12));
        var pages = [];
        for (var i = 0; i < rows.length; i += n) {
            var pageRows = rows.slice(i, i + n);
            if (padEmpty !== false) {
                while (pageRows.length < n) {
                    pageRows.push([]);
                }
            }
            pages.push(pageRows);
        }
        if (pages.length === 0) {
            pages.push(padEmpty === false ? [] : (function () {
                var emptyPage = [];
                while (emptyPage.length < n) emptyPage.push([]);
                return emptyPage;
            })());
        }
        return pages;
    }

    var strokeRequestId = 0;
    var strokeTimer = null;

    function setStrokeHint(text) {
        if (!strokeHint) return;
        strokeHint.textContent = text || '';
        strokeHint.hidden = !text;
    }

    async function onAutoStrokeFromChars() {
        if (!autoStrokeChars) return;
        var sourceText = autoStrokeChars.value.trim() ? autoStrokeChars.value : autoStrokeChars.placeholder;
        var chars = parseHanziChars(sourceText);
        var requestId = ++strokeRequestId;
        if (!chars.length) {
            strokePathLayout = null;
            setStrokeHint(autoStrokeChars.value.trim() ? '請輸入漢字' : '');
            renderNow();
            return;
        }
        var layout = await buildStrokePathLayoutRows(chars);
        if (requestId !== strokeRequestId) return;
        strokePathLayout = layout.rows.length ? { rows: layout.rows, cpl: layout.cpl } : null;
        setStrokeHint(layout.missing.length ? '找不到筆順資料：' + layout.missing.join('、') : '');
        renderNow();
    }

    function scheduleStrokeBuild() {
        if (strokeTimer) clearTimeout(strokeTimer);
        strokeTimer = setTimeout(function () {
            strokeTimer = null;
            onAutoStrokeFromChars();
        }, 500);
    }

    /** 保留換行；每個半形空格對應字帖一格（不併格、不刪行尾空格）；Tab 轉為單一空格 */
    function normalizeText(raw) {
        return String(raw)
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .replace(/\t/g, ' ');
    }

    /** 將文字切成排版用「行」，每行最多 cpl 字；空行保留為一列空白行 */
    function buildRows(text, cpl) {
        var lines = text.split('\n');
        var rows = [];
        var c = Math.max(1, Math.min(20, parseInt(cpl, 10) || 12));

        for (var li = 0; li < lines.length; li++) {
            var line = lines[li];
            if (line.length === 0) {
                rows.push('');
                continue;
            }
            var pts = stringToChars(line);
            for (var i = 0; i < pts.length; i += c) {
                rows.push(pts.slice(i, i + c).join(''));
            }
        }
        if (rows.length === 0) {
            rows.push('');
        }
        return rows;
    }

    /** 古式豎排：每一輸入行由上而下成一欄；過長則向左續欄；空行保留空白欄 */
    function buildColumns(text, cpc) {
        var lines = text.split('\n');
        var columns = [];
        var c = Math.max(1, Math.min(24, parseInt(cpc, 10) || 12));

        for (var li = 0; li < lines.length; li++) {
            var line = lines[li];
            if (line.length === 0) {
                columns.push('');
                continue;
            }
            var pts = stringToChars(line);
            for (var i = 0; i < pts.length; i += c) {
                columns.push(pts.slice(i, i + c).join(''));
            }
        }
        if (columns.length === 0) {
            columns.push('');
        }
        return columns;
    }

    function stringToChars(s) {
        var arr = [];
        var i = 0;
        while (i < s.length) {
            var cp = s.codePointAt(i);
            var ch = String.fromCodePoint(cp);
            arr.push(ch);
            i += ch.length;
        }
        return arr;
    }

    function padRowToLength(rowStr, cpl) {
        var out = rowStr.length ? stringToChars(rowStr) : [];
        while (out.length < cpl) {
            out.push('');
        }
        return out.slice(0, cpl);
    }

    /** 園林窗外型：依窗心可用區選最佳每行字數，格線居中且不貼邊 */
    function bestSheetCharsPerLine(charCount, safeW, safeH) {
        var n = Math.max(1, charCount | 0);
        var bestCpl = Math.min(DEFAULT_CHARS_PER_LINE, n);
        var bestCell = 0;
        var maxC = Math.min(16, n);
        var contentW = safeW * SHEET_CONTENT_FILL;
        var contentH = safeH * SHEET_CONTENT_FILL;
        for (var c = 1; c <= maxC; c++) {
            var rows = Math.ceil(n / c);
            var cell = Math.min(contentW / c, contentH / rows);
            if (cell > bestCell + 0.01) {
                bestCell = cell;
                bestCpl = c;
            }
        }
        return Math.max(1, bestCpl);
    }

    function estimateSheetSafeSize(shape, psize) {
        var paperW = PAPER_WIDTH_PX[psize] || PAPER_WIDTH_PX.a4;
        var paperH = psize === 'a4l' ? PAPER_WIDTH_PX.a4 : paperW * (297 / 210);
        var fill = SHEET_PAGE_FILL[shape] || 0.9;
        var ratio = SHEET_SAFE_RATIO[shape] || 0.7;
        var maxW = Math.max(120, paperW - 12);
        var maxH = Math.max(120, paperH - 12);
        var ww;
        var wh;
        var side = Math.floor(Math.min(maxW, maxH) * fill);
        ww = Math.min(side, maxW);
        wh = Math.min(side, maxH);
        return {
            w: Math.max(48, Math.floor(ww * ratio)),
            h: Math.max(48, Math.floor(wh * ratio))
        };
    }

    function chunkPages(rows, lpp) {
        var n = Math.max(1, Math.min(20, parseInt(lpp, 10) || 12));
        var pages = [];
        for (var i = 0; i < rows.length; i += n) {
            pages.push(rows.slice(i, i + n));
        }
        return pages;
    }

    function cellClassForGrid(type) {
        if (type === 'mi') return 'cell mi';
        if (type === 'blank') return 'cell blank';
        return 'cell tian';
    }

    /* 與 style.css 的 --line-soft 三種濃度一致 */
    var GUIDE_ALPHA = { standard: 0.32, hong: 0.22, lightPink: 0.16 };

    function themePrimaryColor() {
        var c = window.getComputedStyle(document.body).getPropertyValue('--primary').trim();
        return /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#A64B5A';
    }

    function svgNum(n) {
        return String(Math.round(n * 100) / 100);
    }

    /**
     * 窗形格子（園林漏窗）。
     * maxU：格內字最多佔格寬的百分比，刻意留白避免貼窗框；strokeScale：筆順字形的縮放。
     */
    var CELL_SHAPES = {
        hexagon: { maxU: 54, strokeScale: 0.78 },
        octagon: { maxU: 58, strokeScale: 0.84 },
        begonia: { maxU: 52, strokeScale: 0.74 },
        moon: { maxU: 56, strokeScale: 0.78 },
        plum: { maxU: 48, strokeScale: 0.68 }
    };
    var WINDOW_INNER_SCALE = 0.89;

    /** n 個圓瓣相接的外輪廓；座標以格寬為 1、中心為原點 */
    function lobedOutline(n, d, r, startDeg, dy) {
        var half = Math.PI / n;
        var t = d * Math.cos(half) + Math.sqrt(r * r - Math.pow(d * Math.sin(half), 2));
        var cmds = [];
        for (var i = 0; i <= n; i++) {
            var a = startDeg * Math.PI / 180 + (2 * i - 1) * half;
            cmds.push({ x: t * Math.cos(a), y: t * Math.sin(a) + dy, r: i === 0 ? 0 : r });
        }
        return cmds;
    }

    function cellShapeOutline(shape) {
        var a = 0.47;
        if (shape === 'hexagon') {
            return [
                { x: -a, y: 0 }, { x: -0.235, y: -0.44 }, { x: 0.235, y: -0.44 },
                { x: a, y: 0 }, { x: 0.235, y: 0.44 }, { x: -0.235, y: 0.44 }
            ];
        }
        if (shape === 'octagon') {
            var c = 0.195;
            return [
                { x: -c, y: -a }, { x: c, y: -a }, { x: a, y: -c }, { x: a, y: c },
                { x: c, y: a }, { x: -c, y: a }, { x: -a, y: c }, { x: -a, y: -c }
            ];
        }
        if (shape === 'begonia') return lobedOutline(4, 0.16, 0.31, 0, 0);
        if (shape === 'plum') return lobedOutline(5, 0.2, 0.27, -90, 0.019);
        return [{ x: -a, y: 0 }, { x: a, y: 0, r: a }, { x: -a, y: 0, r: a }];
    }

    function cellShapePath(shape, size, scale) {
        var pts = cellShapeOutline(shape);
        var d = '';
        for (var i = 0; i < pts.length; i++) {
            var x = svgNum((0.5 + pts[i].x * scale) * size);
            var y = svgNum((0.5 + pts[i].y * scale) * size);
            if (i === 0) {
                d += 'M' + x + ' ' + y;
            } else if (pts[i].r) {
                var r = svgNum(pts[i].r * scale * size);
                d += 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + y;
            } else {
                d += 'L' + x + ' ' + y;
            }
        }
        return d + 'Z';
    }

    /**
     * 字帖外型（蘇州園林窗）：
     * A4 紙面與花箋維持方形滿版；只有中間寫字區套上窗框。
     * 寫字落在窗心「方正安全區」，花瓣／月洞的外凸留給窗外花箋，不裁字。
     */
    var PAGE_SHAPES = {
        begonia: 1,
        moon: 1,
        octagon: 1,
        plum: 1
    };
    /* 寫字安全區／窗框：內縮一圈，字帖居中且不碰窗邊 */
    var SHEET_SAFE_RATIO = {
        begonia: 0.62,
        moon: 0.66,
        /* 正八角內接正方形約 0.707，再略收以免貼斜邊 */
        octagon: 0.66,
        plum: 0.58
    };
    /* 安全區內再留白：格線塊佔安全區比例，四周均分空隙 */
    var SHEET_CONTENT_FILL = 0.9;
    /* 短內容時避免窗形被拉成一條扁帶 */
    var SHEET_MIN_ASPECT = {
        begonia: 1,
        moon: 1,
        octagon: 1,
        plum: 1
    };
    /* 相對紙面短邊的目標佔比：各窗形都做大正方形並置中 */
    var SHEET_PAGE_FILL = {
        begonia: 0.9,
        moon: 0.9,
        octagon: 0.92,
        plum: 0.9
    };

    function pageShapeOutline(shape) {
        /* 海棠／梅花用明顯一點的外瓣，安全區仍是中間方正塊 */
        if (shape === 'begonia') return lobedOutline(4, 0.18, 0.3, 0, 0);
        if (shape === 'plum') return lobedOutline(5, 0.2, 0.27, -90, 0.016);
        if (shape === 'octagon') {
            /* 等邊正八角（平頂）：切角 s = a(√2-1) */
            var a = 0.48;
            var s = a * (Math.SQRT2 - 1);
            return [
                { x: -s, y: -a }, { x: s, y: -a }, { x: a, y: -s }, { x: a, y: s },
                { x: s, y: a }, { x: -s, y: a }, { x: -a, y: s }, { x: -a, y: -s }
            ];
        }
        return cellShapeOutline(shape);
    }

    function mapShapePath(pts, w, h, scale) {
        var d = '';
        for (var i = 0; i < pts.length; i++) {
            var x = svgNum((0.5 + pts[i].x * scale) * w);
            var y = svgNum((0.5 + pts[i].y * scale) * h);
            if (i === 0) {
                d += 'M' + x + ' ' + y;
            } else if (pts[i].r) {
                var rx = svgNum(pts[i].r * scale * w);
                var ry = svgNum(pts[i].r * scale * h);
                d += 'A' + rx + ' ' + ry + ' 0 0 1 ' + x + ' ' + y;
            } else {
                d += 'L' + x + ' ' + y;
            }
        }
        return d + 'Z';
    }

    function pageShapePathD(shape, w, h, scale) {
        return mapShapePath(pageShapeOutline(shape), w, h, scale == null ? 1 : scale);
    }

    function buildSheetWindowUrl(shape, w, h, color, fill) {
        var outer = pageShapePathD(shape, w, h, 0.98);
        var inner = pageShapePathD(shape, w, h, 0.92);
        var body =
            '<path d="' + outer + '" fill="' + (fill || '#FFFEF9') + '" stroke="' + color +
            '" stroke-opacity="0.66" stroke-width="' + svgNum(Math.max(1.6, Math.min(w, h) * 0.006)) +
            '" stroke-linejoin="round"/>' +
            '<path d="' + inner + '" fill="none" stroke="' + color +
            '" stroke-opacity="0.3" stroke-width="' + svgNum(Math.max(0.8, Math.min(w, h) * 0.0028)) +
            '" stroke-linejoin="round"/>';
        return 'data:image/svg+xml,' + encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="' + svgNum(w) + '" height="' + svgNum(h) +
            '" viewBox="0 0 ' + svgNum(w) + ' ' + svgNum(h) + '">' + body + '</svg>'
        );
    }

    function currentPageShape() {
        var v = pageShape && pageShape.value ? pageShape.value : 'rect';
        return PAGE_SHAPES[v] ? v : 'rect';
    }

    function createSheetWindow(shape) {
        var win = document.createElement('div');
        win.className = 'sheet-window sheet-window--' + shape;
        win.dataset.pageShape = shape;
        var frame = document.createElement('img');
        frame.className = 'sheet-window-frame';
        frame.alt = '';
        frame.setAttribute('aria-hidden', 'true');
        frame.draggable = false;
        var body = document.createElement('div');
        body.className = 'sheet-window-body';
        win.appendChild(frame);
        win.appendChild(body);
        return { win: win, frame: frame, body: body };
    }

    /** 窗框絕對置中於紙面；寫字格居中於窗心，四周留白不碰邊 */
    function fitSheetWindow(pageEl) {
        if (!pageEl) return;
        var win = pageEl.querySelector('.sheet-window');
        var body = pageEl.querySelector('.sheet-window-body');
        var frame = pageEl.querySelector('.sheet-window-frame');
        if (!win || !body || !frame) return;
        var shape = win.dataset.pageShape || currentPageShape();
        if (!PAGE_SHAPES[shape]) return;
        var ratio = SHEET_SAFE_RATIO[shape] || 0.6;
        var contentFill = SHEET_CONTENT_FILL;
        var maxW = Math.max(120, (pageEl.clientWidth || pageEl.offsetWidth) - 12);
        var maxH = Math.max(120, (pageEl.clientHeight || pageEl.offsetHeight) - 12);
        var pageFill = SHEET_PAGE_FILL[shape] || 0.9;
        var minAspect = SHEET_MIN_ASPECT[shape] || 0;

        /* 一律以紙面短邊做大正方形窗，避免瘦高窗讓內容顯得偏一側 */
        var side = Math.floor(Math.min(maxW, maxH) * pageFill);
        var ww = Math.min(side, maxW);
        var wh = Math.min(side, maxH);
        if (minAspect > 0 && wh / ww < minAspect) {
            wh = Math.min(maxH, Math.ceil(ww * minAspect));
        }

        var safeW = Math.max(48, Math.floor(ww * ratio));
        var safeH = Math.max(48, Math.floor(wh * ratio));
        /* 格線塊再略小於安全區，確保不貼窗邊，並由 flex 置中 */
        var contentW = Math.max(40, Math.floor(safeW * contentFill));
        var contentH = Math.max(40, Math.floor(safeH * contentFill));

        win.style.width = ww + 'px';
        win.style.height = wh + 'px';
        win.style.minWidth = ww + 'px';
        win.style.minHeight = wh + 'px';
        win.style.maxWidth = ww + 'px';
        win.style.maxHeight = wh + 'px';

        body.style.width = safeW + 'px';
        body.style.height = safeH + 'px';
        body.style.maxWidth = safeW + 'px';
        body.style.maxHeight = safeH + 'px';
        body.style.minWidth = safeW + 'px';
        body.style.minHeight = safeH + 'px';

        var gap = 0;
        var grids = body.querySelectorAll('.grid');
        var rowCount = grids.length || 1;
        var vGrid = body.querySelector('.grid--vertical');
        if (vGrid) {
            var vpc = parseInt(vGrid.style.getPropertyValue('--vpc'), 10) ||
                (vGrid.children.length || 1);
            var colsV = Math.max(1, Math.ceil(vGrid.children.length / Math.max(vpc, 1)));
            var cellV = Math.floor(Math.min(contentW / colsV, contentH / vpc));
            cellV = Math.max(18, cellV);
            vGrid.style.width = (cellV * colsV) + 'px';
            vGrid.style.height = (cellV * vpc) + 'px';
            vGrid.style.setProperty('--vcell', cellV + 'px');
            vGrid.style.gridTemplateRows = 'repeat(' + vpc + ', ' + cellV + 'px)';
            vGrid.style.gridAutoColumns = cellV + 'px';
            var vCells = vGrid.querySelectorAll('.cell');
            for (var vi = 0; vi < vCells.length; vi++) {
                vCells[vi].style.width = cellV + 'px';
                vCells[vi].style.minWidth = cellV + 'px';
                vCells[vi].style.height = cellV + 'px';
                vCells[vi].style.minHeight = cellV + 'px';
            }
        } else {
            var colCount0 = (grids[0] && grids[0].children && grids[0].children.length) || 12;
            var cell = Math.max(
                18,
                Math.floor(Math.min(contentW / colCount0, contentH / rowCount))
            );
            /* 字略小於格，避免貼到單格窗框 */
            var glyphPx = Math.max(14, Math.round(cell * 0.7));
            var gridW = cell * colCount0;
            for (var g = 0; g < grids.length; g++) {
                var grid = grids[g];
                var colCount = (grid.children && grid.children.length) || colCount0;
                grid.style.width = gridW + 'px';
                grid.style.height = cell + 'px';
                grid.style.gridTemplateColumns = 'repeat(' + colCount + ', ' + cell + 'px)';
                grid.style.gridTemplateRows = cell + 'px';
                var cells = grid.querySelectorAll('.cell');
                for (var ci = 0; ci < cells.length; ci++) {
                    cells[ci].style.width = cell + 'px';
                    cells[ci].style.minWidth = cell + 'px';
                    cells[ci].style.maxWidth = cell + 'px';
                    cells[ci].style.height = cell + 'px';
                    cells[ci].style.minHeight = cell + 'px';
                    cells[ci].style.maxHeight = cell + 'px';
                    cells[ci].style.aspectRatio = 'auto';
                    var inners = cells[ci].querySelectorAll('.cell-inner');
                    for (var ii = 0; ii < inners.length; ii++) {
                        inners[ii].style.fontSize = glyphPx + 'px';
                    }
                }
            }
        }

        var fill = '#FFFEF9';
        try {
            var ps = window.getComputedStyle(document.body).getPropertyValue('--page-surface').trim();
            if (ps) fill = ps;
        } catch (_) {}
        frame.src = buildSheetWindowUrl(shape, ww, wh, themePrimaryColor(), fill);
    }

    /**
     * 字帖一律落在整張紙的中間偏上。
     * 方格與特殊字框都依剩餘空白上下均分，盡量居中；
     * 園林窗外型則先撐滿紙高，再由窗框本身置中。內容太滿時只留上緣、不裁字。
     */
    function placeCopybookOnSheet(psize) {
        if (!preview) return;
        var mmH = psize === 'a4l' ? 210 : 297;
        var pages = preview.querySelectorAll('.page');
        for (var i = 0; i < pages.length; i++) {
            var pageEl = pages[i];
            pageEl.style.height = mmH + 'mm';
            pageEl.style.minHeight = mmH + 'mm';
            pageEl.style.maxHeight = 'none';
            pageEl.style.paddingTop = '16mm';
            if (pageEl.querySelector('.sheet-window')) continue;
            var contentH = 0;
            var kids = pageEl.children;
            for (var k = 0; k < kids.length; k++) {
                if (kids[k].classList && kids[k].classList.contains('grid')) {
                    contentH += kids[k].offsetHeight;
                }
            }
            var cs = window.getComputedStyle(pageEl);
            var padTop = parseFloat(cs.paddingTop) || 0;
            var padBottom = parseFloat(cs.paddingBottom) || 0;
            var spare = pageEl.clientHeight - padTop - padBottom - contentH;
            if (spare <= 12) {
                pageEl.style.height = 'auto';
                pageEl.style.minHeight = mmH + 'mm';
                pageEl.style.paddingTop = '16mm';
                continue;
            }
            pageEl.style.paddingTop = Math.round(padTop + spare * 0.5) + 'px';
        }
    }

    function applyAllPageFrames() {
        if (!preview) return;
        var shape = currentPageShape();
        var pages = preview.querySelectorAll('.page');
        for (var i = 0; i < pages.length; i++) {
            if (PAGE_SHAPES[shape]) fitSheetWindow(pages[i]);
        }
        if (shape !== 'rect') preview.classList.add('preview--page-shaped');
        else preview.classList.remove('preview--page-shaped');
    }

    /**
     * 窗框與格內輔助線畫成一張 SVG，每格放一個 <img>。
     * html2canvas 畫不出 1px 的 CSS 漸層虛線，用圖片預覽與 PDF 才會一致。
     */
    function buildCellFrameUrl(shape, guide, size, color, alpha) {
        var windowed = !!CELL_SHAPES[shape];
        var hasGuide = guide === 'tian' || guide === 'mi';
        if (!windowed && !hasGuide) return '';
        var S = svgNum(size);
        var h = svgNum(size / 2);
        var body = '';
        var clip = '';
        var dashOffset = '';
        if (windowed) {
            var inner = cellShapePath(shape, size, WINDOW_INNER_SCALE);
            body +=
                '<clipPath id="w"><path d="' + inner + '"/></clipPath>' +
                '<path d="' + cellShapePath(shape, size, 1) + '" fill="#fff" stroke="' + color +
                '" stroke-opacity="' + svgNum(Math.min(0.7, alpha + 0.3)) +
                '" stroke-width="1.1" stroke-linejoin="round"/>' +
                '<path d="' + inner + '" fill="none" stroke="' + color +
                '" stroke-opacity="' + svgNum(alpha + 0.12) + '" stroke-width="0.6" stroke-linejoin="round"/>';
            clip = ' clip-path="url(#w)"';
            /* 讓虛線以格心對稱，兩端被窗框截斷時才不會一長一短 */
            dashOffset = ' stroke-dashoffset="' + svgNum((((2 - size / 2) % 9) + 9) % 9) + '"';
        }
        if (hasGuide) {
            body +=
                '<path d="M' + h + ' 0V' + S + 'M0 ' + h + 'H' + S + '" fill="none" stroke="' + color +
                '" stroke-opacity="' + alpha + '" stroke-width="1" stroke-dasharray="4 5"' + dashOffset + clip + '/>';
        }
        if (guide === 'mi') {
            body +=
                '<path d="M0 0L' + S + ' ' + S + 'M' + S + ' 0L0 ' + S + '" fill="none" stroke="' + color +
                '" stroke-opacity="0.34" stroke-width="' + svgNum(size * 0.012) +
                '" stroke-dasharray="' + svgNum(size * 0.05) + ' ' + svgNum(size * 0.04) + '"' + clip + '/>';
        }
        var px = svgNum(size * 4);
        return 'data:image/svg+xml,' + encodeURIComponent(
            '<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + px +
            '" viewBox="0 0 ' + S + ' ' + S + '">' + body + '</svg>'
        );
    }

    function appendCellFrame(cell, url) {
        if (!url) return;
        var img = document.createElement('img');
        img.className = 'cell-frame';
        img.alt = '';
        img.setAttribute('aria-hidden', 'true');
        img.draggable = false;
        img.src = url;
        cell.appendChild(img);
    }

    function render() {
        var t0 = typeof performance !== 'undefined' ? performance.now() : 0;
        var raw = textInput.value.trim() ? textInput.value : textInput.placeholder;
        var text = normalizeText(raw);
        var cpl = DEFAULT_CHARS_PER_LINE;
        var lpp = isStrokeMode() ? DEFAULT_STROKE_LINES_PER_PAGE : DEFAULT_LINES_PER_PAGE;
        var fsEl = fontSize;
        var fsMin = fsEl ? parseInt(fsEl.getAttribute('min'), 10) : 18;
        var fsMax = fsEl ? parseInt(fsEl.getAttribute('max'), 10) : 72;
        if (!Number.isFinite(fsMin)) fsMin = 18;
        if (!Number.isFinite(fsMax)) fsMax = 72;
        var fs = fsEl ? parseInt(String(fsEl.value).trim(), 10) : 36;
        if (!Number.isFinite(fs)) fs = 36;
        fs = Math.max(fsMin, Math.min(fsMax, fs));

        var lh = DEFAULT_LINE_HEIGHT;
        var gtype = gridType && gridType.value ? gridType.value : 'tian';
        var psize = pageSize && PAPER_WIDTH_PX[pageSize.value] ? pageSize.value : 'a4';
        var font = getFontFamily();
        var styleVal = copyStyle && copyStyle.value ? copyStyle.value : 'lightPinkHong';
        var hongMode = styleVal === 'hong' || styleVal === 'trace';
        var lightPinkHongMode = styleVal === 'lightPinkHong';
        var useStrokePaths = isStrokeMode();
        var verticalMode =
            !useStrokePaths && layoutDirection && layoutDirection.value === 'vertical';
        var frameSize = useStrokePaths
            ? (PAPER_WIDTH_PX[psize] - 93) / STROKE_CELLS_PER_LINE
            : Math.max(Math.round(fs * lh), fs + 8);
        var shape = cellShape && CELL_SHAPES[cellShape.value] ? cellShape.value : 'square';
        var windowed = shape !== 'square';
        var sheetShape = currentPageShape();
        var sheetShaped = sheetShape !== 'rect';
        glyphCapU = windowed ? CELL_SHAPES[shape].maxU : 0;
        strokeShapeScale = windowed ? CELL_SHAPES[shape].strokeScale : 1;
        var sheetHost = null;
        var frameUrl = buildCellFrameUrl(
            shape,
            gtype,
            frameSize,
            themePrimaryColor(),
            lightPinkHongMode ? GUIDE_ALPHA.lightPink : hongMode ? GUIDE_ALPHA.hong : GUIDE_ALPHA.standard
        );

        var rows;
        var pages;
        var cpc = DEFAULT_CHARS_PER_COLUMN;
        var cpp = DEFAULT_COLS_PER_PAGE;
        if (useStrokePaths) {
            var wrappedStrokeRows = [];
            var srcRows = strokePathLayout.rows || [];
            for (var wr = 0; wr < srcRows.length; wr++) {
                var srcRow = srcRows[wr] || [];
                if (!srcRow.length) continue;
                for (var ws = 0; ws < srcRow.length; ws += STROKE_CELLS_PER_LINE) {
                    wrappedStrokeRows.push(srcRow.slice(ws, ws + STROKE_CELLS_PER_LINE));
                }
            }
            strokePathLayout.cpl = STROKE_CELLS_PER_LINE;
            pages = chunkLayoutRows(wrappedStrokeRows, lpp, false);
        } else if (verticalMode) {
            rows = buildColumns(text, cpc);
            pages = chunkPages(rows, cpp);
        } else {
            if (sheetShaped) {
                /* 去掉換行後估字數，依窗心選 cpl，讓正方格能頂到窗邊 */
                var flatChars = stringToChars(text.replace(/\n/g, ''));
                var safeEst = estimateSheetSafeSize(sheetShape, psize);
                cpl = bestSheetCharsPerLine(flatChars.length || 1, safeEst.w, safeEst.h);
                rows = [];
                for (var fi = 0; fi < flatChars.length; fi += cpl) {
                    rows.push(flatChars.slice(fi, fi + cpl).join(''));
                }
                if (!rows.length) rows.push('');
                lpp = Math.max(rows.length, 1);
                pages = chunkPages(rows, lpp);
            } else {
                rows = buildRows(text, cpl);
                pages = chunkPages(rows, lpp);
            }
        }

        preview.innerHTML = '';
        var photoBgUrl = PHOTO_BGS[currentBg] || '';
        var bgVal = photoBgUrl ? currentBg : 'none';
        var uploadUrl = currentBg === 'upload' ? uploadedBgUrl : '';
        var useSheetBg = !!(uploadUrl || photoBgUrl);
        var cellBgVal = 'white';
        preview.className =
            'preview preview--' +
            psize +
            (useStrokePaths ? ' preview--stroke' : '') +
            (verticalMode ? ' preview--vertical' : '') +
            (hongMode || lightPinkHongMode ? ' preview--hong' : '') +
            (lightPinkHongMode ? ' preview--light-pink-hong' : '') +
            (useSheetBg ? ' preview--bg-sheet' : '') +
            (uploadUrl ? ' preview--bg-upload' : '') +
            (bgVal !== 'none' ? ' preview--bg-' + bgVal : '') +
            (windowed ? ' preview--windowed preview--shape-' + shape : '') +
            (sheetShaped ? ' preview--page-shaped' : '') +
            ' preview--cellbg-' +
            cellBgVal;
        preview.style.removeProperty('--upload-bg');

        function appendToSheet(pageEl, el) {
            if (sheetHost) sheetHost.appendChild(el);
            else pageEl.appendChild(el);
        }

        function fillCharInner(innerEl, ch) {
            innerEl.className = 'cell-inner';
            innerEl.style.fontSize = fs + 'px';
            innerEl.style.lineHeight = String(lh);
            innerEl.style.fontFamily = font;
            if (verticalMode && needsVerticalPunctRotate(ch)) {
                innerEl.classList.add('cell-inner--v-punct');
            }
            if (ch === ' ' || ch === '') {
                innerEl.innerHTML = '&nbsp;';
            } else if (hongMode) {
                innerEl.className = 'cell-inner cell-inner--hong' +
                    (verticalMode && needsVerticalPunctRotate(ch) ? ' cell-inner--v-punct' : '');
                innerEl.innerHTML = buildHongSvgChar(ch, font, fs, verticalMode);
            } else if (lightPinkHongMode) {
                innerEl.className = 'cell-inner cell-inner--hong' +
                    (verticalMode && needsVerticalPunctRotate(ch) ? ' cell-inner--v-punct' : '');
                innerEl.innerHTML = buildLightPinkSolidSvgChar(ch, font, fs, verticalMode);
            } else {
                innerEl.className = 'cell-inner cell-inner--hong' +
                    (verticalMode && needsVerticalPunctRotate(ch) ? ' cell-inner--v-punct' : '');
                innerEl.innerHTML = buildReferenceFontSvgChar(ch, font, fs, verticalMode);
            }
        }

        for (var p = 0; p < pages.length; p++) {
            var pageRows = pages[p];
            var pageEl = document.createElement('div');
            pageEl.className = 'page' + (verticalMode ? ' page--vertical' : '');
            pageEl.setAttribute('data-page-index', String(p + 1));
            sheetHost = null;

            if (useSheetBg) {
                var bgImg = document.createElement('img');
                bgImg.className = uploadUrl ? 'page-upload-bg' : 'page-photo-bg';
                bgImg.decoding = 'async';
                bgImg.src = uploadUrl || photoBgUrl;
                bgImg.alt = '';
                bgImg.setAttribute('aria-hidden', 'true');
                bgImg.draggable = false;
                pageEl.appendChild(bgImg);
            }

            var title = document.createElement('div');
            title.className = 'page-title';
            title.textContent = '第 ' + (p + 1) + ' 頁 / 共 ' + pages.length + ' 頁';
            /* 頁碼固定在 A4 背景左上角，不進寫字窗 */
            pageEl.appendChild(title);

            if (sheetShaped) {
                var sw = createSheetWindow(sheetShape);
                pageEl.appendChild(sw.win);
                pageEl.dataset.pageShape = sheetShape;
                sheetHost = sw.body;
            }

            if (verticalMode) {
                var cellSizeV = Math.max(Math.round(fs * lh), fs + 8);
                var gridV = document.createElement('div');
                gridV.className = 'grid grid--vertical';
                gridV.style.setProperty('--vpc', String(cpc));
                gridV.style.setProperty('--vcell', cellSizeV + 'px');
                gridV.style.gridTemplateRows = 'repeat(' + cpc + ', ' + cellSizeV + 'px)';
                gridV.style.gridAutoColumns = cellSizeV + 'px';

                for (var col = 0; col < pageRows.length; col++) {
                    var colChars = padRowToLength(pageRows[col], cpc);
                    for (var vr = 0; vr < colChars.length; vr++) {
                        var cellV = document.createElement('div');
                        cellV.className = cellClassForGrid(gtype);
                        cellV.style.width = cellSizeV + 'px';
                        cellV.style.minWidth = cellSizeV + 'px';
                        cellV.style.height = cellSizeV + 'px';
                        cellV.style.minHeight = cellSizeV + 'px';
                        if (col === pageRows.length - 1) cellV.classList.add('col-last');
                        if (vr === cpc - 1) cellV.classList.add('row-last');
                        appendCellFrame(cellV, frameUrl);
                        var innerV = document.createElement('span');
                        fillCharInner(innerV, colChars[vr]);
                        cellV.appendChild(innerV);
                        gridV.appendChild(cellV);
                    }
                }
                appendToSheet(pageEl, gridV);
            } else {
            for (var r = 0; r < pageRows.length; r++) {
                if (useStrokePaths && !(pageRows[r] && pageRows[r].length)) continue;
                var grid = document.createElement('div');
                grid.className = 'grid';
                var cellSize = Math.max(Math.round(fs * lh), fs + 8);

                if (useStrokePaths) {
                    var layoutCpl = STROKE_CELLS_PER_LINE;
                    var rowCells = pageRows[r] || [];
                    grid.classList.add('grid--stroke');
                    grid.style.gridTemplateColumns = 'repeat(' + layoutCpl + ', minmax(0, 1fr))';

                    for (var sc = 0; sc < layoutCpl; sc++) {
                        var item = rowCells[sc] || { kind: 'blank' };
                        var cell = document.createElement('div');
                        cell.className = cellClassForGrid(gtype);
                        if (sc === layoutCpl - 1) cell.classList.add('col-last');
                        if (r === pageRows.length - 1) cell.classList.add('row-last');
                        appendCellFrame(cell, frameUrl);

                        var innerSp = document.createElement('span');
                        innerSp.style.fontSize = fs + 'px';
                        innerSp.style.lineHeight = String(lh);
                        innerSp.style.fontFamily = font;
                        if (item.kind === 'blank') {
                            innerSp.className = 'cell-inner';
                            innerSp.innerHTML = '&nbsp;';
                        } else if (item.kind === 'ref') {
                            innerSp.className = 'cell-inner cell-inner--hong stroke-worksheet-char';
                            innerSp.innerHTML = buildStrokeWorksheetSampleSvg(item.ch, font, fs);
                        } else if (item.kind === 'stroke') {
                            innerSp.className = 'cell-inner cell-inner--hong stroke-worksheet-char';
                            innerSp.innerHTML = buildStrokePathsSvg(
                                item.pathDs,
                                fs,
                                hongMode,
                                lightPinkHongMode
                            );
                        } else {
                            innerSp.className = 'cell-inner';
                            innerSp.innerHTML = '&nbsp;';
                        }
                        cell.appendChild(innerSp);
                        grid.appendChild(cell);
                    }
                } else {
                    var rowStr = pageRows[r];
                    var chars = padRowToLength(rowStr, cpl);
                    grid.style.gridTemplateColumns = 'repeat(' + cpl + ', ' + cellSize + 'px)';
                    grid.style.gridTemplateRows = cellSize + 'px';

                    for (var c = 0; c < chars.length; c++) {
                        var ch = chars[c];
                        var cell2 = document.createElement('div');
                        cell2.className = cellClassForGrid(gtype);
                        cell2.style.width = cellSize + 'px';
                        cell2.style.minWidth = cellSize + 'px';
                        cell2.style.height = cellSize + 'px';
                        cell2.style.minHeight = cellSize + 'px';

                        var isLastCol = c === cpl - 1;
                        var isLastRow = r === pageRows.length - 1;
                        if (isLastCol) cell2.classList.add('col-last');
                        if (isLastRow) cell2.classList.add('row-last');
                        appendCellFrame(cell2, frameUrl);

                        var inner = document.createElement('span');
                        fillCharInner(inner, ch);
                        cell2.appendChild(inner);
                        grid.appendChild(cell2);
                    }
                }
                appendToSheet(pageEl, grid);
            }
            }
            preview.appendChild(pageEl);
        }

        placeCopybookOnSheet(psize);
        applyAllPageFrames();
        applyZoom();

        if (typeof performance !== 'undefined') {
            var ms = performance.now() - t0;
            setStatus('已更新 · ' + pages.length + ' 頁（約 ' + ms.toFixed(0) + ' ms）');
        } else {
            setStatus('已更新 · ' + pages.length + ' 頁');
        }
    }

    // 預覽依視窗寬高縮放，整頁落在可見區內，避免上下滾動
    function applyZoom() {
        if (!preview) return;
        var psize = pageSize && PAPER_WIDTH_PX[pageSize.value] ? pageSize.value : 'a4';
        var availW = previewWrap ? Math.max(120, previewWrap.clientWidth - 4) : 800;
        var availH = previewWrap ? Math.max(120, previewWrap.clientHeight - 4) : Math.max(120, window.innerHeight - 120);
        var gutterX = availW < 640 ? 8 : Math.max(24, Math.min(96, availW * 0.06));
        var gutterY = 8;
        var paperW = PAPER_WIDTH_PX[psize];
        var paperH = PAPER_HEIGHT_PX[psize] || paperW * (297 / 210);
        var pageCount = Math.max(1, preview.querySelectorAll('.page').length);
        var stackH = paperH * pageCount + 28 * Math.max(0, pageCount - 1);
        var zW = (availW - gutterX * 2) / paperW;
        var zH = (availH - gutterY * 2) / stackH;
        var z = Math.max(0.22, Math.min(1.6, Math.min(zW, zH)));
        preview.style.zoom = String(Math.round(z * 1000) / 1000);
        /* 多頁時允許預覽區內捲動；單頁鎖住 */
        if (previewWrap) {
            previewWrap.style.overflow = pageCount > 1 ? 'auto' : 'hidden';
        }
        updatePetalZones();
    }

    function scheduleRender() {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(function () {
            debounceTimer = null;
            try {
                render();
            } catch (e) {
                setStatus('排版錯誤：' + (e.message || String(e)));
            }
        }, DEBOUNCE_MS);
    }

    function renderNow() {
        if (debounceTimer) {
            clearTimeout(debounceTimer);
            debounceTimer = null;
        }
        try {
            render();
        } catch (e) {
            setStatus('排版錯誤：' + (e.message || String(e)));
        }
    }

    function downloadBlob(filename, blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(function () {
            URL.revokeObjectURL(a.href);
        }, 2000);
    }

    function yieldUi() {
        return new Promise(function (resolve) {
            requestAnimationFrame(function () {
                setTimeout(resolve, 50);
            });
        });
    }

    function getExportFill() {
        return '#ffffff';
    }

    function paintOpaqueCanvas(source, fill) {
        var out = document.createElement('canvas');
        out.width = source.width;
        out.height = source.height;
        var ctx = out.getContext('2d');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = fill || '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(source, 0, 0);
        return out;
    }

    function copyComputedInk(clonedPage, sourcePage) {
        if (!clonedPage || !sourcePage) return;
        var srcEls = sourcePage.querySelectorAll('.cell, .cell-inner, .page-title');
        var dstEls = clonedPage.querySelectorAll('.cell, .cell-inner, .page-title');
        var n = Math.min(srcEls.length, dstEls.length);
        for (var i = 0; i < n; i++) {
            var cs = window.getComputedStyle(srcEls[i]);
            if (cs.color && cs.color !== 'rgba(0, 0, 0, 0)') {
                dstEls[i].style.color = cs.color;
            }
        }
    }

    function prepareClonedPage(clonedDoc, clonedPage, sourcePage, paper) {
        if (clonedDoc.documentElement) {
            clonedDoc.documentElement.style.background = paper;
            clonedDoc.documentElement.style.backgroundColor = paper;
        }
        if (clonedDoc.body) {
            clonedDoc.body.style.background = paper;
            clonedDoc.body.style.backgroundColor = paper;
        }
        if (!clonedPage && clonedDoc.querySelector) {
            clonedPage = clonedDoc.querySelector('.page');
        }
        if (!clonedPage) return;

        var cs = sourcePage ? window.getComputedStyle(sourcePage) : null;
        clonedPage.style.boxShadow = 'none';
        clonedPage.style.border = 'none';
        clonedPage.style.borderRadius = '0';
        var bgColor = cs ? cs.backgroundColor : '';
        var hasPaintedBg = bgColor && bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent';
        clonedPage.style.backgroundColor = hasPaintedBg ? bgColor : paper;
        if (cs && cs.backgroundImage && cs.backgroundImage !== 'none') {
            clonedPage.style.backgroundImage = cs.backgroundImage;
            clonedPage.style.backgroundSize = cs.backgroundSize;
            clonedPage.style.backgroundRepeat = cs.backgroundRepeat;
            clonedPage.style.backgroundPosition = cs.backgroundPosition;
        }
        clonedPage.style.overflow = 'hidden';
        copyComputedInk(clonedPage, sourcePage);
    }

    function canvasToBlob(canvas, type, quality) {
        return new Promise(function (resolve, reject) {
            canvas.toBlob(
                function (b) {
                    if (b) resolve(b);
                    else reject(new Error('無法產生圖片'));
                },
                type || 'image/jpeg',
                quality == null ? 0.92 : quality
            );
        });
    }

    function flattenCharSvgs(pageEl) {
        var inners = pageEl.querySelectorAll('.cell-inner--hong');
        var backups = [];
        var windowed = !!(preview && preview.classList.contains('preview--windowed'));
        for (var i = 0; i < inners.length; i++) {
            var el = inners[i];
            var svg = el.querySelector('svg');
            if (!svg) continue;
            var text = svg.querySelector('text');
            if (!text) continue;
            backups.push({
                el: el,
                html: el.innerHTML,
                className: el.className,
                color: el.style.color,
                opacity: el.style.opacity,
                fontSize: el.style.fontSize
            });
            var fill = text.getAttribute('fill');
            var stroke = text.getAttribute('stroke');
            if (windowed) {
                /* 窗形格子的字要與預覽同大，才不會頂到窗框 */
                var vbW = svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal.width : 0;
                var units = parseFloat(text.getAttribute('font-size'));
                var box = Math.min(el.clientWidth, el.clientHeight);
                var k = el.classList.contains('stroke-worksheet-char') ? strokeShapeScale : 1;
                if (vbW && units && box) el.style.fontSize = svgNum(units / vbW * k * box) + 'px';
            }
            el.className = 'cell-inner';
            el.textContent = text.textContent || '';
            if (fill && fill !== 'none' && fill !== 'currentColor') {
                el.style.color = fill;
                if (text.getAttribute('fill-opacity')) {
                    el.style.opacity = text.getAttribute('fill-opacity');
                }
            } else if (fill === 'none' && stroke && stroke !== 'none') {
                el.style.color = stroke;
                if (text.getAttribute('stroke-opacity')) {
                    el.style.opacity = text.getAttribute('stroke-opacity');
                }
            }
        }
        return function restore() {
            for (var j = 0; j < backups.length; j++) {
                backups[j].el.className = backups[j].className;
                backups[j].el.innerHTML = backups[j].html;
                backups[j].el.style.color = backups[j].color;
                backups[j].el.style.opacity = backups[j].opacity;
                backups[j].el.style.fontSize = backups[j].fontSize;
            }
        };
    }

    var colorResolveProbe = null;
    var colorResolveCache = {};

    function resolveModernColor(value) {
        if (!value) return value;
        if (colorResolveCache[value]) return colorResolveCache[value];
        if (!colorResolveProbe) {
            colorResolveProbe = document.createElement('span');
            colorResolveProbe.setAttribute('aria-hidden', 'true');
            colorResolveProbe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;pointer-events:none;';
            document.body.appendChild(colorResolveProbe);
        }
        colorResolveProbe.style.color = '';
        try {
            colorResolveProbe.style.color = value;
        } catch (_) {
            colorResolveCache[value] = '#333333';
            return colorResolveCache[value];
        }
        var resolved = window.getComputedStyle(colorResolveProbe).color;
        if (!resolved || /oklch|oklab|color-mix/i.test(resolved)) {
            resolved = '#333333';
        }
        colorResolveCache[value] = resolved;
        return resolved;
    }

    function sanitizeCssColorValue(value) {
        if (!value || !/oklch|oklab|color-mix/i.test(value)) return value;
        var whole = resolveModernColor(value);
        if (whole && !/oklch|oklab|color-mix/i.test(whole)) return whole;
        return value
            .replace(/oklch\((?:[^)(]+|\([^)(]*\))*\)/gi, function (m) {
                return resolveModernColor(m);
            })
            .replace(/color-mix\((?:[^)(]+|\([^)(]*\))*\)/gi, function (m) {
                return resolveModernColor(m);
            });
    }

    function sanitizeStyleDeclaration(style) {
        if (!style) return;
        for (var i = style.length - 1; i >= 0; i--) {
            var prop = style.item(i);
            var val = style.getPropertyValue(prop);
            if (!val || !/oklch|oklab|color-mix/i.test(val)) continue;
            style.setProperty(prop, sanitizeCssColorValue(val), style.getPropertyPriority(prop));
        }
    }

    function sanitizeStyleSheet(sheet) {
        var rules;
        try {
            rules = sheet.cssRules || sheet.rules;
        } catch (_) {
            return;
        }
        if (!rules) return;
        for (var i = 0; i < rules.length; i++) {
            var rule = rules[i];
            if (rule.style) sanitizeStyleDeclaration(rule.style);
            if (rule.cssRules) sanitizeStyleSheet(rule);
        }
    }

    function sanitizeClonedDocument(clonedDoc) {
        var sheets = clonedDoc.styleSheets;
        for (var i = 0; i < sheets.length; i++) {
            sanitizeStyleSheet(sheets[i]);
        }
        var els = clonedDoc.querySelectorAll('*');
        for (var j = 0; j < els.length; j++) {
            if (els[j].style && els[j].style.length) {
                sanitizeStyleDeclaration(els[j].style);
            }
        }
        if (clonedDoc.documentElement && clonedDoc.documentElement.style) {
            sanitizeStyleDeclaration(clonedDoc.documentElement.style);
        }
    }

    function withTimeout(promise, ms, label) {
        return Promise.race([
            promise,
            new Promise(function (_, reject) {
                setTimeout(function () {
                    reject(new Error(label || '處理逾時'));
                }, ms);
            })
        ]);
    }

    async function rasterizePage(pageEl, paper) {
        var w = Math.max(1, pageEl.offsetWidth || pageEl.scrollWidth);
        var h = Math.max(1, pageEl.offsetHeight || pageEl.scrollHeight);
        return withTimeout(
            window.html2canvas(pageEl, {
                scale: 2,
                useCORS: true,
                allowTaint: false,
                backgroundColor: paper,
                width: w,
                height: h,
                windowWidth: w,
                windowHeight: h,
                logging: false,
                imageTimeout: 4000,
                foreignObjectRendering: false,
                onclone: function (clonedDoc, clonedEl) {
                    sanitizeClonedDocument(clonedDoc);
                    prepareClonedPage(clonedDoc, clonedEl, pageEl, paper);
                }
            }),
            20000,
            '畫面擷取逾時，請再試一次'
        );
    }

    function waitForPageImages(pageEl) {
        var imgs = pageEl.querySelectorAll('img');
        var pending = [];
        for (var i = 0; i < imgs.length; i++) {
            (function (img) {
                if (img.complete && img.naturalWidth) return;
                pending.push(new Promise(function (resolve) {
                    img.addEventListener('load', resolve, { once: true });
                    img.addEventListener('error', resolve, { once: true });
                }));
            })(imgs[i]);
        }
        return pending.length ? Promise.all(pending) : Promise.resolve();
    }

    async function capturePageElements(pageEls, scale, type) {
        var blobs = [];
        var paper = getExportFill();
        if (document.fonts && document.fonts.ready) {
            try { await document.fonts.ready; } catch (_) {}
        }
        if (preview) preview.classList.add('preview--exporting');
        await yieldUi();
        try {
            for (var i = 0; i < pageEls.length; i++) {
                setStatus('繪製第 ' + (i + 1) + ' 頁…');
                var pageEl = pageEls[i];
                await waitForPageImages(pageEl);
                var restore = flattenCharSvgs(pageEl);
                try {
                    var canvas = await rasterizePage(pageEl, paper);
                    blobs.push(await canvasToBlob(paintOpaqueCanvas(canvas, paper), type || 'image/png'));
                } finally {
                    restore();
                }
            }
        } finally {
            if (preview) preview.classList.remove('preview--exporting');
        }
        return blobs;
    }

    async function onPng() {
        if (!window.html2canvas) {
            setStatus('缺少 html2canvas，無法匯出 PNG');
            return;
        }
        var pages = preview.querySelectorAll('.page');
        if (!pages.length) {
            setStatus('沒有可匯出的內容');
            return;
        }
        btnPng.disabled = true;
        try {
            var blobs = await capturePageElements(pages, 1.5, 'image/png');
            if (blobs.length === 1) {
                downloadBlob('字帖.png', blobs[0]);
            } else {
                for (var i = 0; i < blobs.length; i++) {
                    downloadBlob('字帖-' + (i + 1) + '.png', blobs[i]);
                }
            }
            setStatus('已下載 PNG（' + blobs.length + ' 個檔案）');
        } catch (e) {
            setStatus('PNG 失敗：' + (e.message || String(e)));
        } finally {
            btnPng.disabled = false;
        }
    }

    function getPdfPaper() {
        if (preview && preview.classList.contains('preview--a4l')) {
            return { format: 'a4', orientation: 'l', w: 297, h: 210 };
        }
        return { format: 'a4', orientation: 'p', w: 210, h: 297 };
    }

    function revokePendingPdf() {
        if (!pendingPdf) return;
        if (pendingPdf.previewUrls) {
            for (var i = 0; i < pendingPdf.previewUrls.length; i++) {
                URL.revokeObjectURL(pendingPdf.previewUrls[i]);
            }
        }
        pendingPdf = null;
    }

    function closePdfPreview() {
        if (pdfModalBusy) return;
        pdfModalCanAct = false;
        if (pdfPreviewModal) {
            pdfPreviewModal.classList.remove('is-open');
            pdfPreviewModal.hidden = true;
        }
        document.body.classList.remove('pdf-modal-open');
        if (pdfPreviewPages) pdfPreviewPages.innerHTML = '';
        revokePendingPdf();
        if (pdfPreviewDownload) {
            pdfPreviewDownload.disabled = false;
            pdfPreviewDownload.textContent = '確認下載';
        }
        if (pdfPreviewCancel) pdfPreviewCancel.disabled = false;
    }

    function openPdfPreview(pageCount) {
        pdfModalCanAct = false;
        if (pdfPreviewSub) {
            pdfPreviewSub.textContent = '共 ' + pageCount + ' 頁 · 看過之後再按確認下載';
        }
        if (pdfPreviewModal) {
            pdfPreviewModal.hidden = false;
            requestAnimationFrame(function () {
                pdfPreviewModal.classList.add('is-open');
            });
        }
        document.body.classList.add('pdf-modal-open');
        var dialog = pdfPreviewModal && pdfPreviewModal.querySelector('.pdf-modal-dialog');
        if (dialog) dialog.focus();
        setTimeout(function () {
            pdfModalCanAct = true;
        }, 450);
    }

    function blobToDataUrl(blob) {
        return new Promise(function (resolve, reject) {
            var reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = function () { reject(new Error('圖片讀取失敗')); };
            reader.readAsDataURL(blob);
        });
    }

    function loadImage(src) {
        return new Promise(function (resolve, reject) {
            var image = new Image();
            image.onload = function () { resolve(image); };
            image.onerror = function () { reject(new Error('圖片讀取失敗')); };
            image.src = src;
        });
    }

    function sheetWrapClass(paper, fillSheet) {
        var cls = 'pdf-preview-sheet-wrap';
        if (fillSheet) cls += ' is-cover';
        if (paper.orientation === 'l') cls += ' is-landscape';
        return cls;
    }

    async function buildPdfBlob(pageBlobs, paper, fillSheet) {
        var jsPDF = window.jspdf.jsPDF;
        var pdf = null;
        for (var i = 0; i < pageBlobs.length; i++) {
            var dataUrl = await blobToDataUrl(pageBlobs[i]);
            if (!pdf) {
                pdf = new jsPDF({
                    orientation: paper.orientation,
                    unit: 'mm',
                    format: paper.format,
                    compress: true
                });
            } else {
                pdf.addPage(paper.format, paper.orientation);
            }
            var wMm = paper.w;
            var hMm = paper.h;
            pdf.setPage(pdf.internal.getCurrentPageInfo().pageNumber);
            pdf.setFillColor(255, 255, 255);
            pdf.rect(0, 0, wMm, hMm, 'F');
            if (fillSheet) {
                pdf.addImage(dataUrl, 'PNG', 0, 0, wMm, hMm);
            } else {
                var img = await loadImage(dataUrl);
                var drawW = wMm;
                var drawH = wMm * (img.naturalHeight / Math.max(1, img.naturalWidth));
                if (drawH > hMm) {
                    var fit = hMm / drawH;
                    drawW *= fit;
                    drawH = hMm;
                }
                pdf.addImage(dataUrl, 'PNG', 0, 0, drawW, drawH);
            }
        }
        return pdf.output('blob');
    }

    async function onPdf() {
        if (!window.html2canvas || !window.jspdf || !window.jspdf.jsPDF) {
            setStatus('缺少 html2canvas 或 jsPDF');
            return;
        }
        var jsPDF = window.jspdf.jsPDF;
        var pages = preview.querySelectorAll('.page');
        if (!pages.length) {
            setStatus('沒有可匯出的內容');
            return;
        }
        var oldLabel = pdfButtons.length ? pdfButtons[0].textContent : '下載 PDF';
        pdfButtons.forEach(function (btn) {
            btn.disabled = true;
            btn.textContent = '產生 PDF 中…';
        });
        try {
            await yieldUi();
            var blobs = await capturePageElements(pages, 1, 'image/png');
            var fillSheet = preview && preview.classList.contains('preview--bg-sheet');
            var paper = getPdfPaper();
            var previewUrls = [];
            for (var i = 0; i < blobs.length; i++) {
                previewUrls.push(URL.createObjectURL(blobs[i]));
            }
            revokePendingPdf();
            pendingPdf = {
                pageBlobs: blobs,
                paper: paper,
                fillSheet: fillSheet,
                previewUrls: previewUrls
            };
            if (pdfPreviewPages) {
                pdfPreviewPages.innerHTML = '';
                for (var p = 0; p < previewUrls.length; p++) {
                    var wrap = document.createElement('div');
                    wrap.className = sheetWrapClass(paper, fillSheet);
                    var sheet = document.createElement('img');
                    sheet.className = 'pdf-preview-sheet';
                    sheet.src = previewUrls[p];
                    sheet.alt = '第 ' + (p + 1) + ' 頁';
                    wrap.appendChild(sheet);
                    pdfPreviewPages.appendChild(wrap);
                }
            }
            openPdfPreview(blobs.length);
            setStatus('已開啟預覽（' + blobs.length + ' 頁），確認後才會下載');
        } catch (e) {
            window.alert('PDF 下載失敗：' + (e.message || String(e)));
            setStatus('PDF 失敗：' + (e.message || String(e)));
        } finally {
            pdfButtons.forEach(function (btn) {
                btn.textContent = oldLabel;
                btn.disabled = false;
            });
        }
    }

    function onPrint() {
        window.print();
    }

    /* ---- 設定記憶 ---- */
    function saveSettings() {
        settings.text = textInput ? textInput.value : '';
        settings.strokeChars = autoStrokeChars ? autoStrokeChars.value : '';
        settings.font = fontPreset ? fontPreset.value : '';
        settings.style = copyStyle ? copyStyle.value : '';
        settings.size = fontSize ? fontSize.value : '';
        settings.grid = gridType ? gridType.value : '';
        settings.shape = cellShape ? cellShape.value : '';
        settings.pageShape = pageShape ? pageShape.value : '';
        settings.layout = layoutDirection ? layoutDirection.value : '';
        settings.paper = pageSize ? pageSize.value : '';
        settings.bg = currentBg === 'upload' ? 'none' : currentBg;
        settings.mode = currentMode;
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_) {}
    }

    function setSelectIfValid(el, value) {
        if (!el || value == null || value === '') return;
        for (var i = 0; i < el.options.length; i++) {
            if (el.options[i].value === value) {
                el.value = value;
                return;
            }
        }
    }

    function restoreSettings() {
        if (textInput && typeof settings.text === 'string' &&
            settings.text.replace(/\r/g, '') !== textInput.placeholder) {
            textInput.value = settings.text;
        }
        if (autoStrokeChars && typeof settings.strokeChars === 'string') autoStrokeChars.value = settings.strokeChars;
        setSelectIfValid(fontPreset, settings.font);
        setSelectIfValid(copyStyle, settings.style);
        setSelectIfValid(gridType, settings.grid);
        setSelectIfValid(cellShape, settings.shape);
        if (settings.pageShape === 'fan' || settings.pageShape === 'hexagon') settings.pageShape = 'rect';
        setSelectIfValid(pageShape, settings.pageShape);
        setSelectIfValid(layoutDirection, settings.layout);
        setSelectIfValid(pageSize, settings.paper);
        var size = parseInt(settings.size, 10);
        if (fontSize && Number.isFinite(size)) fontSize.value = String(Math.max(18, Math.min(72, size)));
        if (settings.bg === 'lotus') settings.bg = 'waterlily';
        if (settings.bg && PHOTO_BGS[settings.bg]) currentBg = settings.bg;
    }

    function syncFontUi() {
        if (fontSizeValue && fontSize) fontSizeValue.textContent = fontSize.value;
    }

    function onSettingChange() {
        syncFontUi();
        scheduleRender();
        saveSettings();
    }

    [fontPreset, gridType, cellShape, pageShape, layoutDirection, copyStyle, fontSize, pageSize].forEach(function (el) {
        if (!el) return;
        el.addEventListener('input', onSettingChange);
        el.addEventListener('change', onSettingChange);
    });
    if (pageSize) {
        pageSize.addEventListener('change', function () {
            applyZoom();
            applyAllPageFrames();
        });
    }
    if (textInput) {
        textInput.addEventListener('input', function () {
            scheduleRender();
            saveSettings();
        });
    }
    if (autoStrokeChars) {
        autoStrokeChars.addEventListener('input', function () {
            scheduleStrokeBuild();
            saveSettings();
        });
    }
    pdfButtons.forEach(function (btn) {
        btn.addEventListener('click', function () { onPdf(); });
    });
    if (pdfPreviewClose) pdfPreviewClose.addEventListener('click', function () { closePdfPreview(); });
    if (pdfPreviewCancel) pdfPreviewCancel.addEventListener('click', function () { closePdfPreview(); });
    if (pdfPreviewDownload) {
        pdfPreviewDownload.addEventListener('click', async function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (!pdfModalCanAct || pdfModalBusy || !pendingPdf || !pendingPdf.pageBlobs) return;
            pdfModalBusy = true;
            pdfPreviewDownload.disabled = true;
            pdfPreviewDownload.textContent = '下載中…';
            if (pdfPreviewCancel) pdfPreviewCancel.disabled = true;
            try {
                var blob = await buildPdfBlob(pendingPdf.pageBlobs, pendingPdf.paper, pendingPdf.fillSheet);
                downloadBlob('字帖.pdf', blob);
                setStatus('已下載 PDF');
                pdfModalBusy = false;
                closePdfPreview();
            } catch (err) {
                window.alert('PDF 下載失敗：' + (err.message || String(err)));
                setStatus('PDF 失敗：' + (err.message || String(err)));
                pdfPreviewDownload.disabled = false;
                pdfPreviewDownload.textContent = '確認下載';
                if (pdfPreviewCancel) pdfPreviewCancel.disabled = false;
            } finally {
                pdfModalBusy = false;
            }
        });
    }
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape') return;
        if (pdfPreviewModal && !pdfPreviewModal.hidden) {
            if (!pdfModalCanAct) return;
            e.preventDefault();
            closePdfPreview();
            return;
        }
        if (panel && panel.classList.contains('is-open')) closePanelSheet();
    });
    /* ---- 字帖背景 ---- */
    function selectBg(value) {
        if (value === 'upload' && !uploadedBgUrl) value = 'none';
        currentBg = value;
        bgTiles.forEach(function (tile) {
            var on = tile.getAttribute('data-bg') === value;
            tile.classList.toggle('is-selected', on);
            tile.setAttribute('aria-checked', on ? 'true' : 'false');
        });
    }

    function clearUploadedBg() {
        if (uploadedBgUrl) {
            URL.revokeObjectURL(uploadedBgUrl);
            uploadedBgUrl = '';
        }
        if (bgImageInput) bgImageInput.value = '';
        if (btnBgImageClear) btnBgImageClear.hidden = true;
        if (bgUploadThumb) {
            bgUploadThumb.style.backgroundImage = '';
            bgUploadThumb.classList.remove('has-image');
        }
        if (currentBg === 'upload') selectBg('none');
        renderNow();
        saveSettings();
    }

    bgTiles.forEach(function (tile) {
        tile.addEventListener('click', function () {
            var value = tile.getAttribute('data-bg');
            if (value === 'upload' && !uploadedBgUrl) {
                if (bgImageInput) bgImageInput.click();
                return;
            }
            selectBg(value);
            renderNow();
            saveSettings();
        });
    });

    if (btnBgImageUpload && bgImageInput) {
        bgImageInput.addEventListener('change', function () {
            var file = bgImageInput.files && bgImageInput.files[0];
            if (!file) return;
            if (!/^image\//.test(file.type)) {
                window.alert('請選擇圖片檔');
                bgImageInput.value = '';
                return;
            }
            if (file.size > 20 * 1024 * 1024) {
                window.alert('圖片請小於 20MB');
                bgImageInput.value = '';
                return;
            }
            btnBgImageUpload.disabled = true;
            prepareUploadBg(file)
                .then(function (url) {
                    if (uploadedBgUrl) URL.revokeObjectURL(uploadedBgUrl);
                    uploadedBgUrl = url;
                    if (btnBgImageClear) btnBgImageClear.hidden = false;
                    if (bgUploadThumb) {
                        bgUploadThumb.style.backgroundImage = 'url("' + url + '")';
                        bgUploadThumb.classList.add('has-image');
                    }
                    selectBg('upload');
                    renderNow();
                })
                .catch(function (e) {
                    window.alert('背景圖處理失敗：' + (e.message || String(e)));
                    bgImageInput.value = '';
                })
                .then(function () {
                    btnBgImageUpload.disabled = false;
                });
        });
    }
    if (btnBgImageClear) btnBgImageClear.addEventListener('click', clearUploadedBg);

    var resizeTimer = null;
    window.addEventListener('resize', function () {
        if (resizeTimer) cancelAnimationFrame(resizeTimer);
        resizeTimer = requestAnimationFrame(function () {
            applyZoom();
            applyAllPageFrames();
        });
    });
    window.addEventListener('scroll', updatePetalZones, { passive: true });

    /* ---- 手機版設定面板 ---- */
    function openPanelSheet() {
        if (!panel) return;
        panel.classList.add('is-open');
        if (panelBackdrop) panelBackdrop.hidden = false;
    }

    function closePanelSheet() {
        if (!panel) return;
        panel.classList.remove('is-open');
        if (panelBackdrop) panelBackdrop.hidden = true;
    }

    if (btnPanelOpen) btnPanelOpen.addEventListener('click', openPanelSheet);
    if (btnPanelClose) btnPanelClose.addEventListener('click', closePanelSheet);
    if (panelBackdrop) panelBackdrop.addEventListener('click', closePanelSheet);

    /* ---- 字帖／筆順字帖 分頁 ---- */
    var modeTabs = document.querySelectorAll('.mode-tab');
    function activateMode(tab, silent) {
        modeTabs.forEach(function (item) {
            var selected = item === tab;
            item.classList.toggle('is-active', selected);
            item.setAttribute('aria-selected', selected ? 'true' : 'false');
            item.tabIndex = selected ? 0 : -1;
            var tabPanel = document.getElementById(item.getAttribute('aria-controls'));
            if (tabPanel) tabPanel.hidden = !selected;
        });
        currentMode = tab && tab.id === 'tabStroke' ? 'stroke' : 'free';
        if (silent) return;
        saveSettings();
        if (currentMode === 'stroke' && !strokePathLayout) {
            onAutoStrokeFromChars();
            return;
        }
        renderNow();
    }
    modeTabs.forEach(function (tab, index) {
        tab.addEventListener('click', function () {
            activateMode(tab);
        });
        tab.addEventListener('keydown', function (e) {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            e.preventDefault();
            var next = e.key === 'ArrowRight' ? index + 1 : index - 1;
            if (next < 0) next = modeTabs.length - 1;
            if (next >= modeTabs.length) next = 0;
            activateMode(modeTabs[next]);
            modeTabs[next].focus();
        });
    });

    restoreSettings();
    syncFontUi();
    selectBg(currentBg);
    if (settings.mode === 'stroke') {
        activateMode(document.getElementById('tabStroke'), true);
        onAutoStrokeFromChars();
    }
    appReady = true;
    renderNow();
    whenBrushFontReady(function () {
        renderNow();
    });
})();
