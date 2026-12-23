/* ==========================================================================
   NEON ARCADE · INTERFAZ
   Catálogo, filtros, favoritos, logros y el modal donde corren los juegos.
   ========================================================================== */

(function () {
  'use strict';

  var $ = function (s) { return document.querySelector(s); };

  var modal      = $('#modal');
  var modalBody  = $('#modal-body');
  var grid       = $('#grid');
  var emptyEl    = $('#empty');
  var toastEl    = $('#toast');

  var filter = 'todos';
  var query  = '';
  var currentGame  = null;
  var currentHandle = null;
  var toastTimer   = null;

  /* ---------------------------------------------------------- UTILIDADES */

  function rgba(hex, a) {
    var h = String(hex || '#22d3ee').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) n = 0x22d3ee;
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function slug(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function stars(r) {
    var n = Math.max(0, Math.min(5, Math.round(r)));
    return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
  }

  function toast(html) {
    toastEl.innerHTML = html;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3200);
  }

  /* ------------------------------------------------------------- STATS */

  function renderStats() {
    var d = Store.load();
    var p = Store.levelProgress();
    var total = GameRegistry.all().length;

    $('#stat-coins').textContent  = d.coins;
    $('#stat-level').textContent  = p.lvl;
    $('#stat-games').textContent  = total;
    $('#stat-plays').textContent  = d.plays;
    $('#stat-ach').textContent    = d.achievements.length + '/' + Achievements.length;
    $('#stat-progress').textContent = Math.round(p.pct * 100) + '%';
    $('#stat-progress-lbl').textContent = 'Nivel ' + p.lvl;
    $('#xp-fill').style.width = (p.pct * 100) + '%';
    $('#ach-count').textContent = d.achievements.length + ' / ' + Achievements.length + ' desbloqueados';
    $('#btn-mute').textContent = d.muted ? '🔇' : '🔊';
    $('#mb-best').textContent = currentGame ? Store.getBest(currentGame.id) : 0;
  }

  /* ------------------------------------------------------------ FILTROS */

  function renderFilters() {
    var items = [
      { v: 'todos', l: 'Todos', i: '🎮' },
      { v: 'favoritos', l: 'Favoritos', i: '★' },
      { v: 'recientes', l: 'Recientes', i: '🕑' }
    ];
    GameRegistry.categories().forEach(function (c) {
      items.push({ v: 'cat:' + c, l: c, i: '🏷️' });
    });

    $('#filters').innerHTML = items.map(function (it) {
      return '<button class="chip' + (filter === it.v ? ' on' : '') + '" data-filter="' +
        it.v + '" role="tab" aria-selected="' + (filter === it.v) + '">' +
        it.i + ' ' + it.l + '</button>';
    }).join('');
  }

  function visibleGames() {
    var list;

    if (filter === 'favoritos') {
      list = GameRegistry.all().filter(function (g) { return Store.isFav(g.id); });
    } else if (filter === 'recientes') {
      list = Store.recent
        .map(function (id) { return GameRegistry.get(id); })
        .filter(Boolean);
    } else if (filter.indexOf('cat:') === 0) {
      var cat = filter.slice(4);
      list = GameRegistry.all().filter(function (g) { return g.category === cat; });
    } else {
      list = GameRegistry.all();
    }

    if (query) {
      var q = slug(query);
      list = list.filter(function (g) {
        var hay = slug([g.title, g.description, g.category, (g.tags || []).join(' ')].join(' '));
        return hay.indexOf(q) >= 0;
      });
    }
    return list;
  }

  /* ------------------------------------------------------------ TARJETAS */

  function cardHTML(g, i) {
    var fav  = Store.isFav(g.id);
    var best = Store.getBest(g.id);
    var diff = slug(g.difficulty);

    return '' +
    '<article class="card" data-id="' + g.id + '" style="--c:' + g.color +
      ';--c-soft:' + rgba(g.color, .30) + ';animation-delay:' + (i * 45) + 'ms">' +
      '<div class="card-art">' +
        '<span class="card-cat">' + g.category + '</span>' +
        '<button class="fav' + (fav ? ' on' : '') + '" data-fav="' + g.id + '"' +
          ' aria-label="Favorito" aria-pressed="' + fav + '">★</button>' +
        '<span class="card-emoji">' + (g.emoji || '🎮') + '</span>' +
      '</div>' +
      '<div class="card-body">' +
        '<h3>' + g.title + '</h3>' +
        '<p>' + g.description + '</p>' +
        '<div class="card-meta">' +
          '<span class="diff d-' + diff + '">' + g.difficulty + '</span>' +
          '<span class="stars" title="' + g.rating + ' / 5">' + stars(g.rating) + '</span>' +
          (best ? '<span class="card-best">🏆 <b>' + best + '</b></span>' : '') +
        '</div>' +
        '<button class="btn btn-play" data-play="' + g.id + '">▶ JUGAR</button>' +
      '</div>' +
    '</article>';
  }

  function renderGrid() {
    var list = visibleGames();
    grid.innerHTML = list.map(cardHTML).join('');
    emptyEl.hidden = list.length > 0;
  }

  /* ------------------------------------------------------------- LOGROS */

  function renderAchievements() {
    var d = Store.load();
    $('#ach-grid').innerHTML = Achievements.map(function (a) {
      var on = d.achievements.indexOf(a.id) >= 0;
      return '<div class="ach' + (on ? ' on' : '') + '">' +
        '<span class="ach-ico">' + (on ? a.icon : '🔒') + '</span>' +
        '<div><h4>' + a.title + '</h4><p>' + a.desc + '</p></div>' +
        '<span class="ach-mark">' + (on ? '✓' : '') + '</span>' +
      '</div>';
    }).join('');
  }

  /* -------------------------------------------------------------- MODAL */

  function openGame(id) {
    var g = GameRegistry.get(id);
    if (!g) return;

    closeGame(true);

    currentGame = g;
    $('#mb-emoji').textContent   = g.emoji || '🎮';
    $('#mb-title').textContent   = g.title;
    $('#mb-controls').textContent = g.controls || '';
    $('#mb-best').textContent    = Store.getBest(g.id);

    modalBody.innerHTML = '';
    modalBody.scrollTop = 0;

    // Se abre ANTES de montar: los juegos miden su lienzo al entrar.
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
    $('#mb-close').focus();

    var ctx = createGameContext(g);
    ctx.close = function () { closeGame(); };

    try {
      currentHandle = g.mount(modalBody, ctx);
    } catch (err) {
      console.error('Error al montar "' + g.id + '":', err);
      modalBody.innerHTML = '<div class="game-error">⚠️ No se pudo cargar este juego.<br>' +
        '<small>' + (err && err.message ? err.message : err) + '</small></div>';
      currentHandle = null;
    }

    Store.pushRecent(g.id);
    Sfx.play('click');
  }

  function closeGame(silent) {
    if (currentHandle && typeof currentHandle.destroy === 'function') {
      try { currentHandle.destroy(); } catch (e) { console.error(e); }
    }
    currentHandle = null;
    currentGame = null;
    modalBody.innerHTML = '';
    modal.classList.remove('open');
    document.body.style.overflow = '';
    if (!silent) {
      Sfx.play('click');
      renderGrid();
      renderStats();
    }
  }

  /* -------------------------------------------------------------- EVENTOS */

  grid.addEventListener('click', function (e) {
    var play = e.target.closest('[data-play]');
    if (play) { openGame(play.getAttribute('data-play')); return; }

    var fav = e.target.closest('[data-fav]');
    if (fav) {
      var id = fav.getAttribute('data-fav');
      var on = Store.toggleFav(id);
      fav.classList.toggle('on', on);
      fav.setAttribute('aria-pressed', String(on));
      Sfx.play('click');
      evaluateAchievements();
      if (filter === 'favoritos') renderGrid();
      renderStats();
    }
  });

  $('#filters').addEventListener('click', function (e) {
    var chip = e.target.closest('[data-filter]');
    if (!chip) return;
    filter = chip.getAttribute('data-filter');
    Sfx.play('click');
    renderFilters();
    renderGrid();
  });

  $('#search').addEventListener('input', function (e) {
    query = e.target.value;
    renderGrid();
  });

  $('#btn-random').addEventListener('click', function () {
    var g = GameRegistry.random();
    if (g) openGame(g.id);
  });

  $('#btn-mute').addEventListener('click', function () {
    var muted = Store.toggleMute();
    $('#btn-mute').textContent = muted ? '🔇' : '🔊';
    if (!muted) Sfx.play('coin');
  });

  $('#mb-close').addEventListener('click', function () { closeGame(); });

  $('#mb-full').addEventListener('click', function () {
    var el = $('#modal-panel');
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen();
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  });

  modal.addEventListener('click', function (e) {
    if (e.target === modal) closeGame();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('open')) closeGame();
  });

  /* ------------------------------------------------------------- ARRANQUE */

  Store.subscribe(renderStats);

  onAchievement(function (a) {
    Sfx.play('ach');
    toast('<span class="t-ico">🏆</span><div><b>¡LOGRO DESBLOQUEADO!</b>' +
      '<span>' + a.icon + ' ' + a.title + ' — ' + a.desc + '</span></div>');
    renderAchievements();
  });

  evaluateAchievements();
  renderFilters();
  renderGrid();
  renderAchievements();
  renderStats();

  // Si el catálogo está vacío (alguien borró los juegos) avisa en consola.
  if (!GameRegistry.all().length) {
    console.warn('[NEON ARCADE] No hay juegos registrados. Revisa js/games/.');
  }

})();
