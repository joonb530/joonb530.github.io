document.addEventListener('DOMContentLoaded', () => {
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  const mobileLinks = document.querySelectorAll('.mobile-link');
  const copyEmailBtn = document.getElementById('copyEmailBtn');
  const emailText = document.getElementById('emailText');
  const copyFeedback = document.getElementById('copyFeedback');
  const copyIcon = document.getElementById('copyIcon');

  // 모바일 메뉴 열기/닫기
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

  // 이메일 복사 기능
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
