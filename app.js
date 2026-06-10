/* ── Constants ─────────────────────────────────────────────── */
const WC_START = '20260611';
const WC_END   = '20260720';

/* ── State ─────────────────────────────────────────────────── */
let currentDate = clampDate(todayStr());
let refreshTimer = null;

/* ── Date utilities ────────────────────────────────────────── */
function todayStr() {
  // 'sv-SE' locale gives YYYY-MM-DD reliably in all browsers
  return new Date().toLocaleDateString('sv-SE').replace(/-/g, '');
}

function clampDate(d) {
  if (d < WC_START) return WC_START;
  if (d > WC_END)   return WC_END;
  return d;
}

function addDays(dateStr, n) {
  const y = +dateStr.slice(0, 4), m = +dateStr.slice(4, 6) - 1, d = +dateStr.slice(6, 8);
  const dt = new Date(y, m, d);
  dt.setDate(dt.getDate() + n);
  return dt.toLocaleDateString('sv-SE').replace(/-/g, '');
}

function displayDate(dateStr) {
  const y = +dateStr.slice(0, 4), m = +dateStr.slice(4, 6) - 1, d = +dateStr.slice(6, 8);
  return new Date(y, m, d).toLocaleDateString('ko-KR', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'short'
  });
}

function matchLocalTime(isoDate) {
  return new Date(isoDate).toLocaleTimeString('ko-KR', {
    hour: '2-digit', minute: '2-digit', hour12: false
  });
}

/* ── API ───────────────────────────────────────────────────── */
async function apiFetch(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

/* ── Match status helper ───────────────────────────────────── */
function getMatchStatus(comp) {
  const t = comp.status?.type;
  if (!t) return { text: '', cls: 'scheduled', isLive: false };

  switch (t.name) {
    case 'STATUS_SCHEDULED':
      return { text: matchLocalTime(comp.date), cls: 'scheduled', isLive: false };
    case 'STATUS_IN_PROGRESS':
      return { text: comp.status.displayClock || '진행 중', cls: 'live', isLive: true };
    case 'STATUS_HALFTIME':
      return { text: 'HT', cls: 'live', isLive: true };
    case 'STATUS_FINAL':
    case 'STATUS_FULL_TIME':
    case 'STATUS_END_PERIOD':
      return { text: '종료', cls: 'final', isLive: false };
    default:
      if (t.completed) return { text: '종료', cls: 'final', isLive: false };
      if (t.state === 'in') return { text: comp.status.displayClock || '진행 중', cls: 'live', isLive: true };
      return { text: t.description || '', cls: 'scheduled', isLive: false };
  }
}

/* ════════════════════════════════════════════════════════════
   MATCHES TAB
═══════════════════════════════════════════════════════════════ */
function logoImg(src, alt, cls) {
  if (src) return `<img src="${src}" alt="${alt}" class="${cls}" loading="lazy" onerror="this.outerHTML='<span class=logo-placeholder>${alt.slice(0,3)}</span>'">`;
  return `<span class="logo-placeholder">${alt.slice(0, 3)}</span>`;
}

function buildMatchCard(event) {
  const comp = event.competitions?.[0];
  if (!comp) return '';

  const home = comp.competitors?.find(c => c.homeAway === 'home');
  const away = comp.competitors?.find(c => c.homeAway === 'away');
  if (!home || !away) return '';

  const st     = getMatchStatus(comp);
  const group  = comp.notes?.find(n => n.headline)?.headline || '';
  const venue  = [comp.venue?.fullName, comp.venue?.address?.city].filter(Boolean).join(', ');
  const homeLogo = home.team?.logo || home.team?.logos?.[0]?.href || '';
  const awayLogo = away.team?.logo || away.team?.logos?.[0]?.href || '';
  const homeName = home.team?.displayName || '';
  const awayName = away.team?.displayName || '';

  const scoreBlock = st.cls === 'scheduled'
    ? `<span class="vs">vs</span>`
    : `<span class="score-val">${home.score ?? 0}</span>
       <span class="score-sep">-</span>
       <span class="score-val">${away.score ?? 0}</span>`;

  const liveBadge = st.isLive ? `<span class="live-badge">LIVE</span>` : '';

  return `
<div class="match-card ${st.cls}">
  <div class="match-header">
    <span class="match-group">${group}</span>
    <span class="match-status ${st.cls}">${liveBadge}${st.text}</span>
  </div>
  <div class="match-body">
    <div class="team home">
      ${logoImg(homeLogo, homeName, 'team-logo')}
      <span class="team-name">${homeName}</span>
    </div>
    <div class="match-score">${scoreBlock}</div>
    <div class="team away">
      <span class="team-name">${awayName}</span>
      ${logoImg(awayLogo, awayName, 'team-logo')}
    </div>
  </div>
  ${venue ? `<div class="match-venue">${venue}</div>` : ''}
</div>`;
}

async function loadMatches(date) {
  const el = document.getElementById('matches-list');
  el.innerHTML = '<div class="loading"></div>';
  clearTimeout(refreshTimer);

  try {
    const data   = await apiFetch(`/api/matches?date=${date}`);
    const events = data.events || [];

    if (!events.length) {
      el.innerHTML = '<div class="empty"><div class="empty-icon">📅</div><p>이 날 예정된 경기가 없습니다.</p></div>';
      return;
    }

    el.innerHTML = events.map(buildMatchCard).join('');

    const hasLive = events.some(e => e.competitions?.[0]?.status?.type?.state === 'in');
    document.getElementById('live-indicator').classList.toggle('hidden', !hasLive);

    if (hasLive) refreshTimer = setTimeout(() => loadMatches(date), 60_000);
  } catch (e) {
    el.innerHTML = `<div class="error">데이터를 불러올 수 없습니다.<small>${e.message}</small></div>`;
  }
}

/* ════════════════════════════════════════════════════════════
   STANDINGS TAB
═══════════════════════════════════════════════════════════════ */
function statVal(stats, ...names) {
  for (const name of names) {
    const s = stats?.find(s => s.name === name || s.abbreviation === name);
    if (s != null) return s.displayValue ?? String(s.value ?? 0);
  }
  return '0';
}

function buildGroupTable(group) {
  const entries  = group.standings?.entries || group.entries || [];
  const name     = group.name || group.header || '그룹';

  const rows = entries.map((entry, i) => {
    const t   = entry.team;
    const s   = entry.stats;
    const logo = t?.logos?.[0]?.href || t?.logo || '';
    const nm   = t?.displayName || t?.name || '';
    const qualColor = entry.note?.color ? `#${entry.note.color}` : 'transparent';

    return `<tr style="--qualify:${qualColor}">
      <td class="rank">${i + 1}</td>
      <td class="team-cell"><div class="team-cell-inner">
        ${logo ? `<img src="${logo}" alt="${nm}" class="flag" loading="lazy" onerror="this.style.display='none'">` : ''}
        <span>${nm}</span>
      </div></td>
      <td>${statVal(s, 'wins', 'W')}</td>
      <td>${statVal(s, 'ties', 'D')}</td>
      <td>${statVal(s, 'losses', 'L')}</td>
      <td>${statVal(s, 'pointsFor', 'GF', 'F')}</td>
      <td>${statVal(s, 'pointsAgainst', 'GA', 'A')}</td>
      <td class="gd">${statVal(s, 'pointDifferential', 'GD')}</td>
      <td class="pts">${statVal(s, 'points', 'PTS', 'P')}</td>
    </tr>`;
  }).join('');

  return `
<div class="group-card">
  <h3 class="group-name">${name}</h3>
  <table class="standings-table">
    <thead><tr>
      <th>#</th><th class="th-team">팀</th>
      <th>W</th><th>D</th><th>L</th>
      <th>GF</th><th>GA</th><th>GD</th><th>PTS</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
</div>`;
}

async function loadStandings() {
  const el = document.getElementById('standings-grid');
  el.innerHTML = '<div class="loading"></div>';

  try {
    const data = await apiFetch('/api/standings');
    const groups = data.standings?.children || data.children || (Array.isArray(data) ? data : []);

    if (!groups.length) {
      el.innerHTML = '<div class="empty"><p>순위 데이터를 불러올 수 없습니다.</p></div>';
      return;
    }

    el.innerHTML = `<div class="groups-grid">${groups.map(buildGroupTable).join('')}</div>`;
  } catch (e) {
    el.innerHTML = `<div class="error">데이터를 불러올 수 없습니다.<small>${e.message}</small></div>`;
  }
}

/* ════════════════════════════════════════════════════════════
   BRACKET TAB
═══════════════════════════════════════════════════════════════ */
function loadBracket() {
  document.getElementById('bracket-container').innerHTML = `
<div class="bracket-placeholder">
  <div class="bracket-icon">🏆</div>
  <h3>토너먼트 대진표</h3>
  <p>조별 예선 종료 후 (6월 28일 ~) 자동으로 업데이트됩니다.</p>
  <div class="bracket-rounds">
    ${['32강', '16강', '8강', '4강', '3·4위전', '결승'].map(r => `<div class="round-pill">${r}</div>`).join('')}
  </div>
</div>`;
}

/* ════════════════════════════════════════════════════════════
   SCORERS TAB
═══════════════════════════════════════════════════════════════ */
function buildScorerRow(leader, i) {
  const a     = leader.athlete;
  const t     = a?.team;
  const logo  = t?.logos?.[0]?.href || t?.logo || '';
  const name  = a?.displayName || a?.fullName || '';
  const team  = t?.displayName || t?.shortDisplayName || '';
  const goals = leader.value ?? leader.displayValue ?? 0;

  return `
<div class="scorer-row">
  <span class="scorer-rank rank-${i + 1}">${i + 1}</span>
  ${logo ? `<img src="${logo}" alt="" class="flag" loading="lazy" onerror="this.style.display='none'">` : '<span class="flag"></span>'}
  <div class="scorer-info">
    <span class="scorer-name">${name}</span>
    <span class="scorer-team">${team}</span>
  </div>
  <span class="scorer-goals">${goals}</span>
</div>`;
}

async function loadScorers() {
  const el = document.getElementById('scorers-list');
  el.innerHTML = '<div class="loading"></div>';

  try {
    const data = await apiFetch('/api/scorers');

    let leaders = [];
    if (Array.isArray(data?.leaders)) {
      const cat = data.leaders.find(l =>
        l.name === 'goals' ||
        l.abbreviation === 'G' ||
        l.displayName?.toLowerCase().includes('goal')
      );
      leaders = cat?.leaders || data.leaders[0]?.leaders || [];
    } else if (Array.isArray(data)) {
      leaders = data;
    }

    if (!leaders.length) {
      el.innerHTML = `
<div class="empty">
  <div class="empty-icon">⚽</div>
  <p>아직 득점 기록이 없습니다.</p>
  <p class="muted">첫 경기 이후 업데이트됩니다.</p>
</div>`;
      return;
    }

    el.innerHTML = `
<div class="scorers-container">
  <div class="scorers-header">
    <span></span><span></span><span>선수</span>
    <span class="goals-header">⚽</span>
  </div>
  ${leaders.slice(0, 20).map(buildScorerRow).join('')}
</div>`;
  } catch (e) {
    el.innerHTML = `<div class="error">데이터를 불러올 수 없습니다.<small>${e.message}</small></div>`;
  }
}

/* ════════════════════════════════════════════════════════════
   TAB SWITCHING
═══════════════════════════════════════════════════════════════ */
function switchTab(tab) {
  clearTimeout(refreshTimer);
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-content').forEach(s => s.classList.toggle('active', s.id === `tab-${tab}`));

  switch (tab) {
    case 'matches':   loadMatches(currentDate); break;
    case 'standings': loadStandings(); break;
    case 'bracket':   loadBracket(); break;
    case 'scorers':   loadScorers(); break;
  }
}

/* ════════════════════════════════════════════════════════════
   DATE NAVIGATION
═══════════════════════════════════════════════════════════════ */
function updateDateUI() {
  document.getElementById('date-display').textContent = displayDate(currentDate);
  document.getElementById('btn-prev').disabled = currentDate <= WC_START;
  document.getElementById('btn-next').disabled = currentDate >= WC_END;
}

document.getElementById('btn-prev').onclick = () => {
  if (currentDate > WC_START) {
    currentDate = addDays(currentDate, -1);
    updateDateUI();
    loadMatches(currentDate);
  }
};
document.getElementById('btn-next').onclick = () => {
  if (currentDate < WC_END) {
    currentDate = addDays(currentDate, 1);
    updateDateUI();
    loadMatches(currentDate);
  }
};
document.getElementById('btn-today').onclick = () => {
  const t = clampDate(todayStr());
  if (t !== currentDate) {
    currentDate = t;
    updateDateUI();
    loadMatches(currentDate);
  }
};

/* ════════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════════ */
document.querySelectorAll('.tab').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
updateDateUI();
switchTab('matches');
