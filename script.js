document.addEventListener('DOMContentLoaded', () => {
  const SESSION_KEY = 'aboutme_guestbook_member';
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  const mobileLinks = document.querySelectorAll('.mobile-link');
  const copyEmailBtn = document.getElementById('copyEmailBtn');
  const emailText = document.getElementById('emailText');
  const copyFeedback = document.getElementById('copyFeedback');
  const copyIcon = document.getElementById('copyIcon');

  // ==================== 공통 헤더 로그인 상태 동기화 ====================
  function getStoredMember() {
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

  function updateHeaderAuthUI() {
    const member = getStoredMember();
    const guestEls = document.querySelectorAll('.auth-guest-only');
    const memberEls = document.querySelectorAll('.auth-member-only');
    const nameEls = document.querySelectorAll('.nav-user-name');

    if (member) {
      guestEls.forEach((el) => el.classList.add('is-hidden'));
      memberEls.forEach((el) => el.classList.remove('is-hidden'));
      nameEls.forEach((el) => {
        el.textContent = member.name;
      });
    } else {
      guestEls.forEach((el) => el.classList.remove('is-hidden'));
      memberEls.forEach((el) => el.classList.add('is-hidden'));
      nameEls.forEach((el) => {
        el.textContent = '';
      });
    }
  }

  document.querySelectorAll('.nav-logout-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sessionStorage.removeItem(SESSION_KEY);
      updateHeaderAuthUI();
      window.dispatchEvent(new Event('aboutme:auth-changed'));
      if (mobileMenu) {
        mobileMenu.classList.remove('is-open');
        if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  });

  window.addEventListener('aboutme:auth-changed', updateHeaderAuthUI);
  updateHeaderAuthUI();

  // ==================== 모바일 메뉴 열기/닫기 ====================
  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => {
      const isOpen = mobileMenu.classList.toggle('is-open');
      mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
    });

    mobileLinks.forEach((link) => {
      link.addEventListener('click', () => {
        mobileMenu.classList.remove('is-open');
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // ==================== 이메일 복사 기능 ====================
  let feedbackTimer = null;

  function copyEmail() {
    if (!emailText || !copyFeedback || !copyIcon) return;

    const email = emailText.textContent.trim();

    navigator.clipboard
      .writeText(email)
      .then(() => {
        copyFeedback.textContent = '이메일 주소가 복사되었습니다!';
        copyIcon.className = 'fa-solid fa-check copy-icon is-copied';

        if (feedbackTimer) clearTimeout(feedbackTimer);
        feedbackTimer = setTimeout(() => {
          copyFeedback.textContent = '';
          copyIcon.className = 'fa-regular fa-copy copy-icon';
        }, 2000);
      })
      .catch(() => {
        copyFeedback.textContent = '이메일을 직접 드래그해서 복사해 주세요.';
      });
  }

  if (copyEmailBtn) {
    copyEmailBtn.addEventListener('click', copyEmail);
  }
});