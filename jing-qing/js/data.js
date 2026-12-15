(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.JingQingData = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var CARDS = {
    shu: { w: "術", py: "shù", mean: "本領、學問、劍術", note: "課本有「劍術」與「治國之術」兩種講法，兩說並列，可在譯牆討論" },
    shui: { w: "說", say: "稅", py: "shuì", mean: "遊說、勸說君主", note: "破音字；不是「說話」" },
    yong: { w: "用", py: "yòng", mean: "任用", note: "常見誤譯「不用劍」：不用的是人，不是東西" },
    nang: { w: "曩者", py: "nǎng zhě", mean: "剛才、先前", note: "時間詞，不是「那個人」" },
    chen: { w: "稱", say: "趁", py: "chèn", mean: "相稱、合意", note: "破音字；不是「稱呼」" },
    mu: { w: "目", py: "mù", mean: "瞪、用眼睛示意", note: "名詞作動詞；譯成「看一眼」語氣太輕" },
    mushe: { w: "目攝", py: "mù shè", mean: "用目光震懾", note: "蓋聶自己的解釋：是我用眼睛把他壓走的" },
    mo: { w: "嘿", say: "默", py: "mò", mean: "通「默」，不出聲", note: "通假字；不是笑聲" },
    sui: { w: "遂", py: "suì", mean: "於是、就", note: "連詞" },
    fu: { w: "復", py: "fù", mean: "再", note: "副詞；「不復會」＝不再見面" },
    hui: { w: "會", py: "huì", mean: "見面", note: "不是「會不會」" },
    zhi: { w: "之（之燕）", py: "zhī", mean: "到、往", note: "動詞；和「謂之」的代詞「之」不同，同一句出現兩次" },
    weizhi: { w: "謂之", py: "wèi zhī", mean: "稱他為", note: "「之」是代詞，指荊軻" },
    qing: { w: "卿", py: "qīng", mean: "對人的敬稱", note: "不是官名；慶卿、荊卿是兩地對同一個人的叫法" },
    yier: { w: "已而", py: "yǐ ér", mean: "不久、隨後", note: "時間詞；笑和哭之間只隔這兩個字" },
    xiang: { w: "相", py: "xiāng", mean: "互相", note: "兩人對著哭，不是一人哭" },
    pang: { w: "旁若無人", py: "páng ruò wú rén", mean: "好像旁邊沒有人", note: "本句是「顧不上旁人」，不是「目中無人」" },
    suiran: { w: "雖…然", py: "suī…rán", mean: "雖然……但是", note: "轉折句式，兩半都要譯出" },
    jiuren: { w: "酒人", py: "jiǔ rén", mean: "酒徒、愛喝酒的人", note: "不是賣酒的人" },
    chenshen: { w: "沈深", say: "沉深", py: "chén shēn", mean: "深沉穩重", note: "「沈」讀 chén，同「沉」" },
    haoshu: { w: "好書", say: "耗書", py: "hào shū", mean: "喜歡讀書", note: "「好」讀 hào，動詞" },
    zhidao: { w: "知", py: "zhī", mean: "知道、看出", note: "田光看出來的，不是聽來的" },
    qi: { w: "其", py: "qí", mean: "他（指荊軻）", note: "代詞" },
    yongren: { w: "庸人", py: "yōng rén", mean: "平凡的人", note: "不是「笨人」；田光看重的是他不尋常" }
  };

  var EMPTY = ["小司馬", "空白的，我聽不見。你寫一句。"];
  var COPY = ["小司馬", "這還是原文。用你自己的話說。"];

  var stations = [
    {
      id: "wei",
      order: 1,
      name: "衛宮",
      region: "衛・濮陽",
      map: { x: 47, y: 79 },
      today: "今河南濮陽",
      coins: 2,
      bg: "衛國是小國，都城在濮陽，靠近黃河。荊軻生活在戰國末年，秦國正一步步吞併六國；不用荊軻的衛元君，後來連宗族都被秦遷走。",
      age: 28,
      ageLabel: "約二十八歲",
      portrait: "images/jk-28.webp",
      outfit: "淺青士人深衣，腰懸玉佩，手持竹簡，劍在左腰",
      mood: "有本事，想被用",
      scene: "images/scene-wei.webp",
      scene2: "images/scene-wei-2.webp",
      memory: true,
      speaker: "衛元君",
      context: "荊軻者，衛人也。其先乃齊人，徙於衛，衛人謂之慶卿。",
      original: "以術說衛元君，衛元君不用。",
      reading: "以術稅衛元君，衛元君不用。",
      reference: "他憑著自己的本領（學問、劍術）去遊說衛元君，衛元君沒有任用他。",
      keypoints: "遊說、不任用",
      after: "其後秦伐魏，置東郡，徙衛元君之支屬於野王。",
      afterNote: "不用他的那個衛，後來連宗族都被秦遷到野王。這條路回不去了。",
      cards: ["shu", "shui", "yong"],
      glow: [["術", "shu"], ["說", "shui"], ["不用", "yong"]],
      comic: {
        chapter: "第一格・衛宮進言",
        narration: "濮陽衛宮大殿。荊軻捧簡佩劍進見，衛元君卻轉身別過臉去。",
        sfx: "揮袖不納！",
        bubbleSpeaker: "旁白",
        bubbleType: "narration",
        bubblePos: "pos-tr",
        afterCaption: "大殿空空，竹簡散落。衛元君轉身入屏，這條仕途關上了。",
        findPrompt: "這格漫畫對應《史記》哪一句？先從原卷點出原句！",
        fillPrompt: "把找到的原句翻成白話，填進這格漫畫旁白！",
        placeholder: "填入漫畫白話翻譯（例：他憑著本領去勸說衛元君……）",
        clauses: [
          "荊軻者，衛人也",
          "其先乃齊人，徙於衛",
          "衛人謂之慶卿",
          "以術說衛元君，衛元君不用"
        ],
        answer: 3,
        wrongHint: "看看畫面：荊軻正在大殿上遊說國君，對方沒有用他。找寫到「衛元君」的那一句！"
      },
      game: {
        type: "pitch",
        prompt: "替荊軻挑一套說詞，去見衛元君。",
        options: [
          { t: "以劍術說", r: "你講劍。衛元君看了一眼你的劍，轉身。" },
          { t: "以治國之術說", r: "你講治國。衛元君聽了一半，揮手。" },
          { t: "以合縱抗秦說", r: "你講秦的威脅。衛元君皺眉，起身走進屏風後。" }
        ],
        outro: "三套說詞，結局都一樣。史書只寫了四個字：衛元君不用。"
      },
      hints: [
        "「說」在這裡不讀聊天。讀 shuì，是去勸、去說服。",
        "你把本領拿去見國君。國君沒有把你留下。",
        "前半：他用本領去遊說衛元君。後半寫國君的決定。"
      ],
      replies: {
        empty: EMPTY,
        copy: COPY,
        persuade: ["小司馬", "「說」不是聊天。是遊說，是去勸他用你。"],
        employ: ["衛元君", "「不用」是不任用你。不是把劍放回盒子。"],
        sword: ["小司馬", "他把劍留著。不用的是這個人。"]
      },
      traps: [{ id: "sword", re: /不用劍|沒有用劍|不用這把/, unless: /任用|遊說|勸說|說服|留下/ }],
      senses: [
        { id: "persuade", re: /遊說|勸說|說服|進言|勸/ },
        { id: "employ", re: /不任用|沒有任用|沒任用|不肯用|不用他|沒有用他|不用你|不採用|不採納|不接受|不重用|不錄用|拒絕|不聽他|沒聽他|沒有聽|不聽|沒有理他|不給他官|不願意用|不想用|沒有留下|不留他|沒留他|不肯留|不留用|棄用|沒有接受/ }
      ]
    },
    {
      id: "yuci",
      order: 2,
      name: "榆次劍室",
      region: "趙・榆次",
      map: { x: 18, y: 41 },
      today: "今山西晉中",
      coins: 3,
      bg: "榆次在太行山以西，屬趙國。蓋聶是當時有名的劍客。「論劍」就是談論劍術，切磋高下。",
      age: 30,
      ageLabel: "約三十歲",
      portrait: "images/jk-30.webp",
      outfit: "褐色短褐、綁腿草鞋，背上斗笠，遊歷的劍客",
      mood: "受辱，對方把「走」說成「怕」",
      scene: "images/scene-yuci.webp",
      scene2: "images/scene-yuci-gone.webp",
      memory: true,
      speaker: "蓋聶",
      context: "荊軻嘗游過榆次，與蓋聶論劍，蓋聶怒而目之。",
      original: "曩者吾與論劍有不稱者，吾目之。",
      reading: "曩者吾與論劍有不趁者，吾目之。",
      pov: { step: "game", text: "他的眼睛壓過來，像要把我釘在原地。我不能先移開……可是，為了一場論劍，值得拔劍嗎？" },
      reference: "（蓋聶說）剛才我和他談論劍術，他有說得不合我意的地方，我就瞪了他一眼。",
      keypoints: "剛才、不合意、瞪",
      after: "使使往之主人，荊卿則已駕而去榆次矣。使者還報，蓋聶曰：「固去也，吾曩者目攝之！」",
      afterNote: "史書留兩種說法：蓋聶說是他用眼睛把人壓走的；荊軻的動作只有一個：上車。",
      cards: ["nang", "chen", "mu"],
      bonusCard: "mushe",
      glow: [["曩者", "nang"], ["稱", "chen"], ["目", "mu"]],
      comic: {
        chapter: "第二格・榆次怒目",
        narration: "太行山以西，榆次劍室。論劍未畢，蓋聶雙目如電逼視荊軻。",
        sfx: "怒目相逼！",
        bubbleSpeaker: "蓋聶",
        bubbleType: "shout",
        bubblePos: "pos-tr",
        afterCaption: "待使者再尋，人已登車遠去，只餘車塵滾滾。",
        findPrompt: "蓋聶事後冷冷開口解釋——從原卷找出他自己說的那一句！",
        fillPrompt: "替蓋聶填上這句冷笑台詞的白話翻譯！",
        placeholder: "填入蓋聶的漫畫台詞（例：剛才我跟他談論劍術……）",
        clauses: [
          "荊軻嘗游過榆次",
          "與蓋聶論劍，蓋聶怒而目之",
          "荊軻出，人或言復召荊卿",
          "曩者吾與論劍有不稱者，吾目之"
        ],
        answer: 3,
        wrongHint: "這格是蓋聶「自己開口說的話」，找帶著「吾」字的那一句！"
      },
      game: { type: "stare", prompt: "蓋聶怒而目之。按住「迎著他的眼睛」，別先移開。" },
      choice: {
        pin: "荊軻出。",
        prompt: "譯通了。這時荊軻做了什麼？",
        options: [
          { t: "以劍相向", real: false, r: "這會變成鬥毆。列傳不是這樣寫他的。" },
          { t: "大聲分辯", real: false, r: "圍觀的人只記得爭吵。蓋聶更覺得「不稱」。" },
          { t: "登車離去", real: true, r: "使者再到，屋已空。荊卿已駕而去榆次矣。" }
        ]
      },
      hints: [
        "「目」是瞪，不是看一眼。「不稱」是不中他的意、看不上。",
        "論劍的時候，你有地方讓他不滿意。他用眼睛壓你。",
        "前半：剛才論劍，有他看不上的地方。後半寫他的眼睛做了什麼。"
      ],
      replies: {
        empty: EMPTY,
        copy: ["小司馬", "這還是他的原文。用你自己的話說。"],
        glance: ["蓋聶", "看一眼？你再看我的眼睛。"],
        glare: ["蓋聶", "看一看，和我這樣看你，不是一回事。"],
        time: ["小司馬", "「曩者」是剛才、先前。他在說剛剛那一輪。"],
        dislike: ["小司馬", "「不稱」不是普通的不同意。是不中他的意，他看不上。"]
      },
      traps: [{ id: "glance", re: /看.{0,2}一眼|瞧.{0,2}一眼|看了看|看一看/, unless: /瞪|怒視|怒目/ }],
      senses: [
        { id: "time", re: /剛才|方才|先前|此前|以前|剛剛|適才|那時|早先|之前/ },
        { id: "dislike", re: /不中意|看不上|不合意|不滿意|不稱心|不順眼|瞧不上|看不慣|不喜歡|不同意|不中他的意|不如他的意|不合他意|不對他的意|不合我意|不中我意|不合我的意/ },
        { id: "glare", re: /瞪|怒視|怒目|狠盯|瞪眼|狠狠地看|狠狠看|用眼睛壓|眼睛瞪/ }
      ]
    },
    {
      id: "handan",
      order: 3,
      name: "邯鄲博舍",
      region: "趙・邯鄲",
      map: { x: 57, y: 55 },
      today: "今河北邯鄲",
      coins: 2,
      bg: "邯鄲是趙國都城，在太行山東麓，很繁華。「博」是一種擲骰走棋的遊戲，「爭道」是兩人的棋子搶同一條路。魯句踐是邯鄲的游俠。",
      age: 32,
      ageLabel: "約三十二歲",
      portrait: "images/jk-32.webp",
      outfit: "舊靛藍長袍、風塵半披風，留起短鬚，手裡還捏著博棋",
      mood: "再一次當眾被辱，仍不還口",
      scene: "images/scene-handan.webp",
      scene2: "images/scene-handan-2.webp",
      memory: true,
      speaker: "魯句踐",
      context: "荊軻游於邯鄲，魯句踐與荊軻博，爭道，魯句踐怒而叱之。",
      original: "荊軻嘿而逃去，遂不復會。",
      reading: "荊軻默而逃去，遂不復會。",
      pov: { step: "choice", text: "棋子還捏在指間。他罵得整條街都聽見了，人人在等我還口。忍，還是不忍？" },
      reference: "荊軻默不作聲地走了，從此就不再和他見面。",
      keypoints: "不作聲、離開、不再見面",
      afterNote: "通關的不是一句妙語，是沉默地離開。",
      cards: ["mo", "sui", "fu", "hui"],
      glow: [["嘿", "mo"], ["遂", "sui"], ["復", "fu"], ["會", "hui"]],
      comic: {
        chapter: "第三格・博局拂衣",
        narration: "趙都邯鄲博舍。棋路相爭，魯句踐拍案怒叱，全街圍觀。",
        sfx: "拍案大叱！",
        bubbleSpeaker: "旁白",
        bubbleType: "narration",
        bubblePos: "pos-tr",
        afterCaption: "空凳殘局留在博舍，巷口揚塵裡早已不見荊軻身影。",
        findPrompt: "當眾被罵，荊軻怎麼反應？先從原卷找出對應原句！",
        fillPrompt: "替這格漫畫填上荊軻退場的白話旁白！",
        placeholder: "填入漫畫白話翻譯（例：荊軻不出聲就走了……）",
        clauses: [
          "荊軻游於邯鄲",
          "魯句踐與荊軻博，爭道",
          "魯句踐怒而叱之",
          "荊軻嘿而逃去，遂不復會"
        ],
        answer: 3,
        wrongHint: "畫面重點是「荊軻被罵之後怎麼離開」，找寫荊軻反應的那一句！"
      },
      choiceFirst: true,
      choice: {
        pin: "魯句踐怒而叱之。",
        prompt: "兩枚棋子擠在同一條路上。魯句踐拍桌大罵。荊軻怎麼做？",
        options: [
          { t: "荊軻怒而還叱", real: false, r: "他一還口，街上只剩這場罵。線索不出現。" },
          { t: "荊軻辯曰：道當屬我", real: false, r: "解釋越多，圍觀的人笑得越大。" },
          { t: "荊軻嘿而逃去", real: true, r: "他鬆開棋子，人已經在巷口。棋局還留在原地。" }
        ]
      },
      hints: [
        "「嘿」就是沉默。「逃去」是離開。「遂不復會」是從此不再見面。",
        "他當眾罵你。你沒有還口。這一走之後，你們再沒見面。",
        "先寫：他不做聲，離開了。再補上後來還見不見面。"
      ],
      replies: {
        empty: EMPTY,
        copy: COPY,
        reject: ["魯句踐", "你還嘴？再大聲一點，這條巷也不會放你走。"],
        quiet: ["小司馬", "「嘿」是沉默。這一句裡，他沒有還口。"],
        leave: ["小司馬", "他是走了，不是站在原地吵完。"],
        never: ["小司馬", "「遂不復會」。這一走之後，他們沒有再見面。"]
      },
      strip: ["沒有回罵", "沒有還口", "沒有還嘴", "沒有反駁", "沒有反擊", "沒有吵架", "沒有爭辯", "不還口", "不回嘴", "不反駁", "並沒有回罵", "沒還嘴", "沒有罵回去", "沒有吵"],
      reject: ["回罵", "反駁", "還口", "還嘴", "反擊", "罵回去", "爭辯", "吵回去", "吵架", "怒罵"],
      senses: [
        { id: "quiet", re: /沉默|不做聲|不說話|不吭聲|沒說話|默默|一聲不吭|閉口|沒有出聲|不作聲|不則聲|不言語|沒開口|沒有開口|沒應聲|不還口|沒有還口|沒有回嘴|不回嘴|悶聲|不發一語|沒吱聲|不吱聲|沒有還嘴|默不作聲/ },
        { id: "leave", re: /離開|走了|逃走|跑了|離去|走掉|逃開|走開|掉頭|溜走|逃去|抽身|退開/ },
        { id: "never", re: /不再見|不再見面|從此不見|再也不見|沒再見面|從此不再|以後不見|再沒見|不再相見|沒有再見到|不再碰面|沒有再見面|從此沒有再|不再往來|不再相會|沒有再往來|不再和他見面/ }
      ]
    },
    {
      id: "gate",
      order: 4,
      name: "薊城門驛站",
      region: "燕・薊",
      map: { x: 69, y: 38 },
      today: "今北京一帶",
      coins: 1,
      bg: "薊是燕國都城，在易水以北，大約是今天的北京。「卿」是當時對人的敬稱；慶、荊兩字古音相近，所以衛人、燕人叫法不同。",
      age: 34,
      ageLabel: "約三十四歲",
      portrait: "images/jk-34.webp",
      outfit: "北地厚斗篷、灰毛領、氈靴，背著長行囊",
      mood: "名字隨地方換",
      scene: "images/scene-gate.webp",
      scene2: "images/scene-gate-2.webp",
      speaker: "燕人",
      context: "衛人謂之慶卿。",
      original: "而之燕，燕人謂之荊卿。",
      reference: "後來他到了燕國，燕國人稱他為荊卿。",
      keypoints: "到燕國、稱呼、荊卿",
      afterNote: "慶、荊古音相近。不是兩個人，是同一個名字在兩地的叫法。",
      cards: ["zhi", "weizhi", "qing"],
      glow: [["之", "zhi"], ["謂之", "weizhi"], ["卿", "qing"]],
      comic: {
        chapter: "第四格・北上入燕",
        narration: "渡過易水，風雪北行至燕都薊城。城門口燕人揮手相迎。",
        sfx: "城門相喚！",
        bubbleSpeaker: "燕人",
        bubbleType: "speech",
        bubblePos: "pos-tr",
        afterCaption: "在衛稱慶卿，入燕喚荊卿——名字隨風土換了一個音。",
        findPrompt: "他到了哪裡、城門口的人怎麼叫他？從原卷點出原句！",
        fillPrompt: "把城門口這格漫畫的白話內容填上！",
        placeholder: "填入漫畫白話翻譯（例：後來他到了燕國，燕國人稱他……）",
        clauses: [
          "其先乃齊人，徙於衛",
          "衛人謂之慶卿",
          "而之燕，燕人謂之荊卿",
          "荊軻既至燕，愛燕之狗屠"
        ],
        answer: 2,
        wrongHint: "看看畫面在「燕國城門」，人們換了新稱呼叫他，找同時有「燕」和「荊卿」那句！"
      },
      game: {
        type: "quiz",
        prompt: "城門口的燕人一面招手一面喊。他們喊的是哪個名字？",
        options: [
          { t: "慶卿", ok: false, r: "那是衛人的叫法。這裡是燕。" },
          { t: "荊卿", ok: true, r: "對。到了燕，名字換了一個音。" },
          { t: "荊軻", ok: false, r: "那是太史公寫在史書上的名字。街上的人怎麼叫他？" }
        ]
      },
      fill: {
        asker: "城門吏",
        ask: "燕人叫你荊卿。那你祖上是哪裡人？從原文裡找出回答的那一句。",
        passage: ["荊軻者，衛人也", "其先乃齊人", "徙於衛", "衛人謂之慶卿"],
        answer: 1,
        original: "其先乃齊人",
        reference: "他的祖先是齊國人。",
        wrong: "這句說的不是祖上。「先」才是祖先。",
        replies: { ancestor: ["小司馬", "「先」是祖先、先人，不是「先前」。"], qi: ["城門吏", "祖上是哪一國人？原文寫的是齊。"] },
        senses: [
          { id: "ancestor", re: /祖先|先人|祖上|先祖|祖輩|祖宗|上代|老祖|祖籍/ },
          { id: "qi", re: /齊/ }
        ]
      },
      hints: [
        "「之」不是「的」。在這裡是去、往。",
        "衛人叫他慶卿。這句話是說：到了另一個國家以後，別人怎麼叫他。",
        "前半可以寫：他到了燕國。後面的名字，用你自己的話補上。"
      ],
      replies: {
        empty: EMPTY,
        copy: COPY,
        go: ["燕人", "「之」不是「的」。是去，是往。你人已經站在燕的城門口。"],
        call: ["燕人", "我們是在叫你，不是在寫籍貫。「謂」，是稱。"],
        name: ["燕人", "我們給你的名字是荊卿，不是慶卿。"]
      },
      senses: [
        { id: "go", re: /到.{0,3}燕|去.{0,3}燕|往.{0,3}燕|赴.{0,2}燕|入燕|進燕|來.{0,2}燕/ },
        { id: "call", re: /叫|稱|喚|喊/ },
        { id: "name", re: /荊卿/ }
      ]
    },
    {
      id: "tavern",
      order: 5,
      name: "燕市酒肆",
      region: "燕・薊",
      map: { x: 91, y: 37 },
      today: "薊・市中",
      coins: 2,
      bg: "筑是一種用竹尺敲擊的弦樂器，高漸離擅長擊筑。狗屠是殺狗賣肉的人，當時屬市井小民。荊軻和他們整天一起喝酒唱歌。",
      age: 36,
      ageLabel: "約三十六歲",
      portrait: "images/jk-36.webp",
      outfit: "敞開衣領的朱紅長袍，鬚已濃，臉上帶酒意，手舉銅酒杯",
      mood: "樂和悲在同一首歌裡",
      scene: "images/scene-tavern-joy.webp",
      scene2: "images/scene-tavern-weep.webp",
      speaker: "高漸離",
      context: "荊軻既至燕，愛燕之狗屠及善擊築者高漸離。荊軻嗜酒，日與狗屠及高漸離飲於燕市，酒酣以往，高漸離擊築，荊軻和而歌於市中，相樂也，",
      original: "已而相泣，旁若無人者。",
      pov: { step: "game", text: "築聲一起，心裡那團火就燒起來。這碗酒下去，我想唱——唱著唱著，怎麼眼眶熱了？" },
      reference: "過了一會兒，兩人又相對哭泣，好像旁邊沒有人一樣。",
      keypoints: "不久、哭泣、旁若無人",
      afterNote: "同一支歌，先樂後泣。中間只隔「已而」。",
      cards: ["yier", "xiang", "pang"],
      glow: [["已而", "yier"], ["相", "xiang"], ["旁若無人", "pang"]],
      comic: {
        chapter: "第五格・市中和歌",
        narration: "燕市酒肆。方才擊筑高歌、相樂大笑，轉眼燈影驟暗……",
        sfx: "筑聲轉悲！",
        bubbleSpeaker: "旁白",
        bubbleType: "emotion",
        bubblePos: "pos-tr",
        afterCaption: "同一首歌，前刻大笑，後刻相泣；市集喧鬧彷彿瞬間遠去。",
        findPrompt: "歡樂忽然轉悲——從原卷點出寫兩人落淚的那一句！",
        fillPrompt: "替這格由樂轉悲的漫畫填上白話旁白！",
        placeholder: "填入漫畫白話翻譯（例：過了一會兒，兩人相對哭泣……）",
        clauses: [
          "荊軻嗜酒，日與狗屠及高漸離飲於燕市",
          "酒酣以往，高漸離擊築",
          "荊軻和而歌於市中，相樂也",
          "已而相泣，旁若無人者"
        ],
        answer: 3,
        wrongHint: "畫面已經從喝酒高歌轉成對泣，找寫到「哭泣」與「旁人」那一句！"
      },
      game: { type: "zhu", prompt: "高漸離擊築。拍子落到朱印上時按「和」，替荊軻和歌。" },
      fill: {
        asker: "酒客",
        ask: "你天天跟誰喝酒？在哪裡喝？從原文裡找出回答的那一句。",
        passage: ["荊軻既至燕", "愛燕之狗屠及善擊築者高漸離", "荊軻嗜酒", "日與狗屠及高漸離飲於燕市"],
        answer: 3,
        original: "日與狗屠及高漸離飲於燕市",
        reference: "每天和殺狗的屠夫以及高漸離在燕國的集市上喝酒。",
        wrong: "這句還沒說「天天」和「在哪裡」。找有「日」和「市」的那句。",
        replies: { daily: ["小司馬", "「日」是每天。"], who: ["高漸離", "跟誰喝？狗屠和我，兩個都要寫。"], place: ["小司馬", "「飲於燕市」：在燕國的市集上喝。"] },
        senses: [
          { id: "daily", re: /每天|天天|日日|每日|整天|成天|終日|每一天/ },
          { id: "who", re: /(屠|殺狗|賣狗肉).*高漸離|高漸離.*(屠|殺狗|賣狗肉)/ },
          { id: "place", re: /市|街/ }
        ]
      },
      hints: [
        "「已而」是不久。「相泣」是相對著哭。「旁若無人」是好像旁邊沒有人。",
        "歌還是剛才那一支。快樂才落下，眼淚就來了。",
        "前半：不多久，他們哭了。後半寫旁邊的人像怎麼樣。"
      ],
      replies: {
        empty: EMPTY,
        copy: COPY,
        soon: ["小司馬", "「已而」是不久。中間沒有隔很多天。"],
        cry: ["高漸離", "「相泣」是哭，不是又笑了一輪。"],
        alone: ["小司馬", "「旁若無人」。人還在市上，可是好像沒有人。"]
      },
      senses: [
        { id: "soon", re: /不久|一會兒|一會|過了一會|隨後|接著|然後|不多久|不一會|沒多久|過不久|旋即|轉眼|緊接著|沒過多久|過後|不一會兒|過了不久/ },
        { id: "cry", re: /哭|泣|流淚|落淚|眼淚|淚/ },
        { id: "alone", re: /旁邊沒有人|旁若無人|好像沒有別人|像沒有人|不顧別人|不管四周|不在意旁人|旁邊就像沒人|宛如無人|旁若無|無人一樣|不管旁邊|不顧四周|像不存在|彷彿沒有|仿佛沒有|沒把旁邊|不理會旁邊|旁邊好像沒有人|好像旁邊沒有/ }
      ]
    },
    {
      id: "books",
      order: 6,
      name: "市集書肆",
      region: "燕・薊",
      map: { x: 63, y: 22 },
      today: "薊・市集",
      coins: 3,
      bg: "戰國時的書寫在竹簡上，用繩子編成一卷。荊軻雖然常和酒徒混在一起，太史公特別記下他「好書」——這和一般刺客不同。",
      age: 37,
      ageLabel: "約三十七歲",
      portrait: "images/jk-37.webp",
      outfit: "素灰麻袍，劍改背在身後，手捧竹簡",
      mood: "混在酒人裡，卻沈深好書",
      scene: "images/scene-books.webp",
      scene2: "images/scene-books-2.webp",
      speaker: "書販",
      context: "市上的人只看見他喝酒。",
      original: "荊軻雖游於酒人乎，然其為人沈深好書。",
      reading: "荊軻雖游於酒人乎，然其為人沉深耗書。",
      reference: "荊軻雖然常和酒徒混在一起，但他的為人深沉穩重，喜歡讀書。",
      keypoints: "雖然、酒徒、但是、深沉／好讀書",
      afterNote: "「然」一丟，他就只是酒徒。",
      cards: ["suiran", "jiuren", "chenshen", "haoshu"],
      glow: [["雖", "suiran"], ["然", "suiran"], ["酒人", "jiuren"], ["沈深", "chenshen"], ["好書", "haoshu"]],
      comic: {
        chapter: "第六格・酒散讀書",
        narration: "夜深酒散，市集書肆一盞孤燈。荊軻褪去醉態，靜展竹簡。",
        sfx: "孤燈展卷",
        bubbleSpeaker: "太史公",
        bubbleType: "thought",
        bubblePos: "pos-tr",
        afterCaption: "市人只見酒杯，史官卻看見孤燈下那雙深沉愛書的眼。",
        findPrompt: "外人看他是酒徒，太史公卻寫出他的另一面——點出原句！",
        fillPrompt: "替這格對比鮮明的漫畫填上白話解說！",
        placeholder: "填入漫畫白話翻譯（例：荊軻雖然常跟酒徒來往，但是……）",
        clauses: [
          "日與狗屠及高漸離飲於燕市",
          "荊軻雖游於酒人乎，然其為人沈深好書",
          "其所游諸侯，盡與其賢豪長者相結",
          "燕之處士田光先生亦善待之"
        ],
        answer: 1,
        wrongHint: "找同時寫到「酒人」與「讀書」、中間用「雖……然」轉彎的那一句！"
      },
      game: {
        type: "turn",
        prompt: "這句話有一個轉彎。點出把「酒人」和「這個人」分開的兩個字。",
        tokens: ["荊軻", "雖", "游於", "酒人", "乎", "，", "然", "其為人", "沈深", "好書"],
        answer: ["雖", "然"]
      },
      fill: {
        asker: "書販",
        ask: "客人走過那麼多國家，都和什麼人來往？從原文裡找出回答的那一句。",
        passage: ["荊軻雖游於酒人乎", "然其為人沈深好書", "其所游諸侯", "盡與其賢豪長者相結"],
        answer: 3,
        original: "盡與其賢豪長者相結",
        reference: "（他到過的各國）都和當地的賢士、豪傑、德高望重的人結交。",
        wrong: "這句還沒說他和誰來往。找有「相結」的那句。",
        replies: { all: ["小司馬", "「盡」是全、都。"], worthy: ["書販", "「賢豪長者」：有才德的人、豪傑、有聲望的長輩。"], bond: ["小司馬", "「相結」是結交、交朋友。"] },
        senses: [
          { id: "all", re: /都|全|一律|盡|一一/ },
          { id: "worthy", re: /賢|豪|傑|有才|有德|長者|德高|名望|聲望|英雄|名士|有地位|長輩/ },
          { id: "bond", re: /結交|交往|來往|交朋友|結識|相交|結為|交好|往來|做朋友|成為朋友|結成|結下/ }
        ]
      },
      hints: [
        "「雖……乎，然……」是轉折。前面是酒徒，後面才是這個人。",
        "市上只看見喝酒。句子後半說他深沉，而且喜歡讀書。",
        "前半：雖然他混在喝酒的人裡面。後半用「但是」接上。"
      ],
      replies: {
        empty: EMPTY,
        copy: ["小司馬", "這還是太史公的句子。用你自己的話說。"],
        though: ["小司馬", "開頭有個轉折。「雖」是雖然。"],
        wine: ["書販", "前半是酒。市上的人把他看成喝酒的人。"],
        but: ["小司馬", "我只聽見前半句。沒有「然」，後半的他出不來。"],
        inner: ["書販", "後半還沒有。他這個人深沉，也喜歡讀書。"]
      },
      senses: [
        { id: "though", re: /雖然|儘管|即便|就算|雖說|雖則/ },
        { id: "wine", re: /酒徒|喝酒|好酒|嗜酒|酒人|貪杯|醉|酒鬼|酒客/ },
        { id: "but", re: /但是|可是|然而|不過|卻|但/ },
        { id: "inner", re: /深沉|沉穩|內斂|沈深|讀書|好書|愛書|喜歡書|看書/ }
      ]
    },
    {
      id: "tian",
      order: 7,
      name: "田光宅門",
      region: "燕・薊",
      map: { x: 86, y: 20 },
      today: "薊・城東",
      coins: 2,
      bg: "處士是有才德卻不做官的人。田光是燕國有名的處士，後來把荊軻推薦給燕太子丹——易水送別、刺秦王的故事就從這裡開始。",
      age: 39,
      ageLabel: "近四十歲",
      portrait: "images/jk-39.webp",
      outfit: "玄色深衣朱紅襯裡，鬢角見白，戴冠，鬚髯整齊",
      mood: "第一次被看見",
      scene: "images/scene-tian.webp",
      scene2: "images/scene-tian-2.webp",
      speaker: "田光",
      context: "其之燕，燕之處士田光先生亦善待之，",
      original: "知其非庸人也。",
      reference: "（田光）知道他不是個平凡的人。",
      keypoints: "知道、不是普通人",
      afterNote: "易水以後的風，是下一卷。",
      cards: ["zhidao", "qi", "yongren"],
      glow: [["知", "zhidao"], ["其", "qi"], ["庸人", "yongren"]],
      comic: {
        chapter: "第七格・深夜識才",
        narration: "燕都城東，深夜宅門大開。處士田光提燈長揖，靜靜打量荊軻。",
        sfx: "長揖相迎！",
        bubbleSpeaker: "田光",
        bubbleType: "thought",
        bubblePos: "pos-tr",
        afterCaption: "十年行路，終於有人隔著風塵，一眼認出他不是凡人。",
        findPrompt: "田光為何深夜開門善待荊軻？從原卷點出他心中看出的那一句！",
        fillPrompt: "把田光內心框裡的這句話翻成白話填上去！",
        placeholder: "填入田光心中的漫畫台詞（例：知道他不是平凡的人）",
        clauses: [
          "其所游諸侯，盡與其賢豪長者相結",
          "其之燕，燕之處士田光先生亦善待之",
          "知其非庸人也",
          "會燕太子丹質秦亡歸燕"
        ],
        answer: 2,
        wrongHint: "找最短、卻直接寫出田光「看出他不是普通人」的那一句！"
      },
      game: { type: "ledger", prompt: "田光先生翻開你的譯簿。" },
      hints: [
        "「庸人」是普通人。「知」是看出、知道。",
        "他沒有給你官，也沒有誇你的劍。他只是知道你不是平常人。",
        "試著寫：他知道，這個人不是……"
      ],
      replies: {
        empty: EMPTY,
        copy: COPY,
        know: ["田光", "「知」是看出、知道。我看出了什麼？"],
        ordinary: ["田光", "「非庸人」，不是普通人。把這層意思寫出來。"]
      },
      senses: [
        { id: "know", re: /知道|看出|明白|認得|了解|知曉|看穿|發現|覺得|認為|曉得/ },
        { id: "ordinary", re: /不是.{0,5}普通|不是.{0,5}一般|不是.{0,5}平庸|不是.{0,5}平常|不是庸人|不是.{0,5}尋常|不平凡|並非.{0,5}普通|不是.{0,5}凡人|非庸人|不是個平凡|不是.{0,5}平凡/ }
      ]
    }
  ];

  var TEA = { id: "tea", name: "易水茶棚", map: { x: 84, y: 54 } };

  var byId = {};
  stations.forEach(function (s) { byId[s.id] = s; });

  return {
    CARDS: CARDS,
    stations: stations,
    byId: byId,
    order: stations.map(function (s) { return s.id; }),
    TEA: TEA,
    REASONS: ["準確", "通順", "關鍵詞到位", "有文采"]
  };
});
