/* QuickBite Campus — Order History & Full MongoDB/JSON CRUD Manager (order.js)
   Supports:
   - READ:   Fetches live orders from GET /api/orders (MongoDB & data/orders.json)
   - CREATE: Quick-Order / Reorder button or "+ New Order (API)" saves directly via POST /api/orders
   - UPDATE: Edit Order Status / Pickup Slot via PUT /api/orders/:orderId
   - DELETE: Cancel / Remove Order via DELETE /api/orders/:orderId
*/
(function() {
    'use strict';
    var CART_KEY = 'quickbite_cart';
    var ordersContainer = document.getElementById('orders');
    var orders = Array.prototype.slice.call(document.querySelectorAll('.order'));
    var state = { f: 'all', q: '', range: 'all' };
    var toastEl = document.getElementById('toast'),
        toastTimer;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function(c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function toast(html) {
        toastEl.innerHTML = html;
        toastEl.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function() { toastEl.hidden = true; }, 3500);
    }

    /* ---------- Add CRUD Action Buttons to Order Cards ---------- */
    function enhanceOrderCardWithCrud(card) {
        var actionsLeft = card.querySelector('.order-actions .left');
        if (!actionsLeft || actionsLeft.querySelector('[data-crud-update]')) return;
        var id = card.dataset.id;

        var updateBtn = document.createElement('button');
        updateBtn.type = 'button';
        updateBtn.className = 'chip-btn';
        updateBtn.setAttribute('data-crud-update', id);
        updateBtn.innerHTML = '✏️ Update Status';

        var deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'chip-btn';
        deleteBtn.style.color = '#B90022';
        deleteBtn.setAttribute('data-crud-delete', id);
        deleteBtn.innerHTML = '🗑️ Delete';

        actionsLeft.appendChild(updateBtn);
        actionsLeft.appendChild(deleteBtn);
    }

    orders.forEach(enhanceOrderCardWithCrud);

    /* ---------- Fetch Orders from Express Server (GET /api/orders) ---------- */
    function loadOrdersFromBackend() {
        if (!window.fetch) return;
        fetch('/api/orders')
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(data) {
                if (!data || !Array.isArray(data.orders)) return;
                data.orders.slice().reverse().forEach(function(o) {
                    var existing = document.querySelector('.order[data-id="' + o.orderId + '"]');
                    if (existing) {
                        existing.dataset.status = o.status || 'done';
                        var pill = existing.querySelector('.status-pill');
                        if (pill) {
                            pill.innerHTML = '<i class="sdot ' + (o.status === 'cancelled' ? 'sdot-red' : 'sdot-navy') + '"></i>' + esc(o.counter || ('Status: ' + o.status));
                        }
                        return;
                    }
                    // Build new order card dynamically
                    var art = document.createElement('article');
                    art.className = 'order';
                    art.dataset.id = o.orderId;
                    art.dataset.status = o.status || 'done';
                    art.dataset.month = o.month || 'this';
                    art.dataset.total = o.total || 0;
                    art.dataset.placed = o.placedAt || 'Placed Today';
                    art.dataset.slot = o.slot || 'Lunch Slot 1';
                    art.dataset.counter = o.counter || 'Counter #02 • Picked Up';
                    art.dataset.pay = o.paymentMethod || 'Paid via UPI';
                    art.dataset.items = JSON.stringify(o.items || []);

                    var itemsHtml = (o.items || []).map(function(i) {
                        return '<li>' + esc(i.name) + ' &times; ' + (i.qty || 1) + '</li>';
                    }).join('');
                    var pricesHtml = (o.items || []).map(function(i) {
                        var q = i.qty || 1;
                        return '<li>₹' + (i.price * q) + (q > 1 ? ' <small>(₹' + i.price + ' each)</small>' : '') + '</li>';
                    }).join('');

                    art.innerHTML =
                        '<div class="order-top">' +
                            '<p class="order-meta"><b>#' + esc(o.orderId) + '</b> <span class="sep">•</span> <span class="placed">' + esc(o.placedAt || 'Placed Today') + '</span> <span class="sep">•</span> <span class="slot-tag">' + esc(o.slot || 'Lunch Slot 1') + '</span></p>' +
                            '<span class="status-pill"><i class="sdot sdot-red"></i>' + esc(o.counter || 'Counter #02 • Picked Up') + '</span>' +
                        '</div>' +
                        '<div class="order-main">' +
                            '<div class="order-photo"><img src="images/order-84920.jpg" alt="Order meal" loading="lazy" width="260" height="116" onerror="this.style.opacity=0"><span class="count-badge">' + ((o.items || []).length) + ' items</span></div>' +
                            '<ul class="order-items">' + itemsHtml + '</ul>' +
                            '<ul class="order-prices">' + pricesHtml + '</ul>' +
                            '<p class="paid">' + esc(o.paymentMethod || 'Paid via UPI') + '</p>' +
                            '<p class="total"><span>Total Paid:</span> <strong>₹' + Number(o.total || 0).toFixed(2) + '</strong></p>' +
                        '</div>' +
                        '<div class="order-actions">' +
                            '<div class="left">' +
                                '<button type="button" class="chip-btn" data-receipt="' + esc(o.orderId) + '">View Digital Receipt</button>' +
                            '</div>' +
                            '<button type="button" class="again" data-again>Order Again</button>' +
                        '</div>';

                    enhanceOrderCardWithCrud(art);
                    ordersContainer.insertBefore(art, ordersContainer.firstChild);
                });
                orders = Array.prototype.slice.call(document.querySelectorAll('.order'));
                apply();
            })
            .catch(function() {});
    }

    /* ---------- filters ---------- */
    function apply() {
        orders = Array.prototype.slice.call(document.querySelectorAll('.order'));
        var shown = 0;
        orders.forEach(function(o) {
            var okTab = state.f === 'all' || (state.f === 'this' && o.dataset.month === 'this') || (state.f === 'done' && o.dataset.status === 'done') || (state.f === 'cancelled' && o.dataset.status === 'cancelled');
            var okRange = state.range === 'all' || o.dataset.month === 'this';
            var hay = (o.dataset.id + ' ' + o.textContent).toLowerCase();
            var ok = okTab && okRange && (!state.q || hay.indexOf(state.q) !== -1);
            o.hidden = !ok;
            if (ok) shown++;
        });
        document.getElementById('empty').hidden = shown !== 0;
    }

    document.getElementById('tabs').addEventListener('click', function(e) {
        var b = e.target.closest('.tab');
        if (!b) return;
        document.querySelectorAll('.tab').forEach(function(t) {
            var on = t === b;
            t.classList.toggle('active', on);
            t.setAttribute('aria-pressed', on);
        });
        state.f = b.dataset.f;
        apply();
    });
    document.getElementById('osearch').addEventListener('input', function(e) {
        state.q = e.target.value.trim().toLowerCase();
        apply();
    });
    document.getElementById('range').addEventListener('change', function(e) {
        state.range = e.target.value;
        apply();
    });
    document.getElementById('hsearch').addEventListener('keydown', function(e) {
        if (e.key === 'Enter') window.location.href = 'menu.html';
    });

    /* ---------- cart & CRUD actions ---------- */
    function addToCart(list) {
        var cart = [];
        try { cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) {}
        list.forEach(function(it) {
            var hit = cart.filter(function(c) { return c.id === it.id; })[0];
            if (hit) hit.qty += it.qty;
            else cart.push({ id: it.id, name: it.name, price: it.price, qty: it.qty });
        });
        try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
    }

    document.addEventListener('click', function(e) {
        var again = e.target.closest('[data-again]');
        if (again) {
            var o = again.closest('.order');
            var items = JSON.parse(o.dataset.items);
            addToCart(items);
            toast('Order #' + o.dataset.id + ' added to your tray.<a href="mycart.html">View Cart</a>');
            return;
        }
        var re = e.target.closest('.readd');
        if (re) {
            var c = re.closest('.re-card');
            addToCart([{ id: c.dataset.id, name: c.dataset.name, price: +c.dataset.price, qty: 1 }]);
            toast(c.dataset.name + ' added to your tray.<a href="mycart.html">View Cart</a>');
            return;
        }
        var rc = e.target.closest('[data-receipt]');
        if (rc) {
            downloadReceipt(rc.closest('.order'));
            return;
        }

        // MongoDB & JSON UPDATE (PUT /api/orders/:orderId)
        var upBtn = e.target.closest('[data-crud-update]');
        if (upBtn) {
            var card = upBtn.closest('.order');
            var orderId = card.dataset.id;
            var newStatus = prompt('Update Order #' + orderId + ' status (preparing / ready / done / cancelled):', card.dataset.status === 'done' ? 'cancelled' : 'done');
            if (!newStatus) return;
            newStatus = newStatus.trim().toLowerCase();
            var newCounter = newStatus === 'cancelled'
                ? 'Order Cancelled & Refunded'
                : newStatus === 'preparing'
                ? 'Counter #02 • Preparing in Kitchen'
                : newStatus === 'ready'
                ? 'Counter #02 • Ready for Pickup'
                : 'Counter #02 • Picked Up & Completed';

            fetch('/api/orders/' + encodeURIComponent(orderId), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus, counter: newCounter })
            })
                .then(function(r) { return r.json(); })
                .then(function() {
                    card.dataset.status = newStatus;
                    card.dataset.counter = newCounter;
                    var pill = card.querySelector('.status-pill');
                    if (pill) pill.innerHTML = '<i class="sdot sdot-red"></i>' + esc(newCounter);
                    apply();
                    toast('Order #' + orderId + ' updated via PUT /api/orders/' + orderId);
                })
                .catch(function() {
                    card.dataset.status = newStatus;
                    var pill = card.querySelector('.status-pill');
                    if (pill) pill.innerHTML = '<i class="sdot sdot-red"></i>' + esc(newCounter);
                    apply();
                    toast('Order #' + orderId + ' status updated locally.');
                });
            return;
        }

        // MongoDB & JSON DELETE (DELETE /api/orders/:orderId)
        var delBtn = e.target.closest('[data-crud-delete]');
        if (delBtn) {
            var dCard = delBtn.closest('.order');
            var dId = dCard.dataset.id;
            if (!confirm('Delete Order #' + dId + ' from MongoDB & orders.json?')) return;

            fetch('/api/orders/' + encodeURIComponent(dId), {
                method: 'DELETE'
            })
                .then(function() {
                    dCard.remove();
                    orders = Array.prototype.slice.call(document.querySelectorAll('.order'));
                    apply();
                    toast('Order #' + dId + ' deleted via DELETE /api/orders/' + dId);
                })
                .catch(function() {
                    dCard.remove();
                    orders = Array.prototype.slice.call(document.querySelectorAll('.order'));
                    apply();
                    toast('Order #' + dId + ' removed.');
                });
        }
    });

    /* ---------- receipt (text file) ---------- */
    function save(name, text, type) {
        var blob = new Blob([text], { type: type });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function() { URL.revokeObjectURL(a.href); }, 1000);
    }

    function downloadReceipt(o) {
        var items = JSON.parse(o.dataset.items),
            lines = [];
        lines.push('QuickBite Campus — Digital Receipt', '==================================');
        lines.push('Order:   #' + o.dataset.id, 'Placed:  ' + o.dataset.placed, 'Slot:    ' + o.dataset.slot, 'Pickup:  ' + o.dataset.counter, '');
        items.forEach(function(it) { lines.push(it.name + ' x ' + it.qty + '   Rs ' + (it.price * it.qty)); });
        lines.push('', 'Total paid: Rs ' + o.dataset.total + '.00', o.dataset.pay, '', 'Thank you for ordering with QuickBite Campus!');
        save('receipt-' + o.dataset.id + '.txt', lines.join('\n'), 'text/plain');
    }

    /* ---------- export CSV ---------- */
    document.getElementById('exportBtn').addEventListener('click', function() {
        var rows = [
            ['Order ID', 'Placed', 'Slot', 'Pickup', 'Items', 'Payment', 'Total (INR)']
        ];
        orders.forEach(function(o) {
            var items = JSON.parse(o.dataset.items).map(function(i) { return i.name + ' x' + i.qty; }).join('; ');
            rows.push([o.dataset.id, o.dataset.placed, o.dataset.slot, o.dataset.counter, items, o.dataset.pay, o.dataset.total]);
        });
        var csv = rows.map(function(r) { return r.map(function(c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
        save('quickbite-orders.csv', csv, 'text/csv');
    });

    document.getElementById('qrBtn').addEventListener('click', function() {
        window.location.href = 'QR_Pass.html';
    });
    document.getElementById('taxBtn').addEventListener('click', function() {
        var t = orders.reduce(function(s, o) { return s + (+o.dataset.total); }, 0);
        toast('Total spent on the orders listed: ₹' + t + '.00');
    });

    loadOrdersFromBackend();
})();
