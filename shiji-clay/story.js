(function () {
  const GLOSS = {
    徙: "遷徙，搬家。",
    謂: "稱，叫。",
    曩者: "以前，剛才。",
    不稱: "不中他的意，看不上。比「不同意」更傲。",
    目攝: "用目光震住。",
    叱: "當眾大聲斥責。",
    嘿: "沉默。同「默」，不是語氣詞。",
    築: "用竹尺擊弦的樂器，不是琴，也不是鼓。",
    已而: "不久。中間只隔一下。",
    旁若無人: "旁邊好像沒有別人。",
    沈深: "深沉，不浮。",
    庸人: "普通人。",
    支屬: "旁支親屬。",
    嗜: "非常喜愛。",
    酣: "喝到有些醉，人還站得住。",
    固去: "本來就會離開。",
    不用: "不任用他。"
  };

  const passage = [
    "荊軻者，衛人也。其先乃齊人，徙於衛，衛人謂之慶卿。而之燕，燕人謂之荊卿。荊卿好讀書擊劍，以術說衛元君，衛元君不用。其後秦伐魏，置東郡，徙衛元君之支屬於野王。",
    "荊軻嘗游過榆次，與蓋聶論劍，蓋聶怒而目之。荊軻出，人或言復召荊卿。蓋聶曰：「曩者吾與論劍有不稱者，吾目之；試往，是宜去，不敢留。」使使往之主人，荊卿則已駕而去榆次矣。使者還報，蓋聶曰：「固去也，吾曩者目攝之！」",
    "荊軻游於邯鄲，魯句踐與荊軻博，爭道，魯句踐怒而叱之，荊軻嘿而逃去，遂不復會。",
    "荊軻既至燕，愛燕之狗屠及善擊築者高漸離。荊軻嗜酒，日與狗屠及高漸離飲於燕市，酒酣以往，高漸離擊築，荊軻和而歌於市中，相樂也，已而相泣，旁若無人者。荊軻雖游於酒人乎，然其為人沈深好書；其所游諸侯，盡與其賢豪長者相結。其之燕，燕之處士田光先生亦善待之，知其非庸人也。"
  ].join("\n\n");

  const six = [
    "而之燕，燕人謂之荊卿。",
    "以術說衛元君，衛元君不用。",
    "曩者吾與論劍有不稱者，吾目之。",
    "荊軻嘿而逃去，遂不復會。",
    "已而相泣，旁若無人者。",
    "知其非庸人也。"
  ];

  const stations = {
    linzi: {
      id: "linzi",
      canSkip: true,
      frames: [{ img: "wei-lane.jpg", grade: "dusk", cap: "臨淄。齊的巷子是空的。祖先遷走了，人沒有回來。", capJing: "臨淄。你的祖先從這裡遷走。你沒有回到這條巷。" }],
      tasks: [{
        id: "linzi",
        speaker: "史筆",
        line: "其先乃齊人，徙於衛。衛人謂之慶卿。",
        prompt: "用白話寫出：祖先從哪裡到哪裡，衛人怎麼稱呼他。",
        helps: { 徙: "遷徙，搬家。", 謂: "稱，叫。" },
        senses: [
          { any: ["遷", "搬家", "搬到", "徙"], hint: "徙是遷走、搬家。" },
          { any: ["稱", "叫"], hint: "謂是稱、叫。" }
        ],
        ref: "祖先是齊人，遷到衛。衛人叫他慶卿。",
        coin: 2,
        coinAfterRef: 1
      }]
    },
    wei: {
      id: "wei",
      frames: [{ img: "wei-lane.jpg", cap: "巷口有人拱手，叫他慶卿。", capJing: "巷口有人叫你慶卿。" }],
      tasks: [{
        id: "wei",
        speaker: "史筆",
        line: "而之燕，燕人謂之荊卿。",
        prompt: "這句話裡，他做了什麼、燕人又怎麼叫他？寫成白話。",
        helps: { 之: "在這句是「去、到」，不是「的」。", 謂: "稱，叫。" },
        forbid: [{ re: "兩個人|兩個不同的人", hint: "不是兩個人。在衛叫慶卿，到了燕叫荊卿。" }],
        senses: [
          { any: ["到了燕", "去燕", "到燕", "往燕", "去了燕", "前往燕", "到了燕國", "去燕國"], hint: "「之」在這裡是去、到。他是到了燕。" },
          { any: ["稱", "叫"], hint: "謂是稱、叫。燕人叫他荊卿。" }
        ],
        ref: "到了燕，燕人稱他荊卿。",
        coin: 3,
        coinAfterRef: 1
      }]
    },
    court: {
      id: "court",
      frames: [{ img: "wei-court.jpg", cap: "殿很小。衛元君聽完，轉過身去。", capJing: "你說完了。衛元君轉過身去。" }],
      tasks: [{
        id: "court",
        speaker: "史筆",
        line: "以術說衛元君，衛元君不用。",
        prompt: "他拿什麼去見衛元君？衛元君怎樣待他？",
        helps: { 說: "這裡讀ㄕㄨㄟˋ，遊說，拿本領去爭取被任用。", 不用: "不任用他，不是「沒有使用劍」。" },
        forbid: [{ re: "劍", unless: "任用|不用他|不採納|不聽|不讓他|不重用|做官|採用", hint: "不用，不是沒有使用劍。是不任用他。" }],
        senses: [
          { any: ["遊說", "游說", "說服", "進言", "勸", "自薦", "本領"], hint: "「說」是遊說，拿本領去說。" },
          { any: ["不任用", "不用他", "不採納", "不聽", "不讓他", "不肯用", "不重用", "沒有用他", "不錄用"], hint: "不用是不任用，不是沒把東西用掉。" }
        ],
        ref: "他拿本領去遊說衛元君，衛元君不任用他。",
        coin: 3,
        coinAfterRef: 1
      }]
    },
    yewang: {
      id: "yewang",
      canSkip: true,
      frames: [{ map: true, cap: "這不是他走進的城。是路上聽見的消息：衛的標記，從濮陽挪到野王。" }],
      tasks: [{
        id: "yewang",
        speaker: "使者",
        line: "其後秦伐魏，置東郡，徙衛元君之支屬於野王。",
        prompt: "發生了哪三件事？用白話寫出伐、置、徙。譯錯也可以先走。",
        helps: { 支屬: "旁支親屬。", 徙: "遷走。" },
        senses: [
          { any: ["攻", "打", "伐"], hint: "伐是攻打。" },
          { any: ["設", "設置", "設立", "置"], hint: "置東郡，是設立東郡。" },
          { any: ["遷", "徙", "搬"], hint: "徙是把支屬遷到野王。" }
        ],
        ref: "後來秦攻魏，設立東郡，把衛元君的旁支親屬遷到野王。",
        coin: 2,
        coinAfterRef: 1
      }]
    },
    yuci: {
      id: "yuci",
      frames: [
        { img: "yuci-shop.jpg", cap: "榆次。兩人論劍，話不投機。" },
        { img: "yuci-eyes.jpg", eyes: true, cap: "四周先靜。只剩那雙眼睛。", capJing: "那雙眼睛看著你。四周先靜了。" }
      ],
      tasks: [{
        id: "yuci",
        speaker: "蓋聶",
        voice: "speech",
        line: "曩者吾與論劍有不稱者，吾目之。",
        prompt: "蓋聶在解釋剛才為什麼瞪人。寫出「不稱」和「目之」。",
        helps: { 曩者: "以前，剛才。", 不稱: "不中他的意，看不上。", 目: "瞪。不是隨便看一眼。" },
        missKey: "mu",
        forbid: [{ re: "看一眼|看了一眼|看了看|瞧了一眼|瞥了一眼", unless: "瞪|怒視|盯", hint: "看一眼？你再看我的眼睛。" }],
        senses: [
          { any: ["不中", "看不上", "不合意", "瞧不上", "不中意", "不稱心", "不滿他", "不對他的意"], hint: "不稱，是不中他的意、看不上，比「不同意」更重。" },
          { any: ["瞪", "怒視", "盯", "目光"], hint: "目之是瞪，要讓人感到被壓住。" }
        ],
        ref: "剛才跟我論劍，有不中我意的地方，我就瞪他。",
        coin: 3,
        coinAfterRef: 1
      }],
      choice: {
        lead: "荊軻出。",
        prompt: "這一瞪之後，他做什麼？",
        coin: 2,
        options: [
          { text: "以劍相向", fake: true, result: "這會變成街上的鬥毆。列傳不是這樣寫他的。" },
          { text: "大聲分辯", fake: true, result: "圍觀的人只記得爭吵。蓋聶更覺得不稱。" },
          { text: "登車離去", fake: false, image: "yuci-gone.jpg", result: "使者再到，屋子空了。車已經走了。蓋聶還有一句。" }
        ]
      },
      cloze: {
        id: "yuci-cloze",
        speaker: "蓋聶",
        voice: "speech",
        prompt: "使者回報之後，蓋聶怎麼說？從原文找出那一句，抄在上面，白話寫在下面。",
        quoteAny: ["目攝", "固去"],
        wrongEarlier: "是宜去",
        earlierHint: "「是宜去，不敢留」是他叫人去看的時候說的。使者回來之後，他說的是另一句。",
        helps: { 固去: "本來就會離開。", 目攝: "用目光震住。" },
        senses: [
          { any: ["本來", "一定會", "早就", "本來就"], hint: "固去：本來就會走。" },
          { any: ["震", "嚇", "攝", "瞪住", "眼光", "目光"], hint: "目攝：用目光震住。" }
        ],
        refQuote: "固去也，吾曩者目攝之！",
        ref: "本來就會走。是我剛才用眼光震住他的。",
        coin: 2,
        coinAfterRef: 1
      },
      wall: {
        follow: "蓋聶說他被嚇走了。你同意嗎？",
        jing: "蓋聶說你被嚇走了。你認可嗎？",
        seeds: ["蓋聶說他怕了。", "他走，是不與你爭。"]
      }
    },
    handan: {
      id: "handan",
      order: ["frames", "choice", "tasks", "wall"],
      frames: [{ img: "handan.jpg", cap: "邯鄲。棋路撞在同一格。魯句踐站起來斥責。", capJing: "棋路撞在一起。魯句踐斥責你。" }],
      choice: {
        lead: "魯句踐怒而叱之。",
        prompt: "被當眾斥責的時候，他做什麼？",
        coin: 2,
        options: [
          { text: "也大聲罵回去", fake: true, result: "他一還口，街上只剩這場罵。線索不出現。" },
          { text: "爭辯這條路該是誰的", fake: true, result: "解釋得越多，圍觀的人笑得越大。" },
          { text: "不做聲，離開", fake: false, result: "手鬆開了。人已經在巷口。史書接著寫了這一句。" }
        ]
      },
      tasks: [{
        id: "handan",
        speaker: "史筆",
        line: "荊軻嘿而逃去，遂不復會。",
        prompt: "把這句譯成白話。要有：他出聲了沒有、人去了哪、後來還見不見。",
        helps: { 嘿: "沉默，同「默」。", 叱: "大聲斥責。這一句的上一句才是叱。" },
        forbid: [{ re: "回罵|還口|反駁|回嘴|對罵", hint: "譯文裡若讓他還口，魯句踐會更怒。通關是沉默著離開。" }],
        senses: [
          { any: ["沉默", "不做聲", "不說話", "默默", "沒開口", "閉口", "不吭", "一聲不"], hint: "嘿是沉默，不做聲。" },
          { any: ["離開", "走了", "離去", "逃走", "逃去"], hint: "逃去：人離開了。" },
          { any: ["不再", "從此不", "再也不", "不再見"], hint: "遂不復會：從此不再見面。" }
        ],
        ref: "荊軻不做聲，離開了，從此不再見面。",
        coin: 3,
        coinAfterRef: 1
      }],
      wall: {
        follow: "第二次他仍不還口。這是怯，還是沈？",
        jing: "他們說你逃了。你認可嗎？",
        seeds: ["嘿而逃，怯。", "不還口，才走得成。"]
      }
    },
    market: {
      id: "market",
      frames: [{ img: "market-joy.jpg", cap: "薊城的夜市。築先響起來。", capJing: "夜市。高漸離擊築，你開口唱。" }],
      tasks: [
        {
          id: "market-joy",
          speaker: "史筆",
          image: "market-joy.jpg",
          line: "高漸離擊築，荊軻和而歌於市中，相樂也。",
          prompt: "誰在擊築，誰在唱，他們這時是什麼心情？",
          helps: { 築: "用竹尺擊弦的樂器。", 和: "應和，讀ㄏㄜˋ。跟著唱，不是「和平」。" },
          senses: [
            { any: ["應和", "跟著唱", "和著", "隨著唱", "跟著他唱", "一起唱", "和著唱"], hint: "「和」是應和、跟著唱。" },
            { any: ["快樂", "高興", "很快樂", "歡"], hint: "相樂：一起快樂。" }
          ],
          ref: "高漸離擊築，荊軻在市上跟著唱，大家很快樂。",
          coin: 3,
          coinAfterRef: 1
        },
        {
          id: "market-weep",
          speaker: "史筆",
          image: "market-weep.jpg",
          holdMs: 2000,
          holdText: "已而。",
          line: "已而相泣，旁若無人者。",
          prompt: "快樂之後多久，發生什麼？旁邊的人還在不在他們心裡？",
          helps: { 已而: "不久。", 旁若無人: "旁邊好像沒有別人。" },
          senses: [
            { any: ["不久", "一會兒", "沒多久", "不多時", "隨後", "接著"], hint: "已而是不久，不是很久以後。" },
            { any: ["哭", "泣", "流淚", "落淚"], hint: "相泣：相對著哭。" },
            { any: ["旁邊好像沒", "旁若無人", "好像沒有別人", "不顧四周", "不管旁邊", "好像沒人", "像沒有別人"], hint: "旁若無人：旁邊好像沒有別人。" }
          ],
          ref: "不久他們又相對哭泣，旁邊好像沒有別人。",
          coin: 3,
          coinAfterRef: 1
        }
      ],
      mute: true,
      wall: {
        follow: "同一首歌，先樂後泣。這一哭從哪裡來？",
        jing: "你唱著唱著哭了。這一哭從哪裡來？",
        seeds: ["酒徒。", "歌未停，淚已下。"]
      }
    },
    deep: {
      id: "deep",
      frames: [{ img: "market-weep.jpg", cap: "市上的人說：不過是個酒徒。", capJing: "有人說你不過是酒徒。" }],
      tasks: [{
        id: "deep",
        speaker: "史筆",
        line: "荊軻雖游於酒人乎，然其為人沈深好書。",
        prompt: "這句有轉折。前半人家怎麼看他，後半其實是什麼樣的人？「然」一定要譯出來。",
        helps: { 然: "然而，轉折。只有前半，他就只是酒徒。", 沈深: "深沉。", 雖: "雖然。" },
        senses: [
          { any: ["雖然", "儘管", "雖"], hint: "雖：雖然混在酒徒裡。" },
          { any: ["但是", "然而", "可是", "其實", "卻"], hint: "然是轉折。沒有「但是／然而」，門不開。" },
          { any: ["書", "深沉", "讀書"], hint: "沈深好書：人深沉，喜歡讀書。" }
        ],
        ref: "他雖然混在酒徒裡，人卻深沉，喜歡讀書。",
        coin: 3,
        coinAfterRef: 1
      }]
    },
    tian: {
      id: "tian",
      frames: [{ img: "tian.jpg", cap: "田光的門很素。他已經看過這一夜寫下的譯文。", capJing: "田光看著你。門很素。" }],
      warn: "蓋聶那一瞪，譯文裡還停在「看一眼」。田光仍看著這個人。",
      tasks: [{
        id: "tian",
        speaker: "田光",
        voice: "speech",
        line: "知其非庸人也。",
        prompt: "田光知道他是什麼樣的人？譯出「非庸人」。",
        helps: { 庸人: "普通人、平常人。" },
        senses: [
          { any: ["不是普通人", "不是平常人", "不是一般人", "並非普通人", "不是庸人", "非庸人", "並不是普通人"], hint: "庸人是普通人。非庸人：知道他不是普通人。" }
        ],
        ref: "知道他不是普通人。",
        coin: 3,
        coinAfterRef: 1
      }],
      wall: {
        follow: "若只能留一句，你留什麼？",
        jing: "田光說你不是普通人。你留哪一句？",
        seeds: ["非庸人。", "沈深好書。"]
      }
    }
  };

  const places = [
    { id: "linzi", name: "臨淄", stateName: "齊・祖籍", today: "山東淄博臨淄", x: 90, y: 38, stations: ["linzi"], note: "祖先從這裡遷走。他沒有回來。不在金珠那條路上。" },
    { id: "puyang", name: "濮陽", stateName: "衛", today: "河南濮陽", x: 82, y: 64, stations: ["wei", "court"], note: "衛人叫他慶卿。遊說衛元君的地方。" },
    { id: "yewang", name: "野王", stateName: "支屬所遷", today: "河南沁陽", x: 36, y: 66, stations: ["yewang"], note: "秦置東郡後，衛元君的支屬遷到這裡。濮陽的下一處。" },
    { id: "yuci", name: "榆次", stateName: "趙", today: "山西晉中榆次", x: 30, y: 46, stations: ["yuci"], note: "在山的西邊，也在邯鄲西邊。與蓋聶論劍。" },
    { id: "handan", name: "邯鄲", stateName: "趙都", today: "河北邯鄲", x: 74, y: 48, stations: ["handan"], note: "在山的東邊。這時趙都還在。" },
    { id: "ji", name: "薊", stateName: "燕・燕市", today: "北京西南", x: 76, y: 14, stations: ["market", "deep", "tian"], note: "燕市和高漸離、田光的門，都在這座城。" }
  ];

  const volumes = [
    { id: "yanshi", title: "燕市", from: "刺客列傳・荊軻", open: true, teaser: "離開，並且不解釋。", lines: six },
    { id: "yishui", title: "易水", from: "刺客列傳・荊軻", open: false, teaser: "唱完就走，不回頭。" },
    { id: "hongmen", title: "鴻門", from: "項羽本紀", open: false, teaser: "在別人的怒氣裡，把一句話譯對。" },
    { id: "fujing", title: "負荊", from: "廉頗藺相如列傳", open: false, teaser: "避，而不是爭路。" },
    { id: "yufu", title: "漁父", from: "屈原賈生列傳", open: false, teaser: "回答漁父，不必被說服。" }
  ];

  const bonus = [
    { ask: "「而之燕」的之，這裡是？", options: ["去、到", "的", "他", "這"], a: 0 },
    { ask: "「以術說衛元君」的說，這裡是？", options: ["遊說", "聊天", "喜悅", "解釋"], a: 0 },
    { ask: "「吾目之」的目，是？", options: ["瞪他", "看了一眼", "目錄", "閉眼"], a: 0 },
    { ask: "目攝，是？", options: ["用目光震住", "看了一下", "閉上眼", "拿眼睛比劃"], a: 0 },
    { ask: "「嘿而逃去」的嘿，是？", options: ["沉默", "笑聲", "語氣詞", "黑夜"], a: 0 },
    { ask: "「荊軻和而歌」的和，是？", options: ["跟著唱", "和平", "連同", "附和著吵架"], a: 0 },
    { ask: "已而，是？", options: ["不久", "已經結束", "而且", "以前"], a: 0 },
    { ask: "非庸人，是說他？", options: ["不是普通人", "不是佣人", "不是燕人", "不是酒徒而已"], a: 0 }
  ];

  const recap = [
    { id: "wei", label: "名字" },
    { id: "court", label: "不用" },
    { id: "yuci", label: "那一瞪" },
    { id: "yuci-cloze", label: "目攝" },
    { id: "handan", label: "嘿而逃" },
    { id: "market-joy", label: "相樂" },
    { id: "market-weep", label: "相泣" },
    { id: "deep", label: "沈深" },
    { id: "tian", label: "非庸人" }
  ];

  window.SHIJI_STORY = { GLOSS, passage, six, stations, places, volumes, bonus, recap };
})();
