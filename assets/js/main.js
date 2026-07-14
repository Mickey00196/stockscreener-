(function () {
  // FAQ accordion
  document.querySelectorAll('.faq-item').forEach(function (item) {
    const btn = item.querySelector('.faq-q');
    const answer = item.querySelector('.faq-a');
    btn.addEventListener('click', function () {
      const isOpen = item.getAttribute('data-open') === 'true';
      document.querySelectorAll('.faq-item[data-open="true"]').forEach(function (open) {
        if (open !== item) {
          open.setAttribute('data-open', 'false');
          open.querySelector('.faq-a').style.maxHeight = null;
        }
      });
      item.setAttribute('data-open', String(!isOpen));
      answer.style.maxHeight = !isOpen ? answer.scrollHeight + 'px' : null;
    });
  });
})();
