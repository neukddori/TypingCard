/* =========================================================
   타자 카드 뒤집기 — app.js
   - 마우스 클릭으로는 카드가 뒤집히지 않음 (타자 + Enter 로만!)
   - 초급 / 중급 / 고급 × 3라운드
   - Supabase Realtime Broadcast + Presence (1분단 vs 2분단)
   - 연결 실패 · 오프라인에서도 혼자 플레이 100% 동작
   - localStorage 사용 안 함 (새로고침 시 완전 초기화)
   ========================================================= */
(function () {
  'use strict';

  /* ---------------- 기본 설정 ---------------- */
  var SUPABASE_URL = 'https://eufusduqrzgejwvkxlxh.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_qSYxfWPM9YTeKIP_Ct2mQg_UM_v7cZr';
  var SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
  var CHANNEL_PREFIX = 'typing-card-flip-room-';

  /* ---------------- 테마 (중급·고급) ---------------- */
  var THEMES = {
    winter: { key: 'winter', name: '겨울·일상', icon: '❄️', chip: '❄️ 겨울·일상' },
    food: { key: 'food', name: '음식·간식', icon: '🍰', chip: '🍰 음식·간식' },
    country: { key: 'country', name: '나라·도시', icon: '🌍', chip: '🌍 나라·도시' },
    nature: { key: 'nature', name: '동물·자연', icon: '🐾', chip: '🐾 동물·자연' },
    study: { key: 'study', name: '교과·디지털', icon: '💻', chip: '💻 교과·디지털' }
  };
  var THEME_KEYS = ['winter', 'food', 'country', 'nature', 'study'];

  var qs = new URLSearchParams(location.search);
  var ROOM = (qs.get('room') || '1225').replace(/[^0-9A-Za-z_-]/g, '').slice(0, 24) || '1225';
  var START_AS_TEACHER = qs.get('role') === 'teacher';
  /* 선생님 판 잠금 — 비밀번호는 화면에 드러내지 않고, 창을 닫으면 sessionStorage와 함께 풀린다 */
  var TEACHER_PASSWORD = '1225';
  var TEACHER_SESSION_KEY = 'typing-olympic-teacher-unlocked';

  var TEAM_LABEL = { '1': '1분단', '2': '2분단' };
  var CARD_COLORS = ['c-sky', 'c-coral', 'c-mint', 'c-violet'];
  var ICON_BASE = 'assets/icons/';
  /* v8: 성공 카드에서 금색 3D 아이콘으로 보여 줄 그림(기존 webp 아이콘 → 골드 PNG) */
  var V8_GOLD_ICONS = {
    rocket: 'assets/v8_icon_rocket.png',
    star: 'assets/v8_icon_star.png',
    olympic: 'assets/v8_icon_trophy.png'
  };

  /* ---------------- 그림 에셋 목록 (뒷면 그림 · 난이도별로 고르게) ---------------- */
  var ICONS_EASY = ['scissors', 'butterfly', 'squirrel', 'star', 'snow', 'tangerine', 'apple', 'hat', 'milk', 'tree',
    'sky', 'cloud', 'rabbit', 'duck', 'snowman', 'puppy', 'cat', 'strawberry', 'banana', 'mittens', 'scarf', 'starlight',
    'gift', 'sled', 'penguin'];
  var ICONS_MID = ICONS_EASY.concat(['winter_vacation', 'sweet_potato', 'traffic_light', 'library', 'rainbow', 'computer',
    'airplane', 'bicycle', 'bungeoppang', 'walnut_cake', 'skate', 'christmas', 'snowball_fight', 'calendar',
    'pencil_sharpener', 'eraser', 'timetable', 'playground', 'cafeteria', 'teacher', 'music_room', 'art_room',
    'pine_tree', 'train', 'sunflower', 'watermelon_punch', 'rocket', 'robot_arm', 'firefly']);
  var ICONS_HARD = ICONS_MID.concat(['ai', 'global_warming', 'info_security', 'algorithm', 'digital_citizen', 'climate_crisis',
    'carbon_neutral', 'renewable_energy', 'smart_farm', 'space_station', 'solar_system', 'photosynthesis', 'pythagoras',
    'king_sejong', 'hunminjeongeum', 'independence', 'heritage', 'astronomy', 'microscope', 'programming', 'data_analysis',
    'block_coding', 'cyber_etiquette', 'copyright', 'media_literacy', 'sustainability', 'ecosystem', 'endangered',
    'ocean_trash', 'olympic', 'baekdu', 'hallasan', 'gyeongbokgung', 'cheomseongdae', 'hangul_love']);

  /* ---------------- 난이도 · 라운드 ---------------- */
  /* 초급 낱말 풀
     · 1라운드: 두벌식 기본 자리 글자(ㅁㄴㅇㄹㅎㅗㅓㅏㅣ) 9개 + 기본 자모 14개 = 23개 중 중복 없이 12장
     · 2라운드: 쉬운 1~2글자 낱말
     · 3라운드: 2~3글자 동물·겨울 낱말 */
  var EASY_POOL_R1 = ['ㅁ', 'ㄴ', 'ㅇ', 'ㄹ', 'ㅎ', 'ㅗ', 'ㅓ', 'ㅏ', 'ㅣ', 'ㅂ', 'ㅈ', 'ㄷ', 'ㄱ', 'ㅅ', 'ㅛ', 'ㅕ', 'ㅑ', 'ㅜ', 'ㅡ', 'ㅋ', 'ㅌ', 'ㅊ', 'ㅍ'];
  var EASY_POOL_R2 = ['가', '나', '다', '별', '눈', '귤', '사과', '모자', '우유', '나무', '하늘', '구름', '토끼', '오리', '딸기', '장갑', '별빛', '선물', '썰매'];
  var EASY_POOL_R3 = ['사과', '모자', '우유', '나무', '하늘', '구름', '토끼', '오리', '딸기', '바나나', '장갑', '목도리',
    '별빛', '선물', '썰매', '눈사람', '강아지', '고양이', '펭귄', '고구마', '무지개', '자전거'];

  var EASY_ROUNDS = [
    { cols: 4, rows: 3, pairs: 6, pool: EASY_POOL_R1, home: 9, theme: '⌨ 기본 자리' },
    { cols: 4, rows: 4, pairs: 8, pool: EASY_POOL_R2 },
    { cols: 5, rows: 4, pairs: 10, pool: EASY_POOL_R3 }
  ];

  /* 테마별 낱말 풀 — 중급(mid): 2~3글자 30개+, 고급(hard): 3~5글자 35개+ */
  var THEME_POOLS = {
    winter: {
      mid: ['눈사람', '눈싸움', '썰매', '장갑', '목도리', '스카프', '패딩', '코트', '부츠', '털모자', '귀마개', '핫팩',
        '난로', '가습기', '성탄절', '새해', '눈꽃', '고드름', '얼음판', '온천', '핫초코', '호빵', '군밤', '붕어빵',
        '어묵', '전기요', '담요', '이불', '양말', '실내화', '겨울잠', '발자국', '불조심', '미끄럼', '얼음길', '추위'],
      hard: ['크리스마스', '산타클로스', '겨울방학', '눈사람', '고드름', '붕어빵', '호두과자', '군고구마', '핫초코라떼',
        '전기장판', '온수매트', '눈꽃축제', '겨울등산', '기모바지', '패딩점퍼', '방한부츠', '귀마개', '손난로', '전기히터',
        '난방기구', '눈길조심', '미끄럼주의', '빙판길', '눈싸움', '썰매타기', '얼음낚시', '겨울바다', '동장군', '함박눈',
        '싸락눈', '눈보라', '겨울나무', '온돌방', '김장철', '새해맞이', '윷놀이', '연날리기', '동지팥죽', '스키장',
        '스노보드', '눈썰매장', '아이스링크', '겨울코트', '방한용품']
    },
    food: {
      mid: ['사과', '한라봉', '바나나', '딸기', '포도', '수박', '복숭아', '자두', '체리', '레몬', '망고', '키위', '케이크',
        '쿠키', '도넛', '마카롱', '푸딩', '젤리', '사탕', '초콜릿', '빙수', '호떡', '붕어빵', '팝콘', '피자', '햄버거',
        '김밥', '라면', '우동', '만두', '떡볶이', '튀김', '순대', '어묵', '계란', '두부', '우유', '주스', '식혜', '수정과',
        '약과', '고구마', '감자', '옥수수', '토마토', '오이', '당근', '배추', '양파', '콩나물', '사이다', '콜라'],
      hard: ['아이스크림', '요구르트', '샌드위치', '스파게티', '카레라이스', '김치볶음밥', '해물파전', '떡볶이', '순대국밥',
        '설렁탕', '갈비탕', '삼계탕', '부대찌개', '된장찌개', '김치찌개', '참치김밥', '계란말이', '감자조림', '두부조림',
        '고등어구이', '제육볶음', '불고기', '닭갈비', '돈까스', '비빔밥', '탕수육', '짜장면', '만두국', '칼국수', '수제비',
        '케이크', '초콜릿', '마카롱', '붕어빵', '호두과자', '군고구마', '바나나우유', '딸기우유', '초코우유', '오렌지주스',
        '사과주스', '아이스티', '밀크티', '수박화채', '팥빙수', '딸기라떼', '고구마라떼', '감자튀김', '치즈스틱',
        '해시브라운', '과일샐러드', '계란후라이', '감자탕', '닭볶음탕']
    },
    country: {
      mid: ['한국', '일본', '중국', '미국', '영국', '프랑스', '독일', '스위스', '호주', '캐나다', '브라질', '스페인', '멕시코',
        '태국', '베트남', '대만', '몽골', '인도', '이집트', '그리스', '칠레', '페루', '서울', '부산', '대구', '제주', '도쿄',
        '파리', '런던', '뉴욕', '인천', '대전', '광주', '울산', '오사카', '베이징', '상하이', '시드니', '하와이', '로마',
        '베를린', '방콕', '하노이', '두바이', '카이로', '러시아', '폴란드', '덴마크', '스웨덴', '핀란드', '터키', '쿠바'],
      hard: ['대한민국', '이탈리아', '뉴질랜드', '네덜란드', '아르헨티나', '남아프리카', '에펠탑파리', '콜로세움', '만리장성',
        '나이아가라', '타지마할', '피라미드', '후지산풍경', '런던빅벤', '남산타워', '경복궁야경', '한라산등반', '부산광안리',
        '성산일출봉', '알프스산맥', '베네치아', '바르셀로나', '시드니항구', '방콕왕궁', '싱가포르', '말레이시아', '필리핀세부',
        '아이슬란드', '헬싱키', '피오르드', '오스트리아', '포르투갈', '핀란드', '노르웨이', '스웨덴', '덴마크', '마드리드',
        '프라하', '부다페스트', '이스탄불', '카이로', '두바이', '하와이', '오사카성', '삿포로', '상하이', '베이징', '타이베이',
        '자유여신상', '금문교', '아테네', '베를린', '암스테르담', '브뤼셀', '제네바', '취리히', '마르세유', '모스크바']
    },
    nature: {
      mid: ['토끼', '고양이', '강아지', '여우', '사자', '호랑이', '코끼리', '기린', '원숭이', '다람쥐', '판다', '펭귄',
        '독수리', '부엉이', '참새', '비둘기', '까치', '까마귀', '오리', '거위', '병아리', '돼지', '염소', '사슴', '낙타',
        '얼룩말', '하마', '악어', '거북이', '개구리', '물고기', '상어', '고래', '돌고래', '문어', '오징어', '새우', '조개',
        '나비', '개미', '매미', '잠자리', '무지개', '솔방울', '도토리', '민들레', '소나무', '단풍잎', '지구', '태양'],
      hard: ['고슴도치', '무당벌레', '해바라기', '은행나무', '단풍나무', '사과나무', '강아지풀', '북극곰', '반달곰', '너구리',
        '오소리', '두더지', '독수리', '부엉이', '비둘기', '까마귀', '병아리', '얼룩말', '코끼리', '원숭이', '다람쥐', '고양이',
        '강아지', '거북이', '개구리', '물고기', '돌고래', '오징어', '잠자리', '소나무', '단풍잎', '솔방울', '도토리', '민들레',
        '무지개', '백두산', '한라산', '설악산', '지리산', '태백산', '동해바다', '서해바다', '남해바다', '제주바다', '푸른숲',
        '아침이슬', '저녁노을', '가을단풍', '무궁화', '진달래', '개나리', '할미꽃', '장미꽃', '코스모스', '라벤더', '알로에',
        '선인장', '대나무', '벚나무', '감나무', '참나무', '반려견', '호랑이', '별자리', '반딧불', '시냇물', '폭포수',
        '바닷물', '오로라', '태양빛']
    },
    study: {
      mid: ['컴퓨터', '키보드', '마우스', '모니터', '태블릿', '노트북', '타자', '글자', '낱말', '문제', '정답', '수학', '과학',
        '국어', '영어', '음악', '미술', '체육', '사회', '도덕', '교과서', '공책', '연필', '지우개', '가위', '칠판', '분필',
        '교실', '급식', '도서관', '사물함', '시간표', '알림장', '숙제', '시험', '발표', '질문', '대답', '로봇', '코딩', '블록',
        '인터넷', '화면', '폴더', '파일', '저장', '삭제', '클릭', '검색', '보안', '이메일', '메시지', '알림', '설정', '전원',
        '충전', '배터리', '스피커', '카메라', '프린터', '동영상', '문자', '전화', '통화', '지도', '날씨', '시계'],
      hard: ['인공지능', '정보보안', '알고리즘', '프로그래밍', '데이터분석', '블록코딩', '소프트웨어', '하드웨어', '스마트폰',
        '태블릿', '컴퓨터실', '타자연습', '키보드', '마우스', '모니터', '노트북', '교과서', '지우개', '시간표', '알림장',
        '도서관', '사물함', '과학실', '음악실', '미술실', '체육관', '운동장', '급식실', '교무실', '방과후', '자습시간',
        '독서시간', '발표시간', '시험기간', '방학숙제', '겨울방학', '여름방학', '디지털시민', '사이버예절', '저작권보호',
        '정보통신', '인공위성', '우주정거장', '태양계행성', '지구온난화', '기후위기', '탄소중립', '재생에너지', '스마트팜',
        '광합성작용', '피타고라스', '세종대왕', '훈민정음', '독립운동가', '문화유산', '천문관측', '현미경관찰', '비밀번호',
        '이메일주소', '검색엔진', '클라우드', '화상수업', '온라인수업', '스마트기기', '충전케이블', '무선인터넷', '발표자료',
        '받아쓰기', '우리말', '맞춤법', '띄어쓰기', '한글날', '타자왕']
    }
  };

  var LEVELS = {
    easy: { key: 'easy', name: '초급', grade: '1~2학년', theme: '❄ 쉬운 낱말', next: 'mid', icons: ICONS_EASY, rounds: EASY_ROUNDS, useTheme: false },
    mid: { key: 'mid', name: '중급', grade: '3~4학년', theme: '🎒 교과 낱말', next: 'hard', icons: ICONS_MID, useTheme: true,
      rounds: [{ cols: 4, rows: 4, pairs: 8 }, { cols: 5, rows: 4, pairs: 10 }, { cols: 6, rows: 4, pairs: 12 }] },
    hard: { key: 'hard', name: '고급', grade: '5~6학년', theme: '🚀 도전 낱말', next: null, icons: ICONS_HARD, useTheme: true,
      rounds: [{ cols: 5, rows: 4, pairs: 10 }, { cols: 6, rows: 4, pairs: 12 }, { cols: 6, rows: 5, pairs: 15 }] }
  };
  var LEVEL_CODES = ['easy', 'mid', 'hard'];

  /* ---------------- 유틸 ---------------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  function fmtTime(ms) {
    var total = Math.max(0, Math.floor(ms / 1000));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function nowStamp() {
    var d = new Date();
    var h = d.getHours(), m = d.getMinutes(), s = d.getSeconds();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error('timeout')); }, ms);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  /* ---------------- DOM ---------------- */
  var els = {
    entryScreen: $('entry-screen'), gameScreen: $('game-screen'), teacherScreen: $('teacher-screen'),
    entryTeam: $('entry-team'), entryLevel: $('entry-level'), entryName: $('entry-name'),
    entryThemeField: $('entry-theme-field'), entryTheme: $('entry-theme'),
    btnStart: $('btn-start'), entryRoom: $('entry-room'), btnEntryTeacher: $('btn-entry-teacher'),
    pillLevel: $('pill-level'), pillGrade: $('pill-grade'), pillTheme: $('pill-theme'), pillRound: $('pill-round'),
    pillPeople: $('pill-people'), pillRemain: $('pill-remain'),
    boardWrap: document.querySelector('.board-wrap'), board: document.querySelector('.board'),
    comboBadge: $('combo-badge'), comboCount: $('combo-count'),
    timerText: $('timer-text'), btnSound: $('btn-sound'), btnTeacher: $('btn-teacher'),
    grid: $('card-grid'), feedback: $('feedback'), inputBox: $('input-box'), typeInput: $('type-input'),
    btnEnter: $('btn-enter'), meChip: $('me-chip'), btnSwitch: $('btn-switch'),
    modalRoot: $('modal-root'), modalCard: $('modal-card'), toast: $('toast'),
    confetti: $('confetti-layer'), bgDeco: $('bg-deco'),
    tRoom: $('t-room'), tConn: $('t-conn'), tPeople: $('t-people'), btnReset: $('btn-reset'), btnTStudent: $('btn-t-student'),
    tScore1: $('t-score-1'), tScore2: $('t-score-2'), tBar1: $('t-bar-1'), tBar2: $('t-bar-2'), tVsMarker: $('t-vs-marker'),
    tSub1: $('t-sub-1'), tSub2: $('t-sub-2'), crown1: $('crown-1'), crown2: $('crown-2'),
    tp1: $('tp-1'), tp2: $('tp-2'), tLead: $('t-lead'),
    tMvp: $('t-mvp'), tRank: $('t-rank'), tRankCount: $('t-rank-count'),
    tStudents: $('t-students'), tStudentCount: $('t-student-count'),
    teacherLockScreen: $('teacher-lock-screen'), lockForm: $('lock-form'), lockPw: $('lock-pw'),
    lockError: $('lock-error'), btnLockBack: $('btn-lock-back')
  };

  /* ---------------- 상태 ---------------- */
  var joinedAt = Date.now();
  var state = {
    screen: 'entry',
    inTeacher: false,
    teacherUnlocked: false,           // 선생님 판 비밀번호를 통과했는지 (sessionStorage와 함께 유지)
    started: false,
    running: false,
    locked: false,
    name: '',
    team: '1',
    level: 'easy',
    theme: 'winter',                  // 중급·고급 테마 (winter|food|country|nature|study)
    roundIndex: 0,
    cards: [],
    clearedCards: 0,                  // 이번 게임에서 맞힌 카드 수
    combo: 0,                         // 연속 성공 콤보
    maxCombo: 0,
    score: 0,
    roundScore: 0,
    contributed: { '1': 0, '2': 0 },   // 이번 세션(초기화 이후)에서 각 분단에 기여한 누적 점수 (Presence로 공유)
    lastAction: null,                  // 마지막 득점 기록 — 늦게 연 선생님 판 복구용
    matchedPairs: 0,
    totalPairs: 0,
    decks: {},
    sound: true,
    modalOpen: false,
    feedbackTimer: null,
    toastTimer: null
  };

  var timer = { running: false, startedAt: 0, accum: 0, id: null };

  /* ---------------- 실시간 상태 ---------------- */
  var myId = 'u-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  var rt = {
    client: null,
    channel: null,
    status: 'connecting',   // connecting | online | offline
    retry: 0,
    reconnectTimer: null,
    initAttempts: 0,
    teamTotals: { '1': 0, '2': 0 },
    scoresById: {},        // { [studentId]: { '1': n, '2': n } } — 학생별 기여 누적 점수
    resetTs: 0,            // 마지막 '점수 초기화' 시각(에폭). 이보다 오래된 점수는 무시
    metaById: {},          // { [studentId]: { name, team } } — 최고 득점 학생 순위 표시용 이름·분단
    logs: [],
    presence: []
  };

  /* =========================================================
     배경 장식
     ========================================================= */
  function buildDeco() {
    var frag = document.createDocumentFragment();

    // 1) 경기장 스포트라이트 빔 (배경 사진의 양쪽 조명에서 비스듬히 내려오는 빛이 살랑 흔들림)
    [{ x: 2, rot: 24, d: 0 }, { x: 74, rot: -24, d: 1.4 }].forEach(function (b) {
      var el = document.createElement('div');
      el.className = 'deco deco-beam';
      el.style.cssText = 'left:' + b.x + '%;--rot:' + b.rot + 'deg;animation-delay:' + b.d + 's';
      frag.appendChild(el);
    });

    // 2) 별 반짝임
    var starSVG = '<svg viewBox="0 0 32 32"><path d="M16 1.5c1.5 8 5.5 12 14.5 14.5-9 2.5-13 6.5-14.5 14.5-1.5-8-5.5-12-14.5-14.5 9-2.5 13-6.5 14.5-14.5z" fill="#FFF6C8" stroke="#FFD35C" stroke-width="1.6"/></svg>';
    var stars = [
      { x: 10, y: 28, s: 26, d: 0 }, { x: 88, y: 30, s: 30, d: .8 }, { x: 68, y: 84, s: 22, d: 1.5 },
      { x: 24, y: 76, s: 20, d: .4 }, { x: 93, y: 76, s: 24, d: 1.1 }, { x: 44, y: 12, s: 18, d: .2 },
      { x: 57, y: 90, s: 20, d: 1.8 }
    ];
    stars.forEach(function (p) {
      var el = document.createElement('div');
      el.className = 'deco deco-star';
      el.style.cssText = 'left:' + p.x + '%;top:' + p.y + '%;width:' + p.s + 'px;height:' + p.s + 'px;--rot:' + ((p.x * 3) % 30 - 15) + 'deg;animation-delay:' + p.d + 's';
      el.innerHTML = starSVG;
      frag.appendChild(el);
    });

    // 3) 컨페티
    var colors = ['#FFD45E', '#FF8FB0', '#62E0C0', '#A98BFF', '#FFFFFF', '#FFB067'];
    var confetti = [
      [6, 8], [15, 42], [28, 20], [40, 60], [52, 16], [63, 44], [74, 12], [85, 38], [94, 66],
      [9, 84], [22, 92], [36, 82], [58, 86], [70, 74], [80, 92], [91, 22], [47, 36], [33, 50]
    ];
    confetti.forEach(function (p, i) {
      var el = document.createElement('div');
      el.className = 'deco deco-confetti';
      var w = 8 + (i % 4) * 2, h = w * 1.5;
      el.style.cssText = 'left:' + p[0] + '%;top:' + p[1] + '%;width:' + w + 'px;height:' + h + 'px;background:' + colors[i % colors.length] + ';--rot:' + ((i * 37) % 90 - 45) + 'deg;animation-delay:' + (i * .31 % 3) + 's;animation-duration:' + (5 + i % 4) + 's';
      frag.appendChild(el);
    });

    els.bgDeco.appendChild(frag);
  }

  /* =========================================================
     사운드 (Web Audio API · 외부 파일 없음)
     ========================================================= */
  var audio = { ctx: null };
  function ensureAudio() {
    try {
      if (!audio.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audio.ctx = new AC();
      }
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return audio.ctx;
    } catch (e) { return null; }
  }
  function tone(freq, startOffset, dur, type, gainVal, slideTo) {
    if (!state.sound) return;
    var ctx = ensureAudio();
    if (!ctx) return;
    try {
      var t0 = ctx.currentTime + startOffset;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gainVal || 0.12, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    } catch (e) { /* ignore */ }
  }
  function sfxClick() { tone(880, 0, 0.06, 'triangle', 0.05); }
  function sfxFlip() { tone(620, 0, 0.09, 'triangle', 0.1, 900); tone(1240, 0.03, 0.05, 'sine', 0.035); }
  function sfxMatch() {
    tone(1046.5, 0, 0.14, 'sine', 0.13);
    tone(1318.5, 0.1, 0.16, 'sine', 0.13);
    tone(1568, 0.2, 0.3, 'sine', 0.14);
    tone(2093, 0.2, 0.3, 'triangle', 0.045);
  }
  function sfxWrong() { tone(233, 0, 0.2, 'sawtooth', 0.06, 150); tone(196, 0.12, 0.22, 'triangle', 0.07, 130); }
  function sfxRoundClear() {
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
    notes.forEach(function (n, i) { tone(n, i * 0.1, 0.28, 'triangle', 0.11); tone(n * 2, i * 0.1, 0.16, 'sine', 0.035); });
  }

  /* =========================================================
     타이머
     ========================================================= */
  function elapsed() { return timer.accum + (timer.running ? performance.now() - timer.startedAt : 0); }
  function paintTimer() { els.timerText.textContent = fmtTime(elapsed()); }
  function startTimer() {
    if (timer.running) return;
    timer.startedAt = performance.now();
    timer.running = true;
    clearInterval(timer.id);
    timer.id = setInterval(paintTimer, 200);
    paintTimer();
  }
  function pauseTimer() {
    if (!timer.running) return;
    timer.accum += performance.now() - timer.startedAt;
    timer.running = false;
    clearInterval(timer.id);
    timer.id = null;
    paintTimer();
  }
  function resetTimer() {
    clearInterval(timer.id);
    timer.id = null;
    timer.running = false;
    timer.accum = 0;
    timer.startedAt = 0;
    paintTimer();
  }

  /* =========================================================
     피드백 · 토스트 · 흔들림
     ========================================================= */
  function feedback(text, kind) {
    var el = els.feedback;
    el.textContent = text;
    el.className = 'feedback show ' + (kind || 'info');
    clearTimeout(state.feedbackTimer);
    state.feedbackTimer = setTimeout(function () { el.className = 'feedback ' + (kind || 'info'); }, 2600);
  }
  function clearFeedback() {
    clearTimeout(state.feedbackTimer);
    els.feedback.className = 'feedback';
  }
  function shakeInput() {
    els.inputBox.classList.remove('shake');
    void els.inputBox.offsetWidth;
    els.inputBox.classList.add('shake');
    setTimeout(function () { els.inputBox.classList.remove('shake'); }, 380);
  }
  function clearInput() {
    els.typeInput.value = '';
  }
  function toast(text) {
    els.toast.textContent = text;
    els.toast.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { els.toast.classList.add('hidden'); }, 2800);
  }
  function focusInput() {
    if (state.screen !== 'game') return;
    try { els.typeInput.focus({ preventScroll: true }); } catch (e) { els.typeInput.focus(); }
  }

  /* =========================================================
     화면 전환
     ========================================================= */
  function showScreen(name) {
    state.screen = name;
    document.body.dataset.screen = name;
    els.entryScreen.classList.toggle('hidden', name !== 'entry');
    els.gameScreen.classList.toggle('hidden', name !== 'game');
    els.teacherScreen.classList.toggle('hidden', name !== 'teacher');
    if (els.teacherLockScreen) els.teacherLockScreen.classList.toggle('hidden', name !== 'teacher-lock');
    if (name === 'game') {
      fitBoard();
      requestAnimationFrame(fitCardTexts);
    }
    if (name !== 'game') {
      try { els.typeInput.blur(); } catch (e) {}
    }
  }

  /* =========================================================
     이름 · 표시 도우미
     ========================================================= */
  function displayName() {
    if (state.name) return state.name.slice(0, 10);
    return TEAM_LABEL[state.team] + ' 친구';
  }

  /* =========================================================
     입장 화면
     ========================================================= */
  function wireEntry() {
    els.entryRoom.textContent = ROOM;
    Array.prototype.forEach.call(els.entryTeam.querySelectorAll('.team-btn'), function (btn) {
      btn.addEventListener('click', function () {
        sfxClick();
        setTeam(btn.dataset.team, true);
      });
    });
    Array.prototype.forEach.call(els.entryLevel.querySelectorAll('.level-btn'), function (btn) {
      btn.addEventListener('click', function () {
        sfxClick();
        state.level = btn.dataset.level;
        paintEntryLevel();
        paintEntryThemeVisibility();
        updateHud();
      });
    });
    if (els.entryTheme) {
      Array.prototype.forEach.call(els.entryTheme.querySelectorAll('.theme-btn'), function (btn) {
        btn.addEventListener('click', function () {
          sfxClick();
          state.theme = btn.dataset.theme;
          paintEntryTheme();
          updateHud();
        });
      });
    }
    els.entryName.addEventListener('input', function () {
      state.name = els.entryName.value.trim().slice(0, 10);
      updateHud();
      scheduleTrackPresence();
    });
    els.entryName.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        startGameFromEntry();
      }
    });
    els.btnStart.addEventListener('click', startGameFromEntry);
    els.btnEntryTeacher.addEventListener('click', function () { sfxClick(); requestTeacherAccess(); });
  }

  function paintEntryTeam() {
    Array.prototype.forEach.call(els.entryTeam.querySelectorAll('.team-btn'), function (b) {
      b.classList.toggle('is-selected', b.dataset.team === state.team);
    });
  }
  function paintEntryLevel() {
    Array.prototype.forEach.call(els.entryLevel.querySelectorAll('.level-btn'), function (b) {
      b.classList.toggle('is-selected', b.dataset.level === state.level);
    });
  }
  function paintEntryTheme() {
    if (!els.entryTheme) return;
    Array.prototype.forEach.call(els.entryTheme.querySelectorAll('.theme-btn'), function (b) {
      b.classList.toggle('is-selected', b.dataset.theme === state.theme);
    });
  }
  function paintEntryThemeVisibility() {
    if (!els.entryThemeField) return;
    var show = !!(LEVELS[state.level] && LEVELS[state.level].useTheme);
    els.entryThemeField.classList.toggle('hidden', !show);
  }
  function setTeam(team, fromEntry) {
    if (team !== '1' && team !== '2') team = '1';
    state.team = team;
    paintEntryTeam();
    updateHud();
    scheduleTrackPresence();
  }

  function startGameFromEntry() {
    ensureAudio();
    sfxClick();
    state.name = (els.entryName.value || '').trim().slice(0, 10);
    state.started = true;
    state.score = 0;
    state.clearedCards = 0;
    state.combo = 0;
    state.maxCombo = 0;
    updateComboBadge();
    state.decks = {};
    resetTimer();
    showScreen('game');
    clearFeedback();
    clearInput();
    startRound(0);
    trackPresence();
    updateHud();
    updateScoreBadges();
  }

  /* =========================================================
     라운드 · 카드 만들기
     ========================================================= */
  function drawWords(lv, rnd) {
    var need = rnd.cols * rnd.rows; // 카드 한 장에 서로 다른 낱말 하나씩
    var pool;
    var key;
    if (rnd.pool) {
      pool = rnd.pool;
      key = lv.key + ':' + state.roundIndex;
      // 기본 자리 글자 우선 포함(초급 1라운드): 앞의 home개는 반드시 넣고 나머지는 무작위로 채운다
      if (rnd.home) {
        var home = pool.slice(0, rnd.home);
        var rest = shuffle(pool.slice(rnd.home));
        return shuffle(home.concat(rest.slice(0, Math.max(0, need - home.length))));
      }
    } else {
      var tp = THEME_POOLS[state.theme] || THEME_POOLS.winter;
      pool = tp[lv.key] || tp.mid;
      key = lv.key + ':' + state.theme + ':' + state.roundIndex;
    }
    var deck = state.decks[key];
    if (!deck || deck.length < need) {
      deck = shuffle(pool.slice());
      state.decks[key] = deck;
    }
    return deck.splice(0, need);
  }

  function startRound(idx) {
    var lv = LEVELS[state.level];
    var rnd = lv.rounds[idx];
    state.roundIndex = idx;
    state.roundScore = 0;
    state.matchedPairs = 0;
    state.locked = false;
    // 모든 난이도: 카드 1장 = 성공 1개(낱말 하나)
    state.totalPairs = rnd.cols * rnd.rows;

    // 1) 낱말: 카드 수만큼 서로 다른 낱말
    var words = drawWords(lv, rnd);
    // 2) 그림: 카드마다 귀여운 그림 하나 (난이도별 에셋에서 골고루)
    var iconPool = lv.icons.slice();
    var cardIcons = [];
    for (var ii = 0; ii < words.length; ii++) {
      if (!iconPool.length) iconPool = lv.icons.slice();
      cardIcons.push(iconPool.splice(Math.floor(Math.random() * iconPool.length), 1)[0]);
    }
    var cards = words.map(function (w, i) {
      return { word: w, icon: cardIcons[i], id: i, revealed: false, matched: false };
    });
    cards.forEach(function (c, i) {
      var row = Math.floor(i / rnd.cols);
      c.color = CARD_COLORS[(i + row * 2) % CARD_COLORS.length];
    });
    state.cards = cards;
    renderGrid();
    updateHud();
    updateScoreBadges();
    beginRound();
  }

  /* 모든 난이도 공통: 라운드가 바로 열리고, 낱말을 치면 그 카드가 바로 성공한다 */
  function beginRound() {
    state.running = true;
    state.locked = false;
    feedback('카드에 적힌 낱말을 타자로 쳐 보세요! 치면 바로 성공이에요.', 'info');
    if (state.screen === 'game') {
      startTimer();
      focusInput();
    }
  }

  function renderGrid() {
    var rnd = LEVELS[state.level].rounds[state.roundIndex];
    els.grid.style.setProperty('--cols', rnd.cols);
    els.grid.style.setProperty('--rows', rnd.rows);
    var html = state.cards.map(function (c) {
      var goldSrc = V8_GOLD_ICONS[c.icon];
      var backSrc = goldSrc || (ICON_BASE + c.icon + '.webp');
      return '<div class="card" data-id="' + c.id + '" data-word="' + esc(c.word) + '" data-icon="' + esc(c.icon) + '">' +
        '<div class="card-inner">' +
        '<div class="card-face card-front ' + c.color + '"><span class="card-word">' + esc(c.word) + '</span></div>' +
        '<div class="card-face card-back">' +
        '<div class="card-pic"><img' + (goldSrc ? ' class="gold-asset"' : '') + ' src="' + backSrc + '" alt="카드 그림" draggable="false"></div>' +
        '<div class="card-sparkles"><i>⚡</i><i>✦</i><i>⚡</i><i>✦</i></div>' +
        '<span class="card-back-word">' + esc(c.word) + '</span>' +
        '</div>' +
        '</div>' +
        '<span class="card-coin"><i>🪙</i>+1</span>' +
        '<span class="card-plus">+1</span>' +
        '</div>';
    }).join('');
    els.grid.innerHTML = html;
    // 카드가 차례대로 통통 튀며 등장 (등장이 끝나면 .entered로 애니메이션을 끄고, 흔들림 뒤 재생 방지)
    Array.prototype.forEach.call(els.grid.querySelectorAll('.card'), function (card, i) {
      card.style.animationDelay = Math.min(i * 28, 400) + 'ms';
      card.addEventListener('animationend', function onEnter(ev) {
        if (ev.target !== card || ev.animationName !== 'cardIn') return;
        card.classList.add('entered');
        card.style.animationDelay = '';
        card.removeEventListener('animationend', onEnter);
      });
    });
    requestAnimationFrame(function () { fitBoard(); requestAnimationFrame(fitCardTexts); });
  }

  /* v8: 보드 폭을 화면 높이·카드 비율(1.35)에 맞춰 계산 → 4×3은 820px(화면 65%), 4×4·6×5는 더 좁게 콤팩트하게 */
  function fitBoard() {
    if (state.screen !== 'game') return;
    var wrap = els.boardWrap, board = els.board;
    if (!wrap || !board) return;
    var rnd = LEVELS[state.level] && LEVELS[state.level].rounds[state.roundIndex];
    if (!rnd) return;
    if (window.innerWidth <= 860) { board.style.width = ''; return; }
    var cols = rnd.cols, rows = rnd.rows;
    var gapPx = parseFloat(getComputedStyle(els.grid).columnGap) || 12;
    var availH = wrap.clientHeight;
    if (!availH) return;
    var availW = Math.min(window.innerWidth - 40, window.innerWidth - 420, 820);
    var ratio = 1.35;
    var pad = 18; // .board-inner 위·아래 여백
    var wByH = ((availH - pad - gapPx * (rows - 1)) / rows) * ratio * cols + gapPx * (cols - 1);
    var w = Math.max(320, Math.floor(Math.min(availW, wByH)));
    board.style.width = w + 'px';
  }

  function fitCardTexts() {
    if (state.screen !== 'game') return;
    var cards = els.grid.querySelectorAll('.card');
    Array.prototype.forEach.call(cards, function (card) {
      var front = card.querySelector('.card-front');
      var wordEl = card.querySelector('.card-word');
      if (!front || !wordEl) return;
      var w = front.clientWidth;
      var h = front.clientHeight;
      if (!w || !h) return;
      var len = Array.from(wordEl.textContent).length;
      var availW = w * 0.88;
      var byWidth = availW / (len * 1.06 + 0.12);
      var byHeight = h * 0.48;
      var size = Math.max(10, Math.min(byWidth, byHeight, 92));
      wordEl.style.fontSize = size.toFixed(1) + 'px';
    });
  }

  function cardEl(id) {
    return els.grid.querySelector('.card[data-id="' + id + '"]');
  }

  /* 카드 성공 순간: 카드 주변으로 황금 별·번개 스파크 8개가 팡 터짐 */
  var SPARK_ICONS = ['✦', '⚡', '★', '✨', '✦', '⚡', '★', '✨'];
  function burstSparks(el) {
    if (!el) return;
    var w = el.clientWidth || 120, h = el.clientHeight || 80;
    var n = 8;
    for (var i = 0; i < n; i++) {
      var ang = (Math.PI * 2 * i) / n + (Math.random() - .5) * 0.5;
      var dist = Math.max(w, h) * (0.62 + Math.random() * 0.32);
      var dx = Math.cos(ang) * dist * 1.12;
      var dy = Math.sin(ang) * dist * 0.9;
      var sp = document.createElement('i');
      sp.className = 'spark-p';
      sp.textContent = SPARK_ICONS[i % SPARK_ICONS.length];
      sp.style.setProperty('--dx', dx.toFixed(1) + 'px');
      sp.style.setProperty('--dy', dy.toFixed(1) + 'px');
      sp.style.setProperty('--mx', (dx * 0.55).toFixed(1) + 'px');
      sp.style.setProperty('--my', (dy * 0.55).toFixed(1) + 'px');
      sp.style.setProperty('--s', (14 + (i % 3) * 5) + 'px');
      sp.style.setProperty('--delay', (i * 12) + 'ms');
      el.appendChild(sp);
      (function (node) {
        setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 950);
      })(sp);
    }
  }

  /* =========================================================
     타자 입력 → 카드 뒤집기 (전 난이도: 치면 바로 성공!)
     ========================================================= */
  var composing = false;
  var enterDownAt = 0;
  var pendingComposingEnter = false;
  var composeSubmitAt = 0;

  function submitTyped() {
    if (state.screen !== 'game') return;
    if (!state.running) return;
    var raw = els.typeInput.value;
    var word = raw.replace(/\s+/g, '');
    if (!word) { shakeInput(); return; }

    if (state.locked) {
      feedback('잠깐! 카드를 확인하고 있어요.', 'info');
      clearInput();
      return;
    }

    submitSimple(word);
  }

  /* 낱말을 정확히 치고 Enter → 그 카드 바로 완료(황금별 + 반짝임 + 딩동댕) + 1점 */
  function submitSimple(word) {
    var target = null;
    for (var i = 0; i < state.cards.length; i++) {
      var c = state.cards[i];
      if (!c.matched && c.word === word) { target = c; break; }
    }
    if (!target) {
      var isDone = state.cards.some(function (c) { return c.matched && c.word === word; });
      shakeInput();
      clearInput();
      if (state.combo > 0) { state.combo = 0; updateComboBadge(); }
      if (isDone) feedback('이미 성공한 낱말이에요! 다른 낱말을 쳐 보세요.', 'warn');
      else feedback('앗, 다시 한 번 쳐 볼까요?', 'bad');
      return;
    }

    clearInput();
    target.matched = true;
    target.revealed = false;
    var el = cardEl(target.id);
    if (el) {
      el.classList.remove('revealed', 'wrong-glow', 'shake', 'plus-pop');
      el.classList.add('matched');
      void el.offsetWidth;
      el.classList.add('plus-pop');
      burstSparks(el);
      setTimeout(function () { el.classList.remove('plus-pop'); }, 1000);
    }
    sfxMatch();
    state.matchedPairs += 1;
    state.clearedCards += 1;
    state.combo += 1;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    flashCombo();
    feedback('성공! 🎉 ‘' + target.word + '’ 카드를 맞혔어요. +1점', 'ok');
    recordScore(1, target.word, 'clear');
    updateHud();

    if (state.matchedPairs >= state.totalPairs) {
      setTimeout(function () {
        if (state.running) onRoundClear();
      }, 450);
    } else {
      focusInput();
    }
  }

  /* =========================================================
     라운드 클리어 · 최종 축하
     ========================================================= */
  function onRoundClear() {
    state.running = false;
    state.locked = true;
    pauseTimer();
    sfxRoundClear();
    spawnConfetti(46);
    clearInput();
    try { els.typeInput.blur(); } catch (e) {}

    var isFinal = state.roundIndex >= LEVELS[state.level].rounds.length - 1;
    setTimeout(function () {
      if (isFinal) openFinalModal();
      else openRoundClearModal();
    }, 950);
  }

  function openRoundClearModal() {
    var lv = LEVELS[state.level];
    var nextRnd = lv.rounds[state.roundIndex + 1];
    var nextCount = nextRnd ? nextRnd.cols * nextRnd.rows : 0;
    openModal(
      '<div class="modal-emoji">🎉</div>' +
      '<div class="modal-title">' + (state.roundIndex + 1) + '라운드 클리어!</div>' +
      '<p class="modal-sub">낱말을 모두 맞혔어요. 정말 잘했어요!</p>' +
      '<div class="modal-stats">' +
      '<div class="stat"><b>+' + state.roundScore + '</b><span>라운드 점수</span></div>' +
      '<div class="stat"><b>' + state.score + '</b><span>총 점수</span></div>' +
      '<div class="stat"><b>' + fmtTime(elapsed()) + '</b><span>걸린 시간</span></div>' +
      '</div>' +
      '<div class="modal-btns">' +
      '<button type="button" class="btn-big btn-primary" data-action="next-round" data-primary="1">다음 라운드 (' + nextCount + '장) ▶</button>' +
      '<button type="button" class="btn-big btn-ghost" data-action="to-entry">그만하기</button>' +
      '</div>'
    );
  }

  function openFinalModal() {
    var lv = LEVELS[state.level];
    var nextLv = lv.next ? LEVELS[lv.next] : null;
    var prevLv = state.level === 'hard' ? LEVELS.mid : null;
    var altBtn = nextLv
      ? '<button type="button" class="btn-big btn-mint" data-action="level-up" data-primary="1">' + nextLv.name + ' 올라가기 🚀</button>'
      : (prevLv ? '<button type="button" class="btn-big btn-ghost" data-action="level-down">중급으로 돌아가기</button>' : '');
    openModal(
      '<div class="modal-emoji">🏆</div>' +
      '<div class="modal-title">축하합니다!</div>' +
      '<p class="modal-sub">' + lv.name + ' 3라운드를 모두 깼어요! 정말 멋져요.</p>' +
      '<div class="modal-stats">' +
      '<div class="stat"><b>' + state.score + '</b><span>총 점수</span></div>' +
      '<div class="stat"><b>' + fmtTime(elapsed()) + '</b><span>걸린 시간</span></div>' +
      '<div class="stat"><b>' + state.clearedCards + '</b><span>맞힌 카드</span></div>' +
      '</div>' +
      '<div class="modal-btns">' +
      '<button type="button" class="btn-big btn-primary" data-action="restart" data-primary="' + (altBtn ? '0' : '1') + '">다시 도전 🔁</button>' +
      altBtn +
      '</div>' +
      '<div class="modal-btns" style="margin-top:12px">' +
      '<button type="button" class="mini-btn" data-action="to-entry">입장 화면으로</button>' +
      '</div>'
    );
  }

  function nextRound() {
    closeModal();
    clearFeedback();
    clearInput();
    startRound(state.roundIndex + 1);
  }

  function restartGame(levelKey) {
    closeModal();
    if (levelKey && LEVELS[levelKey]) state.level = levelKey;
    state.score = 0;
    state.roundScore = 0;
    state.clearedCards = 0;
    state.combo = 0;
    state.maxCombo = 0;
    updateComboBadge();
    state.decks = {};
    resetTimer();
    clearFeedback();
    clearInput();
    startRound(0);
  }

  function goToEntry() {
    closeModal();
    state.running = false;
    state.locked = false;
    state.started = false;
    state.combo = 0;
    state.maxCombo = 0;
    updateComboBadge();
    pauseTimer();
    resetTimer();
    clearFeedback();
    clearInput();
    showScreen('entry');
    state.inTeacher = false;
    paintEntryThemeVisibility();
    trackPresence();
  }

  /* =========================================================
     모달
     ========================================================= */
  function openModal(html, cls) {
    els.modalCard.className = 'modal-card' + (cls ? ' ' + cls : '');
    els.modalCard.innerHTML = html;
    els.modalRoot.classList.remove('hidden');
    state.modalOpen = true;
    try { els.typeInput.blur(); } catch (e) {}
  }
  function closeModal() {
    els.modalRoot.classList.add('hidden');
    els.modalCard.innerHTML = '';
    els.modalCard.className = 'modal-card';
    state.modalOpen = false;
  }

  function openSwitchModal() {
    var html =
      '<div class="modal-emoji">🙋</div>' +
      '<div class="modal-title" style="font-size:34px">분단 바꾸기</div>' +
      '<p class="modal-sub">어느 분단으로 참여할까요?</p>' +
      '<div class="team-picker">' +
      teamBtnHTML('1', true) + teamBtnHTML('2', true) +
      '</div>' +
      '<div class="modal-btns"><button type="button" class="btn-big btn-ghost" data-action="close-switch">닫기</button></div>';
    openModal(html, 'modal-switch');
    paintSwitchSelection();
  }
  function teamBtnHTML(team, compact) {
    var emoji = team === '1' ? '🩷' : '💚';
    var name = TEAM_LABEL[team];
    var desc = '분단 대결 참여';
    return '<button type="button" class="team-btn team-btn-' + team + (state.team === team ? ' is-selected' : '') + '" data-switch-team="' + team + '">' +
      '<span class="team-btn-emoji">' + emoji + '</span>' +
      '<span class="team-btn-name">' + name + '</span>' +
      '<span class="team-btn-desc">' + desc + '</span>' +
      '<span class="team-btn-check">✓ 선택됨</span>' +
      '</button>';
  }
  function paintSwitchSelection() {
    if (!els.modalCard) return;
    Array.prototype.forEach.call(els.modalCard.querySelectorAll('[data-switch-team]'), function (b) {
      b.classList.toggle('is-selected', b.dataset.switchTeam === state.team);
    });
  }

  /* 모달 안 버튼 처리 (이벤트 위임) */
  function wireModal() {
    els.modalCard.addEventListener('click', function (e) {
      var t = e.target.closest('[data-action], [data-switch-team]');
      if (!t) return;
      if (t.dataset.switchTeam) {
        sfxClick();
        setTeam(t.dataset.switchTeam);
        paintSwitchSelection();
        feedback(TEAM_LABEL[state.team] + '으로 바꿨어요! 이제부터 ' + TEAM_LABEL[state.team] + ' 점수에 더해져요.', 'info');
        toast('이제 ' + TEAM_LABEL[state.team] + '으로 참여해요!');
        setTimeout(function () { closeModal(); focusInput(); }, 260);
        return;
      }
      var act = t.dataset.action;
      sfxClick();
      if (act === 'next-round') nextRound();
      else if (act === 'restart') restartGame();
      else if (act === 'level-up') restartGame(LEVELS[state.level].next);
      else if (act === 'level-down') restartGame('mid');
      else if (act === 'to-entry') goToEntry();
      else if (act === 'close-switch') { closeModal(); focusInput(); }
      else if (act === 'teacher-unlock') submitTeacherLockModal();
      else if (act === 'close-teacher-lock') { closeModal(); if (state.screen === 'game') focusInput(); }
    });
  }

  /* =========================================================
     점수 · HUD
     ========================================================= */
  function bumpBadge(team) {
    Array.prototype.forEach.call(document.querySelectorAll('.tug-side.side' + team), function (el) {
      el.classList.remove('bump');
      void el.offsetWidth;
      el.classList.add('bump');
      setTimeout(function () { el.classList.remove('bump'); }, 420);
    });
    var panel = team === '1' ? els.tp1 : els.tp2;
    if (panel) {
      panel.classList.remove('score-bump');
      void panel.offsetWidth;
      panel.classList.add('score-bump');
      setTimeout(function () { panel.classList.remove('score-bump'); }, 460);
    }
  }
  function renderTugs() {
    var s1 = Math.max(0, Number(rt.teamTotals['1']) || 0);
    var s2 = Math.max(0, Number(rt.teamTotals['2']) || 0);
    var total = s1 + s2;
    var p1 = total > 0 ? (s1 / total * 100) : 50;
    Array.prototype.forEach.call(document.querySelectorAll('.tug'), function (tug) {
      var side1 = tug.querySelector('.tug-side.side1');
      var side2 = tug.querySelector('.tug-side.side2');
      var vs = tug.querySelector('.tug-vs');
      var track = tug.querySelector('.tug-track');
      if (side1) side1.style.width = p1 + '%';
      if (side2) side2.style.width = (100 - p1) + '%';
      if (vs) {
        // VS 배지는 트랙 안에서만 움직인다(트랙 밖 팀명·점수 칩과 절대 겹치지 않게 px 기준으로 제한).
        var tw = (track && track.clientWidth) || 1;
        var padPct = Math.min(42, ((vs.offsetWidth || 44) / 2 + 3) / tw * 100);
        vs.style.left = Math.min(100 - padPct, Math.max(padPct, p1)) + '%';
      }
    });
  }
  function updateScoreBadges() {
    var s1 = rt.teamTotals['1'];
    var s2 = rt.teamTotals['2'];
    Array.prototype.forEach.call(document.querySelectorAll('.tug-score-1'), function (el) { el.textContent = s1; });
    Array.prototype.forEach.call(document.querySelectorAll('.tug-score-2'), function (el) { el.textContent = s2; });
    renderTugs();
    if (state.inTeacher) renderTeacherScores();
  }
  function updateComboBadge() {
    var badge = els.comboBadge, cnt = els.comboCount;
    if (!badge || !cnt) return;
    cnt.textContent = state.combo;
    badge.classList.toggle('hot', state.combo >= 3);
    badge.classList.toggle('zero', state.combo <= 0);
  }
  function flashCombo() {
    updateComboBadge();
    var badge = els.comboBadge;
    if (!badge) return;
    badge.classList.remove('flash', 'pop');
    void badge.offsetWidth;
    badge.classList.add(state.combo >= 2 ? 'pop' : 'flash');
    setTimeout(function () { badge.classList.remove('flash', 'pop'); }, 650);
  }
  function updateHud() {
    var lv = LEVELS[state.level];
    var rnd = lv.rounds[state.roundIndex];
    els.pillLevel.textContent = lv.name;
    els.pillGrade.textContent = lv.grade;
    if (lv.useTheme) {
      var th = THEMES[state.theme] || THEMES.winter;
      els.pillTheme.textContent = th.chip;
    } else {
      els.pillTheme.textContent = (rnd && rnd.theme) || lv.theme;
    }
    var remain = Math.max(0, state.totalPairs - state.matchedPairs);
    els.pillRound.textContent = '스테이지 ' + (state.roundIndex + 1);
    if (els.pillRemain) els.pillRemain.textContent = remain;
    els.meChip.textContent = '🙋 ' + TEAM_LABEL[state.team] + ' · ' + displayName();
    paintEntryTeam();
    paintEntryLevel();
    paintEntryTheme();
  }

  /* =========================================================
     실시간 (Supabase Broadcast + Presence)
     ========================================================= */
  function setConn(status) {
    rt.status = status;
    var pill = els.tConn;
    if (pill) {
      if (status === 'online') { pill.textContent = '🟢 실시간 연결됨'; pill.className = 'pill pill-conn online'; }
      else if (status === 'offline') { pill.textContent = '🟠 혼자 모드 (오프라인)'; pill.className = 'pill pill-conn offline'; }
      else { pill.textContent = '🟡 연결 중...'; pill.className = 'pill pill-conn'; }
    }
    renderPeoplePill();
  }

  function presencePayload() {
    var isT = state.inTeacher;
    var la = state.lastAction;
    return {
      id: myId,
      name: isT ? '선생님' : displayName(),
      team: isT ? null : state.team,
      level: isT ? null : state.level,
      role: isT ? 'teacher' : 'student',
      started: isT ? false : !!state.started,
      // 이번 세션(초기화 이후)에서 각 분단에 기여한 누적 점수 → 선생님 판·배지가 presence만으로 총점 복원
      c1: isT ? 0 : (state.contributed['1'] || 0),
      c2: isT ? 0 : (state.contributed['2'] || 0),
      // 마지막 득점(늦게 연 선생님 판의 '최근 점수 기록'에 한 줄 복구용)
      lw: (isT || !la) ? '' : la.word,
      la: (isT || !la) ? '' : la.action,
      lp: (isT || !la) ? 0 : la.points,
      lt: (isT || !la) ? 0 : la.ts,
      ltm: (isT || !la) ? null : la.team,
      resetTs: rt.resetTs,
      st: Date.now()   // 매번 새 payload → presence sync가 확실히 전파되도록
    };
  }

  var presenceTimer = null;
  function scheduleTrackPresence(delay) {
    clearTimeout(presenceTimer);
    presenceTimer = setTimeout(trackPresence, typeof delay === 'number' ? delay : 350);
  }
  function trackPresence() {
    // 선생님 판 잠금 화면에 있는 동안은 방에 접속 인원으로 나타나지 않는다
    if (state.screen === 'teacher-lock') { renderPeoplePill(); return; }
    var ch = rt.channel;
    if (!ch || rt.status !== 'online') { renderPeoplePill(); return; }
    try {
      var p = ch.track(presencePayload());
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* ignore */ }
  }

  function readPresence() {
    if (!rt.channel || typeof rt.channel.presenceState !== 'function') return rt.presence || [];
    var raw = rt.channel.presenceState() || {};
    var map = {};
    Object.keys(raw).forEach(function (key) {
      var arr = raw[key] || [];
      arr.forEach(function (m) {
        if (m && m.id) map[m.id] = m;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function presenceStudents() {
    return readPresence().filter(function (p) { return p.role !== 'teacher'; });
  }

  function ensureScoreEntry(id) {
    if (!rt.scoresById[id]) rt.scoresById[id] = { '1': 0, '2': 0 };
    return rt.scoresById[id];
  }
  function recomputeTeamTotals() {
    var t = { '1': 0, '2': 0 };
    Object.keys(rt.scoresById).forEach(function (id) {
      var e = rt.scoresById[id];
      if (!e) return;
      t['1'] += Math.max(0, Number(e['1']) || 0);
      t['2'] += Math.max(0, Number(e['2']) || 0);
    });
    rt.teamTotals = t;
    return t;
  }
  function refreshScoreViews() {
    updateScoreBadges();
    if (state.inTeacher) {
      renderTeacherScores();
      renderTeacherRanking();
    }
  }

  // 선생님 점수 초기화(브로드캐스트 또는 선생님 presence의 resetTs)를 이 클라이언트에 반영
  function applyResetEpoch(ts, fromBroadcast) {
    ts = Number(ts);
    if (!isFinite(ts) || ts <= 0) return;
    if (ts <= rt.resetTs) return;
    rt.resetTs = ts;
    rt.scoresById = {};
    rt.teamTotals = { '1': 0, '2': 0 };
    rt.logs = [];
    // 초기화보다 먼저 들어와 있던 세션이면 내 기여 점수도 0부터 다시 센다.
    // (초기화 이후에 새로 들어온 학생은 방금 딴 점수만 있으므로 유지)
    if (!state.inTeacher && (fromBroadcast || ts >= joinedAt)) {
      state.contributed = { '1': 0, '2': 0 };
    }
    refreshScoreViews();
    trackPresence();
  }

  // presence에 보고된 학생별 c1/c2를 scoresById에 병합(큰 값 사용 → 중복 합산 없음)
  function mergePresenceScores(list) {
    var teacherEpoch = 0;
    list.forEach(function (p) {
      if (p && p.role === 'teacher' && p.id !== myId) {
        var tr = Number(p.resetTs) || 0;
        if (tr > teacherEpoch) teacherEpoch = tr;
      }
    });
    if (teacherEpoch > rt.resetTs) {
      // 브로드캐스트를 놓쳤어도 선생님 presence의 resetTs로 초기화를 따라잡는다
      applyResetEpoch(teacherEpoch, false);
      return;
    }
    var changed = false;
    var metaChanged = false;
    var addedLogs = false;
    list.forEach(function (p) {
      if (!p || !p.id || p.role === 'teacher') return;
      var pr = Number(p.resetTs) || 0;
      if (pr < rt.resetTs) return;   // 초기화 이전에 낸 옛 점수는 무시
      // 이름·분단을 기억해 두어 최고 득점 학생 순위에 표시한다 (접속이 끊겨도 유지)
      if (p.name) {
        var prevMeta = rt.metaById[p.id];
        var nextName = String(p.name).slice(0, 12);
        var nextTeam = p.team === '2' ? '2' : (p.team === '1' ? '1' : null);
        if (nextTeam && (!prevMeta || prevMeta.name !== nextName || prevMeta.team !== nextTeam)) {
          rt.metaById[p.id] = { name: nextName, team: nextTeam };
          metaChanged = true;
        }
      }
      var c1 = Math.max(0, Number(p.c1) || 0);
      var c2 = Math.max(0, Number(p.c2) || 0);
      var cur = ensureScoreEntry(p.id);
      if (c1 > cur['1']) { cur['1'] = c1; changed = true; }
      if (c2 > cur['2']) { cur['2'] = c2; changed = true; }
      // 방송을 놓친 득점도 있으면 마지막 득점 한 줄을 로그에 채워 넣는다(이미 있으면 건너뜀)
      if (p.lt && (c1 > 0 || c2 > 0)) {
        var act = (p.la === 'flip' || p.la === 'clear') ? p.la : 'match';
        var lkey = [p.id, p.lt, p.lp, act, p.lw || ''].join('|');
        var exists = rt.logs.some(function (l) { return l.key === lkey; });
        if (!exists) {
          rt.logs.unshift({
            ts: Number(p.lt) || Date.now(),
            name: String(p.name || '친구').slice(0, 12),
            team: (p.ltm === '1' || p.ltm === '2') ? p.ltm : (p.team === '2' ? '2' : '1'),
            points: Number(p.lp) || 0,
            word: p.lw || '',
            round: 0,
            action: act,
            key: lkey
          });
          addedLogs = true;
        }
      }
    });
    if (addedLogs) {
      rt.logs.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      if (rt.logs.length > 40) rt.logs.length = 40;
    }
    if (changed || metaChanged) {
      if (changed) recomputeTeamTotals();
      refreshScoreViews();
    }
  }

  function renderPresence() {
    rt.presence = readPresence();
    mergePresenceScores(rt.presence);
    renderPeoplePill();
    if (state.inTeacher) {
      renderTeacherPresence();
      renderTeacherRanking();
    }
    updateScoreBadges();
  }

  function renderPeoplePill() {
    var students = null;
    if (rt.status === 'online') {
      students = presenceStudents();
    }
    var n = students ? Math.max(students.length, 1) : 1;
    if (els.pillPeople) {
      els.pillPeople.textContent = '👥 ' + n + '명';
      els.pillPeople.title = rt.status === 'online' ? '같은 방 접속 인원' : '오프라인 · 혼자 플레이 중';
    }
    if (els.tPeople) els.tPeople.textContent = '👥 접속 ' + (students ? students.length : 0) + '명';
  }

  function onRemoteScore(p) {
    if (!p || p.type !== 'score') return;
    if (!p.id || p.id === myId) return;
    if (p.team !== '1' && p.team !== '2') return;
    var pts = Number(p.points);
    if (!isFinite(pts) || pts <= 0 || pts > 200) return;
    var pr = Number(p.resetTs) || 0;
    if (pr < rt.resetTs) return; // 초기화 이전에 나온 옛 점수는 무시
    if (p.name) rt.metaById[p.id] = { name: String(p.name).slice(0, 12), team: p.team === '2' ? '2' : '1' };
    var cur = ensureScoreEntry(p.id);
    if (p.c1 !== undefined || p.c2 !== undefined) {
      var c1 = Math.max(0, Number(p.c1) || 0);
      var c2 = Math.max(0, Number(p.c2) || 0);
      if (c1 > cur['1']) cur['1'] = c1;
      if (c2 > cur['2']) cur['2'] = c2;
    } else {
      cur[p.team] += pts; // 예전 버전 클라이언트 호환
    }
    recomputeTeamTotals();
    addLog(p);
    bumpBadge(p.team);
    if (state.inTeacher) {
      renderTeacherScores();
      renderTeacherRanking();
    } else {
      updateScoreBadges();
    }
  }

  function onRemoteReset(p) {
    var ts = Number(p && (p.resetTs || p.ts)) || 0;
    if (ts <= rt.resetTs) return;
    applyResetEpoch(ts, true);
    if (state.inTeacher) {
      renderTeacherScores();
      renderTeacherRanking();
    } else if (state.screen === 'game') {
      toast('선생님이 점수를 초기화했어요!');
    }
    updateScoreBadges();
  }

  // 선생님이 새로 열거나 복귀했을 때 → 학생은 최신 c1/c2·resetTs를 즉시 다시 보고
  function onRequestSync(p) {
    if (!p || p.type !== 'request_sync') return;
    if (rt.status !== 'online') return;
    trackPresence();
    renderPresence();
  }

  function broadcast(event, payload) {
    var ch = rt.channel;
    if (!ch || rt.status !== 'online') return;
    try {
      var res = ch.send({ type: 'broadcast', event: event, payload: payload });
      if (res && res.catch) res.catch(function () {});
    } catch (e) { /* ignore */ }
  }

  // 점수 반영 + 즉시 브로드캐스트 (action: 'flip' 카드 뒤집기 +1 | 'match' 짝 맞춤 +10+콤보)
  function recordScore(points, word, action) {
    var team = state.team;
    var act = action || 'match';
    var tsNow = Date.now();
    state.score += points;
    state.roundScore += points;
    if (team === '1' || team === '2') {
      state.contributed[team] = (state.contributed[team] || 0) + points;
      state.lastAction = { word: word || '', action: act, points: points, ts: tsNow, team: team };
      var mine = ensureScoreEntry(myId);
      mine[team] = Math.max(mine[team] || 0, state.contributed[team]);
      recomputeTeamTotals();
      bumpBadge(team);
      scheduleTrackPresence(60);   // presence의 c1/c2를 곧바로 최신으로
      broadcast('score', {
        type: 'score',
        id: myId,
        name: displayName(),
        team: team,
        action: act,
        points: points,
        totalScore: state.score,
        c1: state.contributed['1'],
        c2: state.contributed['2'],
        resetTs: rt.resetTs,
        level: state.level,
        round: state.roundIndex + 1,
        word: word,
        ts: tsNow
      });
    }
    updateScoreBadges();
  }

  // (성공 점수는 submitSimple → recordScore(1, word, 'clear') 에서 바로 반영)

  function addLog(p) {
    var entry = {
      ts: p.ts || Date.now(),
      name: (p.name || (TEAM_LABEL[p.team] + ' 친구')).slice(0, 12),
      team: p.team,
      points: Number(p.points) || 0,
      word: p.word || '',
      round: p.round || 0,
      action: (p.action === 'flip' || p.action === 'clear') ? p.action : 'match',
      key: [p.id, p.ts, p.points, p.action || 'match', p.word || ''].join('|')
    };
    if (rt.logs.some(function (l) { return l.key === entry.key; })) return; // 같은 점수 기록 중복 방지
    rt.logs.unshift(entry);
    if (rt.logs.length > 40) rt.logs.length = 40;
  }

  /* ---------- 연결 초기화 ---------- */
  function initRealtime() {
    if (rt.status === 'online' || rt.status === 'connecting' && rt._connecting) return;
    if (rt.initAttempts >= 3) { setConn('offline'); return; }
    rt.initAttempts += 1;
    rt._connecting = true;
    setConn('connecting');

    if (typeof WebSocket === 'undefined') {
      rt._connecting = false;
      setConn('offline');
      return;
    }

    withTimeout(import(SUPABASE_CDN), 7000).then(function (mod) {
      var createClient = mod && (mod.createClient || (mod.default && mod.default.createClient));
      if (!createClient) throw new Error('createClient 없음');
      rt.client = createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 20 } }
      });
      rt._connecting = false;
      openChannel();
    }).catch(function (err) {
      rt._connecting = false;
      console.warn('[타자 카드 뒤집기] 실시간 연결을 사용할 수 없어 혼자 모드로 동작합니다.', err);
      setConn('offline');
      scheduleInitRetry();
    });
  }

  function scheduleInitRetry() {
    if (rt.initAttempts >= 3) return;
    setTimeout(function () {
      if (rt.status !== 'online') initRealtime();
    }, 15000 * rt.initAttempts);
  }

  function openChannel() {
    if (!rt.client) return;
    if (rt.channel) {
      try { rt.client.removeChannel(rt.channel); } catch (e) {}
      rt.channel = null;
    }
    var ch;
    try {
      ch = rt.client.channel(CHANNEL_PREFIX + ROOM, {
        config: { presence: { key: myId }, broadcast: { self: false } }
      });
    } catch (e) {
      setConn('offline');
      return;
    }
    ch.on('broadcast', { event: 'score' }, function (msg) { onRemoteScore(msg && msg.payload); })
      .on('broadcast', { event: 'reset' }, function (msg) { onRemoteReset(msg && msg.payload); })
      .on('broadcast', { event: 'request_sync' }, function (msg) { onRequestSync(msg && msg.payload); })
      .on('presence', { event: 'sync' }, function () { if (rt.channel === ch) renderPresence(); })
      .on('presence', { event: 'join' }, function () { if (rt.channel === ch) renderPresence(); })
      .on('presence', { event: 'leave' }, function () { if (rt.channel === ch) renderPresence(); })
      .subscribe(function (status) {
        if (rt.channel !== ch) return;
        if (status === 'SUBSCRIBED') {
          rt.retry = 0;
          setConn('online');
          trackPresence();
          renderPresence();
          if (state.inTeacher) {
            // 선생님 판이 새로 열렸을 때 → 접속 중인 학생이 최신 점수를 presence로 다시 보고
            setTimeout(function () {
              if (rt.channel === ch) broadcast('request_sync', { type: 'request_sync', ts: Date.now() });
            }, 250);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConn('offline');
          scheduleReconnect();
        }
      });
    rt.channel = ch;
  }

  function scheduleReconnect() {
    if (rt.reconnectTimer) return;
    rt.retry += 1;
    var delay = Math.min(6000 * rt.retry, 20000);
    rt.reconnectTimer = setTimeout(function () {
      rt.reconnectTimer = null;
      if (rt.status !== 'online' && rt.client) openChannel();
    }, delay);
  }

  // iOS Safari 앱 전환 후 복귀 · 네트워크 복구 · bfcache 복원 대응
  var lastResumeAt = 0;
  function resumeRealtime() {
    if (document.hidden) return;
    var now = Date.now();
    if (now - lastResumeAt < 500) return;
    lastResumeAt = now;
    var ch = rt.channel;
    var sockOk = true;
    try {
      if (rt.client && rt.client.realtime && typeof rt.client.realtime.isConnected === 'function') {
        sockOk = !!rt.client.realtime.isConnected();
      }
    } catch (e) { sockOk = true; }
    if (rt.status === 'online' && ch && sockOk) {
      trackPresence();
      renderPresence();
      if (state.inTeacher) {
        broadcast('request_sync', { type: 'request_sync', ts: now });
      }
      return;
    }
    // 끊어졌으면 다시 연결한다
    try {
      if (rt.client && rt.client.realtime && typeof rt.client.realtime.connect === 'function') rt.client.realtime.connect();
    } catch (e) {}
    if (rt.client) {
      clearTimeout(rt.reconnectTimer);
      rt.reconnectTimer = null;
      rt.retry = 0;
      rt.initAttempts = 0;
      setConn('connecting');
      openChannel();
    } else if (!rt._connecting) {
      rt.initAttempts = 0;
      initRealtime();
    }
  }

  /* =========================================================
     선생님 판 잠금 (비밀번호 확인)
     ========================================================= */
  function readTeacherUnlocked() {
    try { return sessionStorage.getItem(TEACHER_SESSION_KEY) === '1'; } catch (e) { return false; }
  }
  function saveTeacherUnlocked() {
    state.teacherUnlocked = true;
    try { sessionStorage.setItem(TEACHER_SESSION_KEY, '1'); } catch (e) { /* ignore */ }
  }
  function isTeacherPassword(value) {
    return String(value == null ? '' : value).trim() === TEACHER_PASSWORD;
  }

  // 학생 화면의 '선생님 판 열기' 버튼 → 이미 통과했으면 바로, 아니면 비밀번호 모달
  function requestTeacherAccess() {
    if (state.teacherUnlocked) { enterTeacherView(); return; }
    openTeacherLockModal();
  }

  // ?role=teacher 로 직접 들어온 경우: 비밀번호를 통과하기 전에는 선생님 판을 아예 가린다
  function showTeacherLockScreen() {
    state.inTeacher = false;
    showScreen('teacher-lock');
    if (els.lockError) els.lockError.textContent = '';
    if (els.lockPw) {
      els.lockPw.value = '';
      try { els.lockPw.blur(); } catch (e) {}
    }
    try { if (rt.channel) rt.channel.untrack(); } catch (e) {}
  }

  function openTeacherLockModal() {
    openModal(
      '<div class="modal-emoji">🔒</div>' +
      '<div class="modal-title" style="font-size:36px">선생님 판</div>' +
      '<p class="modal-sub">선생님만 들어올 수 있어요.<br>선생님 비밀번호를 입력해 주세요.</p>' +
      '<div class="lock-form">' +
      '<input id="modal-lock-pw" class="lock-input" type="password" inputmode="numeric" maxlength="4" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="비밀번호" aria-label="선생님 비밀번호">' +
      '</div>' +
      '<p id="modal-lock-error" class="lock-error" role="alert" aria-live="polite"></p>' +
      '<div class="modal-btns">' +
      '<button type="button" class="btn-big btn-primary" data-action="teacher-unlock" data-primary="1">들어가기</button>' +
      '<button type="button" class="btn-big btn-ghost" data-action="close-teacher-lock">학생 화면으로 돌아가기</button>' +
      '</div>',
      'modal-lock'
    );
    var input = els.modalCard.querySelector('#modal-lock-pw');
    if (input) { try { input.focus(); } catch (e) {} }
  }

  function submitTeacherLockModal() {
    var input = els.modalCard.querySelector('#modal-lock-pw');
    var err = els.modalCard.querySelector('#modal-lock-error');
    if (isTeacherPassword(input && input.value)) {
      saveTeacherUnlocked();
      closeModal();
      enterTeacherView();
      return;
    }
    if (err) err.textContent = '비밀번호가 맞지 않습니다.';
    if (input) {
      input.value = '';
      input.classList.remove('shake');
      void input.offsetWidth;
      input.classList.add('shake');
      try { input.focus(); } catch (e) {}
    }
  }

  function submitTeacherLockScreen() {
    if (isTeacherPassword(els.lockPw.value)) {
      saveTeacherUnlocked();
      els.lockPw.value = '';
      els.lockError.textContent = '';
      enterTeacherView();
      return;
    }
    els.lockError.textContent = '비밀번호가 맞지 않습니다.';
    els.lockPw.value = '';
    els.lockPw.classList.remove('shake');
    void els.lockPw.offsetWidth;
    els.lockPw.classList.add('shake');
    try { els.lockPw.focus(); } catch (e) {}
  }

  // 잠금 화면에서 학생 화면으로 돌아가기 (?role=teacher 주소도 지워 새로고침해도 학생 화면으로)
  function leaveTeacherLockToStudent() {
    try {
      var params = new URLSearchParams(location.search);
      params.delete('role');
      var q = params.toString();
      if (window.history && history.replaceState) history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
    } catch (e) { /* ignore */ }
    state.inTeacher = false;
    showScreen('entry');
    trackPresence();
  }

  function wireTeacherLock() {
    if (els.lockForm) {
      els.lockForm.addEventListener('submit', function (e) {
        e.preventDefault();
        submitTeacherLockScreen();
      });
    }
    if (els.btnLockBack) {
      els.btnLockBack.addEventListener('click', function () {
        sfxClick();
        leaveTeacherLockToStudent();
      });
    }
  }

  /* =========================================================
     선생님 판
     ========================================================= */
  var resetArmTimer = null;

  function enterTeacherView() {
    if (!state.teacherUnlocked) { showTeacherLockScreen(); return; }
    state.inTeacher = true;
    if (state.screen === 'game') pauseTimer();
    showScreen('teacher');
    renderTeacher();
    trackPresence();
    if (rt.status === 'online') {
      broadcast('request_sync', { type: 'request_sync', ts: Date.now() });
    } else if (!rt.client && rt.status !== 'connecting') {
      initRealtime();
    }
    if (rt.client && rt.status === 'offline') scheduleReconnect();
  }

  function leaveTeacherView() {
    state.inTeacher = false;
    if (state.started) {
      showScreen('game');
      if (state.running) startTimer();
      updateHud();
      setTimeout(focusInput, 60);
    } else {
      showScreen('entry');
    }
    trackPresence();
  }

  function renderTeacher() {
    renderTeacherScores();
    renderTeacherPresence();
    renderTeacherRanking();
    renderPeoplePill();
  }

  function renderTeacherScores() {
    var s1 = rt.teamTotals['1'];
    var s2 = rt.teamTotals['2'];
    els.tScore1.textContent = s1;
    els.tScore2.textContent = s2;
    var total = s1 + s2;
    var p1 = total > 0 ? Math.round(s1 / total * 100) : 50;
    els.tBar1.style.width = p1 + '%';
    els.tBar2.style.width = (100 - p1) + '%';
    if (els.tVsMarker) els.tVsMarker.style.left = Math.min(93, Math.max(7, p1)) + '%';
    var lead = s1 === s2 ? 'tie' : (s1 > s2 ? '1' : '2');
    els.crown1.classList.toggle('show', lead === '1');
    els.crown2.classList.toggle('show', lead === '2');
    els.tp1.classList.toggle('leading', lead === '1');
    els.tp2.classList.toggle('leading', lead === '2');
    if (s1 === 0 && s2 === 0) {
      els.tLead.textContent = '아직 점수가 없어요. 곧 시작해요!';
    } else if (lead === 'tie') {
      els.tLead.textContent = '1분단과 2분단이 ' + s1 + '점으로 팽팽해요! 🔥';
    } else {
      els.tLead.textContent = TEAM_LABEL[lead] + '이 ' + Math.abs(s1 - s2) + '점 앞서고 있어요! ' + (lead === '1' ? '🩷' : '💚');
    }
  }

  function renderTeacherPresence() {
    var students = presenceStudents();
    var c1 = 0, c2 = 0;
    students.forEach(function (p) {
      if (p.team === '2') c2++;
      else c1++;
    });
    els.tSub1.textContent = '참여 ' + c1 + '명';
    els.tSub2.textContent = '참여 ' + c2 + '명';
    els.tStudentCount.textContent = students.length + '명';
    if (els.tPeople) els.tPeople.textContent = '👥 접속 ' + students.length + '명';

    if (!students.length) {
      els.tStudents.innerHTML = '<span class="student-empty">같은 방에 접속한 친구가 없어요.</span>';
      return;
    }
    var order = { '1': 0, '2': 1 };
    students.sort(function (a, b) {
      var d = (order[a.team] || 0) - (order[b.team] || 0);
      return d !== 0 ? d : String(a.name).localeCompare(String(b.name), 'ko');
    });
    els.tStudents.innerHTML = students.map(function (p) {
      var teamKey = p.team === '2' ? '2' : '1';
      var label = TEAM_LABEL[teamKey];
      var lvName = p.level && LEVELS[p.level] ? LEVELS[p.level].name : '';
      return '<span class="student-chip ' + teamKey + '">' +
        '<b>' + esc((p.name || '친구').slice(0, 10)) + '</b>' +
        '<small>' + label + (lvName ? ' · ' + lvName : '') + '</small>' +
        '</span>';
    }).join('');
  }

  /* ---------- 최고 득점 학생 · 학생별 획득 점수 순위 ---------- */
  // 학생별 누적 획득 점수를 모아 많은 순으로 정렬하고, 같은 점수는 같은 순위(1, 1, 3 …)로 매긴다.
  // 같은 학생(id)이 여러 번 득점했으면 이미 합산된 c1+c2를 쓰고,
  // 새로고침 등으로 id가 바뀌어도 같은 분단+이름이면 하나로 합산한다.
  function buildStudentRanking() {
    var rows = [];
    Object.keys(rt.scoresById).forEach(function (id) {
      var e = rt.scoresById[id];
      if (!e) return;
      var c1 = Math.max(0, Number(e['1']) || 0);
      var c2 = Math.max(0, Number(e['2']) || 0);
      var total = c1 + c2;
      if (total <= 0) return;
      var meta = rt.metaById[id] || {};
      var name = String(meta.name || '친구').slice(0, 12);
      rows.push({ id: id, name: name, team: c1 >= c2 ? '1' : '2', c1: c1, c2: c2, total: total });
    });

    var merged = [];
    var index = {};
    rows.forEach(function (s) {
      var isDefaultName = /^[12]분단 친구$/.test(s.name);
      var key = isDefaultName ? ('id:' + s.id) : (s.team + '|' + s.name);
      if (index[key]) {
        var m = index[key];
        m.c1 += s.c1;
        m.c2 += s.c2;
        m.total += s.total;
        m.team = m.c1 >= m.c2 ? '1' : '2';
      } else {
        index[key] = s;
        merged.push(s);
      }
    });

    merged.sort(function (a, b) {
      if (b.total !== a.total) return b.total - a.total;
      return a.name.localeCompare(b.name, 'ko');
    });

    var rank = 0, prevTotal = null;
    merged.forEach(function (s, i) {
      if (prevTotal === null || s.total !== prevTotal) { rank = i + 1; prevTotal = s.total; }
      s.rank = rank;
    });
    return merged;
  }

  function renderTeacherRanking() {
    if (!els.tMvp || !els.tRank) return;
    var ranked = buildStudentRanking();

    if (els.tRankCount) els.tRankCount.textContent = ranked.length + '명';

    if (!ranked.length) {
      els.tMvp.innerHTML =
        '<div class="mvp-empty">' +
        '<img class="mvp-empty-icon" src="assets/v8_icon_trophy.png" alt="" aria-hidden="true">' +
        '<span class="mvp-empty-title">👑 최고 득점 학생</span>' +
        '<span>아직 득점 기록이 없습니다.</span>' +
        '</div>';
      els.tRank.innerHTML = '<li class="rank-empty">아직 득점 기록이 없습니다.</li>';
      return;
    }

    var top = ranked.filter(function (s) { return s.rank === 1; });
    var isTie = top.length > 1;
    var topScore = top[0].total;
    var winnersHtml = top.map(function (s) {
      return '<span class="mvp-winner team-' + s.team + '">' +
        '<span class="mvp-name">' + esc(s.name) + '</span>' +
        '<span class="team-chip t' + s.team + '">' + TEAM_LABEL[s.team] + '</span>' +
        '</span>';
    }).join('');
    els.tMvp.innerHTML =
      '<img class="mvp-trophy" src="assets/v8_icon_trophy.png" alt="" aria-hidden="true">' +
      '<div class="mvp-info">' +
      '<span class="mvp-label">👑 ' + (isTie ? '공동 1위 · 최고 득점 학생' : '최고 득점 학생') + '</span>' +
      '<div class="mvp-winners">' + winnersHtml + '</div>' +
      '</div>' +
      '<div class="mvp-score"><b>' + topScore + '</b><span>점</span></div>';

    els.tRank.innerHTML = ranked.map(function (s) {
      var medal = s.rank === 1 ? '🥇' : (s.rank === 2 ? '🥈' : (s.rank === 3 ? '🥉' : ''));
      var pos = medal
        ? '<span class="rank-medal" aria-hidden="true">' + medal + '</span>'
        : '<span class="rank-num" aria-hidden="true">' + s.rank + '</span>';
      var cls = s.rank <= 3 ? (' rank-' + s.rank) : '';
      return '<li class="rank-item' + cls + ' team-' + s.team + '">' +
        '<span class="rank-pos" aria-label="' + s.rank + '위">' + pos + '</span>' +
        '<span class="rank-name">' + esc(s.name) + '</span>' +
        '<span class="team-chip t' + s.team + '">' + TEAM_LABEL[s.team] + '</span>' +
        '<span class="rank-score"><b>' + s.total + '</b>점</span>' +
        '</li>';
    }).join('');
  }


  function doReset() {
    var ts = Math.max(Date.now(), rt.resetTs + 1);
    rt.resetTs = ts;
    rt.scoresById = {};
    rt.teamTotals = { '1': 0, '2': 0 };
    rt.logs = [];
    broadcast('reset', { type: 'reset', ts: ts, resetTs: ts });
    trackPresence();   // presence의 resetTs도 즉시 갱신
    renderTeacherScores();
    renderTeacherRanking();
    updateScoreBadges();
    toast('1분단 · 2분단 점수를 모두 0점으로 초기화했어요!');
  }

  function wireTeacher() {
    els.btnReset.addEventListener('click', function () {
      sfxClick();
      if (!els.btnReset.classList.contains('armed')) {
        els.btnReset.classList.add('armed');
        els.btnReset.textContent = '한 번 더 누르면 초기화!';
        clearTimeout(resetArmTimer);
        resetArmTimer = setTimeout(function () {
          els.btnReset.classList.remove('armed');
          els.btnReset.textContent = '🔄 점수 초기화';
        }, 3200);
        return;
      }
      clearTimeout(resetArmTimer);
      els.btnReset.classList.remove('armed');
      els.btnReset.textContent = '🔄 점수 초기화';
      doReset();
    });
    els.btnTStudent.addEventListener('click', function () { sfxClick(); leaveTeacherView(); });
  }

  /* =========================================================
     축하 효과 (색종이)
     ========================================================= */
  function spawnConfetti(count) {
    var colors = ['#FF9BB0', '#FFD45E', '#9BDCC4', '#A9D3F2', '#D0B8F2', '#FFB98A'];
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var el = document.createElement('div');
      el.className = 'confetti';
      var left = Math.random() * 100;
      var size = 8 + Math.random() * 8;
      el.style.left = left + '%';
      el.style.width = size + 'px';
      el.style.height = (size * 1.35) + 'px';
      el.style.background = colors[i % colors.length];
      el.style.borderRadius = (Math.random() > 0.5 ? '50%' : '3px');
      el.style.animationDuration = (2.1 + Math.random() * 1.6) + 's';
      el.style.animationDelay = (Math.random() * 0.35) + 's';
      el.style.setProperty('--drift', (Math.random() * 240 - 120) + 'px');
      el.style.setProperty('--spin', (Math.random() * 900 - 450) + 'deg');
      frag.appendChild(el);
    }
    els.confetti.appendChild(frag);
    setTimeout(function () {
      while (els.confetti.firstChild) els.confetti.removeChild(els.confetti.firstChild);
    }, 4600);
  }

  /* =========================================================
     게임 화면 이벤트
     ========================================================= */
  function wireGame() {
    // 한글 IME 조합 중 Enter 처리 (1자모 'ㅁ' 처럼 한 글자만 조합 중일 때도 Enter 한 번으로 바로 성공)
    els.typeInput.addEventListener('compositionstart', function () { composing = true; });
    els.typeInput.addEventListener('compositionend', function () {
      composing = false;
      if (!pendingComposingEnter) return;
      pendingComposingEnter = false;
      composeSubmitAt = performance.now();
      // 조합 확정 직후 입력값이 반영된 다음 틱에 제출 (keyup이 먼저 오면 keyup에서 처리하고 여기서는 건너뜀)
      setTimeout(function () {
        if (!composeSubmitAt) return;
        composeSubmitAt = 0;
        enterDownAt = performance.now();
        submitTyped();
      }, 0);
    });
    els.typeInput.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      if (e.repeat) { e.preventDefault(); return; }
      if (e.isComposing || composing || e.keyCode === 229) { pendingComposingEnter = true; return; } // 조합 확정용 Enter
      e.preventDefault();
      enterDownAt = performance.now();
      submitTyped();
    });
    // 한글 IME는 Enter로 조합을 확정한다: keydown(조합 중) → compositionend → keyup(Enter)
    // compositionend 또는 keyup 중 먼저 오는 쪽에서 "한 번만" 제출한다 (중복·유실 방지)
    els.typeInput.addEventListener('keyup', function (e) {
      if (e.key !== 'Enter') return;
      pendingComposingEnter = false;
      if (e.isComposing || composing) return;
      if (composeSubmitAt) {
        composeSubmitAt = 0;
        e.preventDefault();
        enterDownAt = performance.now();
        submitTyped();
        return;
      }
      if (performance.now() - enterDownAt < 300) return; // 이미 처리됨
      e.preventDefault();
      submitTyped();
    });
    els.btnEnter.addEventListener('click', function (e) {
      e.preventDefault();
      submitTyped();
      focusInput();
    });
    // 마우스 클릭으로는 뒤집히지 않음
    els.grid.addEventListener('click', function (e) {
      var card = e.target.closest('.card');
      if (!card) return;
      if (!state.running) return;
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
      setTimeout(function () { card.classList.remove('shake'); }, 360);
      feedback('마우스로는 뒤집히지 않아요! 낱말을 타자로 치고 Enter를 눌러요.', 'info');
      focusInput();
    });
    els.btnSound.addEventListener('click', function () {
      state.sound = !state.sound;
      els.btnSound.textContent = state.sound ? '🔊' : '🔇';
      els.btnSound.classList.toggle('muted', !state.sound);
      els.btnSound.title = state.sound ? '효과음 켜짐 (누르면 끄기)' : '효과음 꺼짐 (누르면 켜기)';
      if (state.sound) sfxClick();
      toast(state.sound ? '효과음을 켰어요 🔊' : '효과음을 껐어요 🔇');
      focusInput();
    });
    els.btnTeacher.addEventListener('click', function () { sfxClick(); requestTeacherAccess(); });
    els.btnSwitch.addEventListener('click', function () { sfxClick(); openSwitchModal(); });

    // 아무 곳이나 눌러도 입력창으로 포커스 복귀
    document.addEventListener('pointerup', function (e) {
      if (state.screen !== 'game' || state.modalOpen || !state.running) return;
      if (e.target.closest('button, input, .modal-card')) return;
      focusInput();
    });

    window.addEventListener('resize', function () {
      renderTugs();
      if (state.screen === 'game') requestAnimationFrame(function () { fitBoard(); fitCardTexts(); });
    });
    if (window.ResizeObserver) {
      try {
        var ro = new ResizeObserver(function () {
          if (state.screen === 'game') requestAnimationFrame(fitCardTexts);
        });
        ro.observe(els.grid);
      } catch (e) {}
    }

    // 모달 열려 있을 때 Enter → 대표 버튼
    document.addEventListener('keydown', function (e) {
      if (!state.modalOpen) return;
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      var btn = els.modalCard.querySelector('[data-primary="1"]');
      if (btn) { e.preventDefault(); btn.click(); }
    });
  }

  /* =========================================================
     시작
     ========================================================= */
  function boot() {
    buildDeco();
    wireEntry();
    wireGame();
    wireModal();
    wireTeacher();
    wireTeacherLock();
    state.teacherUnlocked = readTeacherUnlocked();
    els.entryRoom.textContent = ROOM;
    els.tRoom.textContent = ROOM;

    paintEntryTeam();
    paintEntryLevel();
    paintEntryTheme();
    paintEntryThemeVisibility();
    updateHud();
    updateScoreBadges();
    updateComboBadge();

    if (START_AS_TEACHER) {
      if (state.teacherUnlocked) {
        state.inTeacher = true;
        state.started = false;
        showScreen('teacher');
        renderTeacher();
      } else {
        showTeacherLockScreen();
      }
    } else {
      showScreen('entry');
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { if (state.screen === 'game') fitCardTexts(); });
    }

    // 실시간 연결은 화면과 상관없이 시도 (실패해도 게임은 그대로 동작)
    initRealtime();

    window.addEventListener('pagehide', function () {
      try { if (rt.channel) rt.channel.untrack(); } catch (e) {}
    });

    // iOS Safari: 앱 전환에서 돌아오거나 네트워크가 복구되면 presence를 다시 동기화
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') resumeRealtime();
    });
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) resumeRealtime();
    });
    window.addEventListener('online', function () { resumeRealtime(); });
    window.addEventListener('offline', function () {
      if (rt.status === 'online') setConn('offline');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
