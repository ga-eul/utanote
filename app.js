/* ==========================================================================
   우타노트 — 1~7단계
   1단계: 곡 추가 → 곡 목록 → 가사 보기, localStorage 저장
   2단계: 해석 가리기/보이기, 줄 수 확인, 곡 수정·삭제
   3단계: 다크 모드, 가사 글자 크기
   4단계: 내보내기·불러오기
   5단계: 단어 저장·단어장·줄 메모
   6단계: 후리가나 (한자 위 히라가나 읽기)
   7단계: 셀프 테스트 (알았어요 / 몰랐어요), 유튜브 연결 (듣기 전용),
          공부 기록 모아보기 (쌓인 ○·✕를 한자리에서 읽기)
   8단계: 구글 드라이브로 자동 저장 (JSON 파일을 들고 다니지 않게)
   가사는 내 브라우저에만 저장돼요. 드라이브를 연결하면 내 드라이브 계정에도
   올라가요 (연결하지 않으면 아무 데도 보내지 않아요).
   ========================================================================== */

'use strict';

/* 저장소 키와 데이터 구조 번호 (PRD의 데이터 구조 그대로) */
const STORAGE_KEY = 'utanote-data';
/* 3 = 곡의 youtubeId까지 들어간 구조예요.
   (2 = 셀프 테스트 기록, 1 = 처음 구조)
   옛 백업 파일도 그대로 읽혀요. 없는 항목은 비어 있는 값으로 시작해요     */
const DATA_VERSION = 3;

/* 고를 수 있는 글자 크기. 작게 ↔ 보통 ↔ 크게 순서예요 */
const FONT_SIZES = ['small', 'medium', 'large'];

/* ---- 셀프 테스트에서 고를 수 있는 값들 ---- */
const TEST_KINDS = ['lines', 'words'];        // 가사 줄 / 단어장
const TEST_DIRS = ['ko2ja', 'ja2ko', 'mix'];  // 해석→일본어 / 일본어→해석 / 섞어서
const TEST_COUNTS = [10, 20, 0];              // 0은 '전체'예요
const TEST_HISTORY_MAX = 30;                  // 최근 기록은 30개까지만 들고 있어요
const WEAK_LIST_MAX = 12;                     // '다시 볼 것'에 보여줄 개수

/* ---- 유튜브 (노래를 듣는 용도로만 써요. 가사는 직접 붙여넣어요) ---- */
/* 영상 ID는 알파벳·숫자·_·- 열한 글자예요 */
const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;
/* 제목·썸네일을 알려주는 유튜브 공식 주소 (API 키가 필요 없어요) */
const YT_OEMBED = 'https://www.youtube.com/oembed';
/* 플레이어는 쿠키를 덜 쓰는 주소로 불러와요 */
const YT_EMBED = 'https://www.youtube-nocookie.com/embed/';

/* ---- 백업 챙기기 ----
   백업 기록은 '이 기기'의 사정이라 따로 둬요.
   내보내기 파일(utanote-data)에는 들어가지 않아요.                        */
const BACKUP_KEY = 'utanote-last-backup';
const BACKUP_REMIND_DAYS = 7;    // 이만큼 지나고 바뀐 게 있으면 알려줘요
const BACKUP_SNOOZE_DAYS = 3;    // '나중에'를 누르면 이만큼 조용히 있어요
const BACKUP_MIN_SONGS = 3;      // 곡이 이보다 적으면 알리지 않아요

/* ---- 구글 드라이브로 자동 저장 (8단계) ----
   드라이브 설정도 '이 기기'의 사정이라 따로 둬요.
   내보내기 파일(utanote-data)에는 들어가지 않아요.                        */
const DRIVE_KEY = 'utanote-drive';
/* 구글 로그인 창 (드라이브를 연결할 때만 받아와요) */
const GIS_URL = 'https://accounts.google.com/gsi/client';
/* '앱 전용 숨은 폴더'만 다루는 권한이에요.
   드라이브의 다른 파일은 볼 수도 없어요                                   */
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const DRIVE_FILE_NAME = 'utanote-data.json';
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_AUTO_DELAY = 8000;      // 마지막 변경 뒤 이만큼 조용하면 혼자 올려요
const DRIVE_AUTH_TIMEOUT = 120000;  // 구글 창을 이만큼 기다려요
/* 클라이언트 ID 모양 (잘못 붙여넣었을 때 미리 알려주려고 봐요) */
const DRIVE_ID_RE = /^[0-9A-Za-z._-]+\.apps\.googleusercontent\.com$/;

/* 테마에 맞는 폰 상단 바 색 (홈 화면에 추가했을 때 보여요) */
const THEME_COLORS = { light: '#BFEDE6', dark: '#1A1620' };

/* 후리가나용 라이브러리 (후리가나를 켤 때만 받아와요) */
const KUROSHIRO_URL = 'https://cdn.jsdelivr.net/npm/kuroshiro@1.2.0/dist/kuroshiro.min.js';
const ANALYZER_URL = 'https://cdn.jsdelivr.net/npm/kuroshiro-analyzer-kuromoji@1.1.0/dist/kuroshiro-analyzer-kuromoji.min.js';
/* 읽기 사전 폴더. 이 안의 파일들이 몇 MB라 처음 켤 때 조금 걸려요 */
const KUROMOJI_DICT = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/dict/';

/* 데이터가 하나도 없을 때 쓰는 기본 모양 */
function emptyData() {
  return {
    version: DATA_VERSION,
    songs: [],
    words: [],                                   // 단어장은 5단계에서 채워요
    tests: [],                                   // 셀프 테스트 최근 기록 (7단계)
    settings: {
      showFurigana: false,
      fontSize: 'medium',
      theme: 'light',
      test: emptyTestSettings()                  // 마지막으로 고른 테스트 조건
    }
  };
}

/* 셀프 테스트 설정의 기본값. 고른 조건을 기억해 둬요 */
function emptyTestSettings() {
  return {
    kind: 'lines',        // 'lines'(가사 줄) 또는 'words'(단어장)
    songId: 'all',        // 'all' 또는 곡 id
    direction: 'ko2ja',   // 어느 쪽을 먼저 보여줄지
    count: 20,            // 문제 수 (0은 전체)
    weakOnly: false       // 전에 '몰랐어요'였던 것만 낼지
  };
}

/* 앱이 메모리에 들고 있는 데이터. 저장할 때마다 localStorage에도 그대로 써요 */
let data = emptyData();

/* 지금 보고 있는 곡의 id (가사 보기 화면에서 씀) */
let currentSongId = null;

/* 지금 고치고 있는 곡의 id. null이면 '새 곡 추가' 모드예요 */
let editingSongId = null;

/* 해석을 전체 보이기로 켜뒀는지 */
let revealedAll = false;

/* 되묶는 팝업에서 OK를 눌렀을 때 할 일 (없으면 그냥 알림창) */
let modalOnOk = null;

/* 고를 것이 셋일 때 가운데 버튼을 눌렀을 때 할 일 */
let modalOnAlt = null;

/* 곡 목록에서 찾고 있는 글자 (제목·가수·가사에서 찾아요) */
let songQuery = '';

/* 곡 목록에서 고른 상태 거르개: 'all' / 'studying' / 'done' */
let songStatusFilter = 'all';

/* 단어장에서 고른 곡 ('all'이면 전체) */
let wordFilterSongId = 'all';

/* 단어장에서 찾고 있는 글자 (단어·읽기·뜻에서 찾아요) */
let wordQuery = '';

/* 단어장 '뜻 가리기' 모드가 켜져 있는지 */
let meaningHidden = false;

/* 가사에서 방금 선택한 단어 { word, songId, lineIndex } */
let pendingWord = null;

/* 메모를 쓰고 있는 줄 { songId, lineIndex } */
let memoTarget = null;

/* 단어 선택 막대를 잠시 뒤에 숨기려고 쓰는 타이머 */
let pickHideTimer = null;

/* 주소에 ?safe=1 이 붙어 있으면 '가벼운 모드'예요 (아래 isSafeMode) */
let safeMode = false;

/* ---- 구글 드라이브 ---- */
let driveConf = null;          // 이 기기의 드라이브 설정 (localStorage)
let driveToken = '';           // 접근 권한. 메모리에만 두고 저장하지 않아요
let driveTokenUntil = 0;       // 그 권한이 언제까지 쓸 수 있는지
let driveClient = null;        // 구글 로그인 창을 띄우는 쪽
let driveClientFor = '';       // 그 창을 어느 클라이언트 ID로 만들었는지
let drivePending = null;       // 권한을 기다리는 중인 약속
let driveBusy = false;         // 지금 드라이브와 이야기하는 중인지
let driveAutoTimer = null;     // '자동으로 올리기'를 잠시 뒤에 하려고 쓰는 타이머

/* ---- 후리가나 ---- */
let kuroshiroInstance = null;   // 준비된 변환기
let furiganaReady = false;      // 사전까지 다 준비됐는지
let furiganaLoading = false;    // 지금 받아오는 중인지
/* 같은 줄을 다시 변환하지 않게 결과를 기억해 둬요 (원문 → 루비 HTML) */
const furiganaCache = new Map();


/* ==========================================================================
   1. 저장소 다루기
   ========================================================================== */

/* localStorage에서 읽어와요. 비어 있거나 깨졌으면 기본값으로 시작해요 */
function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();

    const parsed = JSON.parse(raw);

    // 모양이 이상하면 기본값으로 (예: 다른 앱이 같은 키를 쓴 경우)
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.songs)) {
      return emptyData();
    }

    // 없는 항목은 기본값으로 메워요 (나중에 구조가 늘어나도 안 깨지게)
    return {
      version: DATA_VERSION,
      songs: parsed.songs,
      words: Array.isArray(parsed.words) ? parsed.words : [],
      tests: Array.isArray(parsed.tests) ? parsed.tests : [],
      settings: cleanSettings(parsed.settings)
    };
  } catch (err) {
    console.warn('저장된 데이터를 읽지 못했어요:', err);
    return emptyData();
  }
}

/* 메모리의 데이터를 localStorage에 저장해요 (모든 변경 뒤에 바로 불러요) */
function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    // 바뀐 게 생겼으니 '마지막 백업' 표시도 다시 봐요
    refreshBackupUI();
    // 드라이브 '자동으로 올리기'가 켜져 있으면 잠시 뒤에 올려요 (8단계)
    driveAutoQueue();
    renderDriveStat();
    return true;
  } catch (err) {
    // 저장 공간이 꽉 찼거나 사생활 보호 모드일 때 여기로 와요
    console.error('저장에 실패했어요:', err);
    showModal('저장에 실패했어요.\n브라우저 저장 공간을 확인해 주세요.');
    return false;
  }
}


/* ==========================================================================
   2. 자주 쓰는 짧은 도구들
   ========================================================================== */

const $ = (sel) => document.querySelector(sel);

/* id를 만들어요. 예: song_1733200000000 */
function makeId(prefix) {
  return prefix + '_' + Date.now();
}

/* 지금 시각을 PRD 형식(2026-12-03T10:00:00)으로 */
function nowStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` +
         `T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/* 붙여넣은 글을 줄 단위로 쪼개요.
   · 윈도우/맥 줄바꿈을 모두 \n으로 맞춰요
   · 줄 앞뒤 공백을 떼요
   · 빈 줄은 버려요 (PRD: 빈 줄은 무시)                                      */
function splitLines(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/* id로 곡을 찾아요 */
function findSong(songId) {
  return data.songs.find((song) => song.id === songId);
}


/* ==========================================================================
   3. 화면 바꾸기 (곡 목록 / 곡 추가 / 가사 보기 / 단어장 / 테스트 / 기록 / 설정)
   ========================================================================== */

function showView(name) {
  // 화면 3개 중 하나만 보이게
  document.querySelectorAll('.view').forEach((view) => {
    view.classList.toggle('is-active', view.id === 'view-' + name);
  });

  // 가사 보기를 떠나면 단어 선택 막대도 치우고, 영상도 멈춰요
  if (name !== 'lyrics') {
    hidePickBar();
    clearYtFrame();
  }

  /* 넓은 화면(1100px 이상)에서 가사를 볼 때는 왼쪽에 곡 목록을 함께 둬요.
     실제로 두 단으로 놓는 일은 CSS가 해요 (여기선 상태만 알려줘요)        */
  document.documentElement.dataset.pane =
    (name === 'lyrics' && !safeMode) ? 'split' : 'single';

  /* 메뉴에서 지금 화면을 강조해요.
     가사 보기는 곡 목록 쪽, 공부 기록은 테스트 쪽을 켜둬요
     (메뉴에 따로 칸을 만들면 폰 탭 바가 좁아져서요)                       */
  let navTarget = name;
  if (name === 'lyrics') navTarget = 'songs';
  if (name === 'report') navTarget = 'test';
  document.querySelectorAll('.navItem').forEach((item) => {
    item.classList.toggle('is-active', item.dataset.go === navTarget);
  });

  window.scrollTo(0, 0);
}


/* ==========================================================================
   4. ERROR 팝업 창
   options.onOk를 넘기면 '취소' 버튼이 같이 나오는 되묶는 팝업이 돼요
   ========================================================================== */

function showModal(message, options) {
  const opt = options || {};
  modalOnOk = opt.onOk || null;
  modalOnAlt = opt.onAlt || null;

  $('#modalMsg').textContent = message;
  $('#modalName').textContent = opt.title || 'ERROR';
  $('#modalOk').textContent = opt.okText || 'OK';

  // 가운데 버튼은 고를 것이 셋일 때만 (예: 덮어쓰기 / 합치기 / 취소)
  const altBtn = $('#modalAlt');
  altBtn.hidden = !modalOnAlt;
  altBtn.textContent = opt.altText || '';

  const cancelBtn = $('#modalCancel');
  cancelBtn.hidden = !modalOnOk;                 // 되묶는 팝업일 때만 보여요
  cancelBtn.textContent = opt.cancelText || '취소';

  $('#modalBack').hidden = false;
  $('#modalOk').focus();
}

function hideModal() {
  $('#modalBack').hidden = true;
  modalOnOk = null;
  modalOnAlt = null;
}

/* OK를 눌렀을 때: 팝업을 먼저 닫고 할 일을 해요 */
function handleModalOk() {
  const run = modalOnOk;
  hideModal();
  if (run) run();
}

/* 가운데 버튼을 눌렀을 때 */
function handleModalAlt() {
  const run = modalOnAlt;
  hideModal();
  if (run) run();
}


/* ==========================================================================
   5. 화면 1 — 곡 목록 그리기
   ========================================================================== */

/* 찾는 글자를 견주기 쉽게 다듬어요 (대소문자·앞뒤 공백 무시) */
function norm(text) {
  return String(text || '').trim().toLowerCase();
}

/* 이 곡이 검색에 걸리는지 봐요.
   제목·가수에서 먼저 찾고, 없으면 가사와 해석에서도 찾아요.
   가사에서 걸리면 그 줄을 함께 돌려줘서 카드에 보여줘요.                   */
function matchSong(song, query) {
  if (!query) return { hit: true, line: '' };

  const inTitle = norm(song.title).includes(query) || norm(song.artist).includes(query);
  if (inTitle) return { hit: true, line: '' };

  // 가사·해석에서 찾기 (처음 걸린 줄만 보여줘요)
  const lines = song.lines || [];
  for (let i = 0; i < lines.length; i++) {
    const ja = norm(lines[i].ja);
    const ko = norm(lines[i].ko);
    if (ja.includes(query) || ko.includes(query)) {
      const shown = lines[i].ja && ja.includes(query) ? lines[i].ja : lines[i].ko;
      return { hit: true, line: (i + 1) + '번째 줄 · ' + shown };
    }
  }
  return { hit: false, line: '' };
}

function renderSongList() {
  const list = $('#songList');
  const empty = $('#songsEmpty');
  const count = $('#songCount');
  const tools = $('#songTools');
  const noHit = $('#songsNoHit');

  list.innerHTML = '';
  noHit.hidden = true;

  // 곡이 없으면 마스코트와 안내문을 보여줘요
  if (data.songs.length === 0) {
    empty.hidden = false;
    list.hidden = true;
    tools.hidden = true;
    count.textContent = '';
    return;
  }

  empty.hidden = true;
  // 곡이 세 개를 넘으면 찾는 도구를 보여줘요 (몇 곡뿐일 때는 거추장스러워요)
  tools.hidden = (data.songs.length < 4 && !songQuery && songStatusFilter === 'all');

  // 최근에 추가한 곡이 위로 오게 (원본을 건드리지 않도록 복사해서 정렬)
  const all = data.songs.slice().sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );

  // 상태로 거르고, 검색으로 거르고, 걸린 가사 줄도 함께 들고 와요
  const query = norm(songQuery);
  const songs = [];
  all.forEach((song) => {
    const status = (song.status === 'done') ? 'done' : 'studying';
    if (songStatusFilter !== 'all' && status !== songStatusFilter) return;

    const found = matchSong(song, query);
    if (!found.hit) return;
    songs.push({ song: song, hitLine: found.line });
  });

  // 몇 곡 중 몇 곡인지
  count.textContent = (songs.length === data.songs.length)
    ? data.songs.length + '곡'
    : songs.length + ' / ' + data.songs.length + '곡';

  // 걸러낸 결과가 없을 때
  if (songs.length === 0) {
    list.hidden = true;
    noHit.hidden = false;
    const where = (songStatusFilter === 'done') ? '다 외움'
      : (songStatusFilter === 'studying') ? '공부 중' : '';
    $('#songsNoHitMsg').textContent = songQuery
      ? `「${songQuery.trim()}」로 찾은 곡이 없어요.` + (where ? ` (${where}에서만 찾았어요)` : '')
      : `${where} 곡이 아직 없어요.`;
    $('#btnSongSearchClear').hidden = !songQuery;
    return;
  }

  list.hidden = false;

  songs.forEach((entry) => {
    const song = entry.song;
    const li = document.createElement('li');

    // 카드를 button으로 만들면 키보드로도 누를 수 있어요
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'songCard' + (song.id === currentSongId ? ' is-open' : '');
    card.dataset.songId = song.id;
    // 두 단일 때 지금 보고 있는 곡을 알려줘요
    if (song.id === currentSongId) card.setAttribute('aria-current', 'true');

    // 폴더 아이콘 (@2x 파일을 절반 크기로)
    const icon = document.createElement('img');
    icon.className = 'px';
    icon.src = 'assets/icon-songs@2x.png';
    icon.width = 64;
    icon.height = 64;
    icon.alt = '';

    const text = document.createElement('div');
    text.className = 'songCard__text';

    const title = document.createElement('p');
    title.className = 'songCard__title';
    // textContent로 넣으면 제목에 <, > 같은 글자가 있어도 안전해요
    title.textContent = song.title || '제목 없음';

    const artist = document.createElement('p');
    artist.className = 'songCard__artist';
    const lineCount = Array.isArray(song.lines) ? song.lines.length : 0;
    // 이 곡에 저장한 단어 수도 함께 보여줘요
    const wordCount = data.words.filter((word) => word.songId === song.id).length;
    // 셀프 테스트에서 '몰랐어요'가 쌓인 줄 수 (7단계)
    const weakCount = (song.lines || []).filter(isWeak).length;
    let info = (song.artist || '가수 미입력') + ' · ' + lineCount + '줄';
    if (wordCount > 0) info += ' · 단어 ' + wordCount + '개';
    if (weakCount > 0) info += ' · 다시 볼 줄 ' + weakCount + '개';
    artist.textContent = info;

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = (song.status === 'done') ? '다 외움' : '공부 중';

    text.append(title, artist);

    // 가사에서 걸린 곡이면 그 줄을 함께 보여줘요 (제목만 봐서는 모르니까요)
    if (entry.hitLine) {
      const hit = document.createElement('p');
      hit.className = 'songCard__hit';
      hit.textContent = entry.hitLine;
      text.append(hit);
    }

    card.append(icon, text, badge);
    li.append(card);
    list.append(li);
  });
}


/* 상태 거르개를 바꿔요 ('all' / 'studying' / 'done') */
function setSongStatusFilter(value) {
  const want = ['all', 'studying', 'done'].includes(value) ? value : 'all';
  songStatusFilter = want;

  document.querySelectorAll('#statusSeg .segBtn').forEach((btn) => {
    const isThis = (btn.dataset.status === want);
    btn.classList.toggle('is-on', isThis);
    btn.setAttribute('aria-pressed', String(isThis));
  });

  renderSongList();
}

/* 검색을 지워요 */
function clearSongSearch() {
  songQuery = '';
  $('#songSearch').value = '';
  renderSongList();
  $('#songSearch').focus();
}


/* ==========================================================================
   6. 화면 3 — 가사 보기
   ========================================================================== */

/* focusIndex를 넘기면 그 줄로 스르륵 내려가서 잠깐 강조해요
   (단어장에서 단어를 눌러 찾아올 때 씁니다)                               */
function openSong(songId, focusIndex) {
  const song = findSong(songId);
  if (!song) {
    showModal('그 곡을 찾을 수 없어요.');
    return;
  }

  currentSongId = song.id;
  $('#lyTitle').textContent = song.title || '제목 없음';
  $('#lyArtist').textContent = song.artist || '';

  // 유튜브 영상이 있으면 썸네일을 올려둬요 (누를 때 플레이어를 불러와요)
  renderSongVideo(song);

  const box = $('#lyLines');
  box.innerHTML = '';

  (song.lines || []).forEach((line, index) => {
    const li = document.createElement('li');
    li.dataset.index = String(index);   // 몇 번째 줄인지 기억해 둬요

    // 글(일본어·해석·메모)과 메모 버튼을 좌우로 나눠요
    const wrap = document.createElement('div');
    wrap.className = 'lyLine';

    // 일본어 한 줄 (크고 진하게)
    const ja = document.createElement('p');
    ja.className = 'ly-ja';
    ja.lang = 'ja';
    ja.textContent = line.ja || '';
    // 원문을 따로 보관해요. 후리가나를 끄면 이걸로 되돌려요
    ja.dataset.raw = line.ja || '';

    // 바로 아래 해석 한 줄 (작고 회색으로, 기본은 흐리게 가려짐)
    const ko = document.createElement('p');
    ko.className = 'ly-ko';
    ko.lang = 'ko';
    ko.textContent = line.ko || '—';

    wrap.append(ja, ko);

    // 적어둔 문법 메모가 있으면 해석 아래에 보여줘요
    if (line.memo) {
      const memo = document.createElement('p');
      memo.className = 'ly-memo';
      memo.textContent = line.memo;
      wrap.append(memo);
    }

    // 셀프 테스트에서 '몰랐어요'를 누른 적이 있으면 작게 알려줘요
    const stat = statOf(line);
    if (stat.ng > 0) {
      const mark = document.createElement('p');
      mark.className = 'lyWeak' + (isWeak(line) ? ' is-weak' : '');
      mark.textContent = '✕ ' + stat.ng + '번' + (stat.ok > 0 ? ' · ○ ' + stat.ok + '번' : '');
      mark.title = '셀프 테스트에서 몰랐어요 ' + stat.ng + '번 / 알았어요 ' + stat.ok + '번';
      wrap.append(mark);
    }

    // 줄 오른쪽의 작은 메모 버튼
    const memoBtn = document.createElement('button');
    memoBtn.type = 'button';
    memoBtn.className = 'lineMemo' + (line.memo ? ' has-memo' : '');
    memoBtn.textContent = '메모';
    memoBtn.title = line.memo ? '메모 고치기' : '메모 쓰기';

    if (line.ko) {
      // 해석이 있는 줄만 탭해서 열 수 있어요
      li.tabIndex = 0;
      li.setAttribute('aria-label', '해석 보기');
    } else {
      // 해석이 없으면 가릴 것도 없으니 그냥 보여줘요
      li.dataset.noKo = '1';
      li.classList.add('is-revealed');
    }

    li.append(wrap, memoBtn);
    box.append(li);
  });

  // 곡을 열 때는 해석을 모두 가린 상태로 시작해요
  revealedAll = false;
  updateRevealButton();
  updateStatusButton(song);

  // 왼쪽 목록에서 지금 곡에 표시를 옮겨요 (넓은 화면에서 같이 보여서요)
  renderSongList();

  showView('lyrics');

  // 후리가나가 켜져 있으면 읽기를 입혀요 (사전은 이미 준비돼 있으면 바로 끝나요)
  if (data.settings.showFurigana) applyFurigana();

  // 찾아온 줄이 있으면 그 줄을 열고 화면 가운데로 옮겨요
  if (Number.isInteger(focusIndex)) focusLine(focusIndex);
}

/* 그 줄을 열고, 화면 가운데로 옮기고, 잠깐 강조해요 */
function focusLine(index) {
  const li = document.querySelector('#lyLines li[data-index="' + index + '"]');
  if (!li) return;

  li.classList.add('is-revealed', 'is-focus');
  li.scrollIntoView({ block: 'center', behavior: 'smooth' });

  // 강조는 2초만 (계속 켜두면 눈에 거슬려요)
  setTimeout(() => li.classList.remove('is-focus'), 2000);
}

/* 한 줄의 해석을 열거나 닫아요 */
function toggleLine(li) {
  if (!li || li.dataset.noKo === '1') return;
  li.classList.toggle('is-revealed');
}

/* 해석 전체 보이기 / 전체 가리기 */
function setRevealAll(on) {
  revealedAll = on;
  document.querySelectorAll('#lyLines li').forEach((li) => {
    if (li.dataset.noKo === '1') return;    // 해석 없는 줄은 건드리지 않아요
    li.classList.toggle('is-revealed', on);
  });
  updateRevealButton();
}

function updateRevealButton() {
  const btn = $('#btnRevealAll');
  btn.textContent = revealedAll ? '해석 전체 가리기' : '해석 전체 보이기';
  btn.setAttribute('aria-pressed', String(revealedAll));
}

/* 상태 배지 버튼: 공부 중 ↔ 다 외움 */
function updateStatusButton(song) {
  $('#btnStatus').textContent = (song.status === 'done') ? '★ 다 외움' : '공부 중';
}

function toggleStatus() {
  const song = findSong(currentSongId);
  if (!song) return;

  const before = song.status;
  song.status = (song.status === 'done') ? 'studying' : 'done';
  song.updatedAt = nowStamp();

  // 저장이 안 되면 되돌려요
  if (!saveData()) {
    song.status = before;
    return;
  }

  updateStatusButton(song);
  renderSongList();
}


/* ==========================================================================
   7. 화면 2 — 곡 추가 · 수정
   ========================================================================== */

/* 두 칸의 줄 수를 세서 화면 아래에 보여줘요. 다르면 빨간색으로 알려줘요 */
function updateCounters() {
  const jaCount = splitLines($('#fJa').value).length;
  const koCount = splitLines($('#fKo').value).length;

  $('#cJa').textContent = jaCount + '줄';
  $('#cKo').textContent = koCount + '줄';

  const mismatch = (jaCount !== koCount) && (jaCount > 0 || koCount > 0);

  $('#cJa').classList.toggle('is-bad', mismatch);
  $('#cKo').classList.toggle('is-bad', mismatch);

  const warn = $('#lineWarn');
  if (mismatch) {
    warn.hidden = false;
    warn.textContent =
      `일본어 ${jaCount}줄 / 해석 ${koCount}줄이에요. ` +
      '짝이 맞는지 확인해 주세요.';
  } else {
    warn.hidden = true;
  }

  return { jaCount, koCount };
}

/* 일본어 줄과 해석 줄을 순서대로 짝지어요.
   · 한쪽이 짧으면 모자란 쪽은 빈 문자열로 둬요
   · oldLines를 넘기면 줄 메모와 테스트 기록을 그 자리에 이어받아요 (수정할 때) */
function pairLines(jaLines, koLines, oldLines) {
  const total = Math.max(jaLines.length, koLines.length);
  const old = oldLines || [];
  const lines = [];

  for (let i = 0; i < total; i++) {
    const line = {
      ja: jaLines[i] || '',
      ko: koLines[i] || '',
      memo: (old[i] && old[i].memo) || ''   // 줄 메모는 5단계에서 써요
    };
    // 셀프 테스트 기록이 있던 줄이면 그대로 들고 가요
    const keep = old[i] && old[i].test;
    if (keep) line.test = cleanStat(keep);
    lines.push(line);
  }
  return lines;
}

/* 입력칸을 비우고 '새 곡 추가' 모드로 되돌려요 */
function resetEditor() {
  editingSongId = null;
  $('#songForm').reset();
  $('#editorWinName').textContent = 'NEW_SONG.TXT';
  $('#btnSave').textContent = '저장';
  $('#editHint').hidden = true;
  updateCounters();
  updateYtPreview();        // 영상 미리보기도 치워요
}

/* 있는 곡을 입력칸에 불러와서 '수정' 모드로 들어가요 */
function startEdit(songId) {
  const song = findSong(songId);
  if (!song) {
    showModal('고치려는 곡을 찾을 수 없어요.');
    return;
  }

  editingSongId = song.id;

  const lines = song.lines || [];
  $('#fTitle').value = song.title || '';
  $('#fArtist').value = song.artist || '';
  $('#fYoutube').value = song.youtubeId ? ytWatchUrl(song.youtubeId) : '';
  // 저장된 줄을 다시 줄바꿈으로 이어 붙여서 칸에 넣어요
  $('#fJa').value = lines.map((line) => line.ja || '').join('\n');
  $('#fKo').value = lines.map((line) => line.ko || '').join('\n');

  // 창 이름과 버튼 글자를 수정 모드로 바꿔요
  $('#editorWinName').textContent = 'EDIT_SONG.TXT';
  $('#btnSave').textContent = '수정 저장';
  const hint = $('#editHint');
  hint.hidden = false;
  hint.textContent = '「' + (song.title || '제목 없음') + '」을 고치고 있어요';

  updateCounters();
  showView('editor');
}

/* 저장 버튼을 눌렀을 때 */
function handleSubmit(event) {
  event.preventDefault();   // 새로고침을 막아요

  // 유튜브 링크를 적었는데 알아보지 못했으면 먼저 알려줘요
  const ytText = $('#fYoutube').value.trim();
  if (ytText && !parseYoutubeId(ytText)) {
    showModal(
      '유튜브 링크를 알아보지 못했어요.\n링크 없이 저장할까요?',
      {
        okText: '링크 없이 저장',
        cancelText: '고치기',
        onOk: () => { $('#fYoutube').value = ''; updateYtPreview(); $('#btnSave').click(); }
      }
    );
    return;
  }

  const title = $('#fTitle').value.trim();
  const artist = $('#fArtist').value.trim();
  const jaLines = splitLines($('#fJa').value);
  const koLines = splitLines($('#fKo').value);

  // 꼭 필요한 것만 확인해요: 제목과 일본어 가사
  if (!title) {
    showModal('곡 제목을 적어주세요.');
    $('#fTitle').focus();
    return;
  }
  if (jaLines.length === 0) {
    showModal('일본어 가사를 붙여넣어 주세요.');
    $('#fJa').focus();
    return;
  }

  // 줄 수가 다르면 저장 전에 한 번 알려줘요 (그래도 저장할 수는 있어요)
  if (jaLines.length !== koLines.length) {
    showModal(
      `일본어 ${jaLines.length}줄 / 해석 ${koLines.length}줄이에요.\n` +
      '짝이 없는 줄은 비워서 저장해요.',
      {
        okText: '이대로 저장',
        cancelText: '고치기',
        onOk: () => commitSong(title, artist, jaLines, koLines)
      }
    );
    return;
  }

  commitSong(title, artist, jaLines, koLines);
}

/* 실제로 저장해요. 수정 모드면 고치고, 아니면 새로 넣어요 */
function commitSong(title, artist, jaLines, koLines) {
  const stamp = nowStamp();

  /* ---- 수정 ---- */
  if (editingSongId) {
    const song = findSong(editingSongId);
    if (!song) {
      showModal('고치려는 곡을 찾을 수 없어요.');
      return;
    }

    // 저장이 실패하면 되돌릴 수 있게 원본을 복사해 둬요
    const backup = JSON.parse(JSON.stringify(song));

    song.title = title;
    song.artist = artist;
    song.youtubeId = parseYoutubeId($('#fYoutube').value);
    song.lines = pairLines(jaLines, koLines, song.lines); // 줄 메모는 이어받아요
    song.updatedAt = stamp;

    if (!saveData()) {
      Object.assign(song, backup);
      return;
    }

    const savedId = song.id;
    resetEditor();
    renderSongList();
    openSong(savedId);       // 고친 결과를 바로 보여줘요
    return;
  }

  /* ---- 새 곡 ---- */
  const song = {
    id: makeId('song'),
    title: title,
    artist: artist,
    youtubeId: parseYoutubeId($('#fYoutube').value),   // 없으면 빈 문자열
    status: 'studying',              // 새 곡은 '공부 중'으로 시작해요
    createdAt: stamp,
    updatedAt: stamp,
    lines: pairLines(jaLines, koLines)
  };

  data.songs.push(song);

  // 저장이 실패하면 메모리에서도 되돌려요 (화면과 저장소가 어긋나지 않게)
  if (!saveData()) {
    data.songs.pop();
    return;
  }

  resetEditor();
  renderSongList();
  openSong(song.id);               // 저장하면 바로 가사 보기로 넘어가요
}

/* 취소: 수정 중이었으면 그 곡으로, 아니면 곡 목록으로 돌아가요 */
function handleCancel() {
  const back = editingSongId;
  resetEditor();
  if (back && findSong(back)) {
    openSong(back);
  } else {
    showView('songs');
  }
}


/* ==========================================================================
   8. 곡 삭제 — 지우기 전에 한 번 더 물어봐요
   ========================================================================== */

function requestDelete(songId) {
  const song = findSong(songId);
  if (!song) return;

  const title = song.title || '제목 없음';
  const wordCount = data.words.filter((word) => word.songId === songId).length;

  // 저장한 단어가 없으면 그냥 물어보면 돼요
  if (wordCount === 0) {
    showModal(`「${title}」을 지울까요?\n되돌릴 수 없어요.`, {
      title: 'CONFIRM',
      okText: '지우기',
      cancelText: '그대로 두기',
      onOk: () => deleteSong(songId, true)
    });
    return;
  }

  // 단어가 있으면 그 단어도 지울지 고르게 해요
  showModal(
    `「${title}」을 지울까요?\n이 곡에 저장한 단어가 ${wordCount}개 있어요.`,
    {
      title: 'CONFIRM',
      okText: '단어도 함께 지우기',
      altText: '곡만 지우기',
      cancelText: '취소',
      onOk: () => deleteSong(songId, true),
      onAlt: () => deleteSong(songId, false)
    }
  );
}

/* withWords가 true면 그 곡의 단어도 같이 지워요 */
function deleteSong(songId, withWords) {
  // 저장 실패에 대비해 지우기 전 목록을 들고 있어요
  const backupSongs = data.songs;
  const backupWords = data.words;

  data.songs = data.songs.filter((song) => song.id !== songId);
  if (withWords) {
    data.words = data.words.filter((word) => word.songId !== songId);
  }

  if (!saveData()) {
    data.songs = backupSongs;
    data.words = backupWords;
    return;
  }

  // 지운 곡을 보거나 고치고 있었으면 그 상태도 정리해요
  if (editingSongId === songId) resetEditor();
  if (currentSongId === songId) currentSongId = null;

  renderSongList();
  refreshWordSongFilter();
  renderWordList();
  showView('songs');
}


/* ==========================================================================
   9. 설정 — 다크 모드 · 글자 크기
   settings를 <html>의 data-theme / data-font에 옮겨 담으면
   CSS가 알아서 색과 크기를 갈아끼워요.
   ========================================================================== */

/* 저장된 설정을 화면에 입혀요 (앱을 켤 때와 설정을 바꿀 때 불러요) */
function applySettings() {
  const theme = (data.settings.theme === 'dark') ? 'dark' : 'light';
  // 저장된 값이 이상하면 '보통'으로
  const font = FONT_SIZES.includes(data.settings.fontSize)
    ? data.settings.fontSize
    : 'medium';

  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.font = font;

  // 폰 주소창 색도 테마에 맞춰요
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = THEME_COLORS[theme];

  renderSettingsUI();
}

/* 설정 화면의 버튼과 가사 보기의 가−/가+ 버튼 상태를 맞춰요 */
function renderSettingsUI() {
  const theme = document.documentElement.dataset.theme;
  const font = document.documentElement.dataset.font;

  // 지금 고른 것에 is-on을 붙여요
  document.querySelectorAll('#themeSeg .segBtn').forEach((btn) => {
    btn.classList.toggle('is-on', btn.dataset.theme === theme);
    btn.setAttribute('aria-pressed', String(btn.dataset.theme === theme));
  });
  document.querySelectorAll('#fontSeg .segBtn').forEach((btn) => {
    btn.classList.toggle('is-on', btn.dataset.font === font);
    btn.setAttribute('aria-pressed', String(btn.dataset.font === font));
  });

  // 더 작게/크게 갈 수 없으면 버튼을 잠가요
  const at = FONT_SIZES.indexOf(font);
  $('#btnFontDown').disabled = (at <= 0);
  $('#btnFontUp').disabled = (at >= FONT_SIZES.length - 1);

  // 후리가나: 설정 화면의 켜짐/꺼짐과 가사 보기의 버튼을 함께 맞춰요
  const furiOn = (data.settings.showFurigana === true);
  document.querySelectorAll('#furiSeg .segBtn').forEach((btn) => {
    const isThis = (btn.dataset.furigana === (furiOn ? 'on' : 'off'));
    btn.classList.toggle('is-on', isThis);
    btn.setAttribute('aria-pressed', String(isThis));
  });

  const furiBtn = $('#btnFurigana');
  furiBtn.classList.toggle('is-on', furiOn);
  furiBtn.setAttribute('aria-pressed', String(furiOn));

  $('#furiNote').textContent = furiOn
    ? '켜져 있어요 · 가사 보기에서 한자 위에 읽기가 보여요'
    : '';
}

/* 설정 한 가지를 바꾸고 바로 저장해요. 저장이 안 되면 되돌려요 */
function changeSetting(key, value) {
  const before = data.settings[key];
  if (before === value) return;

  data.settings[key] = value;

  if (!saveData()) {
    data.settings[key] = before;
    return;
  }

  applySettings();
}

function setTheme(theme) {
  changeSetting('theme', (theme === 'dark') ? 'dark' : 'light');
}

function setFontSize(size) {
  if (FONT_SIZES.includes(size)) changeSetting('fontSize', size);
}

/* 가−/가+ 버튼: 지금 크기에서 한 칸 움직여요 */
function stepFontSize(delta) {
  const now = document.documentElement.dataset.font || 'medium';
  const next = FONT_SIZES.indexOf(now) + delta;
  if (next < 0 || next >= FONT_SIZES.length) return;
  setFontSize(FONT_SIZES[next]);
}


/* ==========================================================================
   10. 내보내기 · 불러오기 (폰 ↔ PC 데이터 옮기기)
   가사가 담긴 파일이에요. 깃허브에 올리지 않아요.
   ========================================================================== */

/* 설정 화면 아래쪽에 결과를 짧게 알려줘요 */
function setDataNote(text) {
  $('#dataNote').textContent = text || '';
}

/* ---------- 백업 챙기기 (클라우드를 쓰지 않으니 파일 백업이 유일한 보험이에요) ---------- */

/* 이 기기의 백업 기록을 읽어요 */
function loadBackupInfo() {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    return {
      at: String(parsed.at || ''),                  // 마지막으로 내보낸 때
      hash: String(parsed.hash || ''),              // 그때 내용의 지문
      songs: Number(parsed.songs) || 0,
      words: Number(parsed.words) || 0,
      snoozeUntil: String(parsed.snoozeUntil || '') // '나중에'를 누른 경우
    };
  } catch (err) {
    return null;
  }
}

function saveBackupInfo(info) {
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify(info));
  } catch (err) {
    console.warn('백업 기록을 남기지 못했어요:', err);
  }
}

/* 내용이 바뀌었는지만 보려고 쓰는 짧은 지문이에요.
   다시 만들 수 없는 것만 넣어요 — 제목·가수·영상·가사 줄·메모·단어.
   (테스트 ○✕나 '다 외움' 같은 건 빼요. 그것까지 세면 공부할 때마다 알림이 떠요)  */
function dataFingerprint() {
  const parts = [];

  data.songs.forEach((song) => {
    parts.push(song.id, song.title, song.artist, song.youtubeId || '');
    (song.lines || []).forEach((line) => {
      parts.push(line.ja || '', line.ko || '', line.memo || '');
    });
  });
  data.words.forEach((word) => {
    parts.push(word.id, word.word, word.reading || '', word.meaning || '');
  });

  // FNV-1a: 짧고 빠른 지문 만들기 (암호용이 아니라 '달라졌나'만 봐요)
  const text = parts.join('\u0001');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash.toString(16);
}

/* 그 시각에서 며칠이 지났는지 (읽을 수 없으면 아주 오래된 것으로 봐요) */
function daysSince(stamp) {
  const time = Date.parse(stamp);
  if (!Number.isFinite(time)) return Infinity;
  return (Date.now() - time) / 86400000;
}

/* 2026-12-03T21:40:00 → 12-03 21:40 */
function shortStamp(stamp) {
  return String(stamp || '').slice(5, 16).replace('T', ' ');
}

/* 오늘부터 며칠 뒤의 시각 */
function stampAfterDays(days) {
  const d = new Date(Date.now() + days * 86400000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` +
         `T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/* 지금 상태를 '백업해 둔 상태'로 적어둬요 (내보내기·덮어쓰기 불러오기 뒤에) */
function markBackedUp() {
  saveBackupInfo({
    at: nowStamp(),
    hash: dataFingerprint(),
    songs: data.songs.length,
    words: data.words.length,
    snoozeUntil: ''
  });
  refreshBackupUI();
}

/* 백업하라고 알려줄 때인지 봐요 */
function shouldRemindBackup() {
  // 곡이 몇 개 없을 때는 조용히 있어요
  if (data.songs.length < BACKUP_MIN_SONGS) return false;

  const info = loadBackupInfo();

  // '나중에'를 누른 지 얼마 안 됐으면 조용히
  if (info && info.snoozeUntil && Date.now() < Date.parse(info.snoozeUntil)) return false;

  // 한 번도 백업한 적이 없으면 알려줘요
  if (!info || !info.at) return true;

  // 백업 뒤로 바뀐 게 없으면 알릴 것도 없어요
  if (info.hash === dataFingerprint()) return false;

  return daysSince(info.at) >= BACKUP_REMIND_DAYS;
}

/* 곡 목록 위의 알림 띠와 설정 화면의 '마지막 백업' 줄을 함께 갱신해요 */
function refreshBackupUI() {
  renderBackupStat();
  renderBackupBanner();
}

/* 설정 화면: 마지막 백업이 언제였고, 그 뒤로 바뀐 게 있는지 */
function renderBackupStat() {
  const el = $('#backupStat');
  if (!el) return;

  const info = loadBackupInfo();

  if (!info || !info.at) {
    el.textContent = data.songs.length > 0
      ? '아직 백업한 적이 없어요. 가사가 이 기기에만 있어요.'
      : '';
    el.classList.toggle('is-warn', data.songs.length >= BACKUP_MIN_SONGS);
    return;
  }

  const days = Math.floor(daysSince(info.at));
  const when = shortStamp(info.at) +
    (days <= 0 ? ' (오늘)' : ` (${days}일 전)`);
  const changed = (info.hash !== dataFingerprint());

  el.textContent = '마지막 백업: ' + when +
    (changed ? ' · 그 뒤로 바뀐 게 있어요' : ' · 그 뒤로 바뀐 게 없어요');
  el.classList.toggle('is-warn', changed && days >= BACKUP_REMIND_DAYS);
}

/* 곡 목록 위의 알림 띠 */
function renderBackupBanner() {
  const banner = $('#backupBanner');
  if (!banner) return;

  if (!shouldRemindBackup()) {
    banner.hidden = true;
    return;
  }

  const info = loadBackupInfo();
  banner.hidden = false;

  $('#backupBannerMsg').textContent = (!info || !info.at)
    ? `아직 한 번도 백업하지 않았어요. 곡 ${data.songs.length}개가 이 기기에만 있어요.`
    : `마지막 백업은 ${Math.floor(daysSince(info.at))}일 전이고, 그 뒤로 바뀐 게 있어요.`;
}

/* '나중에'를 누르면 며칠 조용히 있어요 */
function snoozeBackupReminder() {
  const info = loadBackupInfo() || { at: '', hash: '', songs: 0, words: 0 };
  info.snoozeUntil = stampAfterDays(BACKUP_SNOOZE_DAYS);
  saveBackupInfo(info);
  refreshBackupUI();
}

/* 곡 제목을 보기 좋게 늘어놔요. 예) 「群青」「Lemon」 외 3개 */
function titleList(songs, max) {
  const names = songs.slice(0, max).map((song) => '「' + (song.title || '제목 없음') + '」');
  const rest = songs.length - names.length;
  return names.join('') + (rest > 0 ? ` 외 ${rest}개` : '');
}

/* ---------- 내보내기: JSON 파일로 내려받아요 ---------- */
function exportData() {
  try {
    // 보기 좋게 2칸 들여쓰기로 저장해요
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    // 파일 이름에 날짜를 넣어요: utanote-backup-2026-12-03.json
    const today = nowStamp().slice(0, 10);

    const link = document.createElement('a');
    link.href = url;
    link.download = `utanote-backup-${today}.json`;
    document.body.append(link);
    link.click();
    link.remove();

    // 바로 지우면 내려받기가 끊기는 브라우저가 있어서 잠시 뒤에 정리해요
    setTimeout(() => URL.revokeObjectURL(url), 2000);

    // 이때를 '마지막 백업'으로 적어둬요 (알림 띠도 사라져요)
    markBackedUp();
    setDataNote(`내보냈어요 · 곡 ${data.songs.length}개 / 단어 ${data.words.length}개`);
  } catch (err) {
    console.error('내보내기에 실패했어요:', err);
    showModal('내보내기에 실패했어요.');
  }
}

/* ---------- 불러오기 ---------- */

/* 불러온 곡 하나를 안전한 모양으로 다듬어요.
   남이 만든 파일이나 옛 파일이 들어와도 앱이 깨지지 않게 해요            */
function cleanSong(raw, usedIds) {
  if (!raw || typeof raw !== 'object') return null;

  const lines = Array.isArray(raw.lines)
    ? raw.lines
        .filter((line) => line && typeof line === 'object')
        .map((line) => {
          const clean = {
            ja: String(line.ja || ''),
            ko: String(line.ko || ''),
            memo: String(line.memo || '')
          };
          // 셀프 테스트 기록이 담긴 파일이면 그대로 받아요 (없으면 안 만들어요)
          if (line.test) clean.test = cleanStat(line.test);
          return clean;
        })
    : [];

  // 가사 줄이 하나도 없으면 곡으로 보지 않아요
  if (lines.length === 0) return null;

  return {
    id: uniqueId(String(raw.id || makeId('song')), usedIds),
    title: String(raw.title || '제목 없음'),
    artist: String(raw.artist || ''),
    // 영상 ID 모양이 아니면 버려요 (이상한 값이 주소에 섞이지 않게)
    youtubeId: YT_ID_RE.test(String(raw.youtubeId || '')) ? String(raw.youtubeId) : '',
    status: (raw.status === 'done') ? 'done' : 'studying',
    createdAt: String(raw.createdAt || nowStamp()),
    updatedAt: String(raw.updatedAt || nowStamp()),
    lines: lines
  };
}

/* 단어 하나를 다듬어요 (단어장은 5단계지만, 백업 파일은 미리 지켜줘요) */
function cleanWord(raw, usedIds) {
  if (!raw || typeof raw !== 'object' || !raw.word) return null;

  const word = {
    id: uniqueId(String(raw.id || makeId('word')), usedIds),
    word: String(raw.word),
    reading: String(raw.reading || ''),
    meaning: String(raw.meaning || ''),
    songId: String(raw.songId || ''),
    lineIndex: Number.isInteger(raw.lineIndex) ? raw.lineIndex : 0,
    createdAt: String(raw.createdAt || nowStamp())
  };
  // 셀프 테스트 기록 (없으면 안 만들어요)
  if (raw.test) word.test = cleanStat(raw.test);
  return word;
}

/* 셀프 테스트 기록 하나를 다듬어요 { ok, ng, lastAt } */
function cleanStat(raw) {
  const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0) ? Math.floor(Number(v)) : 0;
  if (!raw || typeof raw !== 'object') return { ok: 0, ng: 0, lastAt: '' };
  return {
    ok: num(raw.ok),
    ng: num(raw.ng),
    lastAt: String(raw.lastAt || '')
  };
}

/* 테스트 한 번의 기록을 다듬어요 (최근 기록 목록에 쓰여요) */
function cleanTestLog(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const total = Number(raw.total);
  if (!Number.isFinite(total) || total <= 0) return null;
  return {
    id: String(raw.id || makeId('test')),
    kind: (raw.kind === 'words') ? 'words' : 'lines',
    songId: String(raw.songId || 'all'),
    songTitle: String(raw.songTitle || ''),
    direction: TEST_DIRS.includes(raw.direction) ? raw.direction : 'ko2ja',
    weakOnly: raw.weakOnly === true,
    total: Math.floor(total),
    ok: Math.max(0, Math.floor(Number(raw.ok) || 0)),
    ng: Math.max(0, Math.floor(Number(raw.ng) || 0)),
    finishedAt: String(raw.finishedAt || nowStamp())
  };
}

/* 테스트 조건(마지막으로 고른 값)을 다듬어요 */
function cleanTestSettings(raw) {
  const base = emptyTestSettings();
  if (!raw || typeof raw !== 'object') return base;

  const count = Number(raw.count);
  return {
    kind: TEST_KINDS.includes(raw.kind) ? raw.kind : base.kind,
    songId: String(raw.songId || base.songId),
    direction: TEST_DIRS.includes(raw.direction) ? raw.direction : base.direction,
    count: TEST_COUNTS.includes(count) ? count : base.count,
    weakOnly: raw.weakOnly === true
  };
}

/* 같은 id가 이미 있으면 뒤에 번호를 붙여서 겹치지 않게 해요 */
function uniqueId(id, usedIds) {
  let next = id;
  let n = 2;
  while (usedIds.has(next)) {
    next = id + '_' + n;
    n += 1;
  }
  usedIds.add(next);
  return next;
}

/* 설정을 다듬어요 (이상한 값이 들어오면 기본값으로) */
function cleanSettings(raw) {
  const base = emptyData().settings;
  if (!raw || typeof raw !== 'object') return base;

  return {
    showFurigana: raw.showFurigana === true,
    fontSize: FONT_SIZES.includes(raw.fontSize) ? raw.fontSize : base.fontSize,
    theme: (raw.theme === 'dark') ? 'dark' : 'light',
    test: cleanTestSettings(raw.test)
  };
}

/* 고른 파일을 읽어요 */
function handleFilePick(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onerror = () => {
    showModal('파일을 읽지 못했어요.');
    event.target.value = '';
  };

  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      askImportMode(parsed, file.name);
    } catch (err) {
      console.error('불러오기에 실패했어요:', err);
      showModal('우타노트 백업 파일이 아닌 것 같아요.\nJSON 파일이 맞는지 확인해 주세요.');
    } finally {
      // 같은 파일을 다시 고를 수 있게 비워둬요
      event.target.value = '';
    }
  };

  reader.readAsText(file);
}

/* 덮어쓰기 / 합치기를 골라요.
   onDone이 있으면 불러온 뒤에 'merge' 또는 'overwrite'를 알려줘요
   (드라이브에서 내려받았을 때 쓰여요)                                      */
function askImportMode(parsed, fileName, onDone) {
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.songs)) {
    showModal('우타노트 백업 파일이 아닌 것 같아요.\n곡 목록을 찾을 수 없어요.');
    return;
  }

  // 파일 안의 곡을 먼저 다듬어서 몇 곡이 들어올지 세요
  const songIds = new Set();
  const wordIds = new Set();
  const songs = parsed.songs
    .map((song) => cleanSong(song, songIds))
    .filter((song) => song !== null);
  const words = (Array.isArray(parsed.words) ? parsed.words : [])
    .map((word) => cleanWord(word, wordIds))
    .filter((word) => word !== null);

  if (songs.length === 0) {
    showModal('파일에서 읽을 수 있는 곡이 없어요.');
    return;
  }

  // 테스트 최근 기록도 같이 받아요 (없으면 빈 목록)
  const tests = (Array.isArray(parsed.tests) ? parsed.tests : [])
    .map(cleanTestLog)
    .filter((log) => log !== null);

  const incoming = {
    songs: songs,
    words: words,
    tests: tests,
    settings: cleanSettings(parsed.settings)
  };

  // 합치면 무엇이 들어오고, 덮어쓰면 무엇이 사라지는지 미리 세어둬요
  const haveIds = new Set(data.songs.map((song) => song.id));
  const fileIds = new Set(songs.map((song) => song.id));

  const comingSongs = songs.filter((song) => !haveIds.has(song.id));
  const onlyHere = data.songs.filter((song) => !fileIds.has(song.id));

  // 같은 곡인데 파일 쪽이 더 최근에 고쳐진 것 (합치기로는 안 바뀌어요)
  const newerInFile = songs.filter((song) => {
    const mine = findSong(song.id);
    return mine && String(song.updatedAt).localeCompare(String(mine.updatedAt)) > 0;
  });

  const haveWordIds = new Set(data.words.map((word) => word.id));
  const comingWords = words.filter((word) => !haveWordIds.has(word.id));

  let message =
    `${fileName}\n` +
    `파일: 곡 ${songs.length}개 / 단어 ${words.length}개\n` +
    `이 기기: 곡 ${data.songs.length}개 / 단어 ${data.words.length}개\n\n` +
    `[합치기] 새 곡 ${comingSongs.length}개` +
    (comingWords.length > 0 ? ` · 새 단어 ${comingWords.length}개` : '') +
    (comingSongs.length > 0 ? '\n' + titleList(comingSongs, 3) : '') + '\n';

  if (newerInFile.length > 0) {
    message += `같은 곡 ${newerInFile.length}개는 파일 쪽이 더 최근이지만 그대로 둬요\n`;
  }

  message += '\n' + (onlyHere.length > 0
    ? `[덮어쓰기] 이 기기에만 있는 곡 ${onlyHere.length}개가 사라져요\n` +
      titleList(onlyHere, 3)
    : '[덮어쓰기] 이 기기의 곡은 모두 파일에도 있어요');

  // 앞으로 만들 새 구조로 저장된 파일이면 알려줘요
  if (Number(parsed.version) > DATA_VERSION) {
    message += `\n(파일 버전 ${parsed.version} · 이 앱은 ${DATA_VERSION})`;
  }

  showModal(message, {
    title: 'IMPORT',
    okText: '합치기',                 // 기본은 안전한 '합치기'
    altText: '덮어쓰기',
    cancelText: '취소',
    onOk: () => {
      importData(incoming, 'merge');
      if (onDone) onDone('merge');
    },
    onAlt: () => confirmOverwrite(incoming, onDone)
  });
}

/* 덮어쓰기는 지금 데이터가 사라지니 한 번 더 물어봐요 */
function confirmOverwrite(incoming, onDone) {
  const fileIds = new Set(incoming.songs.map((song) => song.id));
  const lost = data.songs.filter((song) => !fileIds.has(song.id));

  showModal(
    `지금 이 기기의 곡 ${data.songs.length}개를 모두 지우고\n` +
    `파일의 곡 ${incoming.songs.length}개로 바꿀까요?\n` +
    (lost.length > 0
      ? `이 기기에만 있는 곡 ${lost.length}개가 사라져요:\n${titleList(lost, 5)}\n`
      : '') +
    '되돌릴 수 없어요.',
    {
      title: 'CONFIRM',
      okText: '덮어쓰기',
      cancelText: '그대로 두기',
      onOk: () => {
        importData(incoming, 'overwrite');
        if (onDone) onDone('overwrite');
      }
    }
  );
}

/* 실제로 불러와요. mode는 'merge' 또는 'overwrite'                        */
function importData(incoming, mode) {
  // 저장이 실패하면 되돌릴 수 있게 지금 데이터를 복사해 둬요
  const backup = JSON.parse(JSON.stringify(data));

  let note = '';

  if (mode === 'overwrite') {
    data.songs = incoming.songs;
    data.words = incoming.words;
    data.tests = incoming.tests;
    data.settings = incoming.settings;   // 테마·글자 크기도 파일을 따라가요
    note = `덮어썼어요 · 곡 ${data.songs.length}개 / 단어 ${data.words.length}개`;

  } else {
    // 합치기: 이미 있는 id는 건너뛰고 새 것만 넣어요
    const haveSongs = new Set(data.songs.map((song) => song.id));
    const haveWords = new Set(data.words.map((word) => word.id));

    let addedSongs = 0;
    let addedWords = 0;

    incoming.songs.forEach((song) => {
      if (haveSongs.has(song.id)) return;
      data.songs.push(song);
      haveSongs.add(song.id);
      addedSongs += 1;
    });
    incoming.words.forEach((word) => {
      if (haveWords.has(word.id)) return;
      data.words.push(word);
      haveWords.add(word.id);
      addedWords += 1;
    });

    // 테스트 최근 기록도 겹치지 않는 것만 넣고, 최신 순으로 자릅니다
    const haveTests = new Set(data.tests.map((log) => log.id));
    incoming.tests.forEach((log) => {
      if (haveTests.has(log.id)) return;
      data.tests.push(log);
      haveTests.add(log.id);
    });
    data.tests.sort((a, b) => String(b.finishedAt).localeCompare(String(a.finishedAt)));
    if (data.tests.length > TEST_HISTORY_MAX) data.tests.length = TEST_HISTORY_MAX;

    const skipped = incoming.songs.length - addedSongs;
    note = `합쳤어요 · 곡 ${addedSongs}개 추가` + (skipped > 0 ? ` (${skipped}개는 이미 있어요)` : '');
    if (addedWords > 0) note += ` / 단어 ${addedWords}개 추가`;
    // 합치기는 지금 기기의 테마·글자 크기를 그대로 둬요
  }

  if (!saveData()) {
    data = backup;
    return;
  }

  // 덮어쓰기로 불러왔으면 지금 내용이 그 파일과 같아요 → '백업해 둔 상태'
  // (합치기는 어느 파일과도 같지 않으니 그대로 둬요)
  if (mode === 'overwrite') markBackedUp();
  else refreshBackupUI();

  // 화면을 전부 새로 그려요 (보던 곡이 사라졌을 수 있어서 목록으로 가요)
  currentSongId = null;
  testState = null;            // 테스트 중이었으면 그만둬요 (곡이 바뀌었으니까)
  resetEditor();
  applySettings();
  renderSongList();
  refreshWordSongFilter();
  renderWordList();
  setTestStage('setup');
  renderTestSetup();
  setDataNote(note);
  showModal(note, { title: 'DONE' });
}


/* ==========================================================================
   11. 단어 저장 — 가사에서 단어를 선택하면 막대가 떠요
   ========================================================================== */

/* 선택된 글자를 살펴보고, 일본어 가사 안에서 고른 것이면 막대를 띄워요 */
function handleSelection() {
  // 가사 보기 화면이 아니면 신경 쓰지 않아요
  if (!$('#view-lyrics').classList.contains('is-active')) {
    schedulePickHide();
    return;
  }

  const sel = window.getSelection();
  if (!sel || sel.isCollapsed) {
    schedulePickHide();
    return;
  }

  const text = sel.toString().trim();
  // 한 단어 정도만 받아요 (줄 전체를 긁었을 때는 막대를 띄우지 않아요)
  if (!text || text.length > 30) {
    schedulePickHide();
    return;
  }

  // 선택이 '일본어 줄' 안에서 일어났는지 확인해요
  const node = sel.anchorNode;
  const el = (node && node.nodeType === 3) ? node.parentElement : node;
  const jaLine = (el && el.closest) ? el.closest('.ly-ja') : null;
  if (!jaLine) {
    schedulePickHide();
    return;
  }

  const li = jaLine.closest('li');
  pendingWord = {
    word: text,
    songId: currentSongId,
    lineIndex: Number(li && li.dataset.index) || 0
  };

  clearTimeout(pickHideTimer);
  $('#pickWord').textContent = text;
  $('#pickBar').hidden = false;
}

/* 막대를 바로 숨기지 않고 잠깐 기다려요.
   버튼을 누르면 선택이 풀리는데, 그때 막대가 먼저 사라지면 누를 수 없어서요 */
function schedulePickHide() {
  clearTimeout(pickHideTimer);
  pickHideTimer = setTimeout(hidePickBar, 220);
}

function hidePickBar() {
  clearTimeout(pickHideTimer);
  $('#pickBar').hidden = true;
}

/* 선택 표시를 지워요 */
function clearSelection() {
  const sel = window.getSelection();
  if (sel && sel.removeAllRanges) sel.removeAllRanges();
}

/* ---------- 단어 저장 창 ---------- */

function openWordForm() {
  if (!pendingWord) return;

  $('#wWord').value = pendingWord.word;
  $('#wReading').value = '';
  $('#wMeaning').value = '';

  // 어느 곡 몇 번째 줄에서 가져온 단어인지 적어둬요
  const song = findSong(pendingWord.songId);
  $('#wFrom').textContent = song
    ? `「${song.title || '제목 없음'}」 ${pendingWord.lineIndex + 1}번째 줄`
    : '';

  $('#wordBack').hidden = false;
  // 단어는 이미 채워져 있으니 '읽기'부터 적게 해요
  $('#wReading').focus();
}

function closeWordForm() {
  $('#wordBack').hidden = true;
}

function handleWordSubmit(event) {
  event.preventDefault();
  if (!pendingWord) return;

  const word = $('#wWord').value.trim();
  if (!word) {
    showModal('단어를 적어주세요.');
    return;
  }

  const entry = {
    id: makeId('word'),
    word: word,
    reading: $('#wReading').value.trim(),   // 히라가나 읽기
    meaning: $('#wMeaning').value.trim(),
    songId: pendingWord.songId,
    lineIndex: pendingWord.lineIndex,
    createdAt: nowStamp()
  };

  data.words.push(entry);

  if (!saveData()) {
    data.words.pop();
    return;
  }

  closeWordForm();
  hidePickBar();
  clearSelection();
  pendingWord = null;

  // 단어 수가 바뀌었으니 목록들을 새로 그려요
  refreshWordSongFilter();
  renderWordList();
  renderSongList();
}


/* ==========================================================================
   12. 단어장 화면
   ========================================================================== */

/* 곡 고르는 칸을 다시 채워요 (단어가 있는 곡만 보여줘요) */
function refreshWordSongFilter() {
  const select = $('#wordSongFilter');
  const before = select.value;

  select.innerHTML = '';

  const allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = '전체';
  select.append(allOption);

  const songIdsWithWords = new Set(data.words.map((word) => word.songId));
  data.songs.forEach((song) => {
    if (!songIdsWithWords.has(song.id)) return;
    const option = document.createElement('option');
    option.value = song.id;
    option.textContent = song.title || '제목 없음';
    select.append(option);
  });

  // 고르고 있던 곡이 아직 있으면 그대로 둬요
  const stillThere = Array.from(select.options).some((o) => o.value === before);
  select.value = stillThere ? before : 'all';
  wordFilterSongId = select.value;
}

/* 이 단어가 검색에 걸리는지 봐요 (단어·읽기·뜻에서 찾아요) */
function matchWord(word, query) {
  if (!query) return true;
  return norm(word.word).includes(query) ||
         norm(word.reading).includes(query) ||
         norm(word.meaning).includes(query);
}

function renderWordList() {
  const list = $('#wordList');
  const empty = $('#wordsEmpty');
  const tools = $('#wordTools');
  const count = $('#wordCount');
  const noHit = $('#wordsNoHit');

  list.innerHTML = '';
  noHit.hidden = true;

  // 단어가 하나도 없으면 안내 화면만 보여줘요
  if (data.words.length === 0) {
    empty.hidden = false;
    list.hidden = true;
    tools.hidden = true;
    noHit.hidden = true;
    count.textContent = '';
    return;
  }

  empty.hidden = true;
  tools.hidden = false;

  const query = norm(wordQuery);
  const shown = data.words.filter((word) => {
    if (wordFilterSongId !== 'all' && word.songId !== wordFilterSongId) return false;
    return matchWord(word, query);
  });

  count.textContent = (shown.length === data.words.length)
    ? data.words.length + '개'
    : shown.length + ' / ' + data.words.length + '개';

  // 거르고 나니 남은 단어가 없을 때
  if (shown.length === 0) {
    list.hidden = true;
    noHit.hidden = false;

    const song = findSong(wordFilterSongId);
    const where = song ? `「${song.title || '제목 없음'}」에서 ` : '';
    $('#wordsNoHitMsg').textContent = wordQuery
      ? `${where}「${wordQuery.trim()}」로 찾은 단어가 없어요.`
      : `${where}저장한 단어가 없어요.`;
    $('#btnWordSearchClear').hidden = !wordQuery;
    return;
  }

  list.hidden = false;

  // 뜻 가리기 모드
  list.classList.toggle('is-hiding', meaningHidden);

  // 최근에 저장한 단어가 위로
  shown.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  shown.forEach((word) => {
    const li = document.createElement('li');

    const card = document.createElement('div');
    card.className = 'wordCard';
    card.dataset.wordId = word.id;

    // 누르면 그 단어가 나온 가사 줄로 가요
    const main = document.createElement('div');
    main.className = 'wordCard__main';

    const wordText = document.createElement('p');
    wordText.className = 'wordCard__word';
    wordText.lang = 'ja';
    wordText.textContent = word.word;
    main.append(wordText);

    // 읽기(히라가나)는 적어둔 경우에만
    if (word.reading) {
      const reading = document.createElement('p');
      reading.className = 'wordCard__reading';
      reading.lang = 'ja';
      reading.textContent = word.reading;
      main.append(reading);
    }

    const meaning = document.createElement('p');
    meaning.className = 'wordCard__meaning';
    meaning.textContent = word.meaning || '(뜻을 안 적었어요)';
    main.append(meaning);

    // 나온 곡. 곡이 지워졌으면 그렇게 알려줘요
    const song = findSong(word.songId);
    const from = document.createElement('p');
    from.className = 'wordCard__song';
    from.textContent = song
      ? `${song.title || '제목 없음'} · ${word.lineIndex + 1}번째 줄`
      : '(지운 곡)';
    main.append(from);

    // 셀프 테스트 기록 (한 번이라도 풀어봤으면)
    const stat = statOf(word);
    if (stat.ok + stat.ng > 0) {
      const mark = document.createElement('p');
      mark.className = 'wordCard__stat' + (isWeak(word) ? ' is-weak' : '');
      mark.textContent = '테스트 ○ ' + stat.ok + ' / ✕ ' + stat.ng;
      main.append(mark);
    }

    // 지우기 버튼 (휴지통)
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'wordCard__del';
    del.dataset.delWordId = word.id;
    del.title = '단어 지우기';
    del.setAttribute('aria-label', '단어 지우기');

    const delIcon = document.createElement('img');
    delIcon.className = 'px';
    delIcon.src = 'assets/icon-trash@2x.png';
    delIcon.width = 64;
    delIcon.height = 64;
    delIcon.alt = '';
    del.append(delIcon);

    card.append(main, del);
    li.append(card);
    list.append(li);
  });
}

/* 단어장 검색을 지워요 */
function clearWordSearch() {
  wordQuery = '';
  $('#wordSearch').value = '';
  renderWordList();
  $('#wordSearch').focus();
}

/* 뜻 가리기 켜기/끄기 */
function toggleMeaningHidden() {
  meaningHidden = !meaningHidden;
  const btn = $('#btnHideMeaning');
  btn.textContent = meaningHidden ? '뜻 보이기' : '뜻 가리기';
  btn.setAttribute('aria-pressed', String(meaningHidden));
  renderWordList();
}

/* 단어 카드를 눌렀을 때 */
function handleWordCardClick(card) {
  const word = data.words.find((w) => w.id === card.dataset.wordId);
  if (!word) return;

  // 뜻 가리기 모드에서 아직 안 본 카드면, 먼저 뜻만 보여줘요 (복습 흐름)
  if (meaningHidden && !card.classList.contains('is-shown')) {
    card.classList.add('is-shown');
    return;
  }

  // 그 단어가 나온 가사 줄로 가요
  const song = findSong(word.songId);
  if (!song) {
    showModal('그 단어가 나온 곡이 지워졌어요.');
    return;
  }
  openSong(song.id, word.lineIndex);
}

/* 단어 지우기 */
function requestDeleteWord(wordId) {
  const word = data.words.find((w) => w.id === wordId);
  if (!word) return;

  showModal(`「${word.word}」을 단어장에서 지울까요?`, {
    title: 'CONFIRM',
    okText: '지우기',
    cancelText: '그대로 두기',
    onOk: () => deleteWord(wordId)
  });
}

function deleteWord(wordId) {
  const backup = data.words;
  data.words = data.words.filter((word) => word.id !== wordId);

  if (!saveData()) {
    data.words = backup;
    return;
  }

  refreshWordSongFilter();
  renderWordList();
  renderSongList();
}


/* ==========================================================================
   13. 줄 메모 — 줄마다 문법 메모를 짧게 남겨요
   ========================================================================== */

function openMemo(index) {
  const song = findSong(currentSongId);
  if (!song) return;

  const line = (song.lines || [])[index];
  if (!line) return;

  memoTarget = { songId: song.id, lineIndex: index };
  $('#memoLine').textContent = line.ja || '';
  $('#mText').value = line.memo || '';
  $('#memoBack').hidden = false;
  $('#mText').focus();
}

function closeMemo() {
  $('#memoBack').hidden = true;
  memoTarget = null;
}

/* 메모를 저장해요. text가 빈 문자열이면 메모를 지우는 것과 같아요 */
function saveMemo(text) {
  if (!memoTarget) return;

  const song = findSong(memoTarget.songId);
  const line = song && (song.lines || [])[memoTarget.lineIndex];
  if (!line) {
    closeMemo();
    return;
  }

  const index = memoTarget.lineIndex;
  const before = line.memo;

  line.memo = text;
  song.updatedAt = nowStamp();

  if (!saveData()) {
    line.memo = before;
    return;
  }

  closeMemo();
  // 그 줄만 다시 그려요 (해석을 열어둔 상태를 지키려고 전체는 안 그려요)
  refreshLineMemo(index, text);
}

/* 한 줄의 메모 표시와 버튼 모양만 갱신해요 */
function refreshLineMemo(index, text) {
  const li = document.querySelector('#lyLines li[data-index="' + index + '"]');
  if (!li) return;

  const wrap = li.querySelector('.lyLine');
  let memoEl = wrap.querySelector('.ly-memo');

  if (text) {
    if (!memoEl) {
      memoEl = document.createElement('p');
      memoEl.className = 'ly-memo';
      wrap.append(memoEl);
    }
    memoEl.textContent = text;
  } else if (memoEl) {
    memoEl.remove();
  }

  const btn = li.querySelector('.lineMemo');
  if (btn) {
    btn.classList.toggle('has-memo', !!text);
    btn.title = text ? '메모 고치기' : '메모 쓰기';
  }
}


/* ==========================================================================
   14. 후리가나 — 한자 위에 히라가나 읽기
   사전이 무거워서 '켤 때 처음으로' 받아와요 (지연 로딩).
   읽기는 히라가나로만 보여줘요. 한글 발음 표기는 쓰지 않아요.
   ========================================================================== */

/* 사전을 불러오는 동안 가사 화면에 알려줘요 */
function setFuriganaStatus(text) {
  $('#furiStatus').textContent = text || '';
}

/* 바깥 스크립트 하나를 불러와요 */
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('불러오지 못했어요: ' + src));
    document.head.append(script);
  });
}

/* 변환기를 준비해요. 이미 준비됐으면 바로 true를 돌려줘요 */
async function initFurigana() {
  if (furiganaReady) return true;
  if (furiganaLoading) return false;   // 이미 받아오는 중이면 기다려요

  furiganaLoading = true;
  setFuriganaStatus('읽기 사전을 준비하고 있어요… 처음 한 번만 기다리면 돼요');

  try {
    // 라이브러리 두 개를 차례로 받아와요
    if (!window.Kuroshiro) await loadScript(KUROSHIRO_URL);
    if (!window.KuromojiAnalyzer) await loadScript(ANALYZER_URL);

    // 묶음 방식에 따라 default 안에 들어 있을 수 있어요
    const Kuroshiro = window.Kuroshiro.default || window.Kuroshiro;
    const KuromojiAnalyzer = window.KuromojiAnalyzer.default || window.KuromojiAnalyzer;

    const instance = new Kuroshiro();
    await instance.init(new KuromojiAnalyzer({ dictPath: KUROMOJI_DICT }));

    kuroshiroInstance = instance;
    furiganaReady = true;
    setFuriganaStatus('');
    return true;

  } catch (err) {
    console.error('후리가나를 준비하지 못했어요:', err);

    // 실패하면 조용히 꺼진 상태로 되돌려요
    kuroshiroInstance = null;
    furiganaReady = false;
    setFuriganaStatus('');
    data.settings.showFurigana = false;
    saveData();
    applySettings();

    showModal('읽기 사전을 불러오지 못했어요.\n인터넷 연결을 확인하고 다시 켜 주세요.');
    return false;

  } finally {
    furiganaLoading = false;
  }
}

/* 변환 결과에서 ruby 관련 태그만 남겨요.
   가사는 내가 붙여넣은 글이지만, 불러온 백업 파일에 이상한 태그가 섞여 있어도
   그대로 화면에 심지 않도록 걸러요.                                        */
const RUBY_TAGS = new Set(['RUBY', 'RT', 'RB', 'RP']);

function sanitizeRuby(html) {
  const doc = new DOMParser().parseFromString('<div id="r">' + html + '</div>', 'text/html');
  const root = doc.getElementById('r');

  Array.from(root.querySelectorAll('*')).forEach((el) => {
    if (!RUBY_TAGS.has(el.tagName)) {
      // 허락하지 않은 태그는 글자만 남겨요
      el.replaceWith(doc.createTextNode(el.textContent || ''));
      return;
    }
    // 속성은 모두 떼요
    Array.from(el.attributes).forEach((attr) => el.removeAttribute(attr.name));
  });

  return root.innerHTML;
}

/* 지금 열린 가사에 후리가나를 입혀요 */
async function applyFurigana() {
  if (!data.settings.showFurigana) return;

  const ready = await initFurigana();
  if (!ready) return;

  const lines = Array.from(document.querySelectorAll('#lyLines .ly-ja'));

  for (const el of lines) {
    const raw = el.dataset.raw;
    if (!raw) continue;

    try {
      let html = furiganaCache.get(raw);
      if (html === undefined) {
        html = await kuroshiroInstance.convert(raw, { mode: 'furigana', to: 'hiragana' });
        furiganaCache.set(raw, html);
      }
      el.innerHTML = sanitizeRuby(html);
    } catch (err) {
      // 한 줄이 실패해도 나머지는 계속해요 (그 줄은 원문 그대로 둬요)
      console.warn('이 줄은 읽기를 못 붙였어요:', raw, err);
    }
  }

  $('#lyLines').classList.add('has-furigana');
}

/* 후리가나를 걷어내고 원문으로 되돌려요 */
function removeFurigana() {
  document.querySelectorAll('#lyLines .ly-ja').forEach((el) => {
    if (el.dataset.raw) el.textContent = el.dataset.raw;
  });
  $('#lyLines').classList.remove('has-furigana');
}

/* 켜기/끄기 */
function setFurigana(on) {
  const want = (on === true);
  if (data.settings.showFurigana === want) return;

  const before = data.settings.showFurigana;
  data.settings.showFurigana = want;

  if (!saveData()) {
    data.settings.showFurigana = before;
    return;
  }

  applySettings();

  if (want) {
    applyFurigana();      // 사전을 받아오는 동안 화면은 그대로 쓸 수 있어요
  } else {
    removeFurigana();
    setFuriganaStatus('');
  }
}


/* ==========================================================================
   15. 셀프 테스트 — 알았어요 / 몰랐어요
   · 해석만 보고 일본어를 떠올리거나, 일본어만 보고 뜻을 떠올려요
   · 결과는 그 줄·그 단어에 바로 쌓여요 (line.test / word.test)
   · 쌓인 기록에서 '몰랐어요'가 많은 것부터 다시 보여줘요
   ========================================================================== */

/* 지금 보고 있는 테스트 한 판.
   { items, at, revealed, ok, ng, ngItems, direction, meta }  없으면 쉬는 중 */
let testState = null;

/* ---- 기록 읽고 쓰기 ---- */

/* 줄이나 단어의 테스트 기록을 꺼내요. 없으면 0으로 봐요 */
function statOf(obj) {
  return cleanStat(obj && obj.test);
}

/* '알았어요/몰랐어요'를 한 번 더해요 (기록이 없으면 이때 만들어요) */
function bumpStat(obj, ok) {
  const stat = statOf(obj);
  obj.test = {
    ok: stat.ok + (ok ? 1 : 0),
    ng: stat.ng + (ok ? 0 : 1),
    lastAt: nowStamp()
  };
}

/* 아직 약한 것: 몰랐어요가 있고, 알았어요가 그보다 많지 않은 것 */
function isWeak(obj) {
  const stat = statOf(obj);
  return stat.ng > 0 && stat.ng >= stat.ok;
}

/* 마지막으로 고른 테스트 조건 (없으면 기본값을 넣어요) */
function testSettings() {
  if (!data.settings.test) data.settings.test = emptyTestSettings();
  return data.settings.test;
}

/* 조건 한 가지를 바꾸고 바로 저장해요 */
function saveTestSetting(key, value) {
  const set = testSettings();
  const before = set[key];
  if (before === value) return;

  set[key] = value;
  if (!saveData()) {
    set[key] = before;
    return;
  }
  renderTestSetup();
}


/* ---- 문제 만들기 ---- */

/* 조건에 맞는 문제를 모아요.
   한 문제 = { kind, songId, lineIndex, wordId?, ja, ko, reading }          */
function buildPool(kind, songId, weakOnly) {
  const items = [];

  if (kind === 'words') {
    data.words.forEach((word) => {
      // 뜻이 없으면 문제를 낼 수 없어요
      if (!word.word || !word.meaning) return;
      if (songId !== 'all' && word.songId !== songId) return;
      if (weakOnly && !isWeak(word)) return;

      items.push({
        kind: 'word',
        wordId: word.id,
        songId: word.songId,
        lineIndex: Number.isInteger(word.lineIndex) ? word.lineIndex : 0,
        ja: word.word,
        ko: word.meaning,
        reading: word.reading || ''
      });
    });
    return items;
  }

  data.songs.forEach((song) => {
    if (songId !== 'all' && song.id !== songId) return;

    (song.lines || []).forEach((line, index) => {
      // 일본어와 해석이 모두 있는 줄만 문제가 돼요
      if (!line.ja || !line.ko) return;
      if (weakOnly && !isWeak(line)) return;

      items.push({
        kind: 'line',
        songId: song.id,
        lineIndex: index,
        ja: line.ja,
        ko: line.ko,
        reading: ''
      });
    });
  });

  return items;
}

/* 문제의 '원본'(기록을 적어둘 곳)을 찾아요 */
function targetOf(item) {
  if (!item) return null;
  if (item.kind === 'word') {
    return data.words.find((word) => word.id === item.wordId) || null;
  }
  const song = findSong(item.songId);
  return (song && (song.lines || [])[item.lineIndex]) || null;
}

/* 순서를 섞어요 (피셔–예이츠) */
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}


/* ---- 단계 1: 설정 화면 ---- */

/* [설정] / [문제] / [결과] 중 하나만 보여요 */
function setTestStage(stage) {
  $('#testSetup').hidden = (stage !== 'setup');
  $('#testQuiz').hidden = (stage !== 'quiz');
  $('#testResult').hidden = (stage !== 'result');

  // 결과를 볼 때는 창 이름이 바뀌어요
  $('#testWinName').textContent = (stage === 'result') ? 'RESULT.TXT' : 'TEST.EXE';
  if (stage !== 'quiz') $('#testCount').textContent = '';
}

/* 곡 고르는 칸을 다시 채워요 (문제를 낼 수 있는 곡만 보여줘요) */
function refreshTestSongFilter() {
  const select = $('#testSongFilter');
  const set = testSettings();

  select.innerHTML = '';

  const all = document.createElement('option');
  all.value = 'all';
  all.textContent = '전체';
  select.append(all);

  const addSong = (song) => {
    const option = document.createElement('option');
    option.value = song.id;
    option.textContent = song.title || '제목 없음';
    select.append(option);
  };

  if (set.kind === 'words') {
    // 단어가 저장된 곡만
    const ids = new Set(data.words.map((word) => word.songId));
    data.songs.forEach((song) => { if (ids.has(song.id)) addSong(song); });
  } else {
    // 일본어와 해석이 짝지어진 줄이 있는 곡만
    data.songs.forEach((song) => {
      const has = (song.lines || []).some((line) => line.ja && line.ko);
      if (has) addSong(song);
    });
  }

  // 고르고 있던 곡이 없어졌으면 전체로 되돌려요
  const stillThere = Array.from(select.options).some((o) => o.value === set.songId);
  if (!stillThere) set.songId = 'all';
  select.value = set.songId;
}

/* 설정 화면 전체를 다시 그려요 */
function renderTestSetup() {
  const set = testSettings();

  // 세그먼트 버튼의 켜짐 표시
  const mark = (selector, attr, value) => {
    document.querySelectorAll(selector + ' .segBtn').forEach((btn) => {
      const isThis = (btn.dataset[attr] === String(value));
      btn.classList.toggle('is-on', isThis);
      btn.setAttribute('aria-pressed', String(isThis));
    });
  };
  mark('#testKindSeg', 'kind', set.kind);
  mark('#testDirSeg', 'dir', set.direction);
  mark('#testCountSeg', 'count', set.count);

  // '몰랐던 것만' 토글
  const weakBtn = $('#btnTestWeak');
  weakBtn.classList.toggle('is-on', set.weakOnly === true);
  weakBtn.setAttribute('aria-pressed', String(set.weakOnly === true));

  refreshTestSongFilter();
  renderPoolNote();
  renderWeakGroup();
  renderTestLog();
}

/* 지금 조건으로 문제가 몇 개 나오는지 알려줘요 */
function renderPoolNote() {
  const set = testSettings();
  const pool = buildPool(set.kind, set.songId, set.weakOnly);
  const what = (set.kind === 'words') ? '단어' : '가사 줄';

  $('#btnTestStart').disabled = (pool.length === 0);

  if (pool.length === 0) {
    $('#testPoolNote').textContent = set.weakOnly
      ? '아직 몰랐던 ' + what + '이 없어요. 「몰랐던 것만」을 끄고 해보세요.'
      : (set.kind === 'words'
          ? '뜻을 적은 단어가 있어야 문제를 낼 수 있어요.'
          : '일본어와 해석이 모두 있는 줄이 있어야 문제를 낼 수 있어요.');
    return;
  }

  const n = (set.count === 0) ? pool.length : Math.min(set.count, pool.length);
  $('#testPoolNote').textContent = `${what} ${pool.length}개 중 ${n}문제를 내요.`;
}

/* 몰랐어요가 쌓인 줄·단어를 모아요 (많은 것부터) */
function collectWeakItems() {
  const items = [];

  data.songs.forEach((song) => {
    (song.lines || []).forEach((line, index) => {
      const stat = statOf(line);
      if (stat.ng === 0) return;
      items.push({
        kind: 'line', songId: song.id, lineIndex: index,
        ja: line.ja, ko: line.ko, reading: '', stat: stat
      });
    });
  });

  data.words.forEach((word) => {
    const stat = statOf(word);
    if (stat.ng === 0) return;
    items.push({
      kind: 'word', wordId: word.id, songId: word.songId,
      lineIndex: Number.isInteger(word.lineIndex) ? word.lineIndex : 0,
      ja: word.word, ko: word.meaning, reading: word.reading || '', stat: stat
    });
  });

  // 몰랐어요에서 알았어요를 뺀 값이 큰 것부터
  items.sort((a, b) =>
    (b.stat.ng - b.stat.ok) - (a.stat.ng - a.stat.ok) ||
    (b.stat.ng - a.stat.ng) ||
    String(b.stat.lastAt).localeCompare(String(a.stat.lastAt))
  );

  return items;
}

/* '다시 볼 것' 묶음 */
function renderWeakGroup() {
  const group = $('#testWeakGroup');
  const items = collectWeakItems();

  if (items.length === 0) {
    group.hidden = true;
    return;
  }
  group.hidden = false;
  renderWeakList($('#testWeakList'), items.slice(0, WEAK_LIST_MAX));
}

/* 줄·단어 목록을 그려요 (누르면 그 줄로 가는 버튼) */
function renderWeakList(ul, items) {
  ul.innerHTML = '';

  items.forEach((item) => {
    const li = document.createElement('li');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'weakItem';
    btn.dataset.songId = item.songId || '';
    btn.dataset.lineIndex = String(item.lineIndex || 0);

    const ja = document.createElement('span');
    ja.className = 'weakItem__ja';
    ja.lang = 'ja';
    ja.textContent = item.ja || '';

    const ko = document.createElement('span');
    ko.className = 'weakItem__ko';
    ko.textContent = item.ko || '';

    const tag = document.createElement('span');
    tag.className = 'weakItem__tag';
    const stat = item.stat || statOf(targetOf(item));
    tag.textContent = (item.kind === 'word' ? '단어' : '줄') +
      ' · ✕' + stat.ng + (stat.ok > 0 ? ' · ○' + stat.ok : '');

    btn.append(ja, ko, tag);
    li.append(btn);
    ul.append(li);
  });
}

/* 최근 기록 (지난 테스트 결과) */
function renderTestLog() {
  const group = $('#testLogGroup');
  const ul = $('#testLogList');

  ul.innerHTML = '';

  if (!Array.isArray(data.tests) || data.tests.length === 0) {
    group.hidden = true;
    return;
  }
  group.hidden = false;

  data.tests.slice(0, 5).forEach((log) => {
    const li = document.createElement('li');
    li.className = 'logItem';

    // 2026-12-03T21:40:00 → 12-03 21:40
    const when = String(log.finishedAt || '').slice(5, 16).replace('T', ' ');
    const what = (log.kind === 'words') ? '단어장' : '가사 줄';
    const where = (log.songId === 'all') ? '전체' : (log.songTitle || '곡 하나');

    li.textContent = `${when} · ${what}(${where}) · ○ ${log.ok} / ✕ ${log.ng}`;
    ul.append(li);
  });
}

/* 테스트 기록을 모두 지워요 (줄·단어에 쌓인 것과 최근 기록 모두) */
function requestResetTestRecords() {
  showModal(
    '쌓인 테스트 기록을 모두 지울까요?\n' +
    '가사와 단어는 그대로 있고, ○·✕ 숫자만 0이 돼요.',
    {
      title: 'CONFIRM',
      okText: '기록 지우기',
      cancelText: '그대로 두기',
      onOk: resetTestRecords
    }
  );
}

function resetTestRecords() {
  // 저장이 안 될 수도 있어서 되돌릴 복사본을 들고 있어요
  const backup = JSON.parse(JSON.stringify({ songs: data.songs, words: data.words, tests: data.tests }));

  data.songs.forEach((song) => {
    (song.lines || []).forEach((line) => { delete line.test; });
  });
  data.words.forEach((word) => { delete word.test; });
  data.tests = [];

  if (!saveData()) {
    data.songs = backup.songs;
    data.words = backup.words;
    data.tests = backup.tests;
    return;
  }

  renderTestSetup();
  renderReport();
  renderSongList();
  renderWordList();
  setDataNote('');
}


/* ---- 단계 2: 문제 풀기 ---- */

/* 설정 화면에서 '테스트 시작'을 눌렀을 때 */
function startTestFromSetup() {
  const set = testSettings();
  const pool = buildPool(set.kind, set.songId, set.weakOnly);

  startTest(pool, set.direction, {
    kind: set.kind,
    songId: set.songId,
    weakOnly: set.weakOnly,
    count: set.count
  });
}

/* 한 판을 시작해요 */
function startTest(pool, direction, meta) {
  if (!pool || pool.length === 0) {
    showModal('낼 문제가 없어요.\n조건을 바꿔서 다시 해보세요.');
    return;
  }

  const info = meta || {};
  const items = shuffle(pool.slice());
  const limit = Number(info.count) > 0 ? Number(info.count) : 0;
  const list = (limit > 0) ? items.slice(0, limit) : items;

  // '섞어서'면 문제마다 방향을 따로 정해요
  list.forEach((item) => {
    item.dir = (direction === 'mix')
      ? (Math.random() < 0.5 ? 'ko2ja' : 'ja2ko')
      : ((direction === 'ja2ko') ? 'ja2ko' : 'ko2ja');
  });

  testState = {
    items: list,
    at: 0,
    revealed: false,
    ok: 0,
    ng: 0,
    ngItems: [],
    direction: direction,
    meta: info
  };

  setTestStage('quiz');
  renderQuiz();
  showView('test');
}

/* 지금 문제를 화면에 그려요 */
function renderQuiz() {
  if (!testState) return;

  const item = testState.items[testState.at];
  if (!item) {
    finishTest();
    return;
  }

  const total = testState.items.length;
  $('#quizProgress').textContent = `문제 ${testState.at + 1} / ${total}`;
  $('#quizScore').textContent = `○ ${testState.ok} · ✕ ${testState.ng}`;
  $('#testCount').textContent = `${testState.at + 1}/${total}`;

  // 일본어를 먼저 보여주는 문제인지
  const jaFirst = (item.dir === 'ja2ko');
  const koLabel = (item.kind === 'word') ? '뜻' : '해석';

  const qEl = $('#quizQ');
  qEl.textContent = jaFirst ? item.ja : item.ko;
  qEl.classList.toggle('ja', jaFirst);
  qEl.lang = jaFirst ? 'ja' : 'ko';
  $('#quizQLabel').textContent = jaFirst ? '일본어' : koLabel;

  const aEl = $('#quizA');
  aEl.textContent = jaFirst ? item.ko : item.ja;
  aEl.classList.toggle('ja', !jaFirst);
  aEl.lang = jaFirst ? 'ko' : 'ja';
  $('#quizALabel').textContent = jaFirst ? koLabel : '일본어';

  // 단어의 히라가나 읽기는 답과 같이 보여줘요 (한글 발음 표기는 쓰지 않아요)
  const reading = $('#quizReading');
  reading.lang = 'ja';
  reading.textContent = item.reading ? '읽기 ' + item.reading : '';

  // 어느 곡 몇 번째 줄에서 나온 문제인지
  const song = findSong(item.songId);
  $('#quizFrom').textContent = song
    ? `「${song.title || '제목 없음'}」 ${item.lineIndex + 1}번째 줄`
    : '';

  // 답은 다시 가려요
  testState.revealed = false;
  $('#quizCard').classList.remove('is-revealed');
  $('#btnQuizReveal').hidden = false;
  $('#quizJudge').hidden = true;
}

/* 답 보기 */
function revealQuiz() {
  if (!testState || testState.revealed) return;

  testState.revealed = true;
  $('#quizCard').classList.add('is-revealed');
  $('#btnQuizReveal').hidden = true;
  $('#quizJudge').hidden = false;
  $('#btnQuizOk').focus();
}

/* 알았어요 / 몰랐어요를 누르면 그 줄·단어에 바로 적어둬요 */
function judgeQuiz(ok) {
  if (!testState || !testState.revealed) return;

  const item = testState.items[testState.at];
  const target = targetOf(item);

  if (target) {
    // 저장이 안 되면 숫자를 되돌려요
    const before = target.test ? JSON.parse(JSON.stringify(target.test)) : null;
    bumpStat(target, ok);

    if (item.kind === 'line') {
      const song = findSong(item.songId);
      if (song) song.updatedAt = nowStamp();
    }

    if (!saveData()) {
      if (before) target.test = before;
      else delete target.test;
      return;
    }
  }

  if (ok) {
    testState.ok += 1;
  } else {
    testState.ng += 1;
    testState.ngItems.push(item);
  }

  testState.at += 1;

  if (testState.at >= testState.items.length) {
    finishTest();
  } else {
    renderQuiz();
  }
}

/* 그만두기 (지금까지 누른 것은 이미 저장돼 있어요) */
function requestQuitTest() {
  if (!testState) {
    backToTestSetup();
    return;
  }

  showModal(
    '테스트를 그만둘까요?\n지금까지 누른 것은 이미 기록돼 있어요.',
    {
      title: 'CONFIRM',
      okText: '그만두기',
      cancelText: '이어서 하기',
      onOk: backToTestSetup
    }
  );
}

function backToTestSetup() {
  testState = null;
  setTestStage('setup');
  renderTestSetup();
  renderSongList();
  renderWordList();
}


/* ---- 단계 3: 결과 ---- */

function finishTest() {
  if (!testState) return;

  const info = testState.meta || {};
  const song = findSong(info.songId);

  const log = {
    id: makeId('test'),
    kind: (info.kind === 'words') ? 'words' : 'lines',
    songId: info.songId || 'all',
    songTitle: song ? (song.title || '') : '',
    direction: testState.direction,
    weakOnly: info.weakOnly === true,
    total: testState.items.length,
    ok: testState.ok,
    ng: testState.ng,
    finishedAt: nowStamp()
  };

  if (!Array.isArray(data.tests)) data.tests = [];
  data.tests.unshift(log);
  if (data.tests.length > TEST_HISTORY_MAX) data.tests.length = TEST_HISTORY_MAX;
  if (!saveData()) data.tests.shift();   // 기록만 못 남겨요. 결과는 그대로 보여줘요

  renderTestResult();
  setTestStage('result');

  // 곡 카드의 '다시 볼 줄' 수와 단어 카드의 숫자를 갱신해요
  renderSongList();
  renderWordList();
}

function renderTestResult() {
  if (!testState) return;

  const total = testState.items.length;
  const percent = total ? Math.round((testState.ok / total) * 100) : 0;

  $('#resultScore').textContent = `알았어요 ${testState.ok} · 몰랐어요 ${testState.ng}`;

  let sub = `${total}문제 중 ${percent}%를 알았어요.`;
  if (testState.ng === 0) sub += ' 다 외웠네요!';
  else sub += ' 「몰랐던 것만 다시」로 한 번 더 해보세요.';
  $('#resultSub').textContent = sub;

  const group = $('#resultNgGroup');
  if (testState.ngItems.length > 0) {
    group.hidden = false;
    renderWeakList($('#resultNgList'), testState.ngItems);
  } else {
    group.hidden = true;
  }
  $('#btnResultRetryNg').disabled = (testState.ngItems.length === 0);
}

/* 몰랐던 것만 다시 */
function retryWrongOnly() {
  if (!testState) return;
  const items = testState.ngItems.slice();
  const direction = testState.direction;
  const meta = Object.assign({}, testState.meta, { count: 0 });  // 몰랐던 건 전부 내요
  startTest(items, direction, meta);
}

/* 같은 조건으로 처음부터 다시 */
function retrySameTest() {
  if (!testState) return;
  const info = Object.assign({}, testState.meta);
  const direction = testState.direction;
  startTest(buildPool(info.kind, info.songId, info.weakOnly), direction, info);
}


/* ---- 다른 화면에서 테스트로 들어오는 입구 ---- */

/* 가사 보기·단어장에서 '테스트'를 누르면 그 범위로 설정 화면을 열어요 */
function openTestFor(kind, songId) {
  const set = testSettings();
  set.kind = TEST_KINDS.includes(kind) ? kind : 'lines';
  set.songId = songId || 'all';
  saveData();

  testState = null;
  setTestStage('setup');
  renderTestSetup();
  showView('test');
}

/* 목록에서 줄을 누르면 그 가사 줄로 가요 */
function jumpToLine(songId, lineIndex) {
  const song = findSong(songId);
  if (!song) {
    showModal('그 곡은 지워졌어요.');
    return;
  }
  openSong(song.id, lineIndex);
}

/* 테스트 화면에서 쓰는 키보드:
   스페이스바 = 답 보기 · 1 = 알았어요 · 2 = 몰랐어요                      */
function handleTestKeys(event) {
  if (!testState) return;
  if (!$('#view-test').classList.contains('is-active')) return;
  if ($('#testQuiz').hidden) return;
  if (!$('#modalBack').hidden) return;      // 팝업이 열려 있으면 그쪽이 먼저예요

  // 글을 적는 칸에서는 끼어들지 않아요
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (event.key === ' ' || event.key === 'Enter') {
    if (!testState.revealed) {
      event.preventDefault();
      revealQuiz();
    }
    return;
  }

  if (!testState.revealed) return;
  if (event.key === '1') {
    event.preventDefault();
    judgeQuiz(true);
  } else if (event.key === '2') {
    event.preventDefault();
    judgeQuiz(false);
  }
}


/* ==========================================================================
   16. 유튜브 연결 — 노래를 듣는 용도로만 써요
   · 가사는 지금처럼 내가 직접 붙여넣어요. 영상 자막에서 가져오지 않아요.
   · 링크를 붙여넣으면 유튜브 공식 oEmbed로 제목·썸네일만 받아와요 (키 없음).
   · 플레이어는 썸네일을 누를 때 넣어요 (곡을 열 때마다 받아오지 않게).
   ========================================================================== */

/* 곡 추가 화면에서 쓰는 임시 값들 */
let ytEditInfo = null;     // 방금 받아온 { title, author }
let ytFetchTimer = null;   // 글자를 치는 동안 기다리는 타이머
let ytFetchSeq = 0;        // 늦게 도착한 답을 버리기 위한 번호

/* 붙여넣은 글에서 영상 ID를 찾아요.
   youtu.be/ID · watch?v=ID · embed/ID · shorts/ID · live/ID · ID 그대로      */
function parseYoutubeId(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';

  // ID만 붙여넣은 경우
  if (YT_ID_RE.test(raw)) return raw;

  let url;
  try {
    // 'https://'를 빼고 적어도 알아보게 해요
    url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
  } catch (err) {
    return '';
  }

  const host = url.hostname.replace(/^www\./i, '').toLowerCase();

  // 짧은 주소: youtu.be/ID
  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0];
    return YT_ID_RE.test(id) ? id : '';
  }

  const known = ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'];
  if (!known.includes(host)) return '';

  // watch?v=ID
  const v = url.searchParams.get('v');
  if (v && YT_ID_RE.test(v)) return v;

  // embed/ID · shorts/ID · live/ID · v/ID
  const found = url.pathname.match(/^\/(embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
  return found ? found[2] : '';
}

/* 영상 주소 (유튜브에서 열기 / 수정 화면에 되돌려 넣기) */
function ytWatchUrl(id) {
  return 'https://www.youtube.com/watch?v=' + id;
}

/* 썸네일 주소. size는 'mq'(320×180) 또는 'hq'(480×360) */
function ytThumbUrl(id, size) {
  return 'https://i.ytimg.com/vi/' + id + '/' + (size === 'hq' ? 'hqdefault' : 'mqdefault') + '.jpg';
}

/* 영상 제목과 채널 이름을 받아와요 (API 키가 필요 없는 공식 주소예요).
   보내는 건 영상 주소뿐이에요. 가사는 보내지 않아요.                        */
async function fetchYtInfo(id) {
  const url = YT_OEMBED + '?format=json&url=' + encodeURIComponent(ytWatchUrl(id));
  const res = await fetch(url);
  if (!res.ok) throw new Error('유튜브가 ' + res.status + '로 답했어요');

  const json = await res.json();
  return {
    title: String(json.title || ''),
    author: String(json.author_name || '')
  };
}

/* 영상 제목에서 곡 제목만 뽑아봐요.
   예) YOASOBI「群青」Official Music Video → 群青                            */
function guessSongTitle(videoTitle) {
  const text = String(videoTitle || '');

  // 「」나 『』 안에 곡 제목이 들어 있는 경우가 많아요
  const quoted = text.match(/[「『]([^」』]+)[」』]/);
  if (quoted) return quoted[1].trim();

  // 없으면 흔한 꼬리말만 떼요
  return text
    .replace(/\s*[([【][^)\]】]*(official|mv|music\s*video|audio|lyrics?|video|full)[^)\]】]*[)\]】]/gi, '')
    .replace(/\s*[-–—/|]\s*(official\s*)?(music\s*)?(video|audio|mv|lyrics?)\s*$/gi, '')
    .replace(/\s*official\s*(music\s*)?(video|audio)?\s*$/gi, '')
    .trim() || text.trim();
}

/* 채널 이름에서 가수 이름만 */
function guessArtist(author) {
  return String(author || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s+Official(\s*Channel)?$/i, '')
    .trim();
}

/* ---------- 곡 추가·수정 화면의 미리보기 ---------- */

/* 링크 칸이 바뀔 때마다 불러요 */
function updateYtPreview() {
  const text = $('#fYoutube').value;
  const id = parseYoutubeId(text);
  const box = $('#ytPreview');
  const warn = $('#ytWarn');

  clearTimeout(ytFetchTimer);
  ytFetchSeq += 1;
  ytEditInfo = null;
  $('#btnYtUseTitle').hidden = true;

  // 비어 있으면 아무것도 안 보여줘요 (링크는 안 넣어도 되니까요)
  if (!text.trim()) {
    box.hidden = true;
    warn.hidden = true;
    return;
  }

  if (!id) {
    box.hidden = true;
    warn.hidden = false;
    warn.textContent = '유튜브 링크를 알아보지 못했어요. 영상 주소를 그대로 붙여넣어 주세요.';
    return;
  }

  warn.hidden = true;
  box.hidden = false;
  $('#ytThumb').src = ytThumbUrl(id, 'mq');
  $('#ytId').textContent = '영상 ID ' + id;
  $('#ytTitle').textContent = '영상을 확인하고 있어요…';

  // 글자를 다 치고 나서 한 번만 물어봐요
  const seq = ytFetchSeq;
  ytFetchTimer = setTimeout(async () => {
    try {
      const info = await fetchYtInfo(id);
      if (seq !== ytFetchSeq) return;        // 그 사이에 링크가 바뀌었어요

      ytEditInfo = info;
      $('#ytTitle').textContent = info.title || '(제목 없음)';
      $('#btnYtUseTitle').hidden = false;

    } catch (err) {
      if (seq !== ytFetchSeq) return;
      console.warn('영상 정보를 받지 못했어요:', err);
      // 못 받아도 링크는 그대로 저장돼요
      $('#ytTitle').textContent = '영상 제목을 받지 못했어요 (비공개·지운 영상이거나 인터넷 문제예요)';
    }
  }, 500);
}

/* '제목·가수 넣기'를 누르면 두 칸을 채워요 */
function useYtInfo() {
  if (!ytEditInfo) return;

  const title = guessSongTitle(ytEditInfo.title);
  const artist = guessArtist(ytEditInfo.author);

  if (title) $('#fTitle').value = title;
  if (artist) $('#fArtist').value = artist;
}

/* ---------- 가사 보기 화면의 플레이어 ---------- */

/* 곡을 열 때: 영상이 있으면 썸네일만 올려둬요 */
function renderSongVideo(song) {
  const box = $('#ytBox');
  clearYtFrame();

  const id = (song && YT_ID_RE.test(String(song.youtubeId || ''))) ? String(song.youtubeId) : '';
  if (!id) {
    box.hidden = true;
    return;
  }

  box.hidden = false;
  $('#btnYtPlay').dataset.ytId = id;
  $('#ytBoxThumb').src = ytThumbUrl(id, 'hq');
  $('#ytBoxThumb').alt = (song.title || '이 곡') + ' 영상';
  $('#ytOpen').href = ytWatchUrl(id);
}

/* 썸네일을 누르면 그때 공식 플레이어를 넣어요 */
function playSongVideo() {
  const id = $('#btnYtPlay').dataset.ytId || '';
  if (!YT_ID_RE.test(id)) return;
  if ($('#ytFrame').firstChild) return;        // 이미 들어 있으면 그대로

  const frame = document.createElement('iframe');
  frame.src = YT_EMBED + id + '?autoplay=1&rel=0';
  frame.title = '유튜브 영상';
  frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allowFullscreen = true;

  $('#ytFrame').append(frame);
  $('#btnYtPlay').hidden = true;
}

/* 다른 화면으로 가거나 다른 곡을 열면 영상을 걷어내요 (소리가 계속 나지 않게) */
function clearYtFrame() {
  const frame = $('#ytFrame');
  if (frame) frame.innerHTML = '';
  const play = $('#btnYtPlay');
  if (play) play.hidden = false;
}


/* ==========================================================================
   17. 공부 기록 모아보기 (REPORT.TXT)
   셀프 테스트로 쌓인 ○·✕를 한자리에 모아서 읽기만 하는 화면이에요.
   새로 저장하는 것이 없어서 데이터 구조는 그대로예요 (version 3).
   ========================================================================== */

/* '다시 볼 것'에 한 번에 보여줄 개수 (테스트 화면은 12개까지였어요) */
const REPORT_WEAK_MAX = 40;
/* 날짜별로 보여줄 날 수 */
const REPORT_DAY_MAX = 10;

/* 정답률(%)을 내요. 아직 해본 게 없으면 null (화면에는 '—'로 보여줘요) */
function okRate(ok, ng) {
  const total = ok + ng;
  return (total === 0) ? null : Math.round((ok / total) * 100);
}

/* 정답률을 글자로 (null이면 '—') */
function rateText(rate) {
  return (rate === null) ? '—' : rate + '%';
}

/* 2026-12-03T21:40:00 → 12-03 21:40 */
function shortWhen(stamp) {
  return String(stamp || '').slice(5, 16).replace('T', ' ');
}

/* 테스트 방향을 글자로 */
function dirLabel(dir) {
  if (dir === 'ja2ko') return '일본어 → 해석';
  if (dir === 'mix') return '섞어서';
  return '해석 → 일본어';
}

/* 비어 있는 셈 바구니 */
function emptyCount() {
  return { total: 0, tested: 0, ok: 0, ng: 0, weak: 0, lastAt: '' };
}

/* 줄·단어 하나의 기록을 바구니에 더해요 */
function addToCount(box, obj, canAsk) {
  // 문제로 낼 수 없는 줄·단어는 셈에 넣지 않아요 (짝이 없거나 뜻이 없는 것)
  if (!canAsk) return;
  box.total += 1;

  const stat = statOf(obj);
  if (stat.ok + stat.ng === 0) return;      // 아직 안 해본 것

  box.tested += 1;
  box.ok += stat.ok;
  box.ng += stat.ng;
  if (isWeak(obj)) box.weak += 1;
  if (String(stat.lastAt) > box.lastAt) box.lastAt = String(stat.lastAt);
}

/* 곡 하나의 기록을 셈해요 */
function songCount(song) {
  const box = emptyCount();
  (song.lines || []).forEach((line) => {
    addToCount(box, line, Boolean(line.ja && line.ko));
  });
  return box;
}

/* 단어장 전체의 기록을 셈해요 */
function wordsCount() {
  const box = emptyCount();
  data.words.forEach((word) => {
    addToCount(box, word, Boolean(word.word && word.meaning));
  });
  return box;
}

/* 가사 줄과 단어를 모두 합친 전체 기록 */
function totalCount() {
  const lines = emptyCount();
  data.songs.forEach((song) => {
    const box = songCount(song);
    lines.total += box.total;
    lines.tested += box.tested;
    lines.ok += box.ok;
    lines.ng += box.ng;
    lines.weak += box.weak;
    if (box.lastAt > lines.lastAt) lines.lastAt = box.lastAt;
  });

  const words = wordsCount();

  return {
    lines: lines,
    words: words,
    ok: lines.ok + words.ok,
    ng: lines.ng + words.ng,
    weak: lines.weak + words.weak,
    lastAt: (words.lastAt > lines.lastAt) ? words.lastAt : lines.lastAt
  };
}

/* 날짜별로 묶어요 (테스트 한 판씩의 기록을 날짜로 모아요) */
function countByDay(max) {
  const map = new Map();

  (data.tests || []).forEach((log) => {
    const day = String(log.finishedAt || '').slice(0, 10);
    if (day.length !== 10) return;

    const box = map.get(day) || { day: day, runs: 0, ok: 0, ng: 0 };
    box.runs += 1;
    box.ok += Number(log.ok) || 0;
    box.ng += Number(log.ng) || 0;
    map.set(day, box);
  });

  // 최근 날짜부터
  return Array.from(map.values())
    .sort((a, b) => b.day.localeCompare(a.day))
    .slice(0, max);
}


/* ---- 그리기 ---- */

/* 화면에 들어올 때마다 지금 기록으로 다시 그려요 */
function renderReport() {
  const sum = totalCount();
  const runs = Array.isArray(data.tests) ? data.tests.length : 0;
  const hasRecord = (sum.ok + sum.ng > 0) || (runs > 0);

  $('#reportEmpty').hidden = hasRecord;
  $('#reportBody').hidden = !hasRecord;
  $('#reportCount').textContent = hasRecord ? `테스트 ${runs}번` : '';

  if (!hasRecord) return;

  renderReportStats(sum, runs);
  renderReportDays();
  renderReportSongs();
  renderReportWords();
  renderReportWeak();
  renderReportLog();
}

/* 한눈에 보는 숫자 넷 */
function renderReportStats(sum, runs) {
  const wrap = $('#reportStats');
  wrap.innerHTML = '';

  const box = (label, value, sub) => {
    const div = document.createElement('div');
    div.className = 'statBox';

    const v = document.createElement('p');
    v.className = 'statBox__value';
    v.textContent = value;

    const l = document.createElement('p');
    l.className = 'statBox__label';
    l.textContent = label;

    const s = document.createElement('p');
    s.className = 'statBox__sub';
    s.textContent = sub;

    div.append(v, l, s);
    wrap.append(div);
  };

  box('정답률', rateText(okRate(sum.ok, sum.ng)), `○ ${sum.ok} · ✕ ${sum.ng}`);
  box('푼 문제', `${sum.ok + sum.ng}개`, `테스트 ${runs}번`);
  box('해본 가사 줄', `${sum.lines.tested} / ${sum.lines.total}`,
      (sum.lines.total === 0) ? '가사 줄이 없어요' : `${rateText(okRate(sum.lines.ok, sum.lines.ng))} 알았어요`);
  box('아직 약한 것', `${sum.weak}개`, '몰랐어요가 더 많은 것');

  // 마지막으로 테스트한 때
  const last = sum.lastAt || ((data.tests && data.tests[0]) ? data.tests[0].finishedAt : '');
  $('#reportWhen').textContent = last ? `마지막 테스트 ${shortWhen(last)}` : '';
}

/* 비율 막대를 하나 만들어요 (민트로 채워지는 쪽이 '알았어요'예요) */
function makeBar(percent) {
  const bar = document.createElement('div');
  bar.className = 'bar';

  const fill = document.createElement('span');
  fill.className = 'bar__fill';
  fill.style.width = Math.max(0, Math.min(100, Number(percent) || 0)) + '%';

  bar.append(fill);
  return bar;
}

/* 날짜별 목록 */
function renderReportDays() {
  const group = $('#reportDaysGroup');
  const ul = $('#reportDayList');
  const days = countByDay(REPORT_DAY_MAX);

  ul.innerHTML = '';
  if (days.length === 0) {
    group.hidden = true;
    return;
  }
  group.hidden = false;

  days.forEach((day) => {
    const li = document.createElement('li');

    const when = document.createElement('span');
    when.className = 'dayList__when';
    when.textContent = day.day.slice(5);            // 2026-12-03 → 12-03

    const rate = okRate(day.ok, day.ng);

    const tag = document.createElement('span');
    tag.className = 'dayList__tag';
    tag.textContent = `○ ${day.ok} · ✕ ${day.ng} · ${day.runs}번`;

    li.append(when, makeBar(rate === null ? 0 : rate), tag);
    ul.append(li);
  });
}

/* 카드 하나를 만들어요 (곡별·단어장이 같은 모양을 써요) */
function makeRepCard(title, count, tagText) {
  const li = document.createElement('li');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'repCard' + (count.tested === 0 ? ' is-untested' : '');

  const head = document.createElement('div');
  head.className = 'repCard__head';

  const name = document.createElement('span');
  name.className = 'repCard__title';
  name.textContent = title;

  const rate = okRate(count.ok, count.ng);

  const rateEl = document.createElement('span');
  rateEl.className = 'repCard__rate';
  rateEl.textContent = rateText(rate);

  head.append(name, rateEl);

  const tag = document.createElement('span');
  tag.className = 'repCard__tag';
  tag.textContent = tagText;

  btn.append(head, makeBar(rate === null ? 0 : rate), tag);
  li.append(btn);

  return { li: li, btn: btn };
}

/* 곡별 — 다시 볼 줄이 많은 곡부터 */
function renderReportSongs() {
  const group = $('#reportSongsGroup');
  const ul = $('#reportSongList');

  ul.innerHTML = '';

  // 문제로 낼 수 있는 줄이 있는 곡만 보여줘요
  const rows = data.songs
    .map((song) => ({ song: song, count: songCount(song) }))
    .filter((row) => row.count.total > 0);

  if (rows.length === 0) {
    group.hidden = true;
    return;
  }
  group.hidden = false;

  rows.sort((a, b) => {
    // 아직 한 번도 안 해본 곡은 아래로 모아요
    const aNew = (a.count.tested === 0);
    const bNew = (b.count.tested === 0);
    if (aNew !== bNew) return aNew ? 1 : -1;

    // 다시 볼 줄이 많은 곡 → 정답률이 낮은 곡 → 제목 순
    const aRate = okRate(a.count.ok, a.count.ng);
    const bRate = okRate(b.count.ok, b.count.ng);
    return (b.count.weak - a.count.weak) ||
           ((aRate === null ? 101 : aRate) - (bRate === null ? 101 : bRate)) ||
           String(a.song.title).localeCompare(String(b.song.title));
  });

  rows.forEach((row) => {
    const count = row.count;
    const tag = (count.tested === 0)
      ? `${count.total}줄 · 아직 테스트 안 해봤어요`
      : `해본 줄 ${count.tested}/${count.total} · ○ ${count.ok} · ✕ ${count.ng}` +
        (count.weak > 0 ? ` · 약한 줄 ${count.weak}` : '');

    const card = makeRepCard(row.song.title || '제목 없음', count, tag);
    card.btn.dataset.songId = row.song.id;
    ul.append(card.li);
  });
}

/* 단어장 — 한 칸으로 모아서 */
function renderReportWords() {
  const group = $('#reportWordsGroup');
  const box = $('#reportWordsBox');

  box.innerHTML = '';

  const count = wordsCount();
  if (count.total === 0) {
    group.hidden = true;                       // 뜻을 적은 단어가 없으면 숨겨요
    return;
  }
  group.hidden = false;

  const tag = (count.tested === 0)
    ? `단어 ${count.total}개 · 아직 테스트 안 해봤어요`
    : `해본 단어 ${count.tested}/${count.total} · ○ ${count.ok} · ✕ ${count.ng}` +
      (count.weak > 0 ? ` · 약한 단어 ${count.weak}` : '');

  // 누르면 단어장으로 가요 (누름은 아래 reportWordsBox에 걸어뒀어요)
  const card = makeRepCard('단어장 전체', count, tag);
  box.append(card.li);
}

/* 다시 볼 것 — 테스트 화면보다 넉넉하게 보여줘요 */
function renderReportWeak() {
  const group = $('#reportWeakGroup');
  const items = collectWeakItems();

  if (items.length === 0) {
    group.hidden = true;
    return;
  }
  group.hidden = false;

  renderWeakList($('#reportWeakList'), items.slice(0, REPORT_WEAK_MAX));
  $('#reportWeakNote').textContent = (items.length > REPORT_WEAK_MAX)
    ? `모두 ${items.length}개 중 ${REPORT_WEAK_MAX}개만 보여줘요.`
    : '';
}

/* 테스트 한 판씩의 기록 (들고 있는 것 모두) */
function renderReportLog() {
  const group = $('#reportLogGroup');
  const ul = $('#reportLogList');

  ul.innerHTML = '';

  if (!Array.isArray(data.tests) || data.tests.length === 0) {
    group.hidden = true;
    return;
  }
  group.hidden = false;

  data.tests.forEach((log) => {
    const li = document.createElement('li');
    li.className = 'logItem';

    const what = (log.kind === 'words') ? '단어장' : '가사 줄';
    const where = (log.songId === 'all') ? '전체' : (log.songTitle || '곡 하나');
    const rate = okRate(Number(log.ok) || 0, Number(log.ng) || 0);

    li.textContent = `${shortWhen(log.finishedAt)} · ${what}(${where}) · ` +
      `${dirLabel(log.direction)} · ${log.total}문제 · ` +
      `○ ${log.ok} / ✕ ${log.ng} · ${rateText(rate)}` +
      (log.weakOnly ? ' · 몰랐던 것만' : '');

    ul.append(li);
  });
}


/* ==========================================================================
   18. 구글 드라이브로 자동 저장 (8단계)
   내 드라이브의 '앱 전용 숨은 폴더'에 백업 파일 하나를 두고
   폰과 PC가 그 파일을 같이 써요. JSON 파일을 들고 다니지 않아도 돼요.

   - 받는 권한은 앱 전용 폴더뿐이에요 (드라이브의 다른 파일은 볼 수 없어요)
   - 접근 권한(토큰)은 메모리에만 두고 저장하지 않아요. 한 시간쯤 살아 있어요
   - 클라이언트 ID는 이 기기에만 저장돼요. 내보내기 파일에는 안 들어가요
   - 가사가 내 드라이브 계정으로 올라가요 (PRD 원칙 3에서 한 걸음 나가는 부분)
   ========================================================================== */

/* 드라이브를 쓰지 않을 때의 기본 모양 */
function emptyDriveConf() {
  return {
    clientId: '',      // 내 구글 클라우드에서 만든 클라이언트 ID
    linked: false,     // 한 번이라도 권한을 받은 적이 있는지
    auto: false,       // 고칠 때마다 혼자 올릴지
    fileId: '',        // 드라이브에 있는 백업 파일 id
    syncedAt: '',      // 마지막으로 맞춘 때
    syncedHash: '',    // 그때 내용의 지문 (바뀐 게 있는지 보려고)
    remoteAt: ''       // 그때 드라이브 파일의 수정 시각 (다른 기기가 올렸는지 보려고)
  };
}

function loadDriveConf() {
  try {
    const raw = localStorage.getItem(DRIVE_KEY);
    if (!raw) return emptyDriveConf();

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyDriveConf();

    return {
      clientId: String(parsed.clientId || ''),
      linked: parsed.linked === true,
      auto: parsed.auto === true,
      fileId: String(parsed.fileId || ''),
      syncedAt: String(parsed.syncedAt || ''),
      syncedHash: String(parsed.syncedHash || ''),
      remoteAt: String(parsed.remoteAt || '')
    };
  } catch (err) {
    return emptyDriveConf();
  }
}

function saveDriveConf() {
  try {
    localStorage.setItem(DRIVE_KEY, JSON.stringify(driveConf));
  } catch (err) {
    console.warn('드라이브 설정을 남기지 못했어요:', err);
  }
}

/* 드라이브를 쓸 수 있는 상태인지 */
function driveReady() {
  return !!(driveConf && driveConf.clientId && driveConf.linked);
}

/* 설정 화면 드라이브 칸 아래에 결과를 짧게 알려줘요 */
function setDriveNote(text) {
  const el = $('#driveNote');
  if (el) el.textContent = text || '';
}

/* 이 기기에서 고친 것이 아직 드라이브에 안 올라갔는지 */
function driveHasLocalChanges() {
  // 아무것도 없는 기기는 '고친 것'으로 보지 않아요 (새 폰에서 내려받기만 하게)
  if (data.songs.length === 0 && data.words.length === 0) return false;
  return driveConf.syncedHash !== dataFingerprint();
}

/* 설정 화면의 버튼·상태줄을 지금 상태에 맞춰요 */
function renderDriveUI() {
  const idField = $('#driveIdField');
  if (!idField) return;                     // 아직 화면이 없을 때

  const linked = driveReady();

  idField.hidden = linked;
  $('#btnDriveConnect').hidden = linked;
  $('#btnDriveConnect').textContent = driveConf.clientId
    ? '드라이브 다시 연결하기'
    : '드라이브 연결하기';

  ['#btnDriveSync', '#btnDriveUp', '#btnDriveDown', '#btnDriveOff'].forEach((sel) => {
    $(sel).hidden = !linked;
  });
  $('#driveAutoBox').hidden = !linked;

  // 드라이브와 이야기하는 중에는 버튼을 잠가둬요
  ['#btnDriveConnect', '#btnDriveSync', '#btnDriveUp',
   '#btnDriveDown', '#btnDriveOff'].forEach((sel) => {
    $(sel).disabled = driveBusy;
  });

  // 자동으로 올리기 켜짐/꺼짐 표시
  document.querySelectorAll('#driveAutoSeg .segBtn').forEach((btn) => {
    const isThis = (btn.dataset.driveauto === (driveConf.auto ? 'on' : 'off'));
    btn.classList.toggle('is-on', isThis);
    btn.setAttribute('aria-pressed', String(isThis));
  });

  renderDriveStat();
}

/* 마지막으로 맞춘 때와, 그 뒤로 바뀐 게 있는지 */
function renderDriveStat() {
  const el = $('#driveStat');
  if (!el) return;

  if (!driveReady()) {
    el.textContent = driveConf.clientId
      ? '연결이 끊겨 있어요. 다시 연결하면 이어서 쓸 수 있어요.'
      : '아직 드라이브와 잇지 않았어요. 지금은 JSON 파일로만 옮길 수 있어요.';
    el.classList.remove('is-warn');
    return;
  }

  if (!driveConf.syncedAt) {
    el.textContent = '이어졌어요. 아직 드라이브에 올린 적은 없어요.';
    el.classList.toggle('is-warn', data.songs.length > 0);
    return;
  }

  const days = Math.floor(daysSince(driveConf.syncedAt));
  const when = shortStamp(driveConf.syncedAt) + (days <= 0 ? ' (오늘)' : ` (${days}일 전)`);
  const changed = driveHasLocalChanges();

  el.textContent = '드라이브와 맞춘 때: ' + when +
    (changed ? ' · 그 뒤로 바뀐 게 있어요' : ' · 맞춰져 있어요') +
    (driveConf.auto ? ' · 자동 올리기 켜짐' : '');
  el.classList.toggle('is-warn', changed);
}

/* 막혔을 때 알려줘요. quiet이면 팝업 없이 상태줄로만 */
function driveFail(err, quiet) {
  const msg = (err && err.message) ? err.message : '드라이브와 이야기하지 못했어요.';
  console.warn('드라이브:', err);
  setDriveNote(msg);
  if (!quiet) showModal(msg, { title: 'DRIVE' });
}


/* ---------- 권한 받기 (구글 로그인) ---------- */

/* 구글 로그인 창을 불러와요 (연결할 때 한 번만 받아와요) */
async function ensureGis() {
  const has = () => !!(window.google && window.google.accounts && window.google.accounts.oauth2);
  if (has()) return;

  await loadScript(GIS_URL);
  if (!has()) throw new Error('구글 로그인 창을 불러오지 못했어요.\n인터넷 연결을 확인해 주세요.');
}

/* 구글이 알려주는 막힘을 사람 말로 */
function driveAuthMessage(err) {
  const type = (err && err.type) ? err.type : '';
  if (type === 'popup_closed') return '구글 창을 닫으셨어요. 다시 눌러주세요.';
  if (type === 'popup_failed_to_open') {
    return '구글 창이 열리지 않았어요.\n브라우저가 팝업을 막았는지 확인해 주세요.';
  }
  return '구글에서 권한을 받지 못했어요.\n클라이언트 ID와 승인된 원본 주소를 확인해 주세요.';
}

/* 접근 권한을 받아와요. 살아 있으면 그걸 그대로 써요.
   interactive가 false면 '이미 허락한 적 있을 때만' 조용히 받아요            */
async function driveAuth(interactive) {
  // 1분 남았으면 새로 받아요 (일 하다가 끊기지 않게)
  if (driveToken && Date.now() < driveTokenUntil - 60000) return driveToken;

  if (location.protocol === 'file:') {
    throw new Error('파일로 직접 연 화면(file://)에서는 구글이 막아요.\n' +
                    '배포된 주소에서 써주세요.');
  }

  await ensureGis();

  return new Promise((resolve, reject) => {
    // 클라이언트 ID가 바뀌었으면 창을 새로 만들어요
    if (!driveClient || driveClientFor !== driveConf.clientId) {
      driveClientFor = driveConf.clientId;
      driveClient = window.google.accounts.oauth2.initTokenClient({
        client_id: driveConf.clientId,
        scope: DRIVE_SCOPE,
        callback: (resp) => {
          if (resp && resp.access_token) {
            driveToken = resp.access_token;
            driveTokenUntil = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
            driveSettle(null, driveToken);
          } else {
            driveSettle(new Error('구글에서 권한을 받지 못했어요.'));
          }
        },
        error_callback: (err) => driveSettle(new Error(driveAuthMessage(err)))
      });
    }

    // 답이 영영 안 오면 버튼이 잠긴 채로 남으니 기다리는 시간을 둬요
    const timer = setTimeout(() => {
      driveSettle(new Error('구글 쪽에서 답이 없어요. 다시 눌러주세요.'));
    }, DRIVE_AUTH_TIMEOUT);

    drivePending = {
      done: false,
      ok: (token) => { clearTimeout(timer); resolve(token); },
      no: (err) => { clearTimeout(timer); reject(err); }
    };

    try {
      // prompt: '' 는 '이미 허락한 적 있으면 조용히'라는 뜻이에요
      driveClient.requestAccessToken(interactive ? {} : { prompt: '' });
    } catch (err) {
      driveSettle(err);
    }
  });
}

/* 기다리던 약속을 한 번만 끝내요 (구글이 두 번 부르는 경우가 있어요) */
function driveSettle(err, token) {
  const pending = drivePending;
  drivePending = null;
  if (!pending || pending.done) return;
  pending.done = true;
  if (err) pending.no(err);
  else pending.ok(token);
}


/* ---------- 드라이브와 이야기하기 ---------- */

function driveSend(url, options, token) {
  const opt = options || {};
  return fetch(url, {
    method: opt.method || 'GET',
    headers: Object.assign({ Authorization: 'Bearer ' + token }, opt.headers || {}),
    body: opt.body
  });
}

/* 막힌 이유를 사람 말로 */
async function driveErrorText(res) {
  let detail = '';
  try {
    const body = await res.json();
    detail = (body && body.error && body.error.message) ? '\n' + body.error.message : '';
  } catch (err) {
    detail = '';
  }
  if (res.status === 403) {
    return '드라이브가 거절했어요.\nGoogle Drive API가 켜져 있는지 확인해 주세요.' + detail;
  }
  if (res.status === 404) return '드라이브에서 그 파일을 찾지 못했어요.' + detail;
  return `드라이브와 이야기하다 막혔어요 (${res.status})` + detail;
}

/* 권한을 챙겨서 드라이브에 말을 걸어요. 권한이 만료됐으면 한 번 다시 받아요 */
async function driveFetch(url, options, interactive) {
  const wantPopup = (interactive !== false);

  let token = await driveAuth(wantPopup);
  let res = await driveSend(url, options, token);

  if (res.status === 401) {
    driveToken = '';
    driveTokenUntil = 0;
    token = await driveAuth(wantPopup);
    res = await driveSend(url, options, token);
  }

  if (!res.ok) {
    const err = new Error(await driveErrorText(res));
    err.status = res.status;          // 404(파일 없음)와 나머지를 가려내려고 달아둬요
    throw err;
  }
  return res;
}

/* 앱 전용 폴더에서 백업 파일을 찾아요 */
async function driveFindFile(interactive) {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name = '${DRIVE_FILE_NAME}' and trashed = false`,
    fields: 'files(id,modifiedTime,size)',
    orderBy: 'modifiedTime desc',
    pageSize: '5'
  });

  const res = await driveFetch(DRIVE_FILES_API + '?' + params.toString(), null, interactive);
  const body = await res.json();
  const file = (body.files || [])[0] || null;

  if (file && file.id !== driveConf.fileId) {
    driveConf.fileId = file.id;
    saveDriveConf();
  }
  return file;
}

/* 드라이브 파일의 지금 상태 (수정 시각을 보려고) */
async function driveFileInfo(interactive) {
  if (driveConf.fileId) {
    try {
      const res = await driveFetch(
        `${DRIVE_FILES_API}/${driveConf.fileId}?fields=id,modifiedTime,size`,
        null, interactive
      );
      return await res.json();
    } catch (err) {
      // 파일이 없어졌을 때만 다시 찾아요.
      // 인터넷이 끊겼거나 권한 문제면 그대로 알려줘요 (엉뚱하게 새 파일을 만들지 않게)
      if (err.status !== 404) throw err;
      driveConf.fileId = '';
      saveDriveConf();
    }
  }
  return driveFindFile(interactive);
}

/* 지금 데이터를 드라이브에 올려요 */
async function driveUpload(interactive) {
  const json = JSON.stringify(data, null, 2);
  let res;

  if (driveConf.fileId) {
    // 이미 있는 파일 덮어쓰기
    try {
      res = await driveFetch(
        `${DRIVE_UPLOAD_API}/${driveConf.fileId}?uploadType=media&fields=id,modifiedTime`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: json },
        interactive
      );
    } catch (err) {
      // 그 파일이 없어졌을 때만 새로 만들어요.
      // 다른 이유(인터넷·권한)로 막힌 거면 여기서 멈춰요 —
      // 그냥 새로 만들면 드라이브에 파일이 두 개가 되어 내용이 갈라져요
      if (err.status !== 404) throw err;
      driveConf.fileId = '';
      saveDriveConf();
      res = null;
    }
  }

  if (!res) {
    // 처음 올리기: 파일 설명과 내용을 한 번에 보내요
    const boundary = 'utanote-' + Date.now();
    const meta = {
      name: DRIVE_FILE_NAME,
      parents: ['appDataFolder'],
      mimeType: 'application/json'
    };
    const body =
      `--${boundary}\r\n` +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      JSON.stringify(meta) + '\r\n' +
      `--${boundary}\r\n` +
      'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
      json + '\r\n' +
      `--${boundary}--`;

    res = await driveFetch(
      `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,modifiedTime`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: body
      },
      interactive
    );
  }

  const info = await res.json();

  driveConf.fileId = String(info.id || driveConf.fileId);
  driveConf.remoteAt = String(info.modifiedTime || '');
  driveConf.syncedAt = nowStamp();
  driveConf.syncedHash = dataFingerprint();
  saveDriveConf();

  // 드라이브에 올라갔으니 이것도 백업이에요 (알림 띠가 사라져요)
  markBackedUp();
  renderDriveUI();
  return info;
}

/* 드라이브의 백업 파일을 읽어와요 */
async function driveDownload(interactive) {
  const file = await driveFileInfo(interactive);
  if (!file || !file.id) throw new Error('드라이브에 아직 올린 파일이 없어요.');

  const res = await driveFetch(
    `${DRIVE_FILES_API}/${file.id}?alt=media`, null, interactive
  );
  const text = await res.text();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new Error('드라이브의 파일을 읽지 못했어요.\n우타노트 백업 파일이 아닌 것 같아요.');
  }

  driveConf.remoteAt = String(file.modifiedTime || '');
  saveDriveConf();
  return parsed;
}

/* 내려받아서 불러오기 창을 띄워요 (합치기 / 덮어쓰기는 늘 내가 골라요) */
async function driveDownloadAndImport(interactive) {
  const parsed = await driveDownload(interactive);

  askImportMode(parsed, '드라이브 백업', (mode) => {
    if (mode === 'overwrite') {
      // 지금 내용이 드라이브 파일과 똑같아요 → 맞춰진 상태
      driveConf.syncedAt = nowStamp();
      driveConf.syncedHash = dataFingerprint();
      saveDriveConf();
      setDriveNote('드라이브 내용으로 맞췄어요.');
    } else {
      // 합치기는 드라이브에 없는 내용이 생긴 거라 '아직 안 올라간 상태'로 둬요
      setDriveNote('합쳤어요. 합친 결과를 「올리기」로 올려주세요.' +
                   (driveConf.auto ? ' (자동 올리기가 켜져 있으니 잠시 뒤 혼자 올라가요)' : ''));
    }
    renderDriveUI();
  });
}


/* ---------- 버튼들 ---------- */

/* 처음 연결하기 */
async function driveConnect() {
  const id = $('#driveClientId').value.trim();

  if (!DRIVE_ID_RE.test(id)) {
    showModal(
      '클라이언트 ID 모양이 달라요.\n' +
      '...apps.googleusercontent.com 으로 끝나는 값을 붙여넣어 주세요.\n' +
      '(아래 「클라이언트 ID 만드는 방법」을 펼쳐보세요)',
      { title: 'DRIVE' }
    );
    return;
  }

  if (location.protocol === 'file:') {
    showModal(
      '파일로 직접 연 화면(file://)에서는 구글이 막아요.\n' +
      '배포된 주소(https://ga-eul.github.io/utanote/)에서 연결해 주세요.',
      { title: 'DRIVE' }
    );
    return;
  }

  driveConf.clientId = id;
  driveConf.linked = false;
  saveDriveConf();

  driveBusy = true;
  renderDriveUI();
  setDriveNote('구글에 물어보고 있어요…');

  try {
    await driveAuth(true);
    driveConf.linked = true;
    saveDriveConf();
    setDriveNote('이어졌어요. 드라이브를 보고 있어요…');

    driveBusy = false;
    await driveSync(true);
  } catch (err) {
    driveConf.linked = false;
    saveDriveConf();
    driveFail(err);
  } finally {
    driveBusy = false;
    renderDriveUI();
  }
}

/* 연결 끊기 (드라이브의 파일은 그대로 남아요) */
function driveDisconnect() {
  showModal(
    '드라이브 연결을 끊을까요?\n' +
    '드라이브에 올려둔 백업 파일은 그대로 남아요.\n' +
    '이 기기의 곡도 그대로 있어요.',
    {
      title: 'CONFIRM',
      okText: '연결 끊기',
      cancelText: '그대로 두기',
      onOk: () => {
        // 받은 권한을 구글 쪽에서도 지워요
        try {
          if (driveToken && window.google && window.google.accounts) {
            window.google.accounts.oauth2.revoke(driveToken, () => {});
          }
        } catch (err) {
          console.warn('권한을 되돌리지 못했어요:', err);
        }

        driveToken = '';
        driveTokenUntil = 0;
        driveClient = null;
        driveClientFor = '';
        if (driveAutoTimer) {
          clearTimeout(driveAutoTimer);
          driveAutoTimer = null;
        }

        // 클라이언트 ID는 남겨둬요 (다시 연결할 때 또 붙여넣지 않게)
        const keepId = driveConf.clientId;
        driveConf = emptyDriveConf();
        driveConf.clientId = keepId;
        saveDriveConf();

        $('#driveClientId').value = keepId;
        renderDriveUI();
        setDriveNote('연결을 끊었어요.');
      }
    }
  );
}

/* 「드라이브와 맞추기」 — 어느 쪽이 새로운지 보고 알아서 해요 */
async function driveSync(interactive) {
  if (driveBusy) return;

  if (!driveReady()) {
    setDriveNote('먼저 드라이브를 연결해 주세요.');
    return;
  }

  driveBusy = true;
  renderDriveUI();
  setDriveNote('드라이브를 보고 있어요…');

  try {
    const file = await driveFileInfo(interactive);

    // 아직 드라이브에 아무것도 없으면 올려요
    if (!file || !file.id) {
      await driveUpload(interactive);
      setDriveNote(`드라이브에 처음 올렸어요 · 곡 ${data.songs.length}개 / 단어 ${data.words.length}개`);
      return;
    }

    const changedHere = driveHasLocalChanges();
    // 내가 올린 뒤로 파일이 바뀌었으면 다른 기기가 올린 거예요
    const remoteNew = (!driveConf.remoteAt || String(file.modifiedTime) !== driveConf.remoteAt);

    if (remoteNew) {
      if (changedHere) {
        // 양쪽이 다 바뀌었어요. 먼저 내려받아 합치는 게 안전해요
        showModal(
          '이 기기에서 고친 것도 있고, 드라이브에도 다른 기기가 올린 내용이 있어요.\n' +
          '먼저 드라이브 내용을 내려받아 「합치기」로 섞은 다음 올리는 게 안전해요.',
          {
            title: 'DRIVE',
            okText: '내려받기',
            cancelText: '그대로 두기',
            onOk: () => driveRun(() => driveDownloadAndImport(true), true)
          }
        );
        setDriveNote('드라이브에 다른 기기가 올린 내용이 있어요.');
        return;
      }

      await driveDownloadAndImport(interactive);
      return;
    }

    if (changedHere) {
      await driveUpload(interactive);
      setDriveNote(`올렸어요 · 곡 ${data.songs.length}개 / 단어 ${data.words.length}개`);
      return;
    }

    setDriveNote('드라이브와 같아요. 올릴 것도 내려받을 것도 없어요.');
  } catch (err) {
    driveFail(err, !interactive);
  } finally {
    driveBusy = false;
    renderDriveUI();
  }
}

/* 올리기·내려받기 버튼처럼 '한 가지만' 하는 일을 감싸요 */
async function driveRun(job, interactive) {
  if (driveBusy) return;

  if (!driveReady()) {
    setDriveNote('먼저 드라이브를 연결해 주세요.');
    return;
  }

  driveBusy = true;
  renderDriveUI();
  setDriveNote('드라이브와 이야기하고 있어요…');

  try {
    await job();
  } catch (err) {
    driveFail(err, !interactive);
  } finally {
    driveBusy = false;
    renderDriveUI();
  }
}

/* 「올리기」 — 다른 기기가 올린 게 있으면 한 번 물어봐요 */
async function driveUploadChecked() {
  const file = await driveFileInfo(true);

  if (file && file.id && driveConf.remoteAt &&
      String(file.modifiedTime) !== driveConf.remoteAt) {
    showModal(
      '드라이브에 다른 기기가 올린 내용이 있어요.\n' +
      '지금 올리면 그 내용이 이 기기의 내용으로 바뀌어요.\n' +
      '되돌릴 수 없어요.',
      {
        title: 'CONFIRM',
        okText: '그래도 올리기',
        cancelText: '그만두기',
        onOk: () => driveRun(async () => {
          await driveUpload(true);
          setDriveNote(`올렸어요 · 곡 ${data.songs.length}개 / 단어 ${data.words.length}개`);
        }, true)
      }
    );
    return;
  }

  await driveUpload(true);
  setDriveNote(`올렸어요 · 곡 ${data.songs.length}개 / 단어 ${data.words.length}개`);
}


/* ---------- 자동으로 올리기 ---------- */

/* 자동 올리기 켜기/끄기 */
function setDriveAuto(on) {
  if (!driveReady()) return;

  driveConf.auto = (on === true);
  saveDriveConf();
  renderDriveUI();

  if (driveConf.auto) {
    setDriveNote('자동으로 올려요. 고친 뒤 잠시 기다리면 혼자 올라가요.');
    driveAutoQueue();
  } else {
    if (driveAutoTimer) {
      clearTimeout(driveAutoTimer);
      driveAutoTimer = null;
    }
    setDriveNote('자동 올리기를 껐어요. 「올리기」로 직접 올려주세요.');
  }
}

/* 뭔가 바뀌면 잠시 뒤에 올리도록 예약해요 (고치는 중에 매번 올리지 않게) */
function driveAutoQueue() {
  if (!driveReady() || !driveConf.auto) return;

  if (driveAutoTimer) clearTimeout(driveAutoTimer);
  driveAutoTimer = setTimeout(() => {
    driveAutoTimer = null;
    driveAutoRun();
  }, DRIVE_AUTO_DELAY);
}

/* 조용히 올려요. 권한이 없으면 창을 띄우지 않고 상태줄로만 알려요 */
async function driveAutoRun() {
  if (driveBusy || !driveReady() || !driveConf.auto) return;
  if (!driveHasLocalChanges()) return;            // 올릴 게 없어요

  driveBusy = true;

  try {
    const file = await driveFileInfo(false);

    if (file && file.id && driveConf.remoteAt &&
        String(file.modifiedTime) !== driveConf.remoteAt) {
      setDriveNote('드라이브에 다른 기기가 올린 내용이 있어서 자동으로 올리지 않았어요.\n' +
                   '「드라이브와 맞추기」를 눌러주세요.');
      return;
    }

    await driveUpload(false);
    setDriveNote('자동으로 올렸어요 · ' + shortStamp(driveConf.syncedAt));
  } catch (err) {
    console.warn('자동 올리기:', err);
    setDriveNote('자동으로 올리지 못했어요.\n「드라이브와 맞추기」를 한 번 눌러주세요.');
  } finally {
    driveBusy = false;
    renderDriveUI();
  }
}

/* 화면을 떠나기 전에, 예약해 둔 올리기가 있으면 지금 해봐요 */
function driveFlushOnHide() {
  if (document.visibilityState !== 'hidden') return;
  if (!driveAutoTimer) return;

  clearTimeout(driveAutoTimer);
  driveAutoTimer = null;
  driveAutoRun();
}

/* 드라이브 칸의 버튼들을 연결해요.

   화면(index.html)과 코드(app.js)의 짝이 안 맞을 수 있어요 —
   브라우저가 옛 index.html을 캐시에 들고 있는데 새 app.js를 받아오면,
   여기서 없는 버튼을 찾다가 init()이 통째로 멈춰요. 그러면 화면 전환도
   안 되고 버튼도 다 죽어요. 그래서 칸이 있을 때만 연결하고,
   없으면 앱의 나머지는 그대로 돌게 둬요.                                  */
function wireDriveUI() {
  if (!$('#btnDriveConnect')) {
    console.warn('드라이브 칸이 이 화면에 없어요. 새로 고치면 보여요 (Ctrl+Shift+R).');
    return;
  }

  $('#btnDriveConnect').addEventListener('click', driveConnect);
  $('#btnDriveSync').addEventListener('click', () => driveSync(true));
  $('#btnDriveUp').addEventListener('click', () => driveRun(driveUploadChecked, true));
  $('#btnDriveDown').addEventListener('click', () => driveRun(() => driveDownloadAndImport(true), true));
  $('#btnDriveOff').addEventListener('click', driveDisconnect);

  $('#driveAutoSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) setDriveAuto(btn.dataset.driveauto === 'on');
  });

  // 클라이언트 ID 칸에서 엔터를 누르면 바로 연결해요
  $('#driveClientId').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      driveConnect();
    }
  });

  // 앱을 떠나기 전에 예약해 둔 올리기가 있으면 해봐요
  document.addEventListener('visibilitychange', driveFlushOnHide);
}

/* 앱을 열 때 한 번 맞춰봐요.
   권한이 살아 있으면 조용히 되고, 아니면 상태줄만 바뀌어요                 */
function driveSyncOnStart() {
  if (!driveReady() || !driveConf.auto) return;
  setTimeout(() => driveSync(false), 800);
}


/* ==========================================================================
   19. 이벤트 연결 — 앱 시작
   ========================================================================== */

/* ==========================================================================
   가벼운 모드 — 화면이 멈춰서 설정에 들어갈 수조차 없을 때 쓰는 비상구

   주소 끝에 ?safe=1 을 붙여서 열면
   후리가나 · 드라이브 · 두 단 보기를 끄고 곡 목록만 가볼게 보여줘요.
   후리가나는 이 기기에 '꺼짐'으로 적어둬서, 다음에 그냥 열어도 가벼워요.
   ========================================================================== */

function isSafeMode() {
  try {
    return new URLSearchParams(location.search).has('safe');
  } catch (err) {
    return false;   // 아주 옛 브라우저
  }
}

/* 띠에 지금 무엇이 얼마나 들어 있는지 적어줘요 (저한테 읽어주시면 돼요) */
function renderSafeBanner() {
  const banner = $('#safeBanner');
  if (!banner) return;

  banner.hidden = !safeMode;
  if (!safeMode) return;

  let lines = 0;
  data.songs.forEach((song) => { lines += (song.lines || []).length; });

  let kb = 0;
  try {
    kb = Math.round((localStorage.getItem(STORAGE_KEY) || '').length / 1024);
  } catch (err) {
    kb = 0;
  }

  const drive = driveConf && driveConf.clientId
    ? (driveConf.linked ? '이어짐' : '연결 안 됨')
    : '안 씀';

  $('#safeBannerMsg').textContent =
    '가벼운 모드로 열렸어요 (후리가나·드라이브·두 단 보기 꺼짐)' + '\n' +
    `곡 ${data.songs.length}개 · 가사 ${lines}줄 · 단어 ${data.words.length}개 · ` +
    `기록 ${data.tests.length}개 · 저장 ${kb}KB` + '\n' +
    `드라이브 ${drive} · 화면 ${window.innerWidth}px`;
}

/* 비상구 버튼은 가장 먼저 연결해요 (다른 연결이 막혀도 눌려야 하니까요) */
function wireSafeBanner() {
  if (!$('#btnSafeExport')) return;

  $('#btnSafeExport').addEventListener('click', exportData);
  $('#btnSafeNormal').addEventListener('click', () => {
    location.href = location.pathname;
  });
}


/* 팝업 닫기만 따로 떼어놨어요. 가장 먼저 연결해요.

   팝업은 #modalBack 이라는 막으로 화면 전체를 덮어요. 그래서 닫을 수 없는
   팝업이 떠 있으면 그 뒤의 아무것도 눌리지 않아요. 다른 연결이 어디서
   막히든 팝업은 꼭 닫을 수 있어야 해서 여기만 떼어냈어요.                */
function wireModal() {
  if (!$('#modalOk')) return;

  $('#modalOk').addEventListener('click', handleModalOk);
  $('#modalAlt').addEventListener('click', handleModalAlt);
  $('#modalCancel').addEventListener('click', hideModal);
  $('#modalBack').addEventListener('click', (event) => {
    if (event.target === $('#modalBack')) hideModal();   // 바깥을 누르면 취소와 같아요
  });

  // Esc 키로도 닫아요. 열려 있는 창을 하나씩 닫아요
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if ($('#modalBack') && !$('#modalBack').hidden) hideModal();
    else if ($('#wordBack') && !$('#wordBack').hidden) closeWordForm();
    else if ($('#memoBack') && !$('#memoBack').hidden) closeMemo();
    else if ($('#pickBar') && !$('#pickBar').hidden) hidePickBar();
  });
}


/* 나머지 버튼·키 연결. init()에서 한 번만 불러요 */
function wireEvents() {
  // 메뉴·버튼의 data-go="화면이름"을 눌렀을 때 화면을 바꿔요
  document.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      // 메뉴로 '곡 추가'에 들어오면 늘 빈 칸에서 시작해요
      if (btn.dataset.go === 'editor') resetEditor();
      // 단어장에 들어올 때마다 최신 상태로 다시 그려요
      if (btn.dataset.go === 'words') {
        refreshWordSongFilter();
        renderWordList();
      }
      // 테스트 화면: 풀던 문제가 없으면 설정부터 다시 보여줘요
      if (btn.dataset.go === 'test' && !testState) {
        setTestStage('setup');
        renderTestSetup();
      }
      // 공부 기록: 들어올 때마다 지금 기록으로 다시 그려요
      if (btn.dataset.go === 'report') renderReport();
      showView(btn.dataset.go);
    });
  });

  // ---- 곡 목록: 검색과 상태 거르기 (곡이 쌓였을 때 찾는 도구) ----
  $('#songSearch').addEventListener('input', (event) => {
    songQuery = event.target.value;
    renderSongList();
  });
  $('#statusSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) setSongStatusFilter(btn.dataset.status);
  });
  $('#btnSongSearchClear').addEventListener('click', clearSongSearch);

  // 곡 카드 클릭: 카드는 그릴 때마다 새로 만들어지니,
  // 목록 전체에 한 번만 걸어두고 어느 카드가 눌렸는지 찾아요(이벤트 위임)
  $('#songList').addEventListener('click', (event) => {
    const card = event.target.closest('.songCard');
    if (card) openSong(card.dataset.songId);
  });

  // ---- 가사 보기: 줄을 탭하면 그 줄의 해석만 보여요 ----
  $('#lyLines').addEventListener('click', (event) => {
    // 메모 버튼을 눌렀으면 메모 창을 열고, 해석은 건드리지 않아요
    const memoBtn = event.target.closest('.lineMemo');
    if (memoBtn) {
      const li = memoBtn.closest('li');
      if (li) openMemo(Number(li.dataset.index));
      return;
    }

    // 단어를 드래그해서 고르는 중이면 해석을 열지 않아요
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;

    toggleLine(event.target.closest('li'));
  });
  // 키보드(Enter/Space)로도 열 수 있게
  $('#lyLines').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const li = event.target.closest('li');
    if (!li || li.dataset.noKo === '1') return;
    event.preventDefault();          // Space로 화면이 내려가지 않게
    toggleLine(li);
  });

  // ---- 가사 보기 도구 모음 ----
  $('#btnRevealAll').addEventListener('click', () => setRevealAll(!revealedAll));
  $('#btnStatus').addEventListener('click', toggleStatus);
  $('#btnEdit').addEventListener('click', () => startEdit(currentSongId));
  $('#btnDelete').addEventListener('click', () => requestDelete(currentSongId));
  $('#btnFontDown').addEventListener('click', () => stepFontSize(-1));
  $('#btnFontUp').addEventListener('click', () => stepFontSize(1));
  // 후리가나 켜기/끄기 (지금 상태의 반대로)
  $('#btnFurigana').addEventListener('click', () => {
    setFurigana(!data.settings.showFurigana);
  });
  // 이 곡의 가사 줄로 셀프 테스트
  $('#btnSongTest').addEventListener('click', () => openTestFor('lines', currentSongId));

  // ---- 설정 화면: 테마 / 글자 크기 ----
  $('#themeSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) setTheme(btn.dataset.theme);
  });
  $('#fontSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) setFontSize(btn.dataset.font);
  });
  $('#furiSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) setFurigana(btn.dataset.furigana === 'on');
  });

  // ---- 단어 저장: 가사에서 글자를 고르면 막대가 떠요 ----
  document.addEventListener('selectionchange', handleSelection);

  // PC에서 막대를 누를 때 선택이 풀리지 않게 막아요 (클릭은 그대로 됩니다)
  $('#pickBar').addEventListener('mousedown', (event) => event.preventDefault());

  $('#btnSaveWord').addEventListener('click', openWordForm);
  $('#btnPickClose').addEventListener('click', () => {
    hidePickBar();
    clearSelection();
    pendingWord = null;
  });

  $('#wordForm').addEventListener('submit', handleWordSubmit);
  $('#wCancel').addEventListener('click', closeWordForm);
  $('#wordBack').addEventListener('click', (event) => {
    if (event.target === $('#wordBack')) closeWordForm();
  });

  // ---- 단어장 화면 ----
  $('#wordSongFilter').addEventListener('change', (event) => {
    wordFilterSongId = event.target.value;
    renderWordList();
  });
  $('#wordSearch').addEventListener('input', (event) => {
    wordQuery = event.target.value;
    renderWordList();
  });
  $('#btnWordSearchClear').addEventListener('click', clearWordSearch);
  $('#btnHideMeaning').addEventListener('click', toggleMeaningHidden);
  // 지금 고른 범위의 단어로 셀프 테스트
  $('#btnWordTest').addEventListener('click', () => openTestFor('words', wordFilterSongId));
  $('#wordList').addEventListener('click', (event) => {
    // 휴지통을 눌렀으면 지우기, 카드를 눌렀으면 그 줄로 이동
    const del = event.target.closest('.wordCard__del');
    if (del) {
      requestDeleteWord(del.dataset.delWordId);
      return;
    }
    const card = event.target.closest('.wordCard');
    if (card) handleWordCardClick(card);
  });

  // ---- 줄 메모 ----
  $('#memoForm').addEventListener('submit', (event) => {
    event.preventDefault();
    saveMemo($('#mText').value.trim());
  });
  $('#mClear').addEventListener('click', () => saveMemo(''));
  $('#mCancel').addEventListener('click', closeMemo);
  $('#memoBack').addEventListener('click', (event) => {
    if (event.target === $('#memoBack')) closeMemo();
  });

  // ---- 셀프 테스트: 설정 ----
  $('#testKindSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (!btn) return;
    // 이미 고른 쪽을 다시 누르면 아무것도 바꾸지 않아요
    if (testSettings().kind === btn.dataset.kind) return;
    // 가사 줄 ↔ 단어장을 바꾸면 곡 목록도 달라져서 범위를 전체로 되돌려요
    testSettings().songId = 'all';
    saveTestSetting('kind', btn.dataset.kind);
  });
  $('#testDirSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) saveTestSetting('direction', btn.dataset.dir);
  });
  $('#testCountSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) saveTestSetting('count', Number(btn.dataset.count));
  });
  $('#testSongFilter').addEventListener('change', (event) => {
    saveTestSetting('songId', event.target.value);
  });
  $('#btnTestWeak').addEventListener('click', () => {
    saveTestSetting('weakOnly', !testSettings().weakOnly);
  });
  $('#btnTestStart').addEventListener('click', startTestFromSetup);
  $('#btnTestReset').addEventListener('click', requestResetTestRecords);

  // '다시 볼 것'과 '몰랐던 것' 목록: 누르면 그 가사 줄로 가요
  const weakJump = (event) => {
    const btn = event.target.closest('.weakItem');
    if (!btn) return;
    jumpToLine(btn.dataset.songId, Number(btn.dataset.lineIndex) || 0);
  };
  $('#testWeakList').addEventListener('click', weakJump);
  $('#resultNgList').addEventListener('click', weakJump);
  $('#reportWeakList').addEventListener('click', weakJump);

  // ---- 공부 기록 (REPORT.TXT) ----
  // 곡 카드를 누르면 그 곡 가사로 가요 (카드는 그릴 때마다 새로 만들어져서 위임해요)
  $('#reportSongList').addEventListener('click', (event) => {
    const card = event.target.closest('.repCard');
    if (card && card.dataset.songId) openSong(card.dataset.songId);
  });
  // 단어장 카드를 누르면 단어장으로 가요
  $('#reportWordsBox').addEventListener('click', (event) => {
    const card = event.target.closest('.repCard');
    if (!card) return;
    refreshWordSongFilter();
    renderWordList();
    showView('words');
  });

  // ---- 셀프 테스트: 문제 풀기 ----
  $('#btnQuizReveal').addEventListener('click', revealQuiz);
  $('#btnQuizOk').addEventListener('click', () => judgeQuiz(true));
  $('#btnQuizNg').addEventListener('click', () => judgeQuiz(false));
  $('#btnQuizQuit').addEventListener('click', requestQuitTest);
  // 가려진 답을 눌러도 열려요
  $('#quizCard').addEventListener('click', revealQuiz);
  document.addEventListener('keydown', handleTestKeys);

  // ---- 셀프 테스트: 결과 ----
  $('#btnResultRetryNg').addEventListener('click', retryWrongOnly);
  $('#btnResultAgain').addEventListener('click', retrySameTest);
  $('#btnResultClose').addEventListener('click', backToTestSetup);

  // ---- 백업 알림 띠 ----
  $('#btnBackupNow').addEventListener('click', exportData);
  $('#btnBackupLater').addEventListener('click', snoozeBackupReminder);

  // ---- 구글 드라이브로 자동 저장 (8단계) ----
  wireDriveUI();

  // ---- 내보내기 · 불러오기 ----
  $('#btnExport').addEventListener('click', exportData);
  // 숨겨둔 파일 칸을 버튼으로 눌러줘요
  $('#btnImport').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', handleFilePick);

  // ---- 곡 추가·수정 ----
  $('#fJa').addEventListener('input', updateCounters);   // 줄 수를 실시간으로
  $('#fKo').addEventListener('input', updateCounters);
  // 유튜브 링크를 적으면 영상 미리보기를 보여줘요
  $('#fYoutube').addEventListener('input', updateYtPreview);
  $('#btnYtUseTitle').addEventListener('click', useYtInfo);
  // 가사 보기의 썸네일을 누르면 그때 플레이어를 넣어요
  $('#btnYtPlay').addEventListener('click', playSongVideo);
  $('#songForm').addEventListener('submit', handleSubmit);
  $('#btnCancel').addEventListener('click', handleCancel);

}


function init() {
  // 저장된 데이터를 불러와요
  data = loadData();
  // 이 기기의 드라이브 설정도 읽어요 (내보내기 파일과는 따로예요)
  driveConf = loadDriveConf();
  // 주소에 ?safe=1 이 붙어 있으면 무거운 것을 다 끄고 열어요
  safeMode = isSafeMode();

  /* 버튼 연결을 따로 떼어놨어요.
     한 군데가 막혀도 — 브라우저가 옛 index.html을 캐시에 들고 있어서
     코드가 찾는 버튼이 화면에 없을 때처럼 — 앱이 통째로 멈추지 않게요.
     적어도 곡 목록과 화면 전환은 돌아가야 하니까요.                      */
  let wiringFailed = false;
  try {
    wireModal();        // 팝업은 어떤 경우에도 닫을 수 있어야 해서 가장 먼저
    wireSafeBanner();   // 비상구 버튼도 일찍
    wireEvents();
  } catch (err) {
    console.error('버튼을 연결하다 막혔어요:', err);
    wiringFailed = true;
  }

  // 가벼운 모드면 후리가나를 끄고 이 기기에 적어둬요 (다음에 그냥 열어도 가벼워요)
  if (safeMode && data.settings.showFurigana) {
    data.settings.showFurigana = false;
    saveData();
  }

  // 첫 화면 그리기 (저장된 테마·글자 크기를 먼저 입혀요)
  applySettings();
  setSongStatusFilter('all');     // 거르개 버튼 표시를 맞추고 목록을 그려요
  refreshWordSongFilter();
  renderWordList();
  setTestStage('setup');
  renderTestSetup();
  refreshBackupUI();              // 마지막 백업 표시와 알림 띠
  renderSafeBanner();             // 가벼운 모드로 열었으면 알려줘요

  // 드라이브 칸 (연결돼 있고 자동 올리기가 켜져 있으면 열 때 한 번 맞춰봐요)
  const driveIdInput = $('#driveClientId');
  if (driveIdInput) driveIdInput.value = driveConf.clientId;
  renderDriveUI();
  if (!safeMode) driveSyncOnStart();

  resetEditor();
  showView('songs');

  // 버튼 연결이 막혔으면 왜 그런지 알려줘요 (대개 옛 화면이 캐시에 남은 거예요)
  if (wiringFailed) {
    showModal(
      '화면이 옛 것이라 버튼 일부가 연결되지 않았어요.\n' +
      '한 번 세게 새로 고쳐주세요. (PC: Ctrl+Shift+R)',
      { title: 'ERROR' }
    );
  }
}

// HTML이 다 읽힌 뒤에 시작해요
document.addEventListener('DOMContentLoaded', init);
