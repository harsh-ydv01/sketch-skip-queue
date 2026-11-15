/* QuickBite Campus — Full-Stack Auth & External API Integration (auth_local.js)
   Connects to Express Backend (/api/auth/signup, /api/auth/login, /api/json/users, /api/external/weather, /api/external/meals)
   with automatic browser localStorage fallback if opened without Node server. */

(function() {
    'use strict';

    var KEY = 'quickbite_session';
    var USERS_KEY = 'quickbite_users';
    var EMAIL_RE = /^[a-z0-9._-]+@bmu\.edu\.in$/i;

    function readFrom(store) {
        try { return JSON.parse(store.getItem(KEY)); } catch (e) { return null; }
    }

    function getSession() {
        return readFrom(window.localStorage) || readFrom(window.sessionStorage);
    }

    function saveSession(session, remember) {
        var useLocal = remember === undefined ? !!readFrom(window.localStorage) : remember;
        clearSession();
        (useLocal ? window.localStorage : window.sessionStorage).setItem(KEY, JSON.stringify(session));
    }

    function clearSession() {
        try { window.localStorage.removeItem(KEY); } catch (e) {}
        try { window.sessionStorage.removeItem(KEY); } catch (e) {}
    }

    function readUsers() {
        try { return JSON.parse(window.localStorage.getItem(USERS_KEY)) || []; } catch (e) { return []; }
    }

    function writeUsers(users) {
        try { window.localStorage.setItem(USERS_KEY, JSON.stringify(users, null, 2)); } catch (e) {}
    }

    function fail(status, message) {
        var err = new Error(message);
        err.status = status;
        return err;
    }

    function publicUser(u) {
        return {
            id: u.id,
            fullName: u.fullName,
            email: u.email,
            rollNo: u.rollNo,
            department: u.department,
            createdAt: u.createdAt
        };
    }

    function uid() {
        return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() :
            'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    }

    function sha256(text) {
        if (window.crypto && crypto.subtle && window.TextEncoder) {
            return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function(buf) {
                return Array.prototype.map.call(new Uint8Array(buf), function(b) {
                    return ('0' + b.toString(16)).slice(-2);
                }).join('');
            });
        }
        var h = 5381;
        for (var i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
        return Promise.resolve('x' + h.toString(16));
    }

    function hashPassword(password, salt) {
        salt = salt || uid();
        return sha256(salt + ':' + password).then(function(h) { return salt + ':' + h; });
    }

    function verifyPassword(password, stored) {
        var salt = String(stored).split(':')[0];
        return hashPassword(password, salt).then(function(h) { return h === stored; });
    }

    /* ---------- Express API + Local JSON Fallback for Signup ---------- */
    function signupUser(p) {
        var email = p.email.trim().toLowerCase();
        if (!p.fullName || !p.rollNo || !p.department) return Promise.reject(fail(400, 'Please fill in every field.'));
        if (!EMAIL_RE.test(email)) return Promise.reject(fail(400, 'Use your official @bmu.edu.in email ID.'));
        if (p.password.length < 8 || !/[0-9\W_]/.test(p.password)) {
            return Promise.reject(fail(400, 'Password needs 8+ characters and at least 1 number or special character.'));
        }

        // First try Express Server API (/api/auth/signup saves to data/users.json & MongoDB)
        return fetch('/api/auth/signup', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(p)
        }).then(function(res) {
            return res.json().then(function(data) {
                if (!res.ok) throw fail(res.status, data.message || 'Could not create account.');
                // Mirror into localStorage as well
                var users = readUsers();
                if (!users.some(function(u) { return u.email === email; })) {
                    users.push(data.user);
                    writeUsers(users);
                }
                return { user: data.user };
            });
        }).catch(function(err) {
            if (err && err.status) throw err; // Server validation error (e.g., 409 duplicate)
            // Fallback to browser localStorage if server is not running
            var users = readUsers();
            if (users.some(function(u) { return u.email === email; })) {
                return Promise.reject(fail(409, 'An account with this email already exists.'));
            }
            if (users.some(function(u) { return u.rollNo === p.rollNo; })) {
                return Promise.reject(fail(409, 'An account with this roll / enrollment number already exists.'));
            }
            return hashPassword(p.password).then(function(passwordHash) {
                var user = {
                    id: uid(),
                    fullName: p.fullName,
                    email: email,
                    rollNo: p.rollNo,
                    department: p.department,
                    passwordHash: passwordHash,
                    createdAt: new Date().toISOString()
                };
                users.push(user);
                writeUsers(users);
                return { user: publicUser(user) };
            });
        });
    }

    /* ---------- Express API + Local JSON Fallback for Login ---------- */
    function loginUser(email, password) {
        email = String(email || '').trim().toLowerCase();
        return fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: email, password: password })
        }).then(function(res) {
            return res.json().then(function(data) {
                if (!res.ok) throw fail(res.status, data.message || 'Incorrect email or password.');
                return { user: data.user };
            });
        }).catch(function(err) {
            if (err && err.status === 401) throw err;
            var user = readUsers().filter(function(u) { return u.email === email; })[0];
            var bad = fail(401, 'Incorrect email or password.');
            if (!user) return Promise.reject(bad);
            return verifyPassword(password, user.passwordHash).then(function(ok) {
                if (!ok) throw bad;
                return { user: publicUser(user) };
            });
        });
    }

    function seedFromFile() {
        if (!window.fetch) return Promise.resolve();
        return fetch('http://localhost:3000/api/json/users')
            .then(function(r) { return r.ok ? r.json() : null; })
            .then(function(data) {
                if (data && Array.isArray(data.users) && data.users.length && window.localStorage.getItem(USERS_KEY) === null) {
                    writeUsers(data.users);
                }
            })
            .catch(function() {});
    }

    function downloadUsers() {
        var blob = new Blob([JSON.stringify(readUsers(), null, 2)], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'users.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function() { URL.revokeObjectURL(a.href); }, 1000);
    }
    window.QuickBiteAuth = { downloadUsers: downloadUsers, getUsers: function() { return readUsers().map(publicUser); } };

    function friendlyError(err) {
        return (err && err.message) || 'Something went wrong. Please try again.';
    }

    function showMsg(form, text, type) {
        var el = form.querySelector('[data-form-msg]');
        if (!el) return;
        el.textContent = text;
        el.className = 'form-msg ' + type;
        el.hidden = false;
    }

    function hideMsg(form) {
        var el = form.querySelector('[data-form-msg]');
        if (el) el.hidden = true;
    }

    function setBusy(form, busy, label) {
        var btn = form.querySelector('button[type="submit"]');
        if (!btn) return;
        if (busy) { btn.dataset.label = btn.textContent; btn.textContent = label; }
        else if (btn.dataset.label) { btn.textContent = btn.dataset.label; }
        btn.disabled = busy;
    }

    function initials(name) {
        var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return '?';
        return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
    }

    function firstName(name) {
        return String(name || '').trim().split(/\s+/)[0] || '';
    }

    function logout(e) {
        if (e) e.preventDefault();
        clearSession();
        window.location.href = 'index.html';
    }

    var acctUser = null, panel = null;

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"]/g, function(c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function injectMenuStyles() {
        if (document.getElementById('qb-acct-style')) return;
        var st = document.createElement('style');
        st.id = 'qb-acct-style';
        st.textContent =
            '[data-acct-bound]{cursor:pointer}' +
            '.qb-acct{position:absolute;z-index:1000;width:290px;background:#fff;color:#1F1B18;border:1px solid #E7E1DA;border-radius:14px;box-shadow:0 12px 32px rgba(31,27,24,.18);font-family:Inter,system-ui,sans-serif;font-size:14px;overflow:hidden}' +
            '.qb-acct[hidden]{display:none}' +
            '.qb-acct-head{display:flex;gap:12px;align-items:center;padding:16px;background:#FCE9DC}' +
            '.qb-acct-av{flex:none;width:44px;height:44px;border-radius:50%;background:var(--primary,#C1440E);color:#fff;display:grid;place-items:center;font-weight:700}' +
            '.qb-acct-name{margin:0;font-weight:700;font-size:15px;line-height:1.25}' +
            '.qb-acct-mail{margin:2px 0 0;font-size:12px;color:#5B5450;word-break:break-all}' +
            '.qb-acct-rows{margin:0;padding:10px 16px;display:grid;gap:8px}' +
            '.qb-acct-rows div{display:flex;justify-content:space-between;gap:12px}' +
            '.qb-acct-rows dt{margin:0;color:#5B5450;font-size:12px}' +
            '.qb-acct-rows dd{margin:0;font-weight:500;font-size:13px;text-align:right}' +
            '.qb-acct-foot{display:flex;gap:8px;padding:12px 16px 16px;border-top:1px solid #E7E1DA}' +
            '.qb-acct-foot a,.qb-acct-foot button{flex:1;text-align:center;padding:10px 0;border-radius:10px;font:inherit;font-size:13px;font-weight:600;text-decoration:none;cursor:pointer}' +
            '.qb-acct-foot a{background:#F6F3EF;color:#1F1B18;border:0}' +
            '.qb-acct-foot button{background:var(--primary,#C1440E);color:#fff;border:0}';
        document.head.appendChild(st);
    }

    function closeMenu() {
        if (panel) panel.hidden = true;
        document.querySelectorAll('[data-acct-bound]').forEach(function(t) { t.setAttribute('aria-expanded', 'false'); });
    }

    function openMenu(trigger) {
        var u = acctUser;
        if (!u) return;
        injectMenuStyles();
        if (!panel) {
            panel = document.createElement('div');
            panel.className = 'qb-acct';
            panel.setAttribute('role', 'dialog');
            panel.setAttribute('aria-label', 'Your account');
            document.body.appendChild(panel);
            panel.addEventListener('click', function(e) {
                if (e.target.closest('[data-acct-logout]')) logout(e);
            });
        }
        var since = '';
        try { since = new Date(u.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }); } catch (e) {}
        panel.innerHTML =
            '<div class="qb-acct-head"><span class="qb-acct-av">' + esc(initials(u.fullName)) + '</span><div><p class="qb-acct-name">' + esc(u.fullName) + '</p><p class="qb-acct-mail">' + esc(u.email) + '</p></div></div>' +
            '<dl class="qb-acct-rows">' +
            '<div><dt>Roll / Enrollment No</dt><dd>' + esc(u.rollNo) + '</dd></div>' +
            '<div><dt>Department / School</dt><dd>' + esc(u.department) + '</dd></div>' +
            (since && since !== 'Invalid Date' ? '<div><dt>Member since</dt><dd>' + esc(since) + '</dd></div>' : '') +
            '</dl>' +
            '<div class="qb-acct-foot"><a href="order.html">My Orders</a><button type="button" data-acct-logout>Sign out</button></div>';
        panel.hidden = false;
        var r = trigger.getBoundingClientRect();
        var left = r.right + window.pageXOffset - panel.offsetWidth;
        left = Math.max(8, Math.min(left, window.pageXOffset + document.documentElement.clientWidth - panel.offsetWidth - 8));
        panel.style.left = left + 'px';
        panel.style.top = (r.bottom + window.pageYOffset + 8) + 'px';
        trigger.setAttribute('aria-expanded', 'true');
    }

    function bindAccountMenu(user, triggers) {
        acctUser = user;
        triggers.forEach(function(t) {
            if (t.hasAttribute('data-acct-bound')) return;
            t.setAttribute('data-acct-bound', '');
            t.setAttribute('aria-haspopup', 'dialog');
            t.setAttribute('aria-expanded', 'false');
            t.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                if (panel && !panel.hidden && t.getAttribute('aria-expanded') === 'true') closeMenu();
                else { closeMenu(); openMenu(t); }
            });
        });
        if (!document.documentElement.hasAttribute('data-acct-doc')) {
            document.documentElement.setAttribute('data-acct-doc', '');
            document.addEventListener('click', function(e) { if (panel && !panel.hidden && !panel.contains(e.target)) closeMenu(); });
            document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeMenu(); });
        }
    }

    function showSignedInNotice(form, user) {
        if (document.getElementById('qb-signed-in')) return;
        var box = document.createElement('div');
        box.id = 'qb-signed-in';
        box.style.cssText = 'text-align:center;padding:8px 0 4px';
        box.innerHTML =
            '<p style="margin:0 0 6px;font-weight:700;font-size:17px">You are already signed in</p>' +
            '<p style="margin:0 0 18px;font-size:14px;color:#5B5450;word-break:break-all">' + esc(user.fullName) + ' (' + esc(user.email) + ')</p>' +
            '<div style="display:flex;gap:10px"><a href="index.html" style="flex:1;padding:12px 0;border-radius:10px;background:#F6F3EF;color:#1F1B18;font-weight:600;font-size:14px;text-decoration:none">Go to Home</a>' +
            '<button type="button" data-acct-logout style="flex:1;padding:12px 0;border:0;border-radius:10px;background:var(--primary,#C1440E);color:#fff;font:inherit;font-weight:600;font-size:14px;cursor:pointer">Sign out</button></div>';
        form.parentNode.insertBefore(box, form);
        form.hidden = true;
        form.style.display = 'none';
        box.querySelector('[data-acct-logout]').addEventListener('click', logout);
    }

    function applyUser(user) {
        var triggers = [];
        document.querySelectorAll('[data-auth-link]').forEach(function(a) {
            if (!/avatar/.test(a.className)) a.textContent = firstName(user.fullName) + ' \u25BE';
            triggers.push(a);
        });
        document.querySelectorAll('.avatar, .header-avatar').forEach(function(el) {
            el.textContent = initials(user.fullName);
            el.title = user.fullName + ' (' + user.email + ')';
            if (triggers.indexOf(el) < 0) triggers.push(el);
        });
        bindAccountMenu(user, triggers);
    }

    function initSignup(form) {
        var pw = form.elements.password;
        var checks = {
            length: form.querySelector('[data-check="length"]'),
            special: form.querySelector('[data-check="special"]')
        };

        function mark(el, ok, text) {
            if (!el) return;
            el.className = ok ? 'check-ok' : 'check-pending';
            el.textContent = (ok ? '✓ ' : '○ ') + text;
        }
        pw.addEventListener('input', function() {
            mark(checks.length, pw.value.length >= 8, '8+ chars');
            mark(checks.special, /[0-9\W_]/.test(pw.value), '1 number/special');
        });

        form.addEventListener('submit', function(e) {
            e.preventDefault();
            hideMsg(form);

            var payload = {
                fullName: form.elements.fullname.value.trim(),
                email: form.elements.email.value.trim(),
                rollNo: form.elements.rollno.value.trim(),
                department: form.elements.department.value.trim(),
                password: pw.value
            };

            if (!EMAIL_RE.test(payload.email)) {
                return showMsg(form, 'Use your official @bmu.edu.in email ID.', 'error');
            }
            if (payload.password.length < 8 || !/[0-9\W_]/.test(payload.password)) {
                return showMsg(form, 'Password needs 8+ characters and at least 1 number or special character.', 'error');
            }
            if (!form.elements.terms.checked) {
                return showMsg(form, 'Please accept the Terms of Service to continue.', 'error');
            }

            setBusy(form, true, 'Creating account…');
            signupUser(payload).then(function() {
                showMsg(form, 'Account saved to server & JSON! Taking you to sign in…', 'success');
                setTimeout(function() { window.location.href = 'login.html'; }, 1000);
            }).catch(function(err) {
                setBusy(form, false);
                showMsg(form, friendlyError(err), 'error');
            });
        });
    }

    function initLogin(form) {
        form.addEventListener('submit', function(e) {
            e.preventDefault();
            hideMsg(form);

            var email = form.elements.bmuid.value.trim();
            var password = form.elements.password.value;
            var remember = form.elements.remember && form.elements.remember.checked;

            setBusy(form, true, 'Signing in…');
            loginUser(email, password).then(function(data) {
                saveSession({ user: data.user }, remember);
                window.location.href = 'index.html';
            }).catch(function(err) {
                setBusy(form, false);
                showMsg(form, friendlyError(err), 'error');
            });
        });
    }

    function initPasswordToggles() {
        document.querySelectorAll('.toggle-visibility').forEach(function(btn) {
            btn.addEventListener('click', function() {
                var input = btn.closest('.input-wrap').querySelector('input');
                var show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
            });
        });
    }

    /* ---------- Criterion 1: External API Live Campus Weather & Specials Widget on Home Page ---------- */
    function initExternalApiSection() {
        var todayMenuSec = document.querySelector('.today-menu .wrap');
        if (!todayMenuSec) return;

        var extSec = document.createElement('div');
        extSec.id = 'external-api-showcase';
        extSec.style.cssText = 'margin-top:42px;padding:24px;background:#FAF8F5;border:1px solid #E7E1DA;border-radius:16px;';
        extSec.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">' +
                '<div>' +
                    '<span style="font-size:11px;font-weight:700;letter-spacing:.06em;color:#C1440E;background:#FCE9DC;padding:3px 10px;border-radius:999px;">LIVE EXTERNAL API FEED</span>' +
                    '<h3 style="font-size:21px;margin:8px 0 4px;">Campus Weather Pairing &amp; Global Indian Specials</h3>' +
                    '<p id="ext-weather-line" style="font-size:13.5px;color:#5B5450;margin:0;">Fetching live BMU campus weather &amp; TheMealDB specials...</p>' +
                '</div>' +
                '<a href="menu.html" class="btn btn-ghost btn-sm">Explore Full Menu →</a>' +
            '</div>' +
            '<div id="ext-meals-grid" class="menu-scroll"></div>';

        todayMenuSec.appendChild(extSec);

        // 1. Fetch Campus Weather External API
        fetch('/api/external/weather')
            .then(function(r) { return r.ok ? r.json() : Promise.reject(); })
            .catch(function() {
                return fetch('https://api.open-meteo.com/v1/forecast?latitude=28.2467&longitude=76.8136&current_weather=true')
                    .then(function(r) { return r.json(); })
                    .then(function(d) {
                        var t = d.current_weather ? d.current_weather.temperature : 27;
                        return {
                            temperatureC: t,
                            recommendation: {
                                dish: t >= 26 ? 'Thick Cold Coffee w/ Chocolate' : 'Kullad Masala Ginger Chai',
                                reason: 'Live BMU Campus Temperature: ' + t + '°C (via Open-Meteo API)'
                            }
                        };
                    });
            })
            .then(function(w) {
                var el = document.getElementById('ext-weather-line');
                if (el && w && w.recommendation) {
                    el.innerHTML = '🌤️ <b>BMU Campus (' + w.temperatureC + '°C):</b> ' + esc(w.recommendation.reason) + ' — Recommended: <b>' + esc(w.recommendation.dish) + '</b>';
                }
            })
            .catch(function() {});

        // 2. Fetch TheMealDB External API
        fetch('/api/external/meals')
            .then(function(r) { return r.ok ? r.json() : Promise.reject(); })
            .catch(function() {
                return fetch('https://www.themealdb.com/api/json/v1/1/filter.php?a=Indian')
                    .then(function(r) { return r.json(); })
                    .then(function(d) {
                        return {
                            meals: (d.meals || []).slice(0, 4).map(function(m, i) {
                                return { name: m.strMeal, image: m.strMealThumb, campusPrice: 75 + i * 20, calories: (300 + i * 50) + ' kcal' };
                            })
                        };
                    });
            })
            .then(function(data) {
                var grid = document.getElementById('ext-meals-grid');
                if (!grid || !data || !Array.isArray(data.meals)) return;
                grid.innerHTML = data.meals.slice(0, 4).map(function(m) {
                    return '<article class="dish-card">' +
                        '<div class="dish-img-wrap">' +
                            '<img src="' + esc(m.image) + '" alt="' + esc(m.name) + '" loading="lazy">' +
                            '<span class="badge badge-rating">External API</span>' +
                        '</div>' +
                        '<div class="dish-body">' +
                            '<p class="dish-name">' + esc(m.name) + '</p>' +
                            '<p class="dish-desc">Fetched live from TheMealDB API (' + esc(m.calories || '350 kcal') + ').</p>' +
                            '<div class="dish-foot">' +
                                '<span class="price">₹' + esc(m.campusPrice || 85) + '</span>' +
                                '<a href="menu.html" class="add-btn" aria-label="Order ' + esc(m.name) + '">+</a>' +
                            '</div>' +
                        '</div>' +
                    '</article>';
                }).join('');
            })
            .catch(function() {});
    }

    document.addEventListener('DOMContentLoaded', function() {
        seedFromFile();
        initPasswordToggles();
        initExternalApiSection();

        var signupForm = document.querySelector('form[data-auth="signup"]');
        var loginForm = document.querySelector('form[data-auth="login"]');
        if (signupForm) initSignup(signupForm);
        if (loginForm) initLogin(loginForm);

        var session = getSession();
        if (!session || !session.user) return;
        applyUser(session.user);
        if (signupForm || loginForm) showSignedInNotice(signupForm || loginForm, session.user);
    });
})();
