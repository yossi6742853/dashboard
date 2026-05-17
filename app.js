// GitHub Dashboard - PAT-based admin client

const API = 'https://api.github.com';
let TOKEN = localStorage.getItem('gh_dashboard_pat') || '';
let USER = null;
let REPOS = [];
let CURRENT_REPO = null;
let CURRENT_PATH = '';
let CURRENT_FILE = null;

// ===================================
// Auth
// ===================================
if (TOKEN) bootApp();

document.getElementById('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  TOKEN = document.getElementById('patInput').value.trim();
  localStorage.setItem('gh_dashboard_pat', TOKEN);
  await bootApp();
});

function logout() {
  localStorage.removeItem('gh_dashboard_pat');
  TOKEN = '';
  document.getElementById('app').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'grid';
}

async function bootApp() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('app').style.display = 'grid';
  try {
    USER = await api('GET', '/user');
    document.getElementById('userLogin').textContent = '@' + USER.login;
    await loadRepos();
    await populateOwnerSelect();
  } catch (e) {
    status('שגיאה בטעינה: ' + e.message, 'error');
    if (e.message.includes('401')) logout();
  }
}

// ===================================
// API helper
// ===================================
async function api(method, path, body) {
  const opts = {
    method,
    headers: {
      'Authorization': `Bearer ${TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const url = path.startsWith('http') ? path : API + path;
  const res = await fetch(url, opts);
  if (!res.ok) {
    let err = res.statusText;
    try { const j = await res.json(); err = j.message || err; } catch {}
    throw new Error(`HTTP ${res.status}: ${err}`);
  }
  if (res.status === 204) return null;
  return await res.json();
}

function status(msg, type = 'info') {
  const bar = document.getElementById('statusBar');
  bar.innerHTML = `<div class="status-msg status-${type}">${msg}</div>`;
  if (type !== 'error') setTimeout(() => { if (bar.innerHTML.includes(msg)) bar.innerHTML = ''; }, 4000);
}

// ===================================
// Navigation
// ===================================
document.querySelectorAll('.nav-item').forEach(el => {
  el.addEventListener('click', () => {
    showView(el.dataset.view);
  });
});

function showView(view) {
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById('view-' + view);
  if (target) target.classList.add('active');

  if (view === 'orgs') loadOrgs();
  if (view === 'issues') loadIssues();
}

document.getElementById('refreshBtn').addEventListener('click', loadRepos);

// ===================================
// Repos
// ===================================
async function loadRepos() {
  status('טוען ריפוזיטוריס...', 'info');
  const grid = document.getElementById('reposGrid');
  grid.innerHTML = '<div class="loading">טוען...</div>';
  try {
    REPOS = [];
    let page = 1;
    while (true) {
      const batch = await api('GET', `/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,organization_member`);
      REPOS.push(...batch);
      if (batch.length < 100) break;
      page++;
      if (page > 10) break;
    }
    renderRepos(REPOS);
    document.getElementById('repoCount').textContent = `${REPOS.length} repos`;
    status(`נטענו ${REPOS.length} ריפוזיטוריס`, 'success');
  } catch (e) {
    grid.innerHTML = `<div class="loading">שגיאה: ${e.message}</div>`;
    status(e.message, 'error');
  }
}

function renderRepos(repos) {
  const grid = document.getElementById('reposGrid');
  if (!repos.length) {
    grid.innerHTML = '<div class="loading">אין ריפוזיטוריס</div>';
    return;
  }
  grid.innerHTML = repos.map(r => `
    <div class="repo-card" data-repo="${r.full_name}">
      <div class="repo-card-header">
        <span class="repo-name">${r.name}</span>
        ${r.private ? '<span class="repo-badge private">פרטי</span>' : ''}
        ${r.fork ? '<span class="repo-badge fork">fork</span>' : ''}
      </div>
      <p class="repo-desc">${r.description || '<em style="color:#586069;">ללא תיאור</em>'}</p>
      <div class="repo-meta">
        ${r.language ? `<span><span class="repo-lang-dot" style="background:${langColor(r.language)};"></span> ${r.language}</span>` : ''}
        <span>★ ${r.stargazers_count}</span>
        <span>⑂ ${r.forks_count}</span>
        <span style="margin-inline-start:auto;">${timeAgo(r.updated_at)}</span>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.repo-card').forEach(card => {
    card.addEventListener('click', () => openRepo(card.dataset.repo));
  });
}

document.getElementById('searchInput').addEventListener('input', e => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) return renderRepos(REPOS);
  const filtered = REPOS.filter(r =>
    r.name.toLowerCase().includes(q) ||
    (r.description || '').toLowerCase().includes(q) ||
    r.full_name.toLowerCase().includes(q)
  );
  renderRepos(filtered);
});

function langColor(lang) {
  const colors = {
    JavaScript: '#f1e05a', TypeScript: '#3178c6', Python: '#3572A5',
    HTML: '#e34c26', CSS: '#563d7c', Shell: '#89e051', Go: '#00ADD8',
    Java: '#b07219', Ruby: '#701516', PHP: '#4F5D95', Rust: '#dea584',
    Vue: '#41b883', SCSS: '#c6538c', Jupyter: '#DA5B0B',
  };
  return colors[lang] || '#8b949e';
}

function timeAgo(iso) {
  const diff = (Date.now() - new Date(iso)) / 1000;
  if (diff < 60) return 'עכשיו';
  if (diff < 3600) return `לפני ${Math.floor(diff/60)} דק'`;
  if (diff < 86400) return `לפני ${Math.floor(diff/3600)} שעות`;
  if (diff < 604800) return `לפני ${Math.floor(diff/86400)} ימים`;
  if (diff < 2592000) return `לפני ${Math.floor(diff/604800)} שבועות`;
  return `לפני ${Math.floor(diff/2592000)} חודשים`;
}

// ===================================
// New repo
// ===================================
async function populateOwnerSelect() {
  const sel = document.getElementById('newOwner');
  sel.innerHTML = `<option value="${USER.login}">${USER.login} (אישי)</option>`;
  try {
    const orgs = await api('GET', '/user/orgs');
    orgs.forEach(o => {
      sel.innerHTML += `<option value="${o.login}" data-org="1">${o.login} (ארגון)</option>`;
    });
  } catch {}
}

document.getElementById('newRepoForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = document.getElementById('newName').value.trim();
  const desc = document.getElementById('newDesc').value.trim();
  const owner = document.getElementById('newOwner').value;
  const isPrivate = document.getElementById('newPrivate').checked;
  const autoInit = document.getElementById('newReadme').checked;
  const enablePages = document.getElementById('newPages').checked;

  status('יוצר repo...', 'info');
  try {
    const endpoint = owner === USER.login ? '/user/repos' : `/orgs/${owner}/repos`;
    const repo = await api('POST', endpoint, {
      name,
      description: desc,
      private: isPrivate,
      auto_init: autoInit,
    });

    if (enablePages && autoInit) {
      try {
        await api('POST', `/repos/${owner}/${name}/pages`, {
          source: { branch: 'main', path: '/' },
        });
      } catch (e) {
        console.warn('Pages enable warn:', e);
      }
    }

    status(`נוצר ${repo.full_name}!`, 'success');
    document.getElementById('newRepoForm').reset();
    await loadRepos();
    showView('repos');
  } catch (e) {
    status('שגיאה: ' + e.message, 'error');
  }
});

// ===================================
// Repo detail
// ===================================
async function openRepo(fullName) {
  CURRENT_REPO = fullName;
  CURRENT_PATH = '';
  showView('repo');
  document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
  document.getElementById('repoTitle').textContent = fullName;
  document.getElementById('repoLink').href = `https://github.com/${fullName}`;
  await loadFiles('');
  try {
    const r = await api('GET', `/repos/${fullName}`);
    document.getElementById('repoDescription').textContent = r.description || '-';
    document.getElementById('repoBranch').textContent = r.default_branch;
    document.getElementById('repoVisibility').textContent = r.private ? 'פרטי' : 'פומבי';
  } catch {}
}

document.querySelectorAll('.repo-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.repo-tab').forEach(t => t.classList.toggle('active', t === tab));
    document.querySelectorAll('.repo-tab-content').forEach(c => c.classList.toggle('active', c.dataset.tab === tab.dataset.tab));
  });
});

async function loadFiles(path) {
  CURRENT_PATH = path;
  document.getElementById('fileEditor').style.display = 'none';
  document.querySelector('.file-browser').style.display = 'block';
  const list = document.getElementById('fileList');
  list.innerHTML = '<div class="loading">טוען...</div>';

  // Update breadcrumb
  const pathEl = document.getElementById('filePath');
  const parts = path.split('/').filter(Boolean);
  let html = `<a onclick="loadFiles('')">${CURRENT_REPO}</a>`;
  let cum = '';
  parts.forEach(p => {
    cum = cum ? cum + '/' + p : p;
    html += ` / <a onclick="loadFiles('${cum}')">${p}</a>`;
  });
  pathEl.innerHTML = html;

  try {
    const items = await api('GET', `/repos/${CURRENT_REPO}/contents/${path}`);
    const arr = Array.isArray(items) ? items : [items];
    arr.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    list.innerHTML = arr.map(item => `
      <div class="file-row ${item.type}" data-path="${item.path}" data-type="${item.type}">
        <div class="file-icon">
          ${item.type === 'dir'
            ? '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M1.75 1A1.75 1.75 0 000 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0016 13.25v-8.5A1.75 1.75 0 0014.25 3H7.5a.25.25 0 01-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75z"/></svg>'
            : '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><path d="M3.75 1.5a.25.25 0 00-.25.25v11.5c0 .138.112.25.25.25h8.5a.25.25 0 00.25-.25V6H9.75A1.75 1.75 0 018 4.25V1.5H3.75zm5.75.56V4.25c0 .138.112.25.25.25h2.19L9.5 2.06zM2 1.75C2 .784 2.784 0 3.75 0h5.086a1.75 1.75 0 011.237.513l3.414 3.414c.329.328.513.773.513 1.237v8.086A1.75 1.75 0 0112.25 15h-8.5A1.75 1.75 0 012 13.25V1.75z"/></svg>'
          }
        </div>
        <span class="file-name">${item.name}</span>
        ${item.size && item.type === 'file' ? `<span class="file-size">${formatBytes(item.size)}</span>` : ''}
      </div>
    `).join('');

    list.querySelectorAll('.file-row').forEach(row => {
      row.addEventListener('click', () => {
        if (row.dataset.type === 'dir') loadFiles(row.dataset.path);
        else openFile(row.dataset.path);
      });
    });
  } catch (e) {
    list.innerHTML = `<div class="loading">שגיאה: ${e.message}</div>`;
  }
}

async function openFile(path) {
  status('פותח קובץ...', 'info');
  try {
    const data = await api('GET', `/repos/${CURRENT_REPO}/contents/${path}`);
    if (data.size > 1_000_000) {
      status('קובץ גדול מדי לעריכה', 'error');
      return;
    }
    const content = decodeURIComponent(escape(atob(data.content.replace(/\n/g, ''))));
    CURRENT_FILE = { path, sha: data.sha };
    document.querySelector('.file-browser').style.display = 'none';
    const editor = document.getElementById('fileEditor');
    editor.style.display = 'block';
    document.getElementById('editorFilename').textContent = path;
    document.getElementById('editorTextarea').value = content;
    status('', 'info');
  } catch (e) {
    status('שגיאה: ' + e.message, 'error');
  }
}

document.getElementById('cancelEdit').addEventListener('click', () => {
  CURRENT_FILE = null;
  loadFiles(CURRENT_PATH);
});

document.getElementById('saveFile').addEventListener('click', async () => {
  const content = document.getElementById('editorTextarea').value;
  const encoded = btoa(unescape(encodeURIComponent(content)));
  status('שומר...', 'info');
  try {
    const r = await api('PUT', `/repos/${CURRENT_REPO}/contents/${CURRENT_FILE.path}`, {
      message: `Update ${CURRENT_FILE.path} via dashboard`,
      content: encoded,
      sha: CURRENT_FILE.sha,
    });
    CURRENT_FILE.sha = r.content.sha;
    status('נשמר!', 'success');
  } catch (e) {
    status('שגיאה: ' + e.message, 'error');
  }
});

document.getElementById('deleteRepoBtn').addEventListener('click', async () => {
  if (!confirm(`האם אתה בטוח שברצונך למחוק את ${CURRENT_REPO}? אי אפשר לבטל!`)) return;
  if (!prompt(`כתוב את שם ה-repo לאישור:`) === CURRENT_REPO) {
    if (prompt(`כתוב "${CURRENT_REPO}" לאישור:`) !== CURRENT_REPO) return;
  }
  status('מוחק...', 'info');
  try {
    await api('DELETE', `/repos/${CURRENT_REPO}`);
    status('נמחק', 'success');
    showView('repos');
    await loadRepos();
  } catch (e) {
    status('שגיאה: ' + e.message, 'error');
  }
});

function formatBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024*1024) return (n/1024).toFixed(1) + ' KB';
  return (n/1024/1024).toFixed(1) + ' MB';
}

// ===================================
// Orgs
// ===================================
async function loadOrgs() {
  const grid = document.getElementById('orgsGrid');
  grid.innerHTML = '<div class="loading">טוען...</div>';
  try {
    const orgs = await api('GET', '/user/orgs');
    if (!orgs.length) {
      grid.innerHTML = '<div class="loading">אין ארגונים</div>';
      return;
    }
    grid.innerHTML = orgs.map(o => `
      <div class="org-card">
        <img src="${o.avatar_url}" alt="${o.login}">
        <strong>${o.login}</strong>
        <span>${o.description || ''}</span>
      </div>
    `).join('');
  } catch (e) {
    grid.innerHTML = `<div class="loading">שגיאה: ${e.message}</div>`;
  }
}

// ===================================
// Issues
// ===================================
async function loadIssues() {
  const list = document.getElementById('issuesList');
  list.innerHTML = '<div class="loading">טוען...</div>';
  try {
    const items = await api('GET', '/issues?filter=assigned&state=all&per_page=50');
    if (!items.length) {
      list.innerHTML = '<div class="loading">אין issues</div>';
      return;
    }
    list.innerHTML = items.map(i => `
      <div class="issue-row">
        <div class="issue-icon ${i.state}">
          <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor"><path d="M8 9.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z"/><path d="M8 0a8 8 0 100 16A8 8 0 008 0zM1.5 8a6.5 6.5 0 1113 0 6.5 6.5 0 01-13 0z"/></svg>
        </div>
        <div class="issue-content">
          <div class="issue-title"><a href="${i.html_url}" target="_blank">${i.title}</a></div>
          <div class="issue-meta">${i.repository.full_name} · #${i.number} · ${timeAgo(i.updated_at)}</div>
        </div>
      </div>
    `).join('');
  } catch (e) {
    list.innerHTML = `<div class="loading">שגיאה: ${e.message}</div>`;
  }
}
