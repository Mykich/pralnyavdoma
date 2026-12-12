// Пральня Вдома: шапка, мобільне меню, модальні вікна, мобільна панель замовлення.
(function () {
    var header = document.querySelector('.header');
    var burger = document.getElementById('burger');
    var nav = document.getElementById('nav');
    var bar = document.querySelector('.mobile-bar');
    var hero = document.querySelector('.hero');
    var openModal = null;
    var lastFocus = null;

    function lockScroll() {
        var locked = (nav && nav.classList.contains('is-open')) || openModal;
        document.body.classList.toggle('no-scroll', !!locked);
    }

    // Шапка з тонкою лінією після прокрутки + мобільна панель після першого екрана
    function onScroll() {
        var y = window.scrollY;
        if (header) header.classList.toggle('is-scrolled', y > 10);
        if (bar && hero) bar.classList.toggle('is-visible', y > hero.offsetHeight * 0.6);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Мобільне меню
    function setMenu(open) {
        if (!nav || !burger) return;
        nav.classList.toggle('is-open', open);
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
        burger.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
        lockScroll();
    }
    if (burger) burger.addEventListener('click', function () {
        setMenu(!nav.classList.contains('is-open'));
    });
    if (nav) nav.addEventListener('click', function (e) {
        if (e.target.closest('a')) setMenu(false);
    });

    // Лого в шапці — на самий верх сторінки. Шапка «липка», тому звичайне посилання #top
    // нікуди не прокручувало: браузер вважав, що шапка вже на екрані (2026-12-07).
    var brandLink = document.querySelector('.header .brand');
    if (brandLink) brandLink.addEventListener('click', function (e) {
        e.preventDefault();
        if (nav && nav.classList.contains('is-open')) setMenu(false);
        var smooth = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    });

    // Модальні вікна: будь-який елемент з data-modal="id"
    function closeModal() {
        if (!openModal) return;
        openModal.hidden = true;
        openModal = null;
        openSection = null;
        lockScroll();
        if (lastFocus) lastFocus.focus();
    }
    function showModal(id, trigger) {
        var m = document.getElementById(id);
        if (!m) return;
        if (openModal) { openModal.hidden = true; } else { lastFocus = trigger || document.activeElement; }
        setMenu(false);
        m.hidden = false;
        openModal = m;
        lockScroll();
        // preventScroll: інакше мобільний Safari після фокусу на хрестику повертав вікно на початок
        var close = m.querySelector('.modal__close');
        if (close) { try { close.focus({ preventScroll: true }); } catch (err) { close.focus(); } }
        // data-modal-section="textile" — одразу прокрутити прайс до потрібного розділу.
        // Повторюємо після відмалювання і коли прайс оновився з API (js/prices.js перебудовує таблицю).
        openSection = (trigger && trigger.getAttribute && trigger.getAttribute('data-modal-section')) || null;
        openedAt = Date.now();
        scrollToSection();
        if (window.requestAnimationFrame) requestAnimationFrame(scrollToSection);
        setTimeout(scrollToSection, 150);
    }
    var openSection = null;
    var openedAt = 0;
    function scrollToSection() {
        if (!openModal) return;
        var box = openModal.querySelector('.modal__content');
        if (!box) return;
        var row = openSection && openModal.querySelector('[data-section="' + openSection + '"]');
        box.scrollTop = row ? row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 12 : 0;
    }
    document.addEventListener('prices:loaded', function () {
        // лише якщо клієнт ще не почав гортати сам (перші 3 секунди)
        if (openSection && Date.now() - openedAt < 3000) setTimeout(scrollToSection, 0);
    });
    document.addEventListener('click', function (e) {
        var t = e.target.closest('[data-modal]');
        if (t) { e.preventDefault(); showModal(t.getAttribute('data-modal'), t); return; }
        if (e.target.classList.contains('modal') || e.target.closest('.modal__close')) closeModal();
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            if (openModal) closeModal();
            else if (nav && nav.classList.contains('is-open')) setMenu(false);
        }
    });
}());
