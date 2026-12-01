// Apps Script 웹 앱 주소 (signup.js, guestbook.js와 동일한 배포 URL)
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbx1yCjvUiS7X78rsrE4ko-cMm2wBYJkpM7ZSA2qvjohATrLVPs9wwivtUf2rwWMvcXU/exec';
const SESSION_KEY = 'aboutme_guestbook_member';

function setLoginMessage(text, state) {
  $('#login-msg')
    .removeClass('is-error is-success is-loading')
    .addClass(state ? 'is-' + state : '')
    .text(text || '');
}

function loadMember() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.userid && parsed.password && parsed.name) {
      return parsed;
    }
  } catch (ignore) {}
  return null;
}

function syncLoginPageUI() {
  const member = loadMember();
  if (member) {
    $('#loggedInName').text(member.name);
    $('#loggedInId').text(member.userid);
    $('#page-login-form').addClass('is-hidden');
    $('#already-logged-in').removeClass('is-hidden');
  } else {
    $('#page-login-form').removeClass('is-hidden');
    $('#already-logged-in').addClass('is-hidden');
  }
}

$(function () {
  syncLoginPageUI();

  // 헤더 로그아웃 버튼과 상태 동기화
  window.addEventListener('aboutme:auth-changed', syncLoginPageUI);

  $('#page-logout-btn').on('click', function () {
    sessionStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new Event('aboutme:auth-changed'));
    setLoginMessage('로그아웃되었습니다.', 'success');
  });

  $('#page-login-form').on('submit', function (e) {
    e.preventDefault();

    if (APPS_SCRIPT_URL.indexOf('여기에') !== -1) {
      setLoginMessage('설정 오류: login.js의 APPS_SCRIPT_URL을 먼저 바꾸세요.', 'error');
      return;
    }

    const userid = $('#userid').val().trim();
    const password = $('#password').val();

    if (!userid) {
      setLoginMessage('아이디를 입력해 주세요.', 'error');
      $('#userid').trigger('focus');
      return;
    }
    if (!password) {
      setLoginMessage('비밀번호를 입력해 주세요.', 'error');
      $('#password').trigger('focus');
      return;
    }

    $('#login-submit-btn').prop('disabled', true);
    setLoginMessage('회원 정보를 확인하는 중입니다...', 'loading');

    fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'login',
        userid: userid,
        password: password
      })
    })
      .then(function (res) { return res.json(); })
      .then(function (result) {
        if (!result.ok || !result.member) {
          setLoginMessage(result.message || '아이디 또는 비밀번호가 일치하지 않습니다.', 'error');
          return;
        }

        sessionStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            userid: result.member.userid,
            name: result.member.name,
            password: password
          })
        );
        window.dispatchEvent(new Event('aboutme:auth-changed'));
        setLoginMessage(result.member.name + '님, 환영합니다! 방명록으로 이동합니다...', 'success');

        setTimeout(function () {
          window.location.href = 'guestbook.html';
        }, 700);
      })
      .catch(function () {
        setLoginMessage('서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'error');
      })
      .finally(function () {
        $('#login-submit-btn').prop('disabled', false);
      });
  });
});