/* ==========================================================================
   우타노트 — 1~2단계
   1단계: 곡 추가 → 곡 목록 → 가사 보기, localStorage 저장
   2단계: 해석 가리기/보이기, 줄 수 확인, 곡 수정·삭제
   가사는 내 브라우저에만 저장돼요. 서버로 보내지 않아요.
   ========================================================================== */

'use strict';

/* 저장소 키와 데이터 구조 번호 (PRD의 데이터 구조 그대로) */
const STORAGE_KEY = 'utanote-data';
const DATA_VERSION = 1;

/* 고를 수 있는 글자 크기. 작게 ↔ 보통 ↔ 크게 순서예요 */
const FONT_SIZES = ['small', 'medium', 'large'];

/* 테마에 맞는 폰 상단 바 색 (홈 화면에 추가했을 때 보여요) */
const THEME_COLORS = { light: '#BFEDE6', dark: '#1A1620' };

/* 데이터가 하나도 없을 때 쓰는 기본 모양 */
function emptyData() {
  return {
    version: DATA_VERSION,
    songs: [],
    words: [],                                   // 단어장은 5단계에서 채워요
    settings: { showFurigana: false, fontSize: 'medium', theme: 'light' }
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
      version: parsed.version || DATA_VERSION,
      songs: parsed.songs,
      words: Array.isArray(parsed.words) ? parsed.words : [],
      settings: Object.assign(emptyData().settings, parsed.settings || {})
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
   3. 화면 바꾸기 (곡 목록 / 곡 추가 / 가사 보기)
   ========================================================================== */

function showView(name) {
  // 화면 3개 중 하나만 보이게
  document.querySelectorAll('.view').forEach((view) => {
    view.classList.toggle('is-active', view.id === 'view-' + name);
  });

  // 메뉴에서 지금 화면을 강조해요 (가사 보기는 곡 목록 쪽을 켜둬요)
  const navTarget = (name === 'lyrics') ? 'songs' : name;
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

function renderSongList() {
  const list = $('#songList');
  const empty = $('#songsEmpty');
  const count = $('#songCount');

  list.innerHTML = '';

  // 곡이 없으면 마스코트와 안내문을 보여줘요
  if (data.songs.length === 0) {
    empty.hidden = false;
    list.hidden = true;
    count.textContent = '';
    return;
  }

  empty.hidden = true;
  list.hidden = false;
  count.textContent = data.songs.length + '곡';

  // 최근에 추가한 곡이 위로 오게 (원본을 건드리지 않도록 복사해서 정렬)
  const songs = data.songs.slice().sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );

  songs.forEach((song) => {
    const li = document.createElement('li');

    // 카드를 button으로 만들면 키보드로도 누를 수 있어요
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'songCard';
    card.dataset.songId = song.id;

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
    artist.textContent = (song.artist || '가수 미입력') + ' · ' + lineCount + '줄';

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = (song.status === 'done') ? '다 외움' : '공부 중';

    text.append(title, artist);
    card.append(icon, text, badge);
    li.append(card);
    list.append(li);
  });
}


/* ==========================================================================
   6. 화면 3 — 가사 보기
   ========================================================================== */

function openSong(songId) {
  const song = findSong(songId);
  if (!song) {
    showModal('그 곡을 찾을 수 없어요.');
    return;
  }

  currentSongId = song.id;
  $('#lyTitle').textContent = song.title || '제목 없음';
  $('#lyArtist').textContent = song.artist || '';

  const box = $('#lyLines');
  box.innerHTML = '';

  (song.lines || []).forEach((line) => {
    const li = document.createElement('li');

    // 일본어 한 줄 (크고 진하게)
    const ja = document.createElement('p');
    ja.className = 'ly-ja';
    ja.lang = 'ja';
    ja.textContent = line.ja || '';

    // 바로 아래 해석 한 줄 (작고 회색으로, 기본은 흐리게 가려짐)
    const ko = document.createElement('p');
    ko.className = 'ly-ko';
    ko.lang = 'ko';
    ko.textContent = line.ko || '—';

    if (line.ko) {
      // 해석이 있는 줄만 탭해서 열 수 있어요
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.setAttribute('aria-label', '해석 보기');
    } else {
      // 해석이 없으면 가릴 것도 없으니 그냥 보여줘요
      li.dataset.noKo = '1';
      li.classList.add('is-revealed');
    }

    li.append(ja, ko);
    box.append(li);
  });

  // 곡을 열 때는 해석을 모두 가린 상태로 시작해요
  revealedAll = false;
  updateRevealButton();
  updateStatusButton(song);

  showView('lyrics');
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
   · oldLines를 넘기면 줄 메모를 그 자리에 이어받아요 (수정할 때)          */
function pairLines(jaLines, koLines, oldLines) {
  const total = Math.max(jaLines.length, koLines.length);
  const old = oldLines || [];
  const lines = [];

  for (let i = 0; i < total; i++) {
    lines.push({
      ja: jaLines[i] || '',
      ko: koLines[i] || '',
      memo: (old[i] && old[i].memo) || ''   // 줄 메모는 5단계에서 써요
    });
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

  // 그 곡에 저장한 단어가 있으면 같이 지운다고 알려줘요 (단어장은 5단계)
  const wordCount = data.words.filter((word) => word.songId === songId).length;

  let message = '「' + (song.title || '제목 없음') + '」을 지울까요?\n되돌릴 수 없어요.';
  if (wordCount > 0) {
    message += '\n저장한 단어 ' + wordCount + '개도 함께 지워요.';
  }

  showModal(message, {
    title: 'CONFIRM',
    okText: '지우기',
    cancelText: '그대로 두기',
    onOk: () => deleteSong(songId)
  });
}

function deleteSong(songId) {
  // 저장 실패에 대비해 지우기 전 목록을 들고 있어요
  const backupSongs = data.songs;
  const backupWords = data.words;

  data.songs = data.songs.filter((song) => song.id !== songId);
  data.words = data.words.filter((word) => word.songId !== songId);

  if (!saveData()) {
    data.songs = backupSongs;
    data.words = backupWords;
    return;
  }

  // 지운 곡을 보거나 고치고 있었으면 그 상태도 정리해요
  if (editingSongId === songId) resetEditor();
  if (currentSongId === songId) currentSongId = null;

  renderSongList();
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
        .map((line) => ({
          ja: String(line.ja || ''),
          ko: String(line.ko || ''),
          memo: String(line.memo || '')
        }))
    : [];

  // 가사 줄이 하나도 없으면 곡으로 보지 않아요
  if (lines.length === 0) return null;

  return {
    id: uniqueId(String(raw.id || makeId('song')), usedIds),
    title: String(raw.title || '제목 없음'),
    artist: String(raw.artist || ''),
    status: (raw.status === 'done') ? 'done' : 'studying',
    createdAt: String(raw.createdAt || nowStamp()),
    updatedAt: String(raw.updatedAt || nowStamp()),
    lines: lines
  };
}

/* 단어 하나를 다듬어요 (단어장은 5단계지만, 백업 파일은 미리 지켜줘요) */
function cleanWord(raw, usedIds) {
  if (!raw || typeof raw !== 'object' || !raw.word) return null;

  return {
    id: uniqueId(String(raw.id || makeId('word')), usedIds),
    word: String(raw.word),
    reading: String(raw.reading || ''),
    meaning: String(raw.meaning || ''),
    songId: String(raw.songId || ''),
    lineIndex: Number.isInteger(raw.lineIndex) ? raw.lineIndex : 0,
    createdAt: String(raw.createdAt || nowStamp())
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
    theme: (raw.theme === 'dark') ? 'dark' : 'light'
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

/* 덮어쓰기 / 합치기를 골라요 */
function askImportMode(parsed, fileName) {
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

  const incoming = { songs: songs, words: words, settings: cleanSettings(parsed.settings) };

  let message =
    `${fileName}\n` +
    `곡 ${songs.length}개 / 단어 ${words.length}개를 찾았어요.\n` +
    `지금 이 기기에는 곡 ${data.songs.length}개가 있어요.\n\n` +
    '어떻게 할까요?';

  // 앞으로 만들 새 구조로 저장된 파일이면 알려줘요
  if (Number(parsed.version) > DATA_VERSION) {
    message += `\n(파일 버전 ${parsed.version} · 이 앱은 ${DATA_VERSION})`;
  }

  showModal(message, {
    title: 'IMPORT',
    okText: '합치기',                 // 기본은 안전한 '합치기'
    altText: '덮어쓰기',
    cancelText: '취소',
    onOk: () => importData(incoming, 'merge'),
    onAlt: () => confirmOverwrite(incoming)
  });
}

/* 덮어쓰기는 지금 데이터가 사라지니 한 번 더 물어봐요 */
function confirmOverwrite(incoming) {
  showModal(
    `지금 이 기기의 곡 ${data.songs.length}개를 모두 지우고\n` +
    `파일의 곡 ${incoming.songs.length}개로 바꿀까요?\n되돌릴 수 없어요.`,
    {
      title: 'CONFIRM',
      okText: '덮어쓰기',
      cancelText: '그대로 두기',
      onOk: () => importData(incoming, 'overwrite')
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

    const skipped = incoming.songs.length - addedSongs;
    note = `합쳤어요 · 곡 ${addedSongs}개 추가` + (skipped > 0 ? ` (${skipped}개는 이미 있어요)` : '');
    if (addedWords > 0) note += ` / 단어 ${addedWords}개 추가`;
    // 합치기는 지금 기기의 테마·글자 크기를 그대로 둬요
  }

  if (!saveData()) {
    data = backup;
    return;
  }

  // 화면을 전부 새로 그려요 (보던 곡이 사라졌을 수 있어서 목록으로 가요)
  currentSongId = null;
  resetEditor();
  applySettings();
  renderSongList();
  setDataNote(note);
  showModal(note, { title: 'DONE' });
}


/* ==========================================================================
   11. 이벤트 연결 — 앱 시작
   ========================================================================== */

function init() {
  // 저장된 데이터를 불러와요
  data = loadData();

  // 메뉴·버튼의 data-go="화면이름"을 눌렀을 때 화면을 바꿔요
  document.querySelectorAll('[data-go]').forEach((btn) => {
    btn.addEventListener('click', () => {
      // 메뉴로 '곡 추가'에 들어오면 늘 빈 칸에서 시작해요
      if (btn.dataset.go === 'editor') resetEditor();
      showView(btn.dataset.go);
    });
  });

  // 곡 카드 클릭: 카드는 그릴 때마다 새로 만들어지니,
  // 목록 전체에 한 번만 걸어두고 어느 카드가 눌렸는지 찾아요(이벤트 위임)
  $('#songList').addEventListener('click', (event) => {
    const card = event.target.closest('.songCard');
    if (card) openSong(card.dataset.songId);
  });

  // ---- 가사 보기: 줄을 탭하면 그 줄의 해석만 보여요 ----
  $('#lyLines').addEventListener('click', (event) => {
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

  // ---- 설정 화면: 테마 / 글자 크기 ----
  $('#themeSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) setTheme(btn.dataset.theme);
  });
  $('#fontSeg').addEventListener('click', (event) => {
    const btn = event.target.closest('.segBtn');
    if (btn) setFontSize(btn.dataset.font);
  });

  // ---- 내보내기 · 불러오기 ----
  $('#btnExport').addEventListener('click', exportData);
  // 숨겨둔 파일 칸을 버튼으로 눌러줘요
  $('#btnImport').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', handleFilePick);

  // ---- 곡 추가·수정 ----
  $('#fJa').addEventListener('input', updateCounters);   // 줄 수를 실시간으로
  $('#fKo').addEventListener('input', updateCounters);
  $('#songForm').addEventListener('submit', handleSubmit);
  $('#btnCancel').addEventListener('click', handleCancel);

  // ---- 팝업 닫기: OK / 취소 / 바깥 클릭 / Esc 키 ----
  $('#modalOk').addEventListener('click', handleModalOk);
  $('#modalAlt').addEventListener('click', handleModalAlt);
  $('#modalCancel').addEventListener('click', hideModal);
  $('#modalBack').addEventListener('click', (event) => {
    if (event.target === $('#modalBack')) hideModal();   // 바깥을 누르면 취소와 같아요
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !$('#modalBack').hidden) hideModal();
  });

  // 첫 화면 그리기 (저장된 테마·글자 크기를 먼저 입혀요)
  applySettings();
  renderSongList();
  resetEditor();
  showView('songs');
}

// HTML이 다 읽힌 뒤에 시작해요
document.addEventListener('DOMContentLoaded', init);
