/* QuickBite Campus — Full Menu page logic (filters, search, sort, cart, Express JSON/MongoDB API sync & External API banner) */
(function() {
    'use strict';
    var CART_KEY = 'quickbite_cart';
    var cards = Array.prototype.slice.call(document.querySelectorAll('.dish'));
    var sections = Array.prototype.slice.call(document.querySelectorAll('.menu-section'));
    var state = { cat: 'all', diet: 'all', q: '', sort: 'order' };

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function(c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    /* ---------- filtering + sorting ---------- */
    function apply() {
        cards = Array.prototype.slice.call(document.querySelectorAll('.dish'));
        var visibleTotal = 0;
        sections.forEach(function(sec) {
            var grid = sec.querySelector('.dish-grid');
            var shown = 0;
            var list = Array.prototype.slice.call(grid.children);
            list.sort(function(a, b) {
                var A = +a.dataset[state.sort === 'order' ? 'order' : state.sort.indexOf('price') === 0 ? 'price' : 'prep'];
                var B = +b.dataset[state.sort === 'order' ? 'order' : state.sort.indexOf('price') === 0 ? 'price' : 'prep'];
                return state.sort === 'price-desc' ? B - A : A - B;
            }).forEach(function(c) { grid.appendChild(c); });
            list.forEach(function(c) {
                var dietOk = state.diet === 'all' || (state.diet === 'chef' ? c.dataset.tag === 'chef-special' : c.dataset.diet === state.diet);
                var ok = dietOk &&
                    (!state.q || c.dataset.name.toLowerCase().indexOf(state.q) !== -1);
                c.hidden = !ok;
                if (ok) shown++;
            });
            var catOk = state.cat === 'all' || state.cat === sec.dataset.cat;
            sec.hidden = !catOk || shown === 0;
            sec.querySelector('.section-count').textContent = shown + (shown === 1 ? ' Option' : ' Options');
            if (!sec.hidden) visibleTotal += shown;
        });
        document.getElementById('noResults').hidden = visibleTotal !== 0;
    }

    document.getElementById('chips').addEventListener('click', function(e) {
        var b = e.target.closest('.chip');
        if (!b) return;
        document.querySelectorAll('.chip').forEach(function(c) {
            var on = c === b;
            c.classList.toggle('active', on);
            c.setAttribute('aria-pressed', on);
        });
        state.cat = b.dataset.cat;
        apply();
    });
    document.querySelector('.diet-toggle').addEventListener('click', function(e) {
        var b = e.target.closest('.diet-btn');
        if (!b) return;
        document.querySelectorAll('.diet-btn').forEach(function(c) {
            var on = c === b;
            c.classList.toggle('active', on);
            c.setAttribute('aria-pressed', on);
        });
        state.diet = b.dataset.diet;
        apply();
    });
    var s1 = document.getElementById('search'),
        s2 = document.getElementById('hsearch');

    function onSearch(e) {
        state.q = e.target.value.trim().toLowerCase();
        s1.value = s2.value = e.target.value;
        apply();
    }
    s1.addEventListener('input', onSearch);
    s2.addEventListener('input', onSearch);
    document.getElementById('changeSlot').addEventListener('click', function() { alert('Next available slot: 12:30 PM – 12:45 PM at Counter #02.'); });
    document.getElementById('reserveNow').addEventListener('click', function() { alert('Slot 12:15 PM – 12:30 PM reserved for your active session!'); });
    document.getElementById('sort').addEventListener('change', function(e) {
        state.sort = e.target.value;
        apply();
    });

    /* ---------- cart ---------- */
    function setQty(card, qty) {
        qty = Math.max(0, Math.min(20, qty));
        card.dataset.qty = qty;
        card.classList.toggle('in-cart', qty > 0);
        card.querySelector('.step-qty').textContent = Math.max(qty, 1);
        refresh();
    }

    function refresh() {
        cards = Array.prototype.slice.call(document.querySelectorAll('.dish'));
        var count = 0,
            total = 0,
            items = [];
        cards.forEach(function(c) {
            var q = +c.dataset.qty;
            if (q > 0) {
                var imgEl = c.querySelector('img');
                var descEl = c.querySelector('.dish-desc');
                count += q;
                total += q * +c.dataset.price;
                items.push({
                    id: c.dataset.id,
                    name: c.dataset.name,
                    price: +c.dataset.price,
                    qty: q,
                    type: c.dataset.diet || 'veg',
                    image: imgEl ? imgEl.getAttribute('src') : 'images/veg-momos.jpg',
                    desc: descEl ? descEl.textContent.trim() : ''
                });
            }
        });
        var word = count === 1 ? 'item' : 'items';
        document.getElementById('cartCount').textContent = count ? count + ' ' + word + ' in your cart' : 'Your cart is empty';
        document.getElementById('cartSub').textContent = count ? 'Ready for pickup at Counter #02 · Total ₹' + total : 'Add dishes to pre-order';
        document.getElementById('cartBtn').innerHTML = 'View Your Cart (' + count + ' ' + word + ') &rarr;';
        try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch (e) {}
    }

    document.addEventListener('click', function(e) {
        var card = e.target.closest('.dish');
        if (!card) return;
        var q = +card.dataset.qty;
        if (e.target.closest('.add-btn')) setQty(card, 1);
        else if (e.target.closest('.step-plus')) setQty(card, q + 1);
        else if (e.target.closest('.step-minus')) setQty(card, q - 1);
    });

    /* ---------- Sync Custom Dishes from Backend (/api/menu — MongoDB & data/menu.json) ---------- */
    function loadBackendMenu() {
        if (!window.fetch) return;
        fetch('http://localhost:3000/api/menu')
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(data) {
                if (!data || !Array.isArray(data.items)) return;
                data.items.forEach(function(item) {
                    var existing = document.querySelector('.dish[data-id="' + item.id + '"]');
                    if (existing) {
                        // Update price or name if modified via MongoDB/JSON PUT API
                        existing.dataset.price = item.price;
                        existing.dataset.name = item.name;
                        var pEl = existing.querySelector('.price');
                        if (pEl) pEl.textContent = '₹' + item.price;
                        var nEl = existing.querySelector('.dish-name');
                        if (nEl) nEl.textContent = item.name;
                        return;
                    }
                    // Render newly added dish into matching category section
                    var sec = document.querySelector('.menu-section[data-cat="' + (item.category || 'snacks') + '"]') || sections[0];
                    if (!sec) return;
                    var grid = sec.querySelector('.dish-grid');
                    var art = document.createElement('article');
                    art.className = 'dish';
                    art.dataset.id = item.id;
                    art.dataset.name = item.name;
                    art.dataset.diet = item.diet || 'veg';
                    art.dataset.tag = item.tag || '';
                    art.dataset.price = item.price;
                    art.dataset.prep = item.prep || 5;
                    art.dataset.order = 99;
                    art.dataset.qty = 0;
                    var isNonVeg = item.diet === 'nonveg';
                    art.innerHTML =
                        '<div class="dish-media">' +
                            '<img src="' + esc(item.image || 'images/veg-momos.jpg') + '" alt="' + esc(item.name) + '" loading="lazy" width="600" height="435" onerror="this.classList.add(\'img-missing\')">' +
                            '<span class="diet ' + (isNonVeg ? 'diet-nonveg' : 'diet-veg') + '" role="img" aria-label="' + (isNonVeg ? 'Non-vegetarian' : 'Vegetarian') + '"><i></i></span>' +
                            (item.tag ? '<span class="tag">' + esc(item.tag) + '</span>' : '') +
                            '<span class="prep">' + esc(item.prep || 5) + ' min prep</span>' +
                        '</div>' +
                        '<div class="dish-body">' +
                            '<h3 class="dish-name">' + esc(item.name) + '</h3>' +
                            '<p class="dish-desc">' + esc(item.desc || 'Freshly prepared campus dish.') + '</p>' +
                            '<div class="dish-foot">' +
                                '<div class="price-block"><span class="price-label">Campus Price</span><span class="price">₹' + esc(item.price) + '</span></div>' +
                                '<button type="button" class="add-btn">+ Add</button>' +
                                '<div class="stepper"><button type="button" class="step-minus">&minus;</button><span class="step-qty">1</span><button type="button" class="step-plus">+</button></div>' +
                            '</div>' +
                        '</div>';
                    grid.appendChild(art);
                });
                apply();
                refresh();
            })
            .catch(function() {});
    }

    // restore saved cart, otherwise keep the design's preselected items
    try {
        var saved = JSON.parse(localStorage.getItem(CART_KEY));
        if (Array.isArray(saved) && saved.length) {
            cards.forEach(function(c) { c.dataset.qty = 0; c.classList.remove('in-cart'); });
            saved.forEach(function(it) {
                var c = document.querySelector('.dish[data-id="' + it.id + '"]');
                if (c) {
                    c.dataset.qty = it.qty;
                    c.classList.add('in-cart');
                    c.querySelector('.step-qty').textContent = it.qty;
                }
            });
        }
    } catch (e) {}
    refresh();
    apply();
    loadBackendMenu();

    // hide broken dish photos' alt text flash: keep the grey placeholder
    document.querySelectorAll('.dish-media img').forEach(function(img) {
        img.addEventListener('error', function() { img.classList.add('img-missing'); });
    });
})();

/* show the signed-in student's initials in the header */
try {
    var s = JSON.parse(localStorage.getItem('quickbite_session') || sessionStorage.getItem('quickbite_session'));
    if (s && s.user) {
        var p = s.user.fullName.trim().split(/\s+/),
            a = document.querySelector('.header-avatar');
        a.textContent = (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
        a.href = 'index.html';
        a.title = s.user.fullName;
    }
} catch (e) {}
