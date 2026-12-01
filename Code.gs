// Google Apps Script 서버 코드 (회원가입 + 비밀번호 해시 저장 + 방명록 + 댓글 통합)
//
// [스프레드시트 연결 설정]
// - 한 개의 스프레드시트 안에 탭 2개(회원데이터저장 / 방명록데이터저장)로 쓰려면
//   아래 SPREADSHEET_ID 두 값을 빈 문자열('') 그대로 두세요.
// - 만약 구글 스프레드시트 파일 2개를 따로 만들어 두셨다면,
//   각 파일 주소(.../d/여기부분/edit)의 ID를 아래에 붙여 넣으세요.
const MEMBER_SPREADSHEET_ID = '';
const GUESTBOOK_SPREADSHEET_ID = '';

// 시트(탭) 이름
const MEMBER_SHEET_NAME = '회원데이터저장';
const GUESTBOOK_SHEET_NAME = '방명록데이터저장';

// 기존 5개 열 뒤에 passwordHash 열 추가 (비밀번호는 SHA-256으로 암호화해 저장)
const MEMBER_HEADERS = ['userid', 'name', 'email', 'createdAt', 'consent', 'passwordHash'];
const GUESTBOOK_HEADERS = ['id', 'type', 'parentId', 'userid', 'name', 'content', 'createdAt'];

// 웹 앱 주소 GET 요청 처리 (동작 확인 및 방명록 목록 조회)
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : '';
    if (action === 'list') {
      return json_({ ok: true, posts: listGuestbook_() });
    }
    return json_({ ok: true, message: '웹 앱이 동작 중입니다.' });
  } catch (err) {
    return json_({ ok: false, message: '서버 오류가 발생했습니다: ' + err.message });
  }
}

// POST 요청 처리 (회원가입, 로그인 확인, 방명록/댓글 작성 및 삭제)
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const data = JSON.parse(e.postData.contents);
    const action = (data && data.action) ? String(data.action) : 'signup';

    if (action === 'signup') return handleSignup_(data);
    if (action === 'login') return handleLogin_(data);
    if (action === 'addPost') return handleAddPost_(data);
    if (action === 'deletePost') return handleDeletePost_(data);
    if (action === 'addComment') return handleAddComment_(data);
    if (action === 'deleteComment') return handleDeleteComment_(data);

    return json_({ ok: false, message: '지원하지 않는 요청입니다.' });
  } catch (err) {
    return json_({ ok: false, message: '서버 오류가 발생했습니다. 잠시 후 다시 시도하세요.' });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

// ==================== 1. 회원가입 ====================
function handleSignup_(data) {
  const problem = validateSignup_(data);
  if (problem) return json_({ ok: false, message: problem });

  const sheet = getMemberSheet_();
  const userid = data.userid.trim();
  if (isDuplicateUserId_(sheet, userid)) {
    return json_({ ok: false, message: '이미 사용 중인 아이디입니다.' });
  }

  const passwordHash = hashPassword_(userid, data.password);
  sheet.appendRow([
    userid,
    data.name.trim(),
    data.email.trim(),
    new Date(),
    'Y',
    passwordHash
  ]);
  return json_({ ok: true, message: '가입이 완료되었습니다.' });
}

function validateSignup_(data) {
  if (!data || typeof data.userid !== 'string') return '잘못된 요청입니다.';
  if (!/^[a-z0-9]{4,12}$/.test(data.userid)) return '아이디는 영문 소문자와 숫자 4~12자로 입력하세요.';
  if (typeof data.password !== 'string' || !/^\S{6,20}$/.test(data.password)) return '비밀번호는 공백 없이 6~20자로 입력하세요.';
  if (typeof data.name !== 'string' || data.name.trim() === '' || data.name.length > 20) return '이름을 확인해 주세요.';
  if (typeof data.email !== 'string' || data.email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) return '이메일 형식을 확인해 주세요.';
  if (data.consent !== true) return '개인정보 수집에 동의해야 가입할 수 있습니다.';
  return '';
}

// ==================== 2. 회원 로그인(인증) ====================
function handleLogin_(data) {
  const member = findMember_(data && data.userid, data && data.password);
  if (!member) {
    return json_({ ok: false, message: '아이디 또는 비밀번호가 일치하지 않습니다.' });
  }
  return json_({
    ok: true,
    message: '로그인되었습니다.',
    member: { userid: member.userid, name: member.name }
  });
}

// ==================== 3. 방명록 목록 조회 ====================
function listGuestbook_() {
  const sheet = getGuestbookSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const rows = sheet.getRange(2, 1, lastRow - 1, GUESTBOOK_HEADERS.length).getValues();
  const postsMap = {};
  const postOrder = [];
  const comments = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const id = String(row[0] || '');
    const type = String(row[1] || '');
    const parentId = String(row[2] || '');
    const userid = String(row[3] || '');
    const name = String(row[4] || '');
    const content = String(row[5] || '');
    const createdAt = formatDate_(row[6]);

    if (!id) continue;

    if (type === 'post') {
      const postObj = {
        id: id,
        userid: userid,
        name: name,
        content: content,
        createdAt: createdAt,
        comments: []
      };
      postsMap[id] = postObj;
      postOrder.push(postObj);
    } else if (type === 'comment') {
      comments.push({
        id: id,
        parentId: parentId,
        userid: userid,
        name: name,
        content: content,
        createdAt: createdAt
      });
    }
  }

  for (let j = 0; j < comments.length; j++) {
    const c = comments[j];
    if (postsMap[c.parentId]) {
      postsMap[c.parentId].comments.push(c);
    }
  }

  // 최신 방명록이 맨 위로 오도록 역순 정렬 (댓글은 작성순 유지)
  postOrder.reverse();
  return postOrder;
}

// ==================== 4. 방명록 작성 / 삭제 ====================
function handleAddPost_(data) {
  const member = findMember_(data && data.userid, data && data.password);
  if (!member) {
    return json_({ ok: false, message: '회원가입한 사용자만 방명록을 작성할 수 있습니다.' });
  }

  const content = (typeof data.content === 'string') ? data.content.trim() : '';
  if (content === '' || content.length > 500) {
    return json_({ ok: false, message: '방명록 내용은 1~500자로 입력해 주세요.' });
  }

  const sheet = getGuestbookSheet_();
  const postId = 'P' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  sheet.appendRow([postId, 'post', '', member.userid, member.name, content, new Date()]);

  return json_({ ok: true, message: '방명록이 등록되었습니다.', postId: postId });
}

function handleDeletePost_(data) {
  const member = findMember_(data && data.userid, data && data.password);
  if (!member) {
    return json_({ ok: false, message: '회원 인증에 실패했습니다. 다시 로그인해 주세요.' });
  }

  const postId = String((data && data.postId) || '');
  if (!postId) return json_({ ok: false, message: '삭제할 방명록을 찾지 못했습니다.' });

  const sheet = getGuestbookSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return json_({ ok: false, message: '삭제할 방명록이 없습니다.' });

  const rows = sheet.getRange(2, 1, lastRow - 1, GUESTBOOK_HEADERS.length).getValues();
  let postFound = false;
  let postOwner = '';
  const rowsToDelete = [];

  for (let i = 0; i < rows.length; i++) {
    const rowId = String(rows[i][0] || '');
    const rowType = String(rows[i][1] || '');
    const rowParentId = String(rows[i][2] || '');
    const rowUserId = String(rows[i][3] || '');

    if (rowType === 'post' && rowId === postId) {
      postFound = true;
      postOwner = rowUserId;
      rowsToDelete.push(i + 2);
    } else if (rowType === 'comment' && rowParentId === postId) {
      // 해당 방명록에 달린 댓글도 함께 삭제
      rowsToDelete.push(i + 2);
    }
  }

  if (!postFound) {
    return json_({ ok: false, message: '이미 삭제되었거나 존재하지 않는 방명록입니다.' });
  }
  if (postOwner !== member.userid) {
    return json_({ ok: false, message: '본인이 작성한 방명록만 삭제할 수 있습니다.' });
  }

  // 아래 행부터 삭제해야 행 번호가 밀리지 않는다
  rowsToDelete.sort(function (a, b) { return b - a; });
  for (let k = 0; k < rowsToDelete.length; k++) {
    sheet.deleteRow(rowsToDelete[k]);
  }

  return json_({ ok: true, message: '방명록이 삭제되었습니다.' });
}

// ==================== 5. 댓글 작성 / 삭제 ====================
function handleAddComment_(data) {
  const member = findMember_(data && data.userid, data && data.password);
  if (!member) {
    return json_({ ok: false, message: '회원가입한 사용자만 댓글을 작성할 수 있습니다.' });
  }

  const postId = String((data && data.postId) || '');
  const content = (typeof data.content === 'string') ? data.content.trim() : '';
  if (!postId) return json_({ ok: false, message: '대상 방명록을 찾지 못했습니다.' });
  if (content === '' || content.length > 300) {
    return json_({ ok: false, message: '댓글 내용은 1~300자로 입력해 주세요.' });
  }

  const sheet = getGuestbookSheet_();
  if (!postExists_(sheet, postId)) {
    return json_({ ok: false, message: '삭제되었거나 존재하지 않는 방명록에는 댓글을 달 수 없습니다.' });
  }

  const commentId = 'C' + Date.now() + '_' + Math.floor(Math.random() * 1000);
  sheet.appendRow([commentId, 'comment', postId, member.userid, member.name, content, new Date()]);

  return json_({ ok: true, message: '댓글이 등록되었습니다.', commentId: commentId });
}

function handleDeleteComment_(data) {
  const member = findMember_(data && data.userid, data && data.password);
  if (!member) {
    return json_({ ok: false, message: '회원 인증에 실패했습니다. 다시 로그인해 주세요.' });
  }

  const commentId = String((data && data.commentId) || '');
  if (!commentId) return json_({ ok: false, message: '삭제할 댓글을 찾지 못했습니다.' });

  const sheet = getGuestbookSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return json_({ ok: false, message: '삭제할 댓글이 없습니다.' });

  const rows = sheet.getRange(2, 1, lastRow - 1, GUESTBOOK_HEADERS.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    const rowId = String(rows[i][0] || '');
    const rowType = String(rows[i][1] || '');
    const rowUserId = String(rows[i][3] || '');

    if (rowType === 'comment' && rowId === commentId) {
      if (rowUserId !== member.userid) {
        return json_({ ok: false, message: '본인이 작성한 댓글만 삭제할 수 있습니다.' });
      }
      sheet.deleteRow(i + 2);
      return json_({ ok: true, message: '댓글이 삭제되었습니다.' });
    }
  }

  return json_({ ok: false, message: '이미 삭제되었거나 존재하지 않는 댓글입니다.' });
}

// ==================== 공통 유틸리티 ====================
function hashPassword_(userid, password) {
  const raw = String(userid).trim() + ':' + String(password);
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    raw,
    Utilities.Charset.UTF_8
  );
  return digest.map(function (byte) {
    const v = (byte < 0) ? byte + 256 : byte;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function getSpreadsheet_(spreadsheetId) {
  if (spreadsheetId && spreadsheetId.trim() !== '') {
    return SpreadsheetApp.openById(spreadsheetId.trim());
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function getMemberSheet_() {
  const ss = getSpreadsheet_(MEMBER_SPREADSHEET_ID);
  const sheet = ss.getSheetByName(MEMBER_SHEET_NAME);
  if (!sheet) throw new Error(MEMBER_SHEET_NAME + ' 시트가 없습니다. setupSheet를 먼저 실행하세요.');
  return sheet;
}

function getGuestbookSheet_() {
  const ss = getSpreadsheet_(GUESTBOOK_SPREADSHEET_ID);
  const sheet = ss.getSheetByName(GUESTBOOK_SHEET_NAME);
  if (!sheet) throw new Error(GUESTBOOK_SHEET_NAME + ' 시트가 없습니다. setupSheet를 먼저 실행하세요.');
  return sheet;
}

function isDuplicateUserId_(sheet, userid) {
  if (sheet.getLastRow() < 2) return false;
  const ids = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues().flat().map(String);
  return ids.indexOf(String(userid)) !== -1;
}

function findMember_(userid, password) {
  if (typeof userid !== 'string' || typeof password !== 'string') return null;
  const targetId = userid.trim();
  if (!targetId || !password) return null;

  const sheet = getMemberSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const expectedHash = hashPassword_(targetId, password);
  const rows = sheet.getRange(2, 1, lastRow - 1, MEMBER_HEADERS.length).getValues();
  for (let i = 0; i < rows.length; i++) {
    const rowId = String(rows[i][0] || '').trim();
    const rowName = String(rows[i][1] || '').trim();
    const rowEmail = String(rows[i][2] || '').trim();
    const rowHash = String(rows[i][5] || '').trim();
    if (rowId === targetId && rowHash !== '' && rowHash === expectedHash) {
      return { userid: rowId, name: rowName, email: rowEmail };
    }
  }
  return null;
}

function postExists_(sheet, postId) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  const rows = sheet.getRange(2, 1, lastRow - 1, 2).getValues();
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || '') === postId && String(rows[i][1] || '') === 'post') {
      return true;
    }
  }
  return false;
}

function formatDate_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, 'Asia/Seoul', 'yyyy-MM-dd HH:mm');
  }
  return value ? String(value) : '';
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// 처음 한 번만 직접 실행한다: 회원데이터저장, 방명록데이터저장 시트와 머리글 줄을 만든다
function setupSheet() {
  ensureSheet_(MEMBER_SPREADSHEET_ID, MEMBER_SHEET_NAME, MEMBER_HEADERS);
  ensureSheet_(GUESTBOOK_SPREADSHEET_ID, GUESTBOOK_SHEET_NAME, GUESTBOOK_HEADERS);
}

function ensureSheet_(spreadsheetId, sheetName, headers) {
  const ss = getSpreadsheet_(spreadsheetId);
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) sheet = ss.insertSheet(sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else {
    // 기존 시트에 새로 추가된 열(passwordHash 등)의 머리글을 자동으로 보완한다
    const currentHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    for (let i = 0; i < headers.length; i++) {
      if (!currentHeaders[i]) {
        sheet.getRange(1, i + 1).setValue(headers[i]);
      }
    }
  }
}