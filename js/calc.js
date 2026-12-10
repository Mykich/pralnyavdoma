// Калькулятор замовлення: клієнт обирає речі та бачить орієнтовну суму.
// Ціни — з API (подія prices:loaded з js/prices.js), до відповіді — статична копія js/prices-data.js.
// Знижка Pralnya Club не застосовується автоматично (залежить від суми попередніх замовлень) — лише показуємо, скільки вона дасть.
// Ательє не рахуємо: вартість погоджує майстер після огляду, без знижки Club.
(function () {
    var root = document.getElementById('calc');
    if (!root) return;
    var EXCLUDE = { atelier: true };

    var tabsEl = root.querySelector('[data-calc-tabs]');
    var listEl = root.querySelector('[data-calc-list]');
    var pickedEl = root.querySelector('[data-calc-picked]');
    var totalEl = root.querySelector('[data-calc-total]');
    var clubEl = root.querySelector('[data-calc-club]');
    var zoneEl = root.querySelector('[data-calc-zone]');
    var deliveryEl = root.querySelector('[data-calc-delivery]');
    var resetBtn = root.querySelector('[data-calc-reset]');

    var data = null;
    var byId = {};
    var qty = {};          // id -> кількість
    var active = null;     // ключ активного розділу

    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function money(n) {
        return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₴';
    }
    function unitLabel(i) { return i.unit && i.unit !== 'шт' ? ' / ' + i.unit : ''; }

    function setData(d) {
        if (!d || !d.items || !d.sections) return;
        data = d;
        byId = {};
        d.items.forEach(function (i) { byId[i.id] = i; });
        Object.keys(qty).forEach(function (id) { if (!byId[id]) delete qty[id]; });
        var keys = sections().map(function (s) { return s.key; });
        if (!active || keys.indexOf(active) < 0) active = keys[0];
        renderTabs();
        renderList();
        renderZones();
        renderSummary();
    }
    function sections() {
        return data.sections.filter(function (s) {
            return !EXCLUDE[s.key] && data.items.some(function (i) { return i.section === s.key; });
        });
    }

    function renderTabs() {
        tabsEl.innerHTML = sections().map(function (s) {
            var on = s.key === active;
            var n = Object.keys(qty).filter(function (id) { return byId[id].section === s.key; }).length;
            return '<button type="button" role="tab" class="calc__tab' + (on ? ' is-active' : '') + '" aria-selected="' + on + '" data-key="' + esc(s.key) + '">' + esc(s.title) + (n ? '<b aria-label="обрано позицій: ' + n + '">' + n + '</b>' : '') + '</button>';
        }).join('');
    }
    function renderList() {
        listEl.innerHTML = data.items.filter(function (i) { return i.section === active; }).map(function (i) {
            var q = qty[i.id] || 0;
            return '<li class="calc__row' + (q ? ' is-picked' : '') + '">' +
                '<span class="calc__name">' + esc(i.name) + '<small>' + i.price + ' ₴' + esc(unitLabel(i)) + '</small></span>' +
                '<span class="calc__stepper">' +
                '<button type="button" class="calc__btn" data-id="' + i.id + '" data-d="-1" aria-label="Менше: ' + esc(i.name) + '"' + (q ? '' : ' disabled') + '>−</button>' +
                '<output class="calc__qty" aria-live="polite">' + q + (i.unit && i.unit !== 'шт' ? '<small>' + esc(i.unit) + '</small>' : '') + '</output>' +
                '<button type="button" class="calc__btn" data-id="' + i.id + '" data-d="1" aria-label="Більше: ' + esc(i.name) + '">+</button>' +
                '</span></li>';
        }).join('');
    }
    function renderZones() {
        var zones = (data.delivery && data.delivery.zones) || [];
        var cur = zoneEl.value;
        zoneEl.innerHTML = zones.map(function (z, n) {
            return '<option value="' + n + '">' + esc(z.name) + '</option>';
        }).join('');
        if (cur && zones[cur]) zoneEl.value = cur;
        zoneEl.closest('.calc__zone').hidden = !zones.length;
    }

    function subtotal() {
        return Object.keys(qty).reduce(function (sum, id) { return sum + byId[id].price * qty[id]; }, 0);
    }
    function renderSummary() {
        var ids = Object.keys(qty);
        var sum = subtotal();
        pickedEl.innerHTML = ids.length ? ids.map(function (id) {
            var i = byId[id];
            var u = i.unit && i.unit !== 'шт' ? ' ' + i.unit : ' шт';
            return '<li><span>' + esc(i.name) + ' × ' + qty[id] + esc(u) + '</span><span>' + money(i.price * qty[id]) + '</span></li>';
        }).join('') : '<li class="calc__empty">Оберіть речі ліворуч — сума з’явиться тут.</li>';
        totalEl.textContent = money(sum);
        resetBtn.hidden = !ids.length;

        var club = (data.club || []).slice().sort(function (a, b) { return a.discount - b.discount; });
        clubEl.innerHTML = sum && club.length
            ? 'Для учасників Pralnya Club: ' + club.map(function (c) {
                return '<strong>' + money(sum * (100 - c.discount) / 100) + '</strong> зі знижкою ' + c.discount + '%';
            }).join(' або ') + '.'
            : '';
        clubEl.hidden = !clubEl.innerHTML;

        var d = data.delivery;
        var z = d && d.zones && d.zones[zoneEl.value];
        var txt = '';
        if (z) {
            if (!z.price) txt = 'Забір і доставка — безкоштовно.';
            else {
                var way = d.price_is_one_way ? ' в один бік' : '';
                if (z.free_from && sum >= z.free_from) txt = 'Забір і доставка — безкоштовно (замовлення від ' + money(z.free_from) + ').';
                else {
                    txt = 'Доставка — ' + money(z.price) + way + '.';
                    if (z.free_from) txt += ' Безкоштовно від ' + money(z.free_from) + (sum ? ', залишилось ' + money(z.free_from - sum) : '') + '.';
                }
                if (d.min_order_outside && sum && sum < d.min_order_outside) txt += ' Мінімальне замовлення з доставкою за межі ЖК — ' + money(d.min_order_outside) + '.';
            }
        }
        deliveryEl.textContent = txt;
    }

    tabsEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-key]');
        if (!b) return;
        active = b.getAttribute('data-key');
        renderTabs();
        renderList();
    });
    listEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-id]');
        if (!b) return;
        var id = b.getAttribute('data-id');
        var q = Math.max(0, Math.min(99, (qty[id] || 0) + Number(b.getAttribute('data-d'))));
        if (q) qty[id] = q; else delete qty[id];
        renderTabs();
        renderList();
        renderSummary();
        // фокус лишається на тій самій кнопці після перемальовування
        var again = listEl.querySelector('[data-id="' + id + '"][data-d="' + b.getAttribute('data-d') + '"]');
        if (again && !again.disabled) again.focus();
        else if (again) listEl.querySelector('[data-id="' + id + '"][data-d="1"]').focus();
    });
    zoneEl.addEventListener('change', renderSummary);
    resetBtn.addEventListener('click', function () { qty = {}; renderTabs(); renderList(); renderSummary(); });

    setData(window.PRICES_FALLBACK);
    document.addEventListener('prices:loaded', function (e) { setData(e.detail); });
}());
