// Apps Script 웹 앱 주소 (signup.js와 동일한 배포 URL을 붙여 넣는다)
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbx1yCjvUiS7X78rsrE4ko-cMm2wBYJkpM7ZSA2qvjohATrLVPs9wwivtUf2rwWMvcXU/exec';
const SESSION_KEY = 'aboutme_guestbook_member';

let currentMember = null;
let cachedPosts = [];

function isUrlConfigured() {
  return APPS_SCRIPT_URL && APPS_SCRIPT_URL.indexOf('여기에') === -1;
}

function setStatusMessage($el, text, state) {
  $el
    .removeClass('is-error is-success is-loading')
    .addClass(state ? 'is-' + state : '')
    .text(text || '');
}

function loadSavedMember() {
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

function saveMember(member) {
  currentMember = member;
  if (member) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(member));
  } else {
    sessionStorage.removeItem(SESSION_KEY);
  }
  window.dispatchEvent(new Event('aboutme:auth-changed'));
}

function updateAuthUI() {
  if (currentMember) {
    $('#memberName').text(currentMember.name);
    $('#memberUserId').text(currentMember.userid);
    $('#authLoggedOut').addClass('is-hidden');
    $('#authLoggedIn').removeClass('is-hidden');
    $('#composerLocked').addClass('is-hidden');
    $('#post-form').removeClass('is-hidden');
  } else {
    $('#authLoggedOut').removeClass('is-hidden');
    $('#authLoggedIn').addClass('is-hidden');
    $('#composerLocked').removeClass('is-hidden');
    $('#post-form').addClass('is-hidden');
  }
  renderPosts(cachedPosts);
}

function postToServer(payload) {
  return fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    // text/plain을 쓰면 브라우저의 사전 확인(preflight) 없이 바로 전송된다
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  }).then(function (res) {
    return res.json();
  });
}

function fetchPosts() {
  const $list = $('#guestbook-list');

  if (!isUrlConfigured()) {
    $list.empty().append(
      $('<div class="glass-card guestbook-empty">').append(
        $('<i class="fa-solid fa-triangle-exclamation">'),
        $('<p>').text('설정 오류: guestbook.js의 APPS_SCRIPT_URL을 먼저 바꿔 주세요.')
      )
    );
    return;
  }

  $list.empty().append(
    $('<div class="glass-card guestbook-empty">').append(
      $('<i class="fa-solid fa-spinner fa-spin">'),
      $('<p>').text('방명록을 불러오는 중입니다...')
    )
  );

  fetch(APPS_SCRIPT_URL + '?action=list&_=' + Date.now())
    .then(function (res) {
      return res.json();
    })
    .then(function (result) {
      if (!result.ok) {
        throw new Error(result.message || '방명록을 불러오지 못했습니다.');
      }
      cachedPosts = Array.isArray(result.posts) ? result.posts : [];
      renderPosts(cachedPosts);
    })
    .catch(function (err) {
      $list.empty().append(
        $('<div class="glass-card guestbook-empty">').append(
          $('<i class="fa-solid fa-circle-exclamation">'),
          $('<p>').text(err.message || '방명록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
        )
      );
    });
}

function renderPosts(posts) {
  const $list = $('#guestbook-list');
  const list = Array.isArray(posts) ? posts : [];
  $('#post-total-count').text(list.length);
  $list.empty();

  if (list.length === 0) {
    $list.append(
      $('<div class="glass-card guestbook-empty">').append(
        $('<i class="fa-regular fa-comment-dots">'),
        $('<p>').text('아직 작성된 방명록이 없습니다. 첫 번째 인사를 남겨 보세요!')
      )
    );
    return;
  }

  list.forEach(function (post) {
    const isMyPost = Boolean(currentMember && currentMember.userid === String(post.userid));
    const $card = $('<article class="glass-card guestbook-card">').attr('data-post-id', post.id);

    // 방명록 작성자 헤더
    const $head = $('<div class="gb-post-header">');
    const $authorWrap = $('<div class="gb-author-wrap">').append(
      $('<span class="gb-avatar">').append($('<i class="fa-solid fa-user">')),
      $('<div class="gb-author-meta">').append(
        $('<div class="gb-author-line">').append(
          $('<span class="gb-author-name">').text(post.name),
          $('<span class="gb-author-id">').text('@' + post.userid)
        ),
        $('<time class="gb-date">').text(post.createdAt || '')
      )
    );
    $head.append($authorWrap);

    if (isMyPost) {
      const $delBtn = $('<button type="button" class="delete-btn delete-post-btn">')
        .attr('data-post-id', post.id)
        .append($('<i class="fa-regular fa-trash-can">'), $('<span>').text('삭제'));
      $head.append($delBtn);
    }

    // 방명록 본문
    const $content = $('<p class="gb-post-content">').text(post.content);

    // 댓글 영역
    const comments = Array.isArray(post.comments) ? post.comments : [];
    const $commentsWrap = $('<div class="gb-comments-wrap">');
    $commentsWrap.append(
      $('<div class="gb-comments-title">').append(
        $('<i class="fa-regular fa-comment">'),
        $('<span>').text('댓글 ' + comments.length + '개')
      )
    );

    const $commentList = $('<ul class="gb-comment-list">');
    comments.forEach(function (comment) {
      const isMyComment = Boolean(currentMember && currentMember.userid === String(comment.userid));
      const $item = $('<li class="gb-comment-item">');
      const $cTop = $('<div class="gb-comment-top">').append(
        $('<div class="gb-comment-meta">').append(
          $('<strong class="gb-comment-author">').text(comment.name),
          $('<span class="gb-comment-id">').text('@' + comment.userid),
          $('<span class="gb-comment-date">').text(comment.createdAt || '')
        )
      );

      if (isMyComment) {
        const $cDelBtn = $('<button type="button" class="delete-btn delete-comment-btn">')
          .attr('data-comment-id', comment.id)
          .append($('<i class="fa-regular fa-trash-can">'), $('<span>').text('삭제'));
        $cTop.append($cDelBtn);
      }

      const $cBody = $('<p class="gb-comment-content">').text(comment.content);
      $item.append($cTop, $cBody);
      $commentList.append($item);
    });

    $commentsWrap.append($commentList);

    // 댓글 작성 폼 (로그인한 회원에게만 표시)
    if (currentMember) {
      const $cForm = $('<form class="gb-comment-form" novalidate>').attr('data-post-id', post.id);
      const $cInput = $('<input type="text" class="form-input gb-comment-input" maxlength="300">')
        .attr('placeholder', '댓글을 입력하세요 (최대 300자)');
      const $cBtn = $('<button type="submit" class="comment-submit-btn">').text('등록');
      const $cMsg = $('<p class="gb-comment-msg" role="status" aria-live="polite"></p>');

      $cForm.append($('<div class="gb-comment-input-row">').append($cInput, $cBtn), $cMsg);
      $commentsWrap.append($cForm);
    } else {
      $commentsWrap.append(
        $('<p class="gb-comment-locked">').text('댓글을 작성하려면 상단에서 회원 로그인해 주세요.')
      );
    }

    $card.append($head, $content, $commentsWrap);
    $list.append($card);
  });
}

$(function () {
  currentMember = loadSavedMember();
  updateAuthUI();
  fetchPosts();

  // 헤더 로그아웃 버튼 클릭 시 방명록 화면도 즉시 동기화
  window.addEventListener('aboutme:auth-changed', function () {
    const latest = loadSavedMember();
    const prevId = currentMember ? currentMember.userid : '';
    const nextId = latest ? latest.userid : '';
    if (prevId !== nextId) {
      currentMember = latest;
      if (!currentMember) {
        setStatusMessage($('#post-msg'), '', '');
      }
      updateAuthUI();
    }
  });

  // 글자 수 카운터
  $('#post-content').on('input', function () {
    $('#post-char-count').text($(this).val().length + ' / 500');
  });

  // 새로고침 버튼
  $('#refresh-btn').on('click', function () {
    fetchPosts();
  });

  // 회원 로그인 (아이디 + 비밀번호 확인)
  $('#login-form').on('submit', function (e) {
    e.preventDefault();

    const $msg = $('#auth-msg');
    if (!isUrlConfigured()) {
      setStatusMessage($msg, '설정 오류: guestbook.js의 APPS_SCRIPT_URL을 먼저 바꾸세요.', 'error');
      return;
    }

    const userid = $('#login-userid').val().trim();
    const password = $('#login-password').val();

    if (!userid || !password) {
      setStatusMessage($msg, '아이디와 비밀번호를 모두 입력해 주세요.', 'error');
      return;
    }

    $('#login-btn').prop('disabled', true);
    setStatusMessage($msg, '회원 정보를 확인하는 중입니다...', 'loading');

    postToServer({ action: 'login', userid: userid, password: password })
      .then(function (result) {
        if (!result.ok || !result.member) {
          setStatusMessage($msg, result.message || '로그인에 실패했습니다.', 'error');
          return;
        }
        saveMember({
          userid: result.member.userid,
          name: result.member.name,
          password: password
        });
        setStatusMessage($msg, '', '');
        $('#login-form')[0].reset();
        updateAuthUI();
      })
      .catch(function () {
        setStatusMessage($msg, '서버와 통신하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'error');
      })
      .finally(function () {
        $('#login-btn').prop('disabled', false);
      });
  });

  // 로그아웃
  $('#logout-btn').on('click', function () {
    saveMember(null);
    setStatusMessage($('#post-msg'), '', '');
    updateAuthUI();
  });

  // 방명록 작성
  $('#post-form').on('submit', function (e) {
    e.preventDefault();

    const $msg = $('#post-msg');
    if (!currentMember) {
      setStatusMessage($msg, '회원 로그인 후 작성할 수 있습니다.', 'error');
      return;
    }

    const content = $('#post-content').val().trim();
    if (!content) {
      setStatusMessage($msg, '방명록 내용을 입력해 주세요.', 'error');
      $('#post-content').trigger('focus');
      return;
    }

    $('#post-submit-btn').prop('disabled', true);
    setStatusMessage($msg, '방명록을 저장하는 중입니다...', 'loading');

    postToServer({
      action: 'addPost',
      userid: currentMember.userid,
      password: currentMember.password,
      content: content
    })
      .then(function (result) {
        if (!result.ok) {
          setStatusMessage($msg, result.message || '등록에 실패했습니다.', 'error');
          return;
        }
        $('#post-content').val('');
        $('#post-char-count').text('0 / 500');
        setStatusMessage($msg, result.message || '방명록이 등록되었습니다.', 'success');
        fetchPosts();
      })
      .catch(function () {
        setStatusMessage($msg, '저장 중 오류가 발생했습니다. 새로고침 후 확인해 주세요.', 'error');
      })
      .finally(function () {
        $('#post-submit-btn').prop('disabled', false);
      });
  });

  // 방명록 삭제 (본인 글만 가능)
  $('#guestbook-list').on('click', '.delete-post-btn', function () {
    if (!currentMember) return;
    const postId = $(this).attr('data-post-id');
    if (!confirm('이 방명록과 달린 댓글을 모두 삭제할까요?')) return;

    const $btn = $(this).prop('disabled', true);

    postToServer({
      action: 'deletePost',
      userid: currentMember.userid,
      password: currentMember.password,
      postId: postId
    })
      .then(function (result) {
        if (!result.ok) {
          alert(result.message || '삭제하지 못했습니다.');
          return;
        }
        fetchPosts();
      })
      .catch(function () {
        alert('삭제 중 오류가 발생했습니다. 새로고침 후 확인해 주세요.');
      })
      .finally(function () {
        $btn.prop('disabled', false);
      });
  });

  // 댓글 작성
  $('#guestbook-list').on('submit', '.gb-comment-form', function (e) {
    e.preventDefault();
    if (!currentMember) return;

    const $form = $(this);
    const postId = $form.attr('data-post-id');
    const $input = $form.find('.gb-comment-input');
    const $btn = $form.find('.comment-submit-btn');
    const $msg = $form.find('.gb-comment-msg');
    const content = $input.val().trim();

    if (!content) {
      $msg.text('댓글 내용을 입력해 주세요.');
      $input.trigger('focus');
      return;
    }

    $btn.prop('disabled', true);
    $msg.text('댓글 등록 중...');

    postToServer({
      action: 'addComment',
      userid: currentMember.userid,
      password: currentMember.password,
      postId: postId,
      content: content
    })
      .then(function (result) {
        if (!result.ok) {
          $msg.text(result.message || '댓글 등록에 실패했습니다.');
          return;
        }
        $input.val('');
        $msg.text('');
        fetchPosts();
      })
      .catch(function () {
        $msg.text('댓글 등록 중 오류가 발생했습니다.');
      })
      .finally(function () {
        $btn.prop('disabled', false);
      });
  });

  // 댓글 삭제 (본인 댓글만 가능)
  $('#guestbook-list').on('click', '.delete-comment-btn', function () {
    if (!currentMember) return;
    const commentId = $(this).attr('data-comment-id');
    if (!confirm('이 댓글을 삭제할까요?')) return;

    const $btn = $(this).prop('disabled', true);

    postToServer({
      action: 'deleteComment',
      userid: currentMember.userid,
      password: currentMember.password,
      commentId: commentId
    })
      .then(function (result) {
        if (!result.ok) {
          alert(result.message || '댓글을 삭제하지 못했습니다.');
          return;
        }
        fetchPosts();
      })
      .catch(function () {
        alert('댓글 삭제 중 오류가 발생했습니다. 새로고침 후 확인해 주세요.');
      })
      .finally(function () {
        $btn.prop('disabled', false);
      });
  });
});