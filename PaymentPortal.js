/* PaymentPortal.js — QuickBite Campus
   Works with the existing PaymentPortal.html and PaymentPortal.css WITHOUT modifying them.
   All extra UI (card form, net banking, counter pay) is created from JavaScript. */

(function () {
  "use strict";

  /* ---------- Helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const parseRupees = (text) => {
    const n = parseFloat(String(text).replace("−", "-").replace(/[^0-9.\-]/g, ""));
    return isNaN(n) ? 0 : n;
  };
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  };

  const state = { method: "upi", app: null };
  const PANELS = {}; // method key -> panel element

  /* ---------- Injected styles (kept in JS so the CSS file stays untouched) ---------- */
  function injectStyles() {
    const css = `
      .qb-panel{background:#fff;border:1px solid #f0c6b4;border-radius:10px;box-shadow:var(--shadow);padding:12px;margin-top:-6px;display:none}
      .qb-panel.qb-open{display:block}
      .qb-field{margin-bottom:8px}
      .qb-field label{display:block;font-size:8.5px;font-weight:600;margin-bottom:4px}
      .qb-field input,.qb-field select{width:100%;height:28px;border:1px solid var(--line);border-radius:4px;padding:0 8px;font:inherit;font-size:10.5px;background:#f6f7fb;color:var(--ink)}
      .qb-field input:focus,.qb-field select:focus{outline:0;border-color:var(--orange);background:#fff}
      .qb-field input.qb-bad,.qb-field select.qb-bad{border-color:var(--red)}
      .qb-row{display:flex;gap:8px}
      .qb-row .qb-field{flex:1}
      .qb-btn{width:100%;height:30px;border:0;border-radius:4px;background:var(--orange);color:#fff;font:inherit;font-size:10.5px;font-weight:700;cursor:pointer}
      .qb-btn:hover{background:var(--orange-d)}
      .qb-btn:disabled{opacity:.7;cursor:default}
      .qb-err{color:var(--red);font-size:9px;font-weight:600;margin:0 0 8px}
      .qb-err:empty{display:none}
      .qb-note{font-size:9.5px;color:var(--mute);margin-bottom:10px;line-height:1.5}
      .qb-note b{color:var(--ink)}
      .method--row{cursor:pointer}
      .method--row.qb-active{border-color:#f0c6b4}
      .app.qb-sel{border-color:var(--orange);background:#fff3ec}
    `;
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
  }

  /* ---------- Small DOM builders ---------- */
  function field(label, attrs, tag) {
    const wrap = document.createElement("div");
    wrap.className = "qb-field";
    const lab = document.createElement("label");
    lab.textContent = label;
    const input = document.createElement(tag || "input");
    Object.keys(attrs || {}).forEach((k) => input.setAttribute(k, attrs[k]));
    input.addEventListener("input", () => input.classList.remove("qb-bad"));
    wrap.appendChild(lab);
    wrap.appendChild(input);
    return { wrap, input };
  }
  function errorLine() {
    const p = document.createElement("p");
    p.className = "qb-err";
    p.setAttribute("role", "alert");
    return p;
  }
  function button(text) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "qb-btn";
    b.textContent = text;
    return b;
  }

  /* ---------- Totals ---------- */
  function calcTotal() {
    const items = $$(".items .price").reduce((s, el) => s + parseRupees(el.textContent), 0);
    let packaging = 0, subsidy = 0;
    $$(".totals > div").forEach((row) => {
      const label = ($("dt", row) || {}).textContent || "";
      const val = parseRupees(($("dd", row) || {}).textContent);
      if (/Packaging/i.test(label)) packaging = val;
      if (/Subsidy/i.test(label)) subsidy = -Math.abs(val);
    });
    return Math.round(items + packaging + subsidy);
  }

  /* Update every pay button label with the current amount */
  function syncButtons() {
    const amt = calcTotal();
    const payable = $(".payable strong");
    if (payable) payable.textContent = "₹" + amt;

    const upiBtn = $("#pay");
    if (upiBtn && !upiBtn.disabled) {
      upiBtn.textContent = state.app
        ? "Pay ₹" + amt + " with " + state.app + " →"
        : "Verify & Request ₹" + amt + " →";
    }
    if (PANELS.card) $(".qb-btn", PANELS.card).textContent = "Pay ₹" + amt + " Securely →";
    if (PANELS.netbanking) $(".qb-btn", PANELS.netbanking).textContent = "Continue to Bank — ₹" + amt + " →";
    if (PANELS.counter) $(".qb-btn", PANELS.counter).textContent = "Confirm Pay at Counter — ₹" + amt;
  }

  /* ---------- Finish payment: save order, go to QR pass ---------- */
  function completePayment(btn, details) {
    const order = Object.assign(
      {
        method: state.method,
        amount: calcTotal(),
        slot: (($(".banner__text strong") || {}).textContent || "").trim(),
        counter: (($(".pickup b") || {}).textContent || "").trim(),
        items: $$(".items li").map((li) => ({
          name: ($("b", li) || {}).textContent,
          detail: ($("small", li) || {}).textContent,
          price: ($(".price", li) || {}).textContent
        })),
        token: "QB-" + Math.floor(1000 + Math.random() * 9000),
        paidAt: new Date().toISOString()
      },
      details
    );
    store.set("qb_order", JSON.stringify(order));

    if (btn) {
      btn.disabled = true;
      btn.textContent = "Processing payment…";
    }
    setTimeout(() => { window.location.href = "QR_Pass.html"; }, 900);
  }

  /* =========================================================
     1. Session countdown
     ========================================================= */
  function initSessionTimer() {
    const pill = $(".pill--session");
    if (!pill) return;
    const textNode = Array.from(pill.childNodes).find((n) => n.nodeType === 3);
    if (!textNode) return;

    let deadline = parseInt(store.get("qb_session_deadline"), 10);
    if (!deadline || deadline < Date.now()) {
      deadline = Date.now() + (11 * 60 + 42) * 1000;
      store.set("qb_session_deadline", String(deadline));
    }

    const tick = () => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      const m = String(Math.floor(left / 60)).padStart(2, "0");
      const s = String(left % 60).padStart(2, "0");
      textNode.nodeValue = "Session Reserved (" + m + ":" + s + " left)";
      if (left <= 60) pill.style.color = "#b91c1c";
      if (left <= 0) {
        clearInterval(timer);
        textNode.nodeValue = "Session Expired";
        store.set("qb_session_deadline", "");
        alert("Your session has expired. Please return to your cart and try again.");
        window.location.href = "mycart.html";
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
  }

  /* =========================================================
     2. Build the panels for Card / Net Banking / Counter
     ========================================================= */
  function buildCardPanel() {
    const panel = document.createElement("div");
    panel.className = "qb-panel";

    const num = field("Card Number", { type: "text", inputmode: "numeric", autocomplete: "cc-number", placeholder: "1234 5678 9012 3456", maxlength: "23" });
    const name = field("Name on Card", { type: "text", autocomplete: "cc-name", placeholder: "As printed on card" });
    const exp = field("Expiry (MM/YY)", { type: "text", inputmode: "numeric", autocomplete: "cc-exp", placeholder: "MM/YY", maxlength: "5" });
    const cvv = field("CVV", { type: "password", inputmode: "numeric", autocomplete: "cc-csc", placeholder: "•••", maxlength: "4" });
    const err = errorLine();
    const btn = button("Pay");

    const row = document.createElement("div");
    row.className = "qb-row";
    row.appendChild(exp.wrap);
    row.appendChild(cvv.wrap);

    [num.wrap, name.wrap, row, err, btn].forEach((el) => panel.appendChild(el));

    // Input formatting
    num.input.addEventListener("input", () => {
      const digits = num.input.value.replace(/\D/g, "").slice(0, 19);
      num.input.value = digits.replace(/(.{4})/g, "$1 ").trim();
    });
    exp.input.addEventListener("input", () => {
      let d = exp.input.value.replace(/\D/g, "").slice(0, 4);
      if (d.length >= 3) d = d.slice(0, 2) + "/" + d.slice(2);
      exp.input.value = d;
    });
    cvv.input.addEventListener("input", () => {
      cvv.input.value = cvv.input.value.replace(/\D/g, "").slice(0, 4);
    });

    const luhn = (digits) => {
      let sum = 0, alt = false;
      for (let i = digits.length - 1; i >= 0; i--) {
        let n = parseInt(digits[i], 10);
        if (alt) { n *= 2; if (n > 9) n -= 9; }
        sum += n;
        alt = !alt;
      }
      return sum % 10 === 0;
    };

    btn.addEventListener("click", () => {
      const digits = num.input.value.replace(/\D/g, "");
      const m = /^(\d{2})\/(\d{2})$/.exec(exp.input.value);
      let problem = null, bad = null;

      if (digits.length < 13 || digits.length > 19 || !luhn(digits)) {
        problem = "Please enter a valid card number."; bad = num.input;
      } else if (name.input.value.trim().length < 2) {
        problem = "Please enter the name on the card."; bad = name.input;
      } else if (!m || +m[1] < 1 || +m[1] > 12) {
        problem = "Enter expiry as MM/YY."; bad = exp.input;
      } else {
        const now = new Date();
        const expiry = new Date(2000 + +m[2], +m[1], 1); // first day after expiry month
        if (expiry <= now) { problem = "This card has expired."; bad = exp.input; }
      }
      if (!problem && !/^\d{3,4}$/.test(cvv.input.value)) {
        problem = "Enter the 3 or 4 digit CVV."; bad = cvv.input;
      }

      if (problem) {
        err.textContent = problem;
        bad.classList.add("qb-bad");
        bad.focus();
        return;
      }
      err.textContent = "";
      // Never store full card number / CVV — only the last 4 digits
      completePayment(btn, { cardLast4: digits.slice(-4), cardName: name.input.value.trim() });
    });

    return panel;
  }

  function buildNetBankingPanel() {
    const panel = document.createElement("div");
    panel.className = "qb-panel";

    const sel = field("Select your bank", {}, "select");
    const banks = ["State Bank of India", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak Mahindra Bank",
      "Punjab National Bank", "Bank of Baroda", "Canara Bank", "Union Bank of India", "Yes Bank", "IDFC FIRST Bank"];
    const first = document.createElement("option");
    first.value = ""; first.textContent = "-- Choose a bank --";
    sel.input.appendChild(first);
    banks.forEach((b) => {
      const o = document.createElement("option");
      o.value = b; o.textContent = b;
      sel.input.appendChild(o);
    });

    const err = errorLine();
    const btn = button("Continue");
    [sel.wrap, err, btn].forEach((el) => panel.appendChild(el));

    btn.addEventListener("click", () => {
      if (!sel.input.value) {
        err.textContent = "Please select your bank to continue.";
        sel.input.classList.add("qb-bad");
        sel.input.focus();
        return;
      }
      err.textContent = "";
      completePayment(btn, { bank: sel.input.value });
    });

    return panel;
  }

  function buildCounterPanel() {
    const panel = document.createElement("div");
    panel.className = "qb-panel";

    const note = document.createElement("p");
    note.className = "qb-note";
    note.innerHTML =
      "Your meal will be reserved. Pay <b>cash or by POS card swipe</b> at the counter when you collect it. " +
      "Please arrive within your pickup slot — unpaid orders may be released after 10 minutes.";

    const btn = button("Confirm");
    panel.appendChild(note);
    panel.appendChild(btn);

    btn.addEventListener("click", () => completePayment(btn, { payAt: "counter" }));
    return panel;
  }

  /* =========================================================
     3. Method selection (open / close panels)
     ========================================================= */
  function initMethods() {
    const upiCard = $(".method--upi");
    const rows = $$(".method--row");
    const keyFor = (el) => {
      const t = (($("h2", el) || {}).textContent || "");
      if (/Card/i.test(t)) return "card";
      if (/Net Banking/i.test(t)) return "netbanking";
      if (/Cash|Counter/i.test(t)) return "counter";
      return "other";
    };

    const builders = { card: buildCardPanel, netbanking: buildNetBankingPanel, counter: buildCounterPanel };

    // Insert a panel right after each row
    rows.forEach((row) => {
      const key = keyFor(row);
      if (!builders[key]) return;
      const panel = builders[key]();
      row.insertAdjacentElement("afterend", panel);
      PANELS[key] = panel;
      row._key = key;
    });

    function select(key) {
      state.method = key;
      store.set("qb_method", key);

      // Radios
      if (upiCard) $(".radio", upiCard).classList.toggle("radio--on", key === "upi");
      rows.forEach((r) => {
        $(".radio", r).classList.toggle("radio--on", r._key === key);
        r.classList.toggle("qb-active", r._key === key);
      });

      // UPI details
      if (upiCard) {
        const show = key === "upi";
        $$(".label, .apps, .pay", upiCard).forEach((el) => { el.style.display = show ? "" : "none"; });
        const head = $(".method__head", upiCard);
        if (head) head.style.marginBottom = show ? "" : "0";
        upiCard.style.borderColor = show ? "" : "#e4e6ec";
      }

      // Other panels
      Object.keys(PANELS).forEach((k) => PANELS[k].classList.toggle("qb-open", k === key));

      // Focus first input of opened panel
      const p = PANELS[key];
      if (p) {
        const f = $("input, select", p);
        if (f) setTimeout(() => f.focus({ preventScroll: true }), 50);
        p.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }

    rows.forEach((r) => r.addEventListener("click", () => select(r._key)));
    if (upiCard) {
      const head = $(".method__head", upiCard);
      if (head) {
        head.style.cursor = "pointer";
        head.addEventListener("click", () => select("upi"));
      }
    }
  }

  /* =========================================================
     4. UPI apps (GPay, PhonePe, Paytm, CRED, BHIM)
     ========================================================= */
  function initUpiApps() {
    const apps = $$(".app");
    apps.forEach((app) => {
      app.style.cursor = "pointer";
      app.setAttribute("role", "button");
      app.setAttribute("tabindex", "0");

      const choose = () => {
        apps.forEach((a) => a.classList.remove("qb-sel"));
        app.classList.add("qb-sel");
        state.app = app.textContent.trim();
        store.set("qb_upi_app", state.app);
        clearUpiError();
        syncButtons();
        const input = $("#upi-id");
        if (input) input.focus({ preventScroll: true });
      };
      app.addEventListener("click", choose);
      app.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); }
      });
    });
  }

  /* =========================================================
     5. UPI ID validation + pay button
     ========================================================= */
  const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
  let upiErr = null;

  function showUpiError(msg) {
    const input = $("#upi-id");
    if (!input) return;
    if (!upiErr) {
      upiErr = document.createElement("p");
      upiErr.setAttribute("role", "alert");
      upiErr.style.cssText = "color:#b91c1c;font-size:9px;margin:-4px 0 8px;font-weight:600";
      input.insertAdjacentElement("afterend", upiErr);
    }
    upiErr.textContent = msg;
    input.style.borderColor = "#b91c1c";
  }
  function clearUpiError() {
    const input = $("#upi-id");
    if (upiErr) upiErr.textContent = "";
    if (input) input.style.borderColor = "";
  }

  function initUpiPay() {
    const input = $("#upi-id");
    const btn = $("#pay");
    if (!input || !btn) return;

    input.addEventListener("input", clearUpiError);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") btn.click(); });

    // Capture phase: runs BEFORE the inline onclick in the HTML, so we can block
    // the redirect when the UPI ID is invalid (HTML stays unchanged).
    btn.addEventListener("click", function (e) {
      const upiId = input.value.trim();

      if (!upiId || !UPI_REGEX.test(upiId)) {
        e.stopImmediatePropagation();
        e.preventDefault();
        showUpiError(!upiId ? "Please enter your UPI ID." : "Invalid UPI ID. Use the format name@bank (e.g. 21bmu064@okaxis).");
        input.focus();
        return;
      }

      // Valid: save the order, then the inline onclick redirects to QR_Pass.html
      const amount = calcTotal();
      store.set("qb_order", JSON.stringify({
        method: "upi",
        upiId: upiId,
        upiApp: state.app,
        amount: amount,
        slot: (($(".banner__text strong") || {}).textContent || "").trim(),
        counter: (($(".pickup b") || {}).textContent || "").trim(),
        items: $$(".items li").map((li) => ({
          name: ($("b", li) || {}).textContent,
          detail: ($("small", li) || {}).textContent,
          price: ($(".price", li) || {}).textContent
        })),
        token: "QB-" + Math.floor(1000 + Math.random() * 9000),
        paidAt: new Date().toISOString()
      }));
      btn.disabled = true;
      btn.textContent = "Requesting payment…";
    }, true);
  }

  /* =========================================================
     6. Search box -> menu page
     ========================================================= */
  function initSearch() {
    const input = $(".search input");
    if (!input) return;
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const q = input.value.trim();
        if (q) window.location.href = "menu.html?search=" + encodeURIComponent(q);
      }
    });
  }

  /* ---------- Init ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    injectStyles();
    initSessionTimer();
    initMethods();
    initUpiApps();
    initUpiPay();
    syncButtons();
    initSearch();
  });
})();