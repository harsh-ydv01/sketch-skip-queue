document.addEventListener('DOMContentLoaded', () => {

    /* ================= LOAD LATEST ORDER FROM SESSION / BACKEND ================= */
    let savedOrder = null;
    try {
        savedOrder = JSON.parse(sessionStorage.getItem('quickbite_last_order'));
    } catch (_) {}

    const ORDER_ID = (savedOrder && savedOrder.orderId) || 'QB-84920';
    const TOKEN = String((savedOrder && savedOrder.token) || '42');
    const TICK_MS = 60000;
    let minsLeft = 14;

    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

    // Wire navigation links in QR_Pass.html
    const NAV_MAP = {
        'QuickBite Campus': 'index.html',
        'restaurantQuickBite Campus': 'index.html',
        'Menu': 'menu.html',
        'Orders': 'order.html',
        'Cart': 'mycart.html',
        'About': 'about.html',
        '← Order More Items / Back to Menu': 'menu.html',
        "Today's Specials": 'menu.html',
        'Order Tracking': 'order.html',
        'Canteen Hours': 'about.html',
        'Help & Feedback': 'about.html'
    };

    $$('a[href="#"]').forEach(a => {
        const text = a.textContent.replace(/\s+/g, ' ').trim();
        if (NAV_MAP[text]) {
            a.setAttribute('href', NAV_MAP[text]);
        } else if (a.classList.contains('brand')) {
            a.setAttribute('href', 'index.html');
        } else {
            a.addEventListener('click', e => e.preventDefault());
        }
    });

    // Populate dynamic order details if present
    if (savedOrder) {
        const h1 = $('.order-head h1');
        if (h1) h1.textContent = `Order #${ORDER_ID}`;
        const tokenH2 = $('.token-col h2');
        if (tokenH2) tokenH2.textContent = `Token #${TOKEN}`;
        const totalSpans = $$('.total span');
        if (totalSpans[1] && savedOrder.total) {
            totalSpans[1].textContent = `₹${Number(savedOrder.total).toFixed(2)}`;
        }
    }

    /* ================= INJECTED STYLES (toast + seating map) ================= */
    const style = document.createElement('style');
    style.textContent = `
    .toast{position:fixed;left:50%;bottom:28px;transform:translate(-50%,20px);
      background:#141b2c;color:#fff;padding:10px 18px;border-radius:8px;
      font-size:12px;font-weight:500;opacity:0;pointer-events:none;
      transition:.3s;z-index:9999;max-width:90%;text-align:center}
    .toast.show{opacity:1;transform:translate(-50%,0)}
    .seat-map{background:#fff;border:1px solid var(--line);border-radius:12px;
      padding:18px 24px;margin-top:16px}
    .seat-map h4{font-size:13px;margin-bottom:4px}
    .seat-legend{display:flex;gap:16px;font-size:10px;color:var(--muted);margin:8px 0 14px}
    .seat-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:middle}
    .seat-grid{display:grid;grid-template-columns:repeat(16,1fr);gap:8px}
    .seat-t{height:26px;border-radius:6px;background:#bbf7d0;border:1px solid #86efac;cursor:pointer;transition:.15s}
    .seat-t:hover{transform:scale(1.08)}
    .seat-t.taken{background:#fecaca;border-color:#fca5a5;cursor:not-allowed}
    .seat-t.mine{background:var(--accent);border-color:var(--accent)}
    @media(max-width:860px){.seat-grid{grid-template-columns:repeat(8,1fr)}}
  `;
    document.head.appendChild(style);

    const toastEl = document.createElement('div');
    toastEl.className = 'toast';
    document.body.appendChild(toastEl);
    let toastTimer;

    function toast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /* ================= SEARCH BOX ================= */
    const searchInput = $('.search input');
    if (searchInput) {
        searchInput.addEventListener('keydown', e => {
            if (e.key === 'Enter' && searchInput.value.trim()) {
                window.location.href = 'menu.html';
            }
        });
    }

    /* ================= PASS BUTTONS ================= */
    const passBtns = $$('.pass .btn');
    const saveBtn = passBtns.find(b => b.textContent.includes('Save Pass'));
    const walletBtn = passBtns.find(b => b.textContent.includes('Wallet'));
    const smsBtn = passBtns.find(b => b.textContent.includes('SMS'));

    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            const svg = $('.qr');
            const xml = new XMLSerializer().serializeToString(svg);
            downloadBlob(new Blob([xml], { type: 'image/svg+xml' }), `${ORDER_ID}-pass.svg`);
            toast(`Pass saved: Token #${TOKEN}`);
        });
    }

    if (walletBtn) {
        walletBtn.addEventListener('click', () => {
            walletBtn.disabled = true;
            walletBtn.innerHTML = '<span class="ms">check</span>Added to Wallet';
            toast('Pass added to your wallet');
        });
    }

    if (smsBtn) {
        smsBtn.addEventListener('click', () => {
            const num = prompt('Enter your 10-digit mobile number to receive the pass:');
            if (num === null) return;
            if (!/^[6-9]\d{9}$/.test(num.trim())) {
                toast('Please enter a valid 10-digit mobile number');
                return;
            }
            toast(`Pass sent by SMS to +91 ${num.trim().slice(0, 2)}XXXXXX${num.trim().slice(-2)}`);
        });
    }

    /* ================= LIVE KITCHEN TRACKING ================= */
    const steps = $$('.t-step');

    function setStepActive(i) {
        const step = steps[i];
        step.classList.add('active');
        const title = $('.t-row b', step);
        if (!$('.now', title)) {
            const tag = document.createElement('i');
            tag.className = 'now';
            tag.textContent = 'Active Now';
            title.appendChild(tag);
        }
        const time = $('.t-row span', step);
        time.className = 'inprog';
        time.textContent = 'In Progress';
    }

    function setStepDone(i) {
        const step = steps[i];
        step.classList.remove('active');
        step.classList.add('done');
        $('.t-dot .ms', step).textContent = 'check';
        const now = $('.now', step);
        if (now) now.remove();
        const time = $('.t-row span', step);
        time.className = '';
        const d = new Date();
        time.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ' • Done';
    }

    function advanceStep() {
        const current = steps.findIndex(s => s.classList.contains('active'));
        if (current === -1) return;
        setStepDone(current);
        if (current + 1 < steps.length) setStepActive(current + 1);
    }

    $('.sync').style.cursor = 'pointer';
    $('.sync').addEventListener('click', () => toast('Kitchen status synced with Express Server'));

    /* ================= ETA COUNTDOWN ================= */
    const etaBold = $('.eta b');
    const etaNote = $('.eta em');
    const etaTime = $('.eta b span').textContent;

    function renderEta() {
        etaBold.innerHTML = `${minsLeft} mins <span>${etaTime}</span>`;
    }

    const timer = setInterval(() => {
        minsLeft--;
        if (minsLeft === 8 || minsLeft === 3) advanceStep();

        if (minsLeft <= 0) {
            clearInterval(timer);
            etaBold.innerHTML = 'Ready!';
            etaNote.textContent = 'Collect at Counter #02 • Show Token #' + TOKEN;
            $('.eta-icon .ms').textContent = 'check_circle';
            toast(`Your order is ready! Token #${TOKEN} at Counter #02`);
            return;
        }
        renderEta();
    }, TICK_MS);

    /* ================= DOWNLOAD INVOICE ================= */
    $('.btn-dl').addEventListener('click', () => {
        const rows = $$('.summary .item').map(it => `
      <tr>
        <td>${$('b', it).textContent}<br><small>${$('small', it).textContent}</small></td>
        <td style="text-align:right">${$('.price', it).textContent}</td>
      </tr>`).join('');

        const lines = $$('.lines > div').map(l => {
            const s = $$(':scope > span', l);
            return `<tr><td>${s[0].textContent}</td><td style="text-align:right">${s[1].textContent}</td></tr>`;
        }).join('');

        const total = $$('.total span')[1].textContent;
        const ref = $('.paybox small').textContent;

        const w = window.open('', '_blank');
        if (!w) { toast('Please allow pop-ups to download the invoice'); return; }
        w.document.write(`
      <html><head><title>Invoice ${ORDER_ID}</title>
      <style>
        body{font-family:Arial,sans-serif;max-width:560px;margin:30px auto;color:#141b2c;font-size:13px}
        h1{color:#b22a00;margin-bottom:2px} table{width:100%;border-collapse:collapse;margin:14px 0}
        td{padding:7px 0;border-bottom:1px solid #e4e7f1} small{color:#666}
        .tot td{font-weight:bold;font-size:16px;border-top:2px solid #141b2c}
      </style></head><body>
      <h1>QuickBite Campus</h1>
      <div>Tax Invoice / Receipt</div>
      <p><b>Order:</b> #${ORDER_ID} &nbsp; <b>Token:</b> #${TOKEN}<br>
         <b>Pickup:</b> Counter #02 (BMU Sketch Cafe), 12:15 PM – 12:30 PM</p>
      <table>${rows}</table>
      <table>${lines}<tr class="tot"><td>Total Paid</td><td style="text-align:right">${total}</td></tr></table>
      <p>Paid via UPI (Google Pay) — Success<br><small>${ref}</small></p>
      <script>window.onload=()=>window.print()<\/script>
      </body></html>`);
        w.document.close();
        toast('Invoice opened — choose "Save as PDF" in the print window');
    });

    /* ================= SEATING MAP ================= */
    const seatSection = $('.seating');
    const seatBtn = $('.seating .btn');
    let seatMap = null;

    function buildSeatMap() {
        const TOTAL = 80,
            TAKEN = 32;
        const wrap = document.createElement('section');
        wrap.className = 'seat-map';
        wrap.innerHTML = `
      <h4>BMU Central Courtyard</h4>
      <div class="seat-legend">
        <span><i style="background:#bbf7d0"></i>Open</span>
        <span><i style="background:#fecaca"></i>Occupied</span>
        <span><i style="background:var(--accent)"></i>Your pick</span>
      </div>
      <div class="seat-grid"></div>`;
        const grid = $('.seat-grid', wrap);

        for (let i = 0; i < TOTAL; i++) {
            const t = document.createElement('div');
            t.className = 'seat-t';
            t.title = 'Table ' + (i + 1);
            if ((i * 13) % TOTAL < TAKEN) t.classList.add('taken');
            grid.appendChild(t);
        }

        grid.addEventListener('click', e => {
            const t = e.target.closest('.seat-t');
            if (!t || t.classList.contains('taken')) return;
            const wasMine = t.classList.contains('mine');
            $$('.seat-t.mine', grid).forEach(x => x.classList.remove('mine'));
            if (!wasMine) { t.classList.add('mine'); toast(t.title + ' selected'); }
        });
        return wrap;
    }

    seatBtn.addEventListener('click', () => {
        if (!seatMap) {
            seatMap = buildSeatMap();
            seatSection.after(seatMap);
            seatBtn.textContent = 'Hide Seating Map';
        } else {
            const hidden = seatMap.style.display === 'none';
            seatMap.style.display = hidden ? '' : 'none';
            seatBtn.textContent = hidden ? 'Hide Seating Map' : 'View Seating Map';
        }
    });

});
