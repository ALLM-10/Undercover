// État global de l'application
let state = {
    playerCount: 6,
    playerNames: Array.from({ length: 16 }, (_, i) => `Joueur ${i + 1}`),
    ucCount: 1,
    mwCount: 1,
    mwBetEnabled: true,
    wordPairs: [],
    currentPair: null,
    civilWord: '',
    ucWord: '',
    players: [], // { id, name, role: 'civil'|'uc'|'mw', word, alive, acceptedBet }
    revealIndex: 0,
    cardFlipped: false,
    round: 1,
    timerSeconds: 120,
    timerInterval: null,
    timerRunning: false,
    pendingMwEliminated: null,
    pendingElimPlayer: null,
    pendingPeekPlayer: null
};
​
// Helpers DOM
const $ = (id) => document.getElementById(id);
​
// Afficher un toast non-intrusif
function showToast(msg, icon = 'fa-circle-info', color = 'text-neonCyan') {
    const toast = $('toast');
    $('toast-msg').textContent = msg;
    $('toast-icon').className = `fa-solid ${icon} ${color}`;
    toast.classList.remove('hidden');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
}
​
// Normaliser un mot pour comparaison (minuscules, sans accents ni espaces superflus)
function normalizeWord(str) {
    return (str || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}
​
// Charger les données depuis localStorage
function loadStorage() {
    try {
        const savedPairs = JSON.parse(localStorage.getItem(STORAGE_KEY_PAIRS));
        if (Array.isArray(savedPairs) && savedPairs.length > 0) {
            state.wordPairs = savedPairs;
        } else {
            state.wordPairs = [...DEFAULT_WORD_PAIRS];
            savePairs();
        }
​
        const savedNames = JSON.parse(localStorage.getItem(STORAGE_KEY_NAMES));
        if (Array.isArray(savedNames) && savedNames.length > 0) {
            savedNames.forEach((n, i) => {
                if (i < 16 && n) state.playerNames[i] = n;
            });
        }
    } catch (e) {
        state.wordPairs = [...DEFAULT_WORD_PAIRS];
    }
    updateWordCountBadge();
}
​
function savePairs() {
    localStorage.setItem(STORAGE_KEY_PAIRS, JSON.stringify(state.wordPairs));
    updateWordCountBadge();
}
​
function saveNames() {
    localStorage.setItem(STORAGE_KEY_NAMES, JSON.stringify(state.playerNames));
}
​
function updateWordCountBadge() {
    $('header-word-count').textContent = state.wordPairs.length;
}
​
// Suggestion automatique équilibrée des rôles
function autoBalanceRoles() {
    const n = state.playerCount;
    if (n <= 4) {
        state.ucCount = 1;
        state.mwCount = 0;
    } else if (n === 5) {
        state.ucCount = 1;
        state.mwCount = 1;
    } else if (n <= 7) {
        state.ucCount = 1;
        state.mwCount = 1;
    } else if (n <= 10) {
        state.ucCount = 2;
        state.mwCount = 1;
    } else if (n <= 13) {
        state.ucCount = 3;
        state.mwCount = 1;
    } else {
        state.ucCount = 3;
        state.mwCount = 2;
    }
    renderSetup();
}
​
// Mise à jour de l'écran de configuration
function renderSetup() {
    const n = state.playerCount;
    const civils = n - state.ucCount - state.mwCount;
​
    $('range-players').value = n;
    $('setup-player-count-badge').textContent = `${n} joueurs`;
    $('role-civils-count').textContent = civils;
    $('role-uc-count').textContent = state.ucCount;
    $('role-mw-count').textContent = state.mwCount;
​
    renderNameInputs();
}
​
function renderNameInputs() {
    const container = $('names-container');
    container.innerHTML = '';
    for (let i = 0; i < state.playerCount; i++) {
        const input = document.createElement('input');
        input.type = 'text';
        input.value = state.playerNames[i];
        input.placeholder = `Joueur ${i + 1}`;
        input.className = 'w-full px-3 py-2 rounded-xl bg-appBg border border-blue-300/20 text-xs text-white placeholder-blue-200/50 focus:outline-none focus:border-blue-400';
        input.addEventListener('input', (e) => {
            state.playerNames[i] = e.target.value || `Joueur ${i + 1}`;
            saveNames();
        });
        container.appendChild(input);
    }
}
​
// Changer de vue
function switchView(viewId) {
    ['view-setup', 'view-reveal', 'view-game', 'view-gameover'].forEach(id => {
        $(id).classList.toggle('hidden', id !== viewId);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
​
// Démarrer une nouvelle partie
function startGame() {
    if (state.wordPairs.length === 0) {
        showToast('Ajoute au moins une paire de mots !', 'fa-triangle-exclamation', 'text-amber-400');
        openWordsModal();
        return;
    }
    const maxImpostors = Math.floor((state.playerCount - 1) / 2);
    if (state.ucCount + state.mwCount > maxImpostors) {
        showToast(`Maximum ${maxImpostors} imposteur(s) pour ${state.playerCount} joueurs !`, 'fa-triangle-exclamation', 'text-rose-400');
        return;
    }
    if (state.ucCount === 0 && state.mwCount === 0) {
        showToast('Il faut au moins 1 imposteur ou Mr. White !', 'fa-triangle-exclamation', 'text-rose-400');
        return;
    }
​
    state.mwBetEnabled = $('toggle-mw-bet').checked;
​
    // Tirage d'une paire en évitant la répétition immédiate si possible
    let lastIdx = parseInt(localStorage.getItem(STORAGE_KEY_LAST_PAIR), 10);
    let idx = Math.floor(Math.random() * state.wordPairs.length);
    if (state.wordPairs.length > 1 && idx === lastIdx) {
        idx = (idx + 1) % state.wordPairs.length;
    }
    localStorage.setItem(STORAGE_KEY_LAST_PAIR, String(idx));
    const pair = state.wordPairs[idx];
    state.currentPair = pair;
​
    // Tirage 50/50 aléatoire du mot Civil / Undercover !
    if (Math.random() < 0.5) {
        state.civilWord = pair[0];
        state.ucWord = pair[1];
    } else {
        state.civilWord = pair[1];
        state.ucWord = pair[0];
    }
​
    // Attribution des rôles mélangés
    const roles = [];
    for (let i = 0; i < state.ucCount; i++) roles.push('uc');
    for (let i = 0; i < state.mwCount; i++) roles.push('mw');
    while (roles.length < state.playerCount) roles.push('civil');
​
    // Mélange Fisher-Yates
    for (let i = roles.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [roles[i], roles[j]] = [roles[j], roles[i]];
    }
​
    state.players = roles.map((role, i) => ({
        id: i,
        name: (state.playerNames[i] || `Joueur ${i + 1}`).trim(),
        role,
        word: role === 'civil' ? state.civilWord : (role === 'uc' ? state.ucWord : ''),
        alive: true,
        acceptedBet: false
    }));
​
    state.revealIndex = 0;
    state.round = 1;
    resetTimer();
    switchView('view-reveal');
    renderRevealCard();
}
​
// Afficher la carte de passation pour le joueur courant
function renderRevealCard() {
    const p = state.players[state.revealIndex];
    state.cardFlipped = false;
​
    const flipCard = $('flip-card');
    // Désactive temporairement la transition pour refermer instantanément sans flash
    flipCard.style.transition = 'none';
    flipCard.classList.remove('flipped');
    // Force le recalcul du style (reflow) puis réactive la transition
    void flipCard.offsetWidth;
    flipCard.style.transition = '';
​
    $('reveal-player-name').textContent = p.name;
    $('reveal-progress-text').textContent = `Joueur ${state.revealIndex + 1} / ${state.players.length}`;
    $('reveal-progress-bar').style.width = `${((state.revealIndex + 1) / state.players.length) * 100}%`;
​
    const btnNext = $('btn-next-player');
    btnNext.disabled = true;
    btnNext.className = 'w-full py-3.5 rounded-2xl bg-cardBg text-blue-200/40 font-bold text-base transition flex items-center justify-center gap-2 disabled:cursor-not-allowed';
​
    // Préparation face arrière (fond clair sobre pour une lisibilité parfaite)
    const badge = $('reveal-role-badge');
    const wordEl = $('reveal-word');
    const backCard = $('card-back-content');
    const mwBetContainer = $('mw-bet-container');
​
    mwBetContainer.classList.add('hidden');
    $('mw-first-letter-box').classList.add('hidden');
    $('mw-bet-choices').classList.remove('hidden');
​
    if (p.role === 'mw') {
        backCard.className = 'flip-card-back bg-slate-50 border-2 border-amber-300 shadow-md flex flex-col items-center justify-center p-5 text-center';
        badge.className = 'px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2 bg-amber-100 text-amber-800';
        badge.textContent = 'MR. WHITE';
        wordEl.textContent = 'Aucun mot !';
        wordEl.className = 'font-extrabold text-3xl text-amber-700 mb-1.5';
        if (state.mwBetEnabled) {
            mwBetContainer.classList.remove('hidden');
        }
    } else {
        backCard.className = 'flip-card-back bg-slate-50 border-2 border-blue-200 shadow-md flex flex-col items-center justify-center p-5 text-center';
        badge.className = 'px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider mb-2 bg-blue-100 text-blue-800';
        badge.textContent = 'TON MOT SECRET';
        wordEl.textContent = p.word;
        wordEl.className = 'font-extrabold text-3xl text-slate-900 break-words mb-2 leading-tight';
    }
}
​
// Retourner la carte
function flipRevealCard() {
    if (state.cardFlipped) return;
    state.cardFlipped = true;
    $('flip-card').classList.add('flipped');
​
    const btnNext = $('btn-next-player');
    btnNext.disabled = false;
    btnNext.className = 'w-full py-3.5 rounded-2xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-base shadow-sm active:scale-98 transition flex items-center justify-center gap-2';
}
​
// Passer au joueur suivant ou lancer la phase de débat
function nextRevealPlayer() {
    if (!state.cardFlipped) return;
    const flipCard = $('flip-card');
    const btnNext = $('btn-next-player');
    btnNext.disabled = true;
​
    // Referme la carte d'abord, puis charge le mot suivant une fois cachée
    flipCard.classList.remove('flipped');
    setTimeout(() => {
        state.revealIndex++;
        if (state.revealIndex >= state.players.length) {
            enterGamePhase();
        } else {
            renderRevealCard();
        }
    }, 300);
}
​
// Entrer dans la phase de débat / vote
function enterGamePhase() {
    switchView('view-game');
    buildSpeakingOrder();
    renderGamePlayers();
}
​
// Construire l'ordre de passage (Mr. White 1er s'il a accepté le pari,
// jamais 1er s'il ne l'a pas accepté, aléatoire sinon, et sans aucun indice visuel)
function buildSpeakingOrder() {
    const betters = state.players.filter(p => p.acceptedBet).sort(() => Math.random() - 0.5);
    const others = state.players.filter(p => !p.acceptedBet).sort(() => Math.random() - 0.5);
    let ordered = [...betters, ...others];
​
    // Si aucun Mr. White n'a accepté le pari, s'assurer qu'un Mr. White ne passe jamais en premier
    if (betters.length === 0 && ordered.length > 1 && ordered[0].role === 'mw') {
        const firstNonMwIdx = ordered.findIndex(p => p.role !== 'mw');
        if (firstNonMwIdx > 0) {
            const mwPlayer = ordered.shift();
            const insertPos = 1 + Math.floor(Math.random() * ordered.length);
            ordered.splice(insertPos, 0, mwPlayer);
        }
    }
​
    $('speaking-order-list').innerHTML = ordered
        .map((p, idx) => `<span class="inline-block mr-1.5">${idx + 1}. <strong>${p.name}</strong></span>`)
        .join(' → ');
}
​
// Afficher la grille des joueurs en jeu
function renderGamePlayers() {
    const alivePlayers = state.players.filter(p => p.alive);
    $('game-round-title').textContent = `Manche ${state.round} — Débat`;
    $('game-alive-stats').textContent = `${alivePlayers.length} joueur${alivePlayers.length > 1 ? 's' : ''} en jeu`;
​
    const grid = $('players-game-grid');
    grid.innerHTML = '';
​
    state.players.forEach(p => {
        const btn = document.createElement('div');
        if (p.alive) {
            btn.className = 'p-3 rounded-2xl bg-cardBg border border-blue-300/20 flex flex-col items-center justify-between text-center shadow-sm min-h-[116px] gap-2';
            btn.innerHTML = `
                <button type="button" data-action="elim" class="w-full flex-1 flex flex-col items-center justify-center rounded-xl py-1 hover:bg-surfaceBg/60 active:scale-95 transition">
                    <div class="w-9 h-9 rounded-full bg-surfaceBg border border-blue-300/25 flex items-center justify-center mb-1 font-bold text-white text-sm">
                        ${p.name.charAt(0).toUpperCase()}
                    </div>
                    <span class="font-bold text-sm text-white truncate max-w-full">${p.name}</span>
                    <span class="text-[10px] text-rose-200/80 mt-0.5">Éliminer</span>
                </button>
                <button type="button" data-action="peek" class="w-full py-1.5 rounded-lg bg-appBg/80 border border-blue-300/15 text-[11px] font-medium text-blue-200 hover:text-white active:scale-95 transition flex items-center justify-center gap-1.5">
                    <i class="fa-solid fa-eye text-[10px]"></i> Revoir mon mot
                </button>
            `;
            btn.querySelector('[data-action="elim"]').addEventListener('click', () => requestEliminatePlayer(p));
            btn.querySelector('[data-action="peek"]').addEventListener('click', () => openPeekWordModal(p));
        } else {
            const roleColor = p.role === 'civil' ? 'text-emerald-300' : (p.role === 'uc' ? 'text-amber-300' : 'text-slate-200');
            const roleLabel = p.role === 'civil' ? 'Civil' : (p.role === 'uc' ? 'Undercover' : 'Mr. White');
            btn.className = 'p-3.5 rounded-2xl bg-appBg/60 border border-blue-300/10 flex flex-col items-center justify-center text-center opacity-60 min-h-[116px]';
            btn.innerHTML = `
                <i class="fa-solid fa-xmark text-blue-300/60 text-lg mb-1"></i>
                <span class="font-semibold text-xs text-blue-100 line-through truncate max-w-full">${p.name}</span>
                <span class="text-[10px] font-bold ${roleColor} mt-0.5">${roleLabel}</span>
            `;
        }
        grid.appendChild(btn);
    });
}
​
// Ouvrir la fenêtre de confirmation avant d'éliminer un joueur
function requestEliminatePlayer(player) {
    state.pendingElimPlayer = player;
    $('confirm-elim-name').textContent = player.name;
    $('modal-confirm-elim').classList.remove('hidden');
}
​
// Ouvrir la fenêtre discrète pour revoir son mot
function openPeekWordModal(player) {
    state.pendingPeekPlayer = player;
    $('peek-player-name').textContent = player.name;
    $('peek-hidden-box').classList.remove('hidden');
    $('peek-word-box').classList.add('hidden');
    $('peek-extra-hint').classList.add('hidden');
    $('modal-peek-word').classList.remove('hidden');
}
​
// Éliminer un joueur
function eliminatePlayer(player) {
    player.alive = false;
    stopTimer();
​
    if (player.role === 'mw') {
        state.pendingMwEliminated = player;
        $('mw-eliminated-name').textContent = player.name;
        $('input-mw-guess').value = '';
        $('modal-mw-guess').classList.remove('hidden');
        return;
    }
​
    // Afficher le modal de révélation du rôle
    const iconBox = $('elim-role-icon');
    if (player.role === 'uc') {
        iconBox.className = 'w-14 h-14 mx-auto rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center text-2xl mb-3';
        iconBox.innerHTML = '<i class="fa-solid fa-user-secret"></i>';
        $('elim-role-text').textContent = 'C\'était un Undercover !';
        $('elim-role-text').className = 'text-sm font-bold text-amber-300 mt-1 mb-4';
    } else {
        iconBox.className = 'w-14 h-14 mx-auto rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-2xl mb-3';
        iconBox.innerHTML = '<i class="fa-solid fa-shield-halved"></i>';
        $('elim-role-text').textContent = 'C\'était un Civil innocent...';
        $('elim-role-text').className = 'text-sm font-bold text-emerald-300 mt-1 mb-4';
    }
    $('elim-player-name').textContent = player.name;
    $('modal-elim-info').classList.remove('hidden');
}
​
// Vérifier les conditions de victoire
function checkVictory(mwWonByGuess = false) {
    if (mwWonByGuess) {
        showGameOver('mw', 'Mr. White a deviné le mot des Civils !');
        return true;
    }
​
    const aliveCivils = state.players.filter(p => p.alive && p.role === 'civil').length;
    const aliveUc = state.players.filter(p => p.alive && p.role === 'uc').length;
    const aliveMw = state.players.filter(p => p.alive && p.role === 'mw').length;
    const aliveEnemies = aliveUc + aliveMw;
​
    // Tous les imposteurs éliminés -> Victoire des Civils
    if (aliveEnemies === 0) {
        showGameOver('civil', 'Tous les infiltrés ont été démasqués !');
        return true;
    }
    // Tous les Civils éliminés -> Victoire des imposteurs
    if (aliveCivils === 0) {
        if (aliveUc > 0) {
            showGameOver('uc', 'Les Undercover ont éliminé tous les Civils !');
        } else {
            showGameOver('mw', 'Mr. White a survécu jusqu\'à la fin !');
        }
        return true;
    }
    // 1 vs 1 (1 Civil contre 1 imposteur) -> Victoire des imposteurs
    if (aliveCivils === 1 && aliveEnemies === 1) {
        if (aliveUc > 0) {
            showGameOver('uc', 'L\'Undercover a gagné le duel final !');
        } else {
            showGameOver('mw', 'Mr. White a survécu jusqu\'au duel final !');
        }
        return true;
    }
​
    state.round++;
    resetTimer();
    renderGamePlayers();
    return false;
}
​
// Afficher l'écran de fin de partie
function showGameOver(winner, subtitle) {
    stopTimer();
    const iconBox = $('winner-icon-box');
    const title = $('winner-title');
​
    if (winner === 'civil') {
        iconBox.className = 'w-16 h-16 mx-auto rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center text-3xl mb-3';
        iconBox.innerHTML = '<i class="fa-solid fa-shield-halved"></i>';
        title.textContent = 'Victoire des Civils !';
        title.className = 'font-extrabold text-2xl text-emerald-300 mt-1 mb-1.5';
    } else if (winner === 'uc') {
        iconBox.className = 'w-16 h-16 mx-auto rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center text-3xl mb-3';
        iconBox.innerHTML = '<i class="fa-solid fa-user-secret"></i>';
        title.textContent = 'Victoire des Undercover !';
        title.className = 'font-extrabold text-2xl text-amber-300 mt-1 mb-1.5';
    } else {
        iconBox.className = 'w-16 h-16 mx-auto rounded-2xl bg-slate-200/20 text-white flex items-center justify-center text-3xl mb-3';
        iconBox.innerHTML = '<i class="fa-solid fa-crown"></i>';
        title.textContent = 'Victoire de Mr. White !';
        title.className = 'font-extrabold text-2xl text-white mt-1 mb-1.5';
    }
​
    $('winner-subtitle').textContent = subtitle;
    $('final-civil-word').textContent = state.civilWord;
    $('final-uc-word').textContent = state.ucWord;
​
    const list = $('final-roles-list');
    list.innerHTML = state.players.map(p => {
        const badge = p.role === 'civil'
            ? '<span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[11px] font-bold">Civil</span>'
            : (p.role === 'uc'
                ? '<span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[11px] font-bold">Undercover</span>'
                : '<span class="px-2.5 py-0.5 rounded-full bg-slate-200/20 text-white text-[11px] font-bold">Mr. White</span>');
        return `
            <div class="flex items-center justify-between p-2.5 px-3 rounded-xl bg-appBg/60 border border-blue-300/10">
                <span class="font-semibold text-sm text-white ${p.alive ? '' : 'opacity-60'}">${p.name}</span>
                ${badge}
            </div>
        `;
    }).join('');
​
    switchView('view-gameover');
}
​
// Gestion du Chrono de débat
function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
}
​
function resetTimer() {
    stopTimer();
    state.timerSeconds = 120;
    $('timer-display').textContent = formatTime(state.timerSeconds);
    $('timer-label').textContent = 'Chrono';
}
​
function stopTimer() {
    clearInterval(state.timerInterval);
    state.timerRunning = false;
    $('timer-label').textContent = 'Chrono';
}
​
function toggleTimer() {
    if (state.timerRunning) {
        stopTimer();
    } else {
        state.timerRunning = true;
        $('timer-label').textContent = 'Pause';
        state.timerInterval = setInterval(() => {
            if (state.timerSeconds > 0) {
                state.timerSeconds--;
                $('timer-display').textContent = formatTime(state.timerSeconds);
            } else {
                stopTimer();
                showToast('Temps écoulé ! Place au vote.', 'fa-bell', 'text-amber-300');
            }
        }, 1000);
    }
}
​
// Modal Gestion des Paires de Mots
function openWordsModal() {
    $('modal-words').classList.remove('hidden');
    renderWordsList();
}
​
function renderWordsList(filter = '') {
    const container = $('words-list-container');
    const normFilter = normalizeWord(filter);
    const filtered = state.wordPairs
        .map((pair, index) => ({ pair, index }))
        .filter(({ pair }) =>
            !normFilter ||
            normalizeWord(pair[0]).includes(normFilter) ||
            normalizeWord(pair[1]).includes(normFilter)
        );
​
    if (filtered.length === 0) {
        container.innerHTML = '<p class="text-center text-xs text-slate-500 py-6">Aucune paire trouvée.</p>';
        return;
    }
​
    container.innerHTML = filtered.map(({ pair, index }) => `
        <div class="flex items-center justify-between p-2.5 px-3 rounded-xl bg-appBg/60 border border-blue-300/15">
            <div class="flex items-center gap-2 text-sm">
                <span class="font-semibold text-white">${pair[0]}</span>
                <i class="fa-solid fa-right-left text-[10px] text-blue-300/70"></i>
                <span class="font-semibold text-blue-100">${pair[1]}</span>
            </div>
            <button data-del-idx="${index}" class="w-8 h-8 rounded-lg bg-surfaceBg text-rose-300 hover:bg-rose-500/20 flex items-center justify-center active:scale-90 transition">
                <i class="fa-solid fa-trash-can text-xs"></i>
            </button>
        </div>
    `).join('');
​
    container.querySelectorAll('[data-del-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.dataset.delIdx, 10);
            state.wordPairs.splice(idx, 1);
            savePairs();
            renderWordsList($('input-search-pairs').value);
            showToast('Paire supprimée', 'fa-trash-can', 'text-rose-400');
        });
    });
}
​
// Initialisation des écouteurs d'événements
function initEvents() {
    // Joueurs
    const updatePlayerCount = (val) => {
        state.playerCount = Math.max(3, Math.min(16, val));
        autoBalanceRoles();
    };
    $('range-players').addEventListener('input', (e) => updatePlayerCount(parseInt(e.target.value, 10)));
    $('btn-players-minus').addEventListener('click', () => updatePlayerCount(state.playerCount - 1));
    $('btn-players-plus').addEventListener('click', () => updatePlayerCount(state.playerCount + 1));
​
    // Toggle prénoms
    $('btn-toggle-names').addEventListener('click', () => {
        const box = $('names-container');
        box.classList.toggle('hidden');
        $('names-chevron').classList.toggle('rotate-180');
    });
​
    // Rôles manuels (limite stricte : imposteurs < civils)
    $('btn-auto-balance').addEventListener('click', () => {
        autoBalanceRoles();
        showToast('Rôles équilibrés automatiquement !', 'fa-wand-magic-sparkles', 'text-purple-300');
    });
    $('btn-uc-minus').addEventListener('click', () => {
        if (state.ucCount > 0) { state.ucCount--; renderSetup(); }
    });
    $('btn-uc-plus').addEventListener('click', () => {
        const maxImpostors = Math.floor((state.playerCount - 1) / 2);
        if (state.ucCount + state.mwCount < maxImpostors) { state.ucCount++; renderSetup(); }
        else { showToast(`Max ${maxImpostors} imposteur(s) pour ${state.playerCount} joueurs`, 'fa-triangle-exclamation', 'text-amber-300'); }
    });
    $('btn-mw-minus').addEventListener('click', () => {
        if (state.mwCount > 0) { state.mwCount--; renderSetup(); }
    });
    $('btn-mw-plus').addEventListener('click', () => {
        const maxImpostors = Math.floor((state.playerCount - 1) / 2);
        if (state.ucCount + state.mwCount < maxImpostors) { state.mwCount++; renderSetup(); }
        else { showToast(`Max ${maxImpostors} imposteur(s) pour ${state.playerCount} joueurs`, 'fa-triangle-exclamation', 'text-amber-300'); }
    });
​
    // Lancer la partie
    $('btn-start-game').addEventListener('click', startGame);
​
    // Révélation
    $('card-wrapper').addEventListener('click', flipRevealCard);
    $('btn-mw-accept-bet').addEventListener('click', (e) => {
        e.stopPropagation();
        const p = state.players[state.revealIndex];
        p.acceptedBet = true;
        $('mw-bet-choices').classList.add('hidden');
        $('mw-first-letter-val').textContent = state.civilWord.charAt(0).toUpperCase();
        $('mw-first-letter-box').classList.remove('hidden');
        showToast(`${p.name} passera en 1er !`, 'fa-dice', 'text-amber-300');
    });
    $('btn-next-player').addEventListener('click', nextRevealPlayer);
    $('btn-abort-game').addEventListener('click', () => switchView('view-setup'));
​
    // Phase de jeu
    $('btn-timer-toggle').addEventListener('click', toggleTimer);
    $('btn-timer-reset').addEventListener('click', resetTimer);
    $('btn-end-early').addEventListener('click', () => {
        stopTimer();
        switchView('view-setup');
    });
​
    // Modal révélation élimination
    $('btn-close-elim-info').addEventListener('click', () => {
        $('modal-elim-info').classList.add('hidden');
        checkVictory(false);
    });
​
    // Modal confirmation élimination
    $('btn-cancel-elim').addEventListener('click', () => {
        $('modal-confirm-elim').classList.add('hidden');
        state.pendingElimPlayer = null;
    });
    $('btn-confirm-elim').addEventListener('click', () => {
        $('modal-confirm-elim').classList.add('hidden');
        if (state.pendingElimPlayer) {
            const p = state.pendingElimPlayer;
            state.pendingElimPlayer = null;
            eliminatePlayer(p);
        }
    });
​
    // Modal revoir son mot
    $('btn-peek-reveal').addEventListener('click', () => {
        const p = state.pendingPeekPlayer;
        if (!p) return;
        $('peek-hidden-box').classList.add('hidden');
        $('peek-word-box').classList.remove('hidden');
        if (p.role === 'mw') {
            $('peek-role-label').textContent = 'MR. WHITE';
            $('peek-role-label').className = 'text-[10px] uppercase tracking-wider font-bold text-amber-700 mb-1';
            $('peek-word-value').textContent = 'Aucun mot !';
            if (p.acceptedBet) {
                $('peek-extra-hint').textContent = `1ère lettre : ${state.civilWord.charAt(0).toUpperCase()}`;
                $('peek-extra-hint').classList.remove('hidden');
            }
        } else {
            $('peek-role-label').textContent = 'TON MOT SECRET';
            $('peek-role-label').className = 'text-[10px] uppercase tracking-wider font-bold text-blue-700 mb-1';
            $('peek-word-value').textContent = p.word;
        }
    });
    $('btn-close-peek').addEventListener('click', () => {
        $('modal-peek-word').classList.add('hidden');
        state.pendingPeekPlayer = null;
    });
​
    // Modal devinette Mr. White
    $('btn-mw-submit-guess').addEventListener('click', () => {
        const guess = normalizeWord($('input-mw-guess').value);
        const target = normalizeWord(state.civilWord);
        $('modal-mw-guess').classList.add('hidden');
        if (guess && guess === target) {
            checkVictory(true);
        } else {
            showToast('Raté ! Ce n\'était pas le bon mot.', 'fa-xmark', 'text-rose-400');
            checkVictory(false);
        }
    });
    $('btn-mw-skip-guess').addEventListener('click', () => {
        $('modal-mw-guess').classList.add('hidden');
        checkVictory(false);
    });
​
    // Fin de partie
    $('btn-play-again').addEventListener('click', startGame);
    $('btn-back-setup').addEventListener('click', () => switchView('view-setup'));
​
    // Modal Paires de mots
    $('btn-open-words').addEventListener('click', openWordsModal);
    $('btn-close-words').addEventListener('click', () => $('modal-words').classList.add('hidden'));
    $('form-add-pair').addEventListener('submit', (e) => {
        e.preventDefault();
        const a = $('input-word-a').value.trim();
        const b = $('input-word-b').value.trim();
        if (!a || !b) return;
        state.wordPairs.unshift([a, b]);
        savePairs();
        $('input-word-a').value = '';
        $('input-word-b').value = '';
        renderWordsList($('input-search-pairs').value);
        showToast(`Paire "${a} / ${b}" ajoutée !`, 'fa-check', 'text-emerald-400');
    });
    $('input-search-pairs').addEventListener('input', (e) => renderWordsList(e.target.value));
    $('btn-reset-pairs').addEventListener('click', () => {
        state.wordPairs = [...DEFAULT_WORD_PAIRS];
        savePairs();
        renderWordsList($('input-search-pairs').value);
        showToast('Liste par défaut restaurée', 'fa-rotate-left', 'text-cyan-300');
    });
}
​
// Lancement au chargement de la page
window.addEventListener('DOMContentLoaded', () => {
    loadStorage();
    autoBalanceRoles();
    initEvents();
});