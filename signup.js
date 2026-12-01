// Apps Script 웹 앱 주소 (배포 후 받은 URL로 바꿔 넣는다)
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwpE8p5nhdzidjzLXkKufvp0GT6ivSSY1fKDl6EHWc6uTkTji1fy0Rb96dBTkuKWNr0/exec';

function isValidId(value) {
  return /^[a-z0-9]{4,12}$/.test(value);
}

function isValidPassword(value) {
  return /^\S{6,20}$/.test(value);
}

function isValidEmail(value) {
  return value.length <= 100 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function setSaveMessage(text, state) {
  $('#save-msg')
    .removeClass('is-error is-success is-loading')
    .addClass(state ? 'is-' + state : '')
    .text(text);
}

$(function () {
  $('#signup-form').on('submit', function (e) {
    e.preventDefault();

    if (APPS_SCRIPT_URL.indexOf('여기에') !== -1) {
      setSaveMessage('설정 오류: signup.js의 APPS_SCRIPT_URL을 먼저 바꾸세요.', 'error');
      return;
    }

    const userid = $('#userid').val().trim();
    const password = $('#password').val();
    const passwordConfirm = $('#password-confirm').val();
    const name = $('#name').val().trim();
    const email = $('#email').val().trim();
    const consent = $('#consent').is(':checked');

    // 화면 검사 (서버에서도 한 번 더 검사한다)
    if (!isValidId(userid)) {
      setSaveMessage('아이디는 영문 소문자와 숫자 4~12자로 입력하세요.', 'error');
      $('#userid').trigger('focus');
      return;
    }
    if (!isValidPassword(password)) {
      setSaveMessage('비밀번호는 공백 없이 6~20자로 입력하세요.', 'error');
      $('#password').trigger('focus');
      return;
    }
    if (password !== passwordConfirm) {
      setSaveMessage('비밀번호가 일치하지 않습니다. 다시 확인해 주세요.', 'error');
      $('#password-confirm').trigger('focus');
      return;
    }
    if (name === '' || name.length > 20) {
      setSaveMessage('이름을 확인해 주세요.', 'error');
      $('#name').trigger('focus');
      return;
    }
    if (!isValidEmail(email)) {
      setSaveMessage('이메일 형식을 확인해 주세요.', 'error');
      $('#email').trigger('focus');
      return;
    }
    if (!consent) {
      setSaveMessage('개인정보 수집에 동의해야 가입할 수 있습니다.', 'error');
      $('#consent').trigger('focus');
      return;
    }

    $('#submit-btn').prop('disabled', true);
    setSaveMessage('전송 중입니다...', 'loading');

    fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      // text/plain을 쓰면 브라우저의 사전 확인(preflight) 없이 바로 전송된다
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'signup',
        userid: userid,
        password: password,
        name: name,
        email: email,
        consent: consent
      })
    })
      .then(function (res) { return res.json(); })
      .then(function (result) {
        setSaveMessage(result.message, result.ok ? 'success' : 'error');
        if (result.ok) { $('#signup-form')[0].reset(); }
      })
      .catch(function () {
        setSaveMessage(
          '결과를 확인하지 못했습니다. 스프레드시트에 기록됐는지 확인한 뒤, 같은 아이디로 다시 시도하세요.',
          'error'
        );
      })
      .finally(function () {
        $('#submit-btn').prop('disabled', false);
      });
  });
});