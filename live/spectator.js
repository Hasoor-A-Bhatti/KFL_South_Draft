/* KCL spectator view. Runs AFTER the draft engine.
 * Receives the organiser's state (Supabase Realtime, with a CDN-cached polling
 * fallback) and renders it with the engine's own projector scenes, so viewers
 * see exactly what the venue projector shows — animations included.
 */
(function () {
  'use strict';
  var CFG = window.KFL_LIVE_CONFIG || {};
  var EVENT = CFG.eventId || 'kcl-2026-27';
  var STAGE_W = 1600, STAGE_H = 900;

  // ---------- engine access (top-level `let`/`const` of the engine script) ----------
  /* eslint-disable no-undef */
  var E = {
    getState: function () { return state; },
    setState: function (s) { state = s; },
    setBreak: function (v) { breakScreenActive = v; },
    setSquadPage: function (v) { squadPage = v; },
    getActiveSold: function () { return activeSold; },
    validate: function (o) { return validateLoaded(o); },
    photos: KCL_PHOTOS // keyed by player id (two players can share a name)
  };
  /* eslint-enable no-undef */

  function abs(u) { try { return new URL(u, location.href).href; } catch (e) { return ''; } }

  // ---------- page chrome ----------
  var root, stageBox, frame, chip, chipDot, chipText, waiting, waitingText, rotateHint, fsBtn;

  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (html) e.innerHTML = html;
    return e;
  }

  function buildChrome() {
    var style = h('style');
    style.textContent = [
'#kflSpectator{position:fixed;inset:0;background:radial-gradient(1200px 640px at 15% -15%,rgba(64,112,255,.20),transparent 60%),radial-gradient(900px 560px at 110% 115%,rgba(206,38,58,.12),transparent 60%),#04070f;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Inter","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:#e8f0ff;overflow:hidden;-webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}',
'#kflStageBox{position:absolute;left:0;top:0;width:' + STAGE_W + 'px;height:' + STAGE_H + 'px;transform-origin:0 0;overflow:hidden;border-radius:14px;box-shadow:0 0 0 1px rgba(150,180,255,.16),0 40px 90px -30px rgba(0,0,0,.9)}',
'#kflStageFrame{width:100%;height:100%;border:0;display:block;background:#060a17}',
'#kflChip{position:absolute;left:12px;bottom:10px;display:flex;align-items:center;gap:8px;padding:7px 14px 7px 11px;border-radius:999px;background:rgba(10,16,34,.72);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid rgba(150,180,255,.18);box-shadow:0 10px 30px -12px rgba(0,0,0,.7);font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;z-index:5;pointer-events:none}',
'#kflChip i{width:8px;height:8px;border-radius:50%;background:#f6c453;display:block}',
'#kflChip.live i{background:#34d399;box-shadow:0 0 0 3px rgba(52,211,153,.2);animation:kflPulse 2s infinite}',
'#kflChip.bad i{background:#fb923c}',
'@keyframes kflPulse{50%{box-shadow:0 0 0 7px rgba(52,211,153,.04)}}',
'#kflActions{position:absolute;right:12px;bottom:10px;z-index:6;display:flex;gap:8px}',
'#kflActions button{padding:8px 15px;border-radius:999px;background:rgba(10,16,34,.72);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid rgba(150,180,255,.2);color:#dbe7ff;font:600 12.5px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;letter-spacing:.01em;cursor:pointer;white-space:nowrap;box-shadow:0 10px 30px -12px rgba(0,0,0,.7);transition:background .15s,border-color .15s,transform .15s}',
'#kflActions button:hover{background:rgba(28,44,86,.9);border-color:rgba(150,180,255,.4);transform:translateY(-1px)}',
'#kflSquadBtn{background:linear-gradient(135deg,#3b82f6,#6366f1)!important;border-color:rgba(255,255,255,.18)!important;color:#fff!important;box-shadow:0 10px 26px -8px rgba(59,130,246,.65)!important}',
// ----- squads & budgets panel -----
'#kflSquads{position:absolute;top:0;right:0;bottom:0;width:min(460px,100%);z-index:8;display:flex;flex-direction:column;background:rgba(7,11,25,.9);-webkit-backdrop-filter:blur(20px) saturate(150%);backdrop-filter:blur(20px) saturate(150%);border-left:1px solid rgba(150,180,255,.14);box-shadow:-30px 0 60px -20px rgba(0,0,0,.85);transform:translateX(105%);transition:transform .26s cubic-bezier(.2,.8,.2,1)}',
'#kflSquads.open{transform:none}',
'.sq-head{display:flex;align-items:center;gap:10px;padding:16px 16px 12px}',
'.sq-head h2{margin:0;font-size:16px;font-weight:750;letter-spacing:-.01em;flex:1}',
'.sq-close{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:#e8f2ff;font-size:14px;cursor:pointer;transition:background .15s}.sq-close:hover{background:rgba(255,255,255,.12)}',
'.sq-now{margin:0 16px 12px;padding:9px 12px;border-radius:12px;background:rgba(52,211,153,.07);border:1px solid rgba(52,211,153,.22);font-size:12px;color:#b8d6c8;display:flex;gap:8px;align-items:center;min-width:0}',
'.sq-now b{color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sq-now .dot{width:7px;height:7px;border-radius:50%;background:#34d399;flex:none;box-shadow:0 0 0 3px rgba(52,211,153,.18)}',
'.sq-tabs{display:flex;gap:6px;overflow-x:auto;padding:0 16px 12px;scrollbar-width:none;flex:none}.sq-tabs::-webkit-scrollbar{display:none}',
'.sq-tab{flex:none;display:flex;align-items:center;gap:6px;padding:7px 11px 7px 8px;border-radius:10px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.04);color:#c9d7f0;font:600 12px -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s}',
'.sq-tab:hover{background:rgba(255,255,255,.08)}.sq-tab img{width:20px;height:20px;object-fit:contain}.sq-tab small{color:#7f93b6;font-weight:600}',
'.sq-tab.active{background:#eaf1ff;border-color:#eaf1ff;color:#0a1328}.sq-tab.active small{color:#4b5a78}',
'.sq-body{flex:1;overflow-y:auto;padding:2px 16px 20px;-webkit-overflow-scrolling:touch}',
'.sq-team{display:flex;align-items:center;gap:12px;padding:14px;border-radius:16px;background:linear-gradient(135deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border:1px solid rgba(150,180,255,.14);border-left:3px solid var(--tc,#5edbff);margin-bottom:10px}',
'.sq-team img.crest{width:52px;height:56px;object-fit:contain;flex:none;filter:drop-shadow(0 6px 12px rgba(0,0,0,.5))}',
'.sq-team h3{margin:0;font-size:17px;font-weight:750;letter-spacing:-.01em;line-height:1.15}.sq-team .cap{font-size:12px;color:#8fa3c8;margin-top:3px}',
'.sq-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}',
'.sq-stat{padding:10px 11px;border-radius:12px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07)}.sq-stat b{display:block;font-size:19px;font-weight:750;color:#fff}.sq-stat span{font-size:9.5px;letter-spacing:.14em;color:#7f93b6;font-weight:700}',
'.sq-row{display:flex;align-items:center;gap:11px;padding:9px 6px;border-bottom:1px solid rgba(255,255,255,.055);border-radius:8px;transition:background .15s}.sq-row:hover{background:rgba(255,255,255,.03)}',
'.sq-num{width:20px;font-size:11px;color:#62759a;font-weight:700;text-align:right;flex:none}',
'.sq-photo{width:42px;height:42px;border-radius:11px;object-fit:cover;object-position:center 25%;background:#0f1d38;border:1px solid rgba(150,180,255,.18);flex:none}',
'.sq-photo.logo{object-fit:contain;padding:4px;background:#0b1530}',
'.sq-info{flex:1;min-width:0}.sq-name{display:flex;align-items:center;min-width:0}.sq-name b{font-size:14px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.sq-info small{display:block;font-size:11px;color:#8296ba;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.sq-price{font-size:15px;font-weight:750;color:#9fdcff;white-space:nowrap}.sq-price.free{font-size:10px;color:#86efac;letter-spacing:.08em;background:rgba(52,211,153,.08);border:1px solid rgba(52,211,153,.3);border-radius:7px;padding:4px 7px}',
'.sq-new{flex:none;font-size:9px;font-weight:800;letter-spacing:.08em;color:#04261a;background:#4ade80;border-radius:5px;padding:2px 6px;margin-left:6px}',
'.sq-empty{padding:26px 10px;text-align:center;color:#7f93b6;font-size:13px}',
'.sq-ov{display:flex;align-items:center;gap:11px;width:100%;text-align:left;padding:11px 12px;margin-bottom:8px;border-radius:14px;border:1px solid rgba(255,255,255,.07);border-left:3px solid var(--tc,#5edbff);background:rgba(255,255,255,.035);color:#e8f2ff;cursor:pointer;font:inherit;transition:background .15s,transform .15s}',
'.sq-ov:hover{background:rgba(255,255,255,.07);transform:translateX(-2px)}.sq-ov img{width:34px;height:36px;object-fit:contain;flex:none}',
'.sq-ov .n{flex:1;min-width:0}.sq-ov .n b{display:block;font-size:14px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sq-ov .n small{font-size:11px;color:#8296ba}',
'.sq-ov .m{text-align:right;font-size:10.5px;color:#8296ba;white-space:nowrap}.sq-ov .m b{display:block;font-size:15px;font-weight:750;color:#9fdcff}',
'.sq-cap{width:34px;height:34px;border-radius:50%;object-fit:cover;object-position:center 20%;flex:none;border:2px solid var(--tc,#5edbff);box-shadow:0 4px 10px -4px rgba(0,0,0,.7)}.sq-ov img.sq-cap,.bd-head img.sq-cap{width:34px;height:34px}',
'.sq-cap-big{width:58px;height:58px;border-radius:50%;object-fit:cover;object-position:center 20%;flex:none;border:2px solid var(--tc,#5edbff);box-shadow:0 8px 18px -8px rgba(0,0,0,.8)}',
'.sq-bar{display:block;height:4px;border-radius:3px;background:rgba(255,255,255,.07);margin-top:6px;overflow:hidden}.sq-bar i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#3b82f6,#22d3ee)}',
// ----- budget breakdown -----
'.bd-league{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:12px}',
'.bd-tile{padding:11px 12px;border-radius:14px;background:linear-gradient(160deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border:1px solid rgba(150,180,255,.14)}.bd-tile small{display:block;font-size:9.5px;letter-spacing:.14em;color:#7f93b6;font-weight:700;text-transform:uppercase}.bd-tile b{display:block;font-size:20px;font-weight:750;margin-top:3px;color:#fff}.bd-tile em{display:block;font-style:normal;font-size:11px;color:#8296ba;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
'.bd-tile.wide{grid-column:1/-1}',
'.bd-meter{height:6px;border-radius:4px;background:rgba(255,255,255,.07);margin-top:8px;overflow:hidden}.bd-meter i{display:block;height:100%;background:linear-gradient(90deg,#3b82f6,#22d3ee)}',
'.bd-section{display:flex;align-items:center;justify-content:space-between;margin:14px 2px 8px;font-size:10.5px;letter-spacing:.14em;color:#7f93b6;font-weight:700;text-transform:uppercase}',
'.bd-legend{display:flex;flex-wrap:wrap;gap:4px 10px;margin:0 2px 10px}.bd-legend span{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:#8fa3c8}.bd-legend i{width:8px;height:8px;border-radius:3px;background:var(--cat)}',
'.bd-team{padding:13px;border-radius:16px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.07);border-left:3px solid var(--tc,#5edbff);margin-bottom:10px;cursor:pointer;transition:background .15s}.bd-team:hover{background:rgba(255,255,255,.06)}',
'.bd-head{display:flex;align-items:center;gap:10px}.bd-head img{width:34px;height:36px;object-fit:contain;flex:none}.bd-name{flex:1;min-width:0}.bd-name b{display:block;font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bd-name small{font-size:11px;color:#8296ba}',
'.bd-left{text-align:right}.bd-left b{display:block;font-size:20px;font-weight:800;background:linear-gradient(180deg,#fff,#7cc8ff);-webkit-background-clip:text;background-clip:text;color:transparent}.bd-left small{font-size:10px;color:#7f93b6;letter-spacing:.06em}',
'.bd-bar{display:flex;height:9px;border-radius:6px;background:rgba(255,255,255,.07);overflow:hidden;margin:11px 0 7px;box-shadow:inset 0 1px 2px rgba(0,0,0,.45)}.bd-seg{display:block;height:100%;flex:none;background:var(--cat,#64748b)}.bd-seg+.bd-seg{box-shadow:inset 2px 0 0 rgba(7,11,25,.7)}',
'.bd-cats{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11px;color:#c3d1ea;margin-bottom:9px}.bd-cats span{display:inline-flex;align-items:center;gap:5px}.bd-cats i{width:8px;height:8px;border-radius:3px;background:var(--cat)}.bd-cats .bd-none{color:#6f82a6}',
'.bd-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.bd-grid div{padding:7px 8px;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.06);min-width:0}.bd-grid small{display:block;font-size:9px;letter-spacing:.12em;color:#7f93b6;font-weight:700;text-transform:uppercase;white-space:nowrap}.bd-grid b{display:block;font-size:13px;font-weight:700;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bd-grid .wide{grid-column:span 2}.bd-grid .pm b{color:#c4b5fd}.bd-grid .pm.used b{color:#7d8aa3;text-decoration:line-through}.bd-grid .under b{color:#fcd34d}',
'.bd-detail{padding:12px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);margin-bottom:12px}.bd-detail .bd-bar{margin-top:4px}',
'@media (max-width:700px),(max-height:520px){#kflSquads{width:100%;border-left:0}}',
'#kflSpectator.sq-open #kflRotate{display:none!important}',
'#kflWaiting{position:absolute;inset:0;display:none;align-items:center;justify-content:center;z-index:4;background:radial-gradient(ellipse at 50% 30%,#14244d,#04070f 70%)}',
'#kflWaiting.show{display:flex}',
'#kflWaiting .card{max-width:520px;margin:16px;text-align:center;padding:30px 26px;border-radius:22px;border:1px solid rgba(150,180,255,.18);background:rgba(10,16,34,.7);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:0 30px 70px -30px rgba(0,0,0,.9)}',
'#kflWaiting img{width:92px;height:96px;object-fit:contain;filter:drop-shadow(0 10px 20px rgba(0,0,0,.5))}',
'#kflWaiting h1{font-size:20px;font-weight:800;margin:16px 0 6px;letter-spacing:.12em}',
'#kflWaiting p{margin:0;color:#8fa3c8;font-size:14px;line-height:1.5}',
'#kflRotate{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:5;display:none;padding:7px 13px;border-radius:999px;background:rgba(10,16,34,.75);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid rgba(150,180,255,.22);font-size:12px;font-weight:600;white-space:nowrap}',
'@media (orientation:portrait) and (max-width:820px){#kflRotate{display:block}}',
'@media (max-height:520px){#kflChip,#kflActions button{padding:4px 9px;font-size:10px}#kflChip{left:4px;bottom:4px;opacity:.9}#kflActions{right:4px;bottom:4px;gap:5px}}'
    ].join('\n');
    document.head.appendChild(style);

    root = h('div', { id: 'kflSpectator', 'data-kfl-spectator-ui': '' });
    stageBox = h('div', { id: 'kflStageBox' });
    frame = h('iframe', { id: 'kflStageFrame', title: 'KCL live draft', scrolling: 'no', tabindex: '-1' });
    stageBox.appendChild(frame);
    chip = h('div', { id: 'kflChip', role: 'status', 'aria-live': 'polite' });
    chipDot = h('i'); chipText = h('span'); chip.appendChild(chipDot); chip.appendChild(chipText);
    waiting = h('div', { id: 'kflWaiting' });
    var logo = '';
    try { logo = LEAGUE_LOGO; } catch (e) {} // eslint-disable-line no-undef
    waiting.innerHTML = '<div class="card">' + (logo ? '<img alt="KCL" src="' + logo + '">' : '') +
      '<h1>KCL DRAFT DAY · LIVE</h1><p id="kflWaitingText">Connecting…</p></div>';
    rotateHint = h('div', { id: 'kflRotate' }, '↻ Rotate your phone for a bigger view');
    root.appendChild(stageBox); root.appendChild(waiting); root.appendChild(chip); root.appendChild(rotateHint);
    var actions = h('div', { id: 'kflActions' });
    var sqBtn = h('button', { id: 'kflSquadBtn', type: 'button', 'aria-controls': 'kflSquads', 'aria-expanded': 'false' }, '👥 Squads');
    sqBtn.addEventListener('click', function () { toggleSquads(); });
    actions.appendChild(sqBtn);
    if (document.documentElement.requestFullscreen) {
      fsBtn = h('button', { id: 'kflFs', type: 'button' }, '⛶ Full screen');
      fsBtn.addEventListener('click', function () {
        if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
        else document.documentElement.requestFullscreen().catch(function () {});
      });
      actions.appendChild(fsBtn);
    }
    root.appendChild(actions);
    buildSquads();
    document.body.appendChild(root);
    waitingText = document.getElementById('kflWaitingText');
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', function () { setTimeout(fit, 250); });
    fit();
  }

  // ---------- squads panel (spectator-only, independent of the projector view) ----------
  var sqPanel, sqNow, sqTabs, sqBody, sqOpen = false, sqTeam = 'all';

  function buildSquads() {
    sqPanel = h('aside', { id: 'kflSquads', role: 'dialog', 'aria-label': 'Team squads and budgets', 'aria-hidden': 'true' });
    sqPanel.innerHTML = '<div class="sq-head"><h2>👥 Squads & budgets</h2><button type="button" class="sq-close" aria-label="Close squads">✕</button></div>' +
      '<div class="sq-now" id="kflSqNow"></div><div class="sq-tabs" id="kflSqTabs" role="tablist"></div><div class="sq-body" id="kflSqBody"></div>';
    root.appendChild(sqPanel);
    sqNow = sqPanel.querySelector('#kflSqNow'); sqTabs = sqPanel.querySelector('#kflSqTabs'); sqBody = sqPanel.querySelector('#kflSqBody');
    sqPanel.querySelector('.sq-close').addEventListener('click', function () { toggleSquads(false); });
    sqPanel.addEventListener('click', function (e) {
      var pick = e.target.closest('[data-sq-team]');
      if (pick) { sqTeam = pick.getAttribute('data-sq-team'); sqBody.scrollTop = 0; renderSquads(true); }
    });
    window.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sqOpen) toggleSquads(false); });
  }

  function toggleSquads(force) {
    sqOpen = typeof force === 'boolean' ? force : !sqOpen;
    sqPanel.classList.toggle('open', sqOpen);
    sqPanel.setAttribute('aria-hidden', sqOpen ? 'false' : 'true');
    root.classList.toggle('sq-open', sqOpen);
    var b = document.getElementById('kflSquadBtn');
    if (b) { b.setAttribute('aria-expanded', String(sqOpen)); b.textContent = sqOpen ? '✕ Close squads' : '👥 Squads'; }
    if (sqOpen) renderSquads(true);
  }

  /* eslint-disable no-undef */
  function crestImg(tid, cls) {
    var src = (typeof TEAM_CRESTS !== 'undefined' && TEAM_CRESTS[tid]) || '';
    return src ? '<img class="' + cls + '" alt="" src="' + esc(src) + '">' : '';
  }

  function capImg(t, cls) {
    var src = (typeof CAPTAIN_PHOTOS !== 'undefined' && CAPTAIN_PHOTOS[t.id]) || '';
    return src ? '<img class="' + cls + '" alt="Captain ' + esc(t.captain) + '" src="' + esc(src) + '">' : '';
  }

  function teamPlayers(s, tid) {
    // Signing order: follow the sale history, then any others.
    var order = {}; (s.history || []).forEach(function (h, i) { if (h.teamId === tid) order[h.playerId] = i; });
    // Retained players first, then signings in the order they happened.
    var rank = function (p) { return p.round === 0 ? -1 : (order[p.id] === undefined ? 1e9 : order[p.id]); };
    return s.players.filter(function (p) { return p.teamId === tid; }).sort(function (a, b) { return rank(a) - rank(b); });
  }

  function renderSquads(tabsToo) {
    if (!sqOpen || !haveState) {
      if (sqOpen && !haveState) sqBody.innerHTML = '<div class="sq-empty">Waiting for the live draft…</div>';
      return;
    }
    var s = E.getState(), target = SQUAD_MAX || 24;
    if (sqTeam !== 'all' && sqTeam !== 'budgets' && !s.teams.some(function (t) { return t.id === sqTeam; })) sqTeam = 'all';

    // What's happening right now
    var cur = s.players.find(function (p) { return p.id === s.selectedPlayerId; });
    var top = topBid(s);
    sqNow.innerHTML = '<span class="dot"></span>' + (cur
      ? (cur.teamId ? 'Just signed: <b>' + esc(cur.name) + '</b>' : 'On the block: <b>' + esc(cur.name) + '</b>' + (top ? ' · ' + esc(money(top)) : ''))
      : 'Live draft in progress');

    if (tabsToo || sqTabs.childElementCount !== s.teams.length + 2) {
      sqTabs.innerHTML = '<button type="button" role="tab" class="sq-tab' + (sqTeam === 'all' ? ' active' : '') + '" data-sq-team="all">All teams</button>' +
        '<button type="button" role="tab" class="sq-tab' + (sqTeam === 'budgets' ? ' active' : '') + '" data-sq-team="budgets">💰 Budgets</button>' +
        s.teams.map(function (t) {
          return '<button type="button" role="tab" class="sq-tab' + (sqTeam === t.id ? ' active' : '') + '" data-sq-team="' + esc(t.id) + '">' +
            crestImg(t.id, '') + esc(t.name) + ' <small>' + teamPlayers(s, t.id).length + '</small></button>';
        }).join('');
      var act = sqTabs.querySelector('.active'); if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'center' });
    } else {
      s.teams.forEach(function (t) {
        var sm = sqTabs.querySelector('[data-sq-team="' + t.id + '"] small');
        if (sm) sm.textContent = teamPlayers(s, t.id).length;
      });
    }

    if (sqTeam === 'budgets') { sqBody.innerHTML = budgetsHtml(s); return; }

    if (sqTeam === 'all') {
      sqBody.innerHTML = s.teams.map(function (t) {
        var n = teamPlayers(s, t.id).length, left = teamRemaining(t.id);
        return '<button type="button" class="sq-ov" style="--tc:' + esc(t.color) + '" data-sq-team="' + esc(t.id) + '">' + crestImg(t.id, '') + capImg(t, 'sq-cap') +
          '<span class="n"><b>' + esc(t.name) + '</b><small>Captain ' + esc(t.captain) + ' · ' + n + '/' + target + ' players</small>' +
          '<span class="sq-bar"><i style="width:' + Math.min(100, n / target * 100) + '%"></i></span></span>' +
          '<span class="m"><b>' + esc(money(left)) + '</b>left</span></button>';
      }).join('');
      return;
    }

    var t = s.teams.find(function (x) { return x.id === sqTeam; });
    var list = teamPlayers(s, t.id);
    var spent = list.reduce(function (a, p) { return a + (Number(p.price) || 0); }, 0);
    var newest = (s.history || []).filter(function (h) { return h.teamId === t.id; }).slice(-1)[0];
    var html = '<div class="sq-team" style="--tc:' + esc(t.color) + '">' + crestImg(t.id, 'crest') +
      '<div style="flex:1;min-width:0"><h3>' + esc(t.name) + '</h3><div class="cap">Captain ' + esc(t.captain) + '</div></div>' + capImg(t, 'sq-cap-big') + '</div>' +
      '<div class="sq-stats"><div class="sq-stat"><b>' + list.length + '/' + target + '</b><span>PLAYERS</span></div>' +
      '<div class="sq-stat"><b>' + esc(money(spent)) + '</b><span>SPENT</span></div>' +
      '<div class="sq-stat"><b>' + esc(money(teamRemaining(t.id))) + '</b><span>LEFT</span></div></div>' + teamBudgetDetail(t);
    if (!list.length) html += '<div class="sq-empty">No players signed yet.</div>';
    html += list.map(function (p, i) {
      var photo = p.photo ? '<img class="sq-photo" loading="lazy" alt="" src="' + esc(p.photo) + '">' : '<img class="sq-photo logo" alt="" src="' + esc(LEAGUE_LOGO) + '">';
      var isNew = newest && newest.playerId === p.id;
      var meta = [p.position, p.age ? 'Age ' + p.age : '', p.region, p.matched ? 'price match' : ''].filter(Boolean).join(' · ');
      var price = p.round === 0 ? '<span class="sq-price free">RETAINED</span>' : p.round === 2 ? '<span class="sq-price free">ROUND 2 PICK</span>' : '<span class="sq-price">' + esc(money(p.price)) + (p.matched ? ' ↺' : '') + '</span>';
      return '<div class="sq-row"><span class="sq-num">' + (i + 1) + '</span>' + photo +
        '<div class="sq-info"><div class="sq-name"><b>' + esc(p.name) + '</b>' + (isNew ? '<span class="sq-new">LATEST</span>' : '') + '</div><small>' + esc(meta) + '</small></div>' + price + '</div>';
    }).join('');
    sqBody.innerHTML = html;
  }
  // ---------- budget breakdown (league + per team) ----------
  function catLegend(byCat) {
    var cats = CATEGORIES.concat(['Other']).filter(function (c) { return byCat[c]; });
    return cats.length ? cats.map(function (c) { return '<span class="' + catClass(c) + '"><i></i>' + esc(c) + ' ' + esc(money(byCat[c])) + '</span>'; }).join('')
      : '<span class="bd-none">No auction spending yet</span>';
  }

  function budgetCard(t) {
    var b = teamBudgetBreakdown(t.id), need = Math.max(0, SQUAD_MIN - b.squad);
    return '<article class="bd-team" style="--tc:' + esc(t.color) + '" data-sq-team="' + esc(t.id) + '">' +
      '<div class="bd-head">' + crestImg(t.id, '') + capImg(t, 'sq-cap') + '<div class="bd-name"><b>' + esc(t.name) + '</b><small>Captain ' + esc(t.captain) + '</small></div>' +
      '<div class="bd-left"><b>' + esc(money(b.remaining)) + '</b><small>left of ' + BUDGET + 'M</small></div></div>' +
      '<div class="bd-bar" title="Spent by category">' + budgetSegments(b, 'bd-seg') + '</div>' +
      '<div class="bd-cats">' + catLegend(b.byCat) + '</div>' +
      '<div class="bd-grid">' +
        '<div><small>Spent</small><b>' + esc(money(b.spent)) + '</b></div>' +
        '<div><small>Bought</small><b>' + b.bought + '</b></div>' +
        '<div><small>Avg price</small><b>' + (b.bought ? esc(money(b.avg)) : '—') + '</b></div>' +
        '<div class="wide"><small>Top buy</small><b>' + (b.top ? esc(b.top.name) + ' · ' + esc(money(b.top.price)) : '—') + '</b></div>' +
        '<div class="pm' + (b.pmUsed ? ' used' : '') + '"><small>Price match</small><b>' + (b.pmUsed ? 'Used' : 'Available') + '</b></div>' +
        '<div' + (need ? ' class="under"' : '') + '><small>Squad</small><b>' + b.squad + ' / ' + SQUAD_MAX + '</b></div>' +
        '<div><small>Retained</small><b>' + b.retained + '</b></div>' +
        '<div' + (need ? ' class="under"' : '') + '><small>' + (need ? 'Still needs' : 'Round 2 picks') + '</small><b>' + (need ? need + ' players' : b.picked) + '</b></div>' +
      '</div></article>';
  }

  function budgetsHtml(s) {
    var spent = leagueSpent(), bought = s.players.filter(function (p) { return p.teamId && p.round === 1; });
    var top = bought.slice().sort(function (a, b) { return (Number(b.price) || 0) - (Number(a.price) || 0); })[0];
    var topTeam = top ? s.teams.find(function (t) { return t.id === top.teamId; }) : null;
    var order = s.teams.slice().sort(function (a, b) { return teamRemaining(b.id) - teamRemaining(a.id); });
    return '<div class="bd-league">' +
      '<div class="bd-tile wide"><small>League spend</small><b>' + esc(money(spent)) + ' <span style="font-size:13px;color:#7f93b6;font-weight:600">of ' + esc(money(LEAGUE_BUDGET)) + '</span></b>' +
        '<div class="bd-meter"><i style="width:' + Math.min(100, 100 * spent / LEAGUE_BUDGET) + '%"></i></div></div>' +
      '<div class="bd-tile"><small>League balance</small><b>' + esc(money(LEAGUE_BUDGET - spent)) + '</b></div>' +
      '<div class="bd-tile"><small>Players bought</small><b>' + bought.length + '</b><em>' + (bought.length ? 'avg ' + esc(money(spent / bought.length)) : 'Round 1 auction') + '</em></div>' +
      '<div class="bd-tile wide"><small>Record signing</small><b>' + (top ? esc(money(top.price)) : '—') + '</b><em>' + (top ? esc(top.name) + ' · ' + esc(topTeam ? topTeam.name : '') : 'Awaiting first sale') + '</em></div>' +
      '</div><div class="bd-section"><span>Teams · most budget left first</span></div>' +
      '<div class="bd-legend">' + CATEGORIES.map(function (c) { return '<span class="' + catClass(c) + '"><i></i>' + esc(c) + '</span>'; }).join('') + '</div>' +
      order.map(budgetCard).join('');
  }

  function teamBudgetDetail(t) {
    var b = teamBudgetBreakdown(t.id);
    return '<div class="bd-detail"><div class="bd-section" style="margin:0 0 6px"><span>Budget breakdown</span><span>' + esc(money(b.spent)) + ' spent</span></div>' +
      '<div class="bd-bar">' + budgetSegments(b, 'bd-seg') + '</div><div class="bd-cats">' + catLegend(b.byCat) + '</div>' +
      '<div class="bd-grid"><div><small>Bought</small><b>' + b.bought + '</b></div><div><small>Avg price</small><b>' + (b.bought ? esc(money(b.avg)) : '—') + '</b></div>' +
      '<div class="pm' + (b.pmUsed ? ' used' : '') + '"><small>Price match</small><b>' + (b.pmUsed ? 'Used' : 'Available') + '</b></div>' +
      '<div class="wide"><small>Top buy</small><b>' + (b.top ? esc(b.top.name) + ' · ' + esc(money(b.top.price)) : '—') + '</b></div>' +
      '<div><small>Retained · picks</small><b>' + b.retained + ' · ' + b.picked + '</b></div></div></div>';
  }
  /* eslint-enable no-undef */

  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var s = Math.min(vw / STAGE_W, vh / STAGE_H);
    var x = Math.max(0, (vw - STAGE_W * s) / 2), y = Math.max(0, (vh - STAGE_H * s) / 2);
    stageBox.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
  }

  // The engine calls window.open('', 'KFLAudience') → we return the frame's window.
  window.__kflStageWindow = function () { return frame.contentWindow; };

  function openStage() {
    openAudience(); // eslint-disable-line no-undef
    var w = frame.contentWindow, d = w.document;
    var css = d.createElement('style');
    css.textContent = '#audiencePrev,#audienceNext,#fullscreenAudience{display:none!important}html,body{overflow:hidden!important}';
    d.head.appendChild(css);
    ['keydown', 'keyup', 'keypress'].forEach(function (t) {
      w.addEventListener(t, function (e) { e.stopImmediatePropagation(); }, true);
    });
  }

  // ---------- status ----------
  var rtState = 'off', lastAppliedAt = 0, haveState = false, fetchFailures = 0;

  function paint() {
    var cls = '', text;
    if (!haveState) { text = 'Connecting…'; }
    else if (rtState === 'SUBSCRIBED') { cls = 'live'; text = 'LIVE'; }
    else if (!CFG.supabaseUrl) { cls = fetchFailures ? 'bad' : 'live'; text = fetchFailures ? 'Reconnecting…' : 'LIVE'; }
    else { cls = fetchFailures ? 'bad' : 'live'; text = fetchFailures ? 'Reconnecting… showing last update' : 'LIVE · backup feed'; }
    chip.className = cls;
    chipText.textContent = text;
  }

  function showWaiting(msg) {
    waiting.classList.toggle('show', !!msg);
    if (msg) waitingText.textContent = msg;
  }

  // ---------- data ----------
  var cur = { seq: 0 }, roster = { hash: null, data: null }, pending = null, busy = false;

  function getJSON(url) {
    return fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-cache' }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok || j.ok === false) throw new Error(j.error || ('HTTP ' + r.status)); return j; });
    });
  }

  function loadRoster(hash) {
    if (roster.hash === hash && roster.data) return Promise.resolve();
    return getJSON('/api/state?roster=' + encodeURIComponent(hash)).then(function (j) {
      if (j.data && Array.isArray(j.data.players)) roster = { hash: j.hash, data: j.data };
    });
  }

  function offer(row) {
    if (!row) return;
    var seq = Number(row.seq) || 0;
    if (!row.live) {
      if (!haveState) showWaiting('The draft hasn’t started broadcasting yet. Keep this page open — it updates automatically.');
      return;
    }
    if (seq <= cur.seq) return;
    if (!pending || seq > pending.seq) pending = { seq: seq, live: row.live, roster_hash: row.roster_hash };
    pump();
  }

  function pump() {
    if (busy || !pending) return;
    var row = pending; pending = null; busy = true;
    loadRoster(row.roster_hash).then(function () {
      if (!roster.data) throw new Error('Roster not available yet');
      try { if (row.seq > cur.seq) apply(row); }
      catch (e) { console.error('[KFL spectator] could not apply update', e); } // skip a bad update, keep going
      busy = false; pump();
    }, function (e) {
      console.warn('[KFL spectator] roster fetch failed, retrying', e);
      if (!pending) pending = row;
      setTimeout(function () { busy = false; pump(); }, 1500);
    });
  }

  function apply(row) {
    var live = row.live, data = roster.data;
    var rosterById = {};
    var players = data.players.map(function (p) {
      rosterById[p.id] = p;
      var c = {}; for (var k in p) c[k] = p[k];
      c.photo = ''; c.teamId = null; c.price = null; c.round = null;
      return c;
    });
    var byId = {}; players.forEach(function (p) { byId[p.id] = p; });
    (live.alloc || []).forEach(function (a) {
      var p = byId[a[0]];
      if (p && a[1]) { p.teamId = a[1]; p.price = a[2]; p.round = a[3]; p.matched = !!a[4]; }
    });
    var full = {};
    for (var k in live) full[k] = live[k];
    full.teams = data.teams; full.players = players;
    full.undoStack = []; full.redoStack = []; full.auditLog = []; full.checkpoint = null;

    var next = E.validate(full);
    next.players.forEach(function (p) {
      var r = rosterById[p.id];
      var src = (r && r.hasPhoto === false) ? '' : E.photos[p.id];
      p.photo = src ? abs(src) : '';
    });
    next.autoAdvanceOn = false; // spectators never advance players themselves

    var prev = haveState ? E.getState() : null;
    var events = prev ? diff(prev, next) : null;

    E.setState(next);
    E.setBreak(!!live.intermission);
    if (live.squadPage === 0 || live.squadPage === 1) E.setSquadPage(live.squadPage);

    // Organiser moved on while a SOLD/UNSOLD overlay was still playing → clear it, like the projector.
    var act = E.getActiveSold();
    if (prev && act && prev.selectedPlayerId !== next.selectedPlayerId && act.pid !== next.selectedPlayerId) clearSoldAnimation(); // eslint-disable-line no-undef

    updateAudience(); // eslint-disable-line no-undef
    cur.seq = row.seq; haveState = true; lastAppliedAt = Date.now(); fetchFailures = 0;
    showWaiting('');
    paint();
    if (events) animate(events, prev, next);
    try { renderSquads(false); } catch (e) { console.warn('[KFL spectator] squads panel', e); }
  }

  function diff(prev, next) {
    var pmap = {}; prev.players.forEach(function (p) { pmap[p.id] = p; });
    var signed = [], reversed = [];
    next.players.forEach(function (p) {
      var o = pmap[p.id];
      if (!o) return;
      if (p.teamId && !o.teamId) signed.push(p);
      if (!p.teamId && o.teamId) reversed.push({ p: p, team: o.teamId, price: o.price });
    });
    var prevUnsold = prev.unsoldIds || [];
    var newUnsold = (next.unsoldIds || []).filter(function (id) { return prevUnsold.indexOf(id) < 0; });
    var prevMax = 0; prev.players.forEach(function (p) { if (p.teamId) prevMax = Math.max(prevMax, Number(p.price) || 0); });
    var prevTop = topBid(prev), nextTop = topBid(next);
    var pr = prev.pickOrder, nx = next.pickOrder;
    var newOrder = !!nx && next.roundMode === 2 && (!pr || pr.round !== nx.round || pr.order.join() !== nx.order.join());
    return { signed: signed, reversed: reversed, newUnsold: newUnsold, prevMax: prevMax, newOrder: newOrder,
      bidUp: prev.selectedPlayerId === next.selectedPlayerId && nextTop > prevTop };
  }

  function topBid(s) {
    var b = (s.bidBoard && s.bidBoard.bids) || {}, m = 0;
    for (var k in b) m = Math.max(m, Number(b[k]) || 0);
    return m;
  }

  function animate(ev, prev, next) {
    /* eslint-disable no-undef */
    try {
      if (ev.signed.length === 1 && !ev.reversed.length) {
        var p = ev.signed[0], t = teamById(p.teamId);
        if (!t) return;
        if (p.round === 2) {
          clearSoldAnimation();
          var o = overlayAudience('phase-sold', '<div class="kfl-sold-word">PICKED!</div><div class="kfl-sold-name">' + esc(p.name) +
            '</div><div class="kfl-sold-team">' + teamCrest(p.teamId, 'kfl-sold-large-crest') + esc(t.name) +
            '</div><div class="kfl-sold-captain">ROUND 2 · NO BUDGET DEDUCTION</div>');
          if (o) timed(function () { o.remove(); }, 1700);
          if (ev.newOrder) setTimeout(playPickOrderReveal, 2150);
          return;
        }
        var count = next.players.filter(function (q) { return q.teamId === p.teamId; }).length;
        var isRecord = ev.prevMax > 0 && Number(p.price) > ev.prevMax;
        playSoldAnimation(p.id, p.teamId, p.price, true, isRecord, count === SQUAD_MAX);
        return;
      }
      if (ev.newUnsold.length === 1 && !ev.signed.length) { playUnsoldAnimation(ev.newUnsold[0]); return; }
      if (ev.reversed.length === 1 && !ev.signed.length) {
        var r = ev.reversed[0], team = prev.teams.find(function (x) { return x.id === r.team; });
        playReversedAnimation(r.p.name, team ? team.name : 'Team', r.price);
        return;
      }
      if (ev.newOrder) { playPickOrderReveal(); return; }
      if (ev.bidUp) pulseBid();
    } catch (e) { console.warn('[KFL spectator] animation skipped', e); }
    /* eslint-enable no-undef */
  }

  // ---------- transport ----------
  var pollTimer = null;
  function poll() {
    clearTimeout(pollTimer);
    getJSON('/api/state').then(function (j) {
      fetchFailures = 0;
      offer(j);
      if (!j.live && !haveState) showWaiting('The draft hasn’t started broadcasting yet. Keep this page open — it updates automatically.');
    }).catch(function (e) {
      fetchFailures++;
      console.warn('[KFL spectator] fetch failed', e);
      if (!haveState) showWaiting('Can’t reach the live feed yet — retrying…');
    }).finally(function () {
      paint();
      var every = rtState === 'SUBSCRIBED' ? 15000 : 1200;
      if (document.hidden) every = Math.max(every, 10000);
      pollTimer = setTimeout(poll, every);
    });
  }

  function startRealtime() {
    if (!CFG.supabaseUrl || !CFG.supabaseKey || !window.supabase || !window.supabase.createClient) return;
    try {
      var client = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 20 } }
      });
      client.channel('kfl-live-' + EVENT)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'kfl_live', filter: 'id=eq.' + EVENT }, function (payload) {
          var row = payload && payload.new;
          if (row && row.live && row.seq) offer(row); else poll();
        })
        .subscribe(function (st) {
          var was = rtState; rtState = st; paint();
          if (st === 'SUBSCRIBED' && was !== 'SUBSCRIBED') poll(); // catch anything missed while connecting
          if (st !== 'SUBSCRIBED') { clearTimeout(pollTimer); pollTimer = setTimeout(poll, 1500); }
        });
    } catch (e) { console.warn('[KFL spectator] realtime unavailable, using backup feed', e); }
  }

  // ---------- start ----------
  function start() {
    // Make built-in photo paths absolute (the engine only accepts http(s) photo URLs).
    for (var n in E.photos) if (E.photos[n] && E.photos[n].charAt(0) === '/') E.photos[n] = abs(E.photos[n]);
    buildChrome();
    openStage();
    showWaiting('Connecting to the live draft…');
    paint();
    poll();
    startRealtime();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
  }

  window.KFLSpectator = { status: function () { return { seq: cur.seq, realtime: rtState, haveState: haveState, lastAppliedAt: lastAppliedAt }; } };
  start();
})();
