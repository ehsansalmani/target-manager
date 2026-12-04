/* Target Manager - Frontend Application */

const API = '/api';

// ========== State ==========
let currentView = 'dashboard';
let currentTargetId = null;
let currentTab = 'overview';
let targets = [];
let currentTarget = null;
let vulnFilter = 'all';

// ========== Utils ==========
function $(sel) { return document.querySelector(sel); }
function $$(sel) { return document.querySelectorAll(sel); }

async function api(method, path, body) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' }
  };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toast-container').appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

function formatDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function statusBadge(status, type = 'general') {
  const map = {
    'Active': 'badge-active',
    'Archived': 'badge-archived',
    'Not Started': 'badge-not-started',
    'In Progress': 'badge-in-progress',
    'Completed': 'badge-completed',
    'Delivered': 'badge-delivered',
    'Open': 'badge-open',
    'Closed': 'badge-closed',
    'Filtered': 'badge-filtered',
    'Unknown': 'badge-unknown',
    'Not Checked': 'badge-not-checked',
    'Checked': 'badge-checked',
    'Vulnerable': 'badge-vulnerable',
    'Not Vulnerable': 'badge-not-vulnerable',
    'N/A': 'badge-na',
    'Critical': 'badge-critical',
    'High': 'badge-high',
    'Medium': 'badge-medium',
    'Low': 'badge-low'
  };
  const cls = map[status] || 'badge-not-started';
  return `<span class="badge ${cls}">${status}</span>`;
}

// ========== Modal ==========
function openModal(title, bodyHtml, footerHtml) {
  $('#modal-title').textContent = title;
  $('#modal-body').innerHTML = bodyHtml;
  $('#modal-footer').innerHTML = footerHtml || '';
  $('#modal-overlay').classList.add('active');
}

function closeModal() {
  $('#modal-overlay').classList.remove('active');
}

$('#modal-close').addEventListener('click', closeModal);
$('#modal-overlay').addEventListener('click', (e) => {
  if (e.target === $('#modal-overlay')) closeModal();
});

// ========== Navigation ==========
$$('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.nav-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentView = btn.dataset.view;
    currentTargetId = null;
    render();
  });
});

$('#btn-new-target').addEventListener('click', showNewTargetModal);

// ========== Render ==========
async function render() {
  const content = $('#content');
  const title = $('#page-title');

  try {
    if (currentTargetId) {
      currentTarget = await api('GET', `/targets/${currentTargetId}`);
      title.textContent = currentTarget.name;
      content.innerHTML = renderTargetDetail();
      bindTargetDetailEvents();
    } else if (currentView === 'dashboard') {
      targets = await api('GET', '/targets');
      title.textContent = 'Dashboard';
      content.innerHTML = renderDashboard();
      bindDashboardEvents();
    } else if (currentView === 'targets') {
      targets = await api('GET', '/targets');
      title.textContent = 'Targets';
      content.innerHTML = renderTargetsList();
      bindTargetsListEvents();
    } else if (currentView === 'settings') {
      title.textContent = 'Settings';
      content.innerHTML = renderSettings();
      bindSettingsEvents();
    }
  } catch (err) {
    content.innerHTML = `<div class="empty-state"><h3>Error</h3><p>${err.message}</p></div>`;
    toast(err.message, 'error');
  }
}

// ========== Dashboard ==========
function renderDashboard() {
  const total = targets.length;
  const active = targets.filter(t => t.status === 'Active').length;
  const reportsDone = targets.filter(t => t.reportStatus === 'Completed' || t.reportStatus === 'Delivered').length;
  const totalOpenPorts = targets.reduce((s, t) => s + (t.openPortCount || 0), 0);

  let recentHtml = '';
  if (targets.length === 0) {
    recentHtml = `
      <div class="empty-state">
        <div class="icon">◎</div>
        <h3>No targets yet</h3>
        <p>Create your first target to start tracking</p>
        <button class="btn btn-primary" onclick="showNewTargetModal()">+ New Target</button>
      </div>`;
  } else {
    recentHtml = `<div class="targets-list">
      ${targets.slice(0, 8).map(t => renderTargetCard(t)).join('')}
    </div>`;
  }

  return `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Total Targets</div>
        <div class="stat-value">${total}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Active</div>
        <div class="stat-value">${active}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Reports Done</div>
        <div class="stat-value">${reportsDone}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Open Ports Tracked</div>
        <div class="stat-value">${totalOpenPorts}</div>
      </div>
    </div>
    <div class="card">
      <div class="card-header">
        <div class="card-title">Recent Targets</div>
      </div>
      ${recentHtml}
    </div>
  `;
}

function bindDashboardEvents() {
  $$('.target-card').forEach(card => {
    card.addEventListener('click', () => {
      currentTargetId = card.dataset.id;
      currentTab = 'overview';
      render();
    });
  });
}

// ========== Targets List ==========
function renderTargetsList() {
  if (targets.length === 0) {
    return `
      <div class="empty-state">
        <div class="icon">◎</div>
        <h3>No targets yet</h3>
        <p>Create your first target to start tracking</p>
        <button class="btn btn-primary" onclick="showNewTargetModal()">+ New Target</button>
      </div>`;
  }
  return `<div class="targets-list">${targets.map(t => renderTargetCard(t)).join('')}</div>`;
}

function renderTargetCard(t) {
  const progress = t.vulnTotal ? Math.round((t.vulnChecked / t.vulnTotal) * 100) : 0;
  return `
    <div class="target-card" data-id="${t.id}">
      <div class="target-info">
        <h3>${escapeHtml(t.name)}</h3>
        <div class="domain">${escapeHtml(t.domain)}</div>
        <div class="progress-bar" style="width:180px;margin-top:8px">
          <div class="progress-fill" style="width:${progress}%"></div>
        </div>
        <div class="text-sm text-muted" style="margin-top:3px">${t.vulnChecked}/${t.vulnTotal} checklist items reviewed</div>
      </div>
      <div class="target-meta">
        <div class="meta-item">
          <div class="num">${t.subdomainCount}</div>
          <div class="label">Subdomains</div>
        </div>
        <div class="meta-item">
          <div class="num">${t.openPortCount}</div>
          <div class="label">Open Ports</div>
        </div>
        <div class="meta-item">
          ${statusBadge(t.reportStatus)}
        </div>
        <div class="meta-item">
          ${statusBadge(t.status)}
        </div>
      </div>
    </div>
  `;
}

function bindTargetsListEvents() {
  $$('.target-card').forEach(card => {
    card.addEventListener('click', () => {
      currentTargetId = card.dataset.id;
      currentTab = 'overview';
      render();
    });
  });
}

// ========== Target Detail ==========
function renderTargetDetail() {
  const t = currentTarget;
  const checked = (t.checklist || []).filter(c => c.status !== 'Not Checked').length;
  const total = (t.checklist || []).length;
  const progress = total ? Math.round((checked / total) * 100) : 0;
  const openPorts = (t.ports || []).filter(p => p.status === 'Open').length;
  const vulnsFound = (t.checklist || []).filter(c => c.status === 'Vulnerable').length;

  return `
    <div class="detail-header">
      <div>
        <h2>${escapeHtml(t.name)}</h2>
        <div class="domain">${escapeHtml(t.domain)} &nbsp;·&nbsp; Created ${formatDate(t.createdAt)}</div>
      </div>
      <div class="detail-actions">
        <button class="btn btn-secondary btn-sm" id="btn-edit-target">Edit</button>
        <button class="btn btn-danger btn-sm" id="btn-delete-target">Delete</button>
        <button class="btn btn-secondary btn-sm" id="btn-back">← Back</button>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Subdomains</div>
        <div class="stat-value">${(t.subdomains || []).length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Open Ports</div>
        <div class="stat-value">${openPorts}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Checklist Progress</div>
        <div class="stat-value">${progress}%</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${progress}%"></div></div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Vulnerabilities Found</div>
        <div class="stat-value" style="color:var(--danger)">${vulnsFound}</div>
      </div>
    </div>

    <div class="tabs">
      <button class="tab ${currentTab === 'overview' ? 'active' : ''}" data-tab="overview">Overview</button>
      <button class="tab ${currentTab === 'subdomains' ? 'active' : ''}" data-tab="subdomains">Subdomains</button>
      <button class="tab ${currentTab === 'ports' ? 'active' : ''}" data-tab="ports">Ports & Services</button>
      <button class="tab ${currentTab === 'checklist' ? 'active' : ''}" data-tab="checklist">Vulnerability Checklist</button>
      <button class="tab ${currentTab === 'notes' ? 'active' : ''}" data-tab="notes">Notes</button>
    </div>

    <div id="tab-content">
      ${renderTabContent()}
    </div>
  `;
}

function renderTabContent() {
  switch (currentTab) {
    case 'overview': return renderOverviewTab();
    case 'subdomains': return renderSubdomainsTab();
    case 'ports': return renderPortsTab();
    case 'checklist': return renderChecklistTab();
    case 'notes': return renderNotesTab();
    default: return '';
  }
}

function renderOverviewTab() {
  const t = currentTarget;
  return `
    <div class="card">
      <div class="card-header"><div class="card-title">Target Information</div></div>
      <div class="form-row">
        <div class="form-group">
          <label>Status</label>
          <select class="form-control" id="overview-status">
            <option value="Active" ${t.status === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Archived" ${t.status === 'Archived' ? 'selected' : ''}>Archived</option>
          </select>
        </div>
        <div class="form-group">
          <label>Report Status</label>
          <select class="form-control" id="overview-report-status">
            <option value="Not Started" ${t.reportStatus === 'Not Started' ? 'selected' : ''}>Not Started</option>
            <option value="In Progress" ${t.reportStatus === 'In Progress' ? 'selected' : ''}>In Progress</option>
            <option value="Completed" ${t.reportStatus === 'Completed' ? 'selected' : ''}>Completed</option>
            <option value="Delivered" ${t.reportStatus === 'Delivered' ? 'selected' : ''}>Delivered</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea class="form-control" id="overview-description" rows="3">${escapeHtml(t.description || '')}</textarea>
      </div>
      <button class="btn btn-primary btn-sm" id="btn-save-overview">Save Changes</button>
    </div>
  `;
}

function renderSubdomainsTab() {
  const subs = currentTarget.subdomains || [];
  let rows = '';
  if (subs.length === 0) {
    rows = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:30px">No subdomains added yet</td></tr>`;
  } else {
    rows = subs.map(s => `
      <tr>
        <td><strong>${escapeHtml(s.subdomain)}</strong></td>
        <td>${statusBadge(s.status || 'Active')}</td>
        <td class="text-sm text-muted">${escapeHtml(s.notes || '-')}</td>
        <td>
          <button class="btn btn-ghost btn-sm btn-edit-sub" data-id="${s.id}">Edit</button>
          <button class="btn btn-ghost btn-sm btn-del-sub" data-id="${s.id}" style="color:var(--danger)">Delete</button>
        </td>
      </tr>
    `).join('');
  }

  return `
    <div class="flex justify-between items-center mb-16">
      <div class="text-sm text-muted">${subs.length} subdomain(s)</div>
      <button class="btn btn-primary btn-sm" id="btn-add-subdomain">+ Add Subdomain</button>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Subdomain</th>
              <th>Status</th>
              <th>Notes</th>
              <th style="width:140px">Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderPortsTab() {
  const ports = currentTarget.ports || [];
  let rows = '';
  if (ports.length === 0) {
    rows = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:30px">No ports added yet</td></tr>`;
  } else {
    rows = ports.sort((a, b) => a.port - b.port).map(p => `
      <tr>
        <td><strong>${p.port}</strong></td>
        <td>${p.protocol || 'TCP'}</td>
        <td>${escapeHtml(p.service || '-')}</td>
        <td>${statusBadge(p.status)}</td>
        <td class="text-sm text-muted">${escapeHtml(p.notes || '-')}</td>
        <td>
          <button class="btn btn-ghost btn-sm btn-edit-port" data-id="${p.id}">Edit</button>
          <button class="btn btn-ghost btn-sm btn-del-port" data-id="${p.id}" style="color:var(--danger)">Delete</button>
        </td>
      </tr>
    `).join('');
  }

  return `
    <div class="flex justify-between items-center mb-16">
      <div class="text-sm text-muted">${ports.length} port(s) tracked</div>
      <button class="btn btn-primary btn-sm" id="btn-add-port">+ Add Port</button>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Port</th>
              <th>Protocol</th>
              <th>Service</th>
              <th>Status</th>
              <th>Notes</th>
              <th style="width:140px">Actions</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  `;
}

function renderChecklistTab() {
  const items = currentTarget.checklist || [];
  const filtered = vulnFilter === 'all' ? items : items.filter(i => i.status === vulnFilter);

  const counts = {
    all: items.length,
    'Not Checked': items.filter(i => i.status === 'Not Checked').length,
    'Vulnerable': items.filter(i => i.status === 'Vulnerable').length,
    'Not Vulnerable': items.filter(i => i.status === 'Not Vulnerable').length,
    'Checked': items.filter(i => i.status === 'Checked').length,
    'N/A': items.filter(i => i.status === 'N/A').length
  };

  const filters = ['all', 'Not Checked', 'Vulnerable', 'Not Vulnerable', 'Checked', 'N/A'];

  let listHtml = '';
  if (filtered.length === 0) {
    listHtml = `<div class="empty-state"><p>No items match this filter</p></div>`;
  } else {
    listHtml = filtered.map(item => `
      <div class="checklist-item" data-id="${item.id}">
        <div class="checklist-item-header">
          <div class="checklist-item-title">
            <span class="text-muted" style="font-size:11px;margin-right:6px">${item.id}</span>
            ${escapeHtml(item.name)}
          </div>
          <div class="checklist-item-meta">
            ${statusBadge(item.severity)}
            ${statusBadge(item.status)}
            <button class="btn btn-ghost btn-sm btn-toggle-item">Details</button>
          </div>
        </div>
        <div class="checklist-item-body">
          <p class="text-sm text-muted mb-16">${escapeHtml(item.description || '')}</p>
          <div class="form-row">
            <div class="form-group">
              <label>Status</label>
              <select class="form-control checklist-status" data-id="${item.id}">
                <option value="Not Checked" ${item.status === 'Not Checked' ? 'selected' : ''}>Not Checked</option>
                <option value="Checked" ${item.status === 'Checked' ? 'selected' : ''}>Checked</option>
                <option value="Vulnerable" ${item.status === 'Vulnerable' ? 'selected' : ''}>Vulnerable</option>
                <option value="Not Vulnerable" ${item.status === 'Not Vulnerable' ? 'selected' : ''}>Not Vulnerable</option>
                <option value="N/A" ${item.status === 'N/A' ? 'selected' : ''}>N/A</option>
              </select>
            </div>
            <div class="form-group">
              <label>Category</label>
              <input class="form-control" value="${escapeHtml(item.category || '')}" disabled />
            </div>
          </div>
          <div class="form-group">
            <label>Notes</label>
            <textarea class="form-control checklist-notes" data-id="${item.id}" rows="2">${escapeHtml(item.notes || '')}</textarea>
          </div>
          <div class="form-group">
            <label>Evidence</label>
            <textarea class="form-control checklist-evidence" data-id="${item.id}" rows="2">${escapeHtml(item.evidence || '')}</textarea>
          </div>
          <button class="btn btn-primary btn-sm btn-save-checklist" data-id="${item.id}">Save</button>
        </div>
      </div>
    `).join('');
  }

  return `
    <div class="checklist-filters">
      ${filters.map(f => `
        <button class="filter-btn ${vulnFilter === f ? 'active' : ''}" data-filter="${f}">
          ${f === 'all' ? 'All' : f} (${counts[f] || 0})
        </button>
      `).join('')}
    </div>
    ${listHtml}
  `;
}

function renderNotesTab() {
  const notes = currentTarget.notes || [];
  let listHtml = '';
  if (notes.length === 0) {
    listHtml = `<div class="empty-state"><p>No notes yet</p></div>`;
  } else {
    listHtml = notes.map(n => `
      <div class="note-card">
        <div class="flex justify-between items-center">
          <h4>${escapeHtml(n.title)}</h4>
          <button class="btn btn-ghost btn-sm btn-del-note" data-id="${n.id}" style="color:var(--danger)">Delete</button>
        </div>
        <p>${escapeHtml(n.content)}</p>
        <div class="note-date">${formatDate(n.createdAt)}</div>
      </div>
    `).join('');
  }

  return `
    <div class="flex justify-between items-center mb-16">
      <div class="text-sm text-muted">${notes.length} note(s)</div>
      <button class="btn btn-primary btn-sm" id="btn-add-note">+ Add Note</button>
    </div>
    ${listHtml}
  `;
}

function bindTargetDetailEvents() {
  // Tabs
  $$('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      currentTab = tab.dataset.tab;
      render();
    });
  });

  // Back
  $('#btn-back')?.addEventListener('click', () => {
    currentTargetId = null;
    currentView = 'targets';
    $$('.nav-item').forEach(b => b.classList.remove('active'));
    $$('.nav-item[data-view="targets"]')[0]?.classList.add('active');
    render();
  });

  // Edit target
  $('#btn-edit-target')?.addEventListener('click', () => {
    const t = currentTarget;
    openModal('Edit Target', `
      <div class="form-group">
        <label>Name</label>
        <input class="form-control" id="edit-name" value="${escapeHtml(t.name)}" />
      </div>
      <div class="form-group">
        <label>Domain</label>
        <input class="form-control" id="edit-domain" value="${escapeHtml(t.domain)}" />
      </div>
      <div class="form-group">
        <label>Description</label>
        <textarea class="form-control" id="edit-description" rows="3">${escapeHtml(t.description || '')}</textarea>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="btn-confirm-edit">Save</button>
    `);
    $('#btn-confirm-edit').addEventListener('click', async () => {
      try {
        await api('PUT', `/targets/${t.id}`, {
          name: $('#edit-name').value,
          domain: $('#edit-domain').value,
          description: $('#edit-description').value
        });
        closeModal();
        toast('Target updated', 'success');
        render();
      } catch (e) { toast(e.message, 'error'); }
    });
  });

  // Delete target
  $('#btn-delete-target')?.addEventListener('click', () => {
    openModal('Delete Target', `
      <p>Are you sure you want to delete <strong>${escapeHtml(currentTarget.name)}</strong>?</p>
      <p class="text-sm text-muted mt-16">This action cannot be undone. All subdomains, ports, checklist progress and notes will be permanently deleted.</p>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-danger" id="btn-confirm-delete">Delete</button>
    `);
    $('#btn-confirm-delete').addEventListener('click', async () => {
      try {
        await api('DELETE', `/targets/${currentTarget.id}`);
        closeModal();
        currentTargetId = null;
        currentView = 'targets';
        toast('Target deleted', 'success');
        render();
      } catch (e) { toast(e.message, 'error'); }
    });
  });

  // Overview save
  $('#btn-save-overview')?.addEventListener('click', async () => {
    try {
      await api('PUT', `/targets/${currentTarget.id}`, {
        status: $('#overview-status').value,
        reportStatus: $('#overview-report-status').value,
        description: $('#overview-description').value
      });
      toast('Saved', 'success');
      render();
    } catch (e) { toast(e.message, 'error'); }
  });

  // Subdomains
  $('#btn-add-subdomain')?.addEventListener('click', () => {
    openModal('Add Subdomain', `
      <div class="form-group">
        <label>Subdomain</label>
        <input class="form-control" id="new-subdomain" placeholder="e.g. api.example.com" />
      </div>
      <div class="form-group">
        <label>Notes</label>
        <input class="form-control" id="new-sub-notes" placeholder="Optional notes" />
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="btn-confirm-add-sub">Add</button>
    `);
    $('#btn-confirm-add-sub').addEventListener('click', async () => {
      try {
        await api('POST', `/targets/${currentTarget.id}/subdomains`, {
          subdomain: $('#new-subdomain').value,
          notes: $('#new-sub-notes').value
        });
        closeModal();
        toast('Subdomain added', 'success');
        render();
      } catch (e) { toast(e.message, 'error'); }
    });
  });

  $$('.btn-del-sub').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('Delete this subdomain?')) return;
      try {
        await api('DELETE', `/targets/${currentTarget.id}/subdomains/${btn.dataset.id}`);
        toast('Deleted', 'success');
        render();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  $$('.btn-edit-sub').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const sub = currentTarget.subdomains.find(s => s.id === btn.dataset.id);
      if (!sub) return;
      openModal('Edit Subdomain', `
        <div class="form-group">
          <label>Subdomain</label>
          <input class="form-control" id="edit-subdomain" value="${escapeHtml(sub.subdomain)}" />
        </div>
        <div class="form-group">
          <label>Status</label>
          <select class="form-control" id="edit-sub-status">
            <option value="Active" ${sub.status === 'Active' ? 'selected' : ''}>Active</option>
            <option value="Inactive" ${sub.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
          </select>
        </div>
        <div class="form-group">
          <label>Notes</label>
          <input class="form-control" id="edit-sub-notes" value="${escapeHtml(sub.notes || '')}" />
        </div>
      `, `
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" id="btn-confirm-edit-sub">Save</button>
      `);
      $('#btn-confirm-edit-sub').addEventListener('click', async () => {
        try {
          await api('PUT', `/targets/${currentTarget.id}/subdomains/${sub.id}`, {
            subdomain: $('#edit-subdomain').value,
            status: $('#edit-sub-status').value,
            notes: $('#edit-sub-notes').value
          });
          closeModal();
          toast('Updated', 'success');
          render();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  });

  // Ports
  $('#btn-add-port')?.addEventListener('click', () => {
    openModal('Add Port', `
      <div class="form-row">
        <div class="form-group">
          <label>Port</label>
          <input class="form-control" id="new-port" type="number" placeholder="443" />
        </div>
        <div class="form-group">
          <label>Protocol</label>
          <select class="form-control" id="new-protocol">
            <option value="TCP">TCP</option>
            <option value="UDP">UDP</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Service</label>
          <input class="form-control" id="new-service" placeholder="e.g. HTTPS, SSH, HTTP" />
        </div>
        <div class="form-group">
          <label>Status</label>
          <select class="form-control" id="new-port-status">
            <option value="Open">Open</option>
            <option value="Closed">Closed</option>
            <option value="Filtered">Filtered</option>
            <option value="Unknown">Unknown</option>
          </select>
        </div>
      </div>
      <div class="form-group">
        <label>Notes</label>
        <input class="form-control" id="new-port-notes" placeholder="Optional notes" />
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="btn-confirm-add-port">Add</button>
    `);
    $('#btn-confirm-add-port').addEventListener('click', async () => {
      try {
        await api('POST', `/targets/${currentTarget.id}/ports`, {
          port: $('#new-port').value,
          protocol: $('#new-protocol').value,
          service: $('#new-service').value,
          status: $('#new-port-status').value,
          notes: $('#new-port-notes').value
        });
        closeModal();
        toast('Port added', 'success');
        render();
      } catch (e) { toast(e.message, 'error'); }
    });
  });

  $$('.btn-del-port').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm('Delete this port?')) return;
      try {
        await api('DELETE', `/targets/${currentTarget.id}/ports/${btn.dataset.id}`);
        toast('Deleted', 'success');
        render();
      } catch (err) { toast(err.message, 'error'); }
    });
  });

  $$('.btn-edit-port').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const port = currentTarget.ports.find(p => p.id === btn.dataset.id);
      if (!port) return;
      openModal('Edit Port', `
        <div class="form-row">
          <div class="form-group">
            <label>Port</label>
            <input class="form-control" id="edit-port" type="number" value="${port.port}" />
          </div>
          <div class="form-group">
            <label>Protocol</label>
            <select class="form-control" id="edit-protocol">
              <option value="TCP" ${port.protocol === 'TCP' ? 'selected' : ''}>TCP</option>
              <option value="UDP" ${port.protocol === 'UDP' ? 'selected' : ''}>UDP</option>
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Service</label>
            <input class="form-control" id="edit-service" value="${escapeHtml(port.service || '')}" />
          </div>
          <div class="form-group">
            <label>Status</label>
            <select class="form-control" id="edit-port-status">
              <option value="Open" ${port.status === 'Open' ? 'selected' : ''}>Open</option>
              <option value="Closed" ${port.status === 'Closed' ? 'selected' : ''}>Closed</option>
              <option value="Filtered" ${port.status === 'Filtered' ? 'selected' : ''}>Filtered</option>
              <option value="Unknown" ${port.status === 'Unknown' ? 'selected' : ''}>Unknown</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Notes</label>
          <input class="form-control" id="edit-port-notes" value="${escapeHtml(port.notes || '')}" />
        </div>
      `, `
        <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" id="btn-confirm-edit-port">Save</button>
      `);
      $('#btn-confirm-edit-port').addEventListener('click', async () => {
        try {
          await api('PUT', `/targets/${currentTarget.id}/ports/${port.id}`, {
            port: $('#edit-port').value,
            protocol: $('#edit-protocol').value,
            service: $('#edit-service').value,
            status: $('#edit-port-status').value,
            notes: $('#edit-port-notes').value
          });
          closeModal();
          toast('Updated', 'success');
          render();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  });

  // Checklist
  $$('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      vulnFilter = btn.dataset.filter;
      render();
    });
  });

  $$('.btn-toggle-item').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.closest('.checklist-item').classList.toggle('expanded');
    });
  });

  $$('.btn-save-checklist').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const status = $(`.checklist-status[data-id="${id}"]`).value;
      const notes = $(`.checklist-notes[data-id="${id}"]`).value;
      const evidence = $(`.checklist-evidence[data-id="${id}"]`).value;
      try {
        await api('PUT', `/targets/${currentTarget.id}/checklist/${id}`, { status, notes, evidence });
        toast('Saved', 'success');
        // Update local state without full re-render of filter
        const item = currentTarget.checklist.find(c => c.id === id);
        if (item) {
          item.status = status;
          item.notes = notes;
          item.evidence = evidence;
        }
        render();
      } catch (e) { toast(e.message, 'error'); }
    });
  });

  // Notes
  $('#btn-add-note')?.addEventListener('click', () => {
    openModal('Add Note', `
      <div class="form-group">
        <label>Title</label>
        <input class="form-control" id="new-note-title" placeholder="Note title" />
      </div>
      <div class="form-group">
        <label>Content</label>
        <textarea class="form-control" id="new-note-content" rows="5" placeholder="Write your note..."></textarea>
      </div>
    `, `
      <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="btn-confirm-add-note">Add</button>
    `);
    $('#btn-confirm-add-note').addEventListener('click', async () => {
      try {
        await api('POST', `/targets/${currentTarget.id}/notes`, {
          title: $('#new-note-title').value || 'Note',
          content: $('#new-note-content').value
        });
        closeModal();
        toast('Note added', 'success');
        render();
      } catch (e) { toast(e.message, 'error'); }
    });
  });

  $$('.btn-del-note').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this note?')) return;
      try {
        await api('DELETE', `/targets/${currentTarget.id}/notes/${btn.dataset.id}`);
        toast('Deleted', 'success');
        render();
      } catch (e) { toast(e.message, 'error'); }
    });
  });
}

// ========== Settings ==========
function renderSettings() {
  return `
    <div class="card">
      <div class="card-header">
        <div class="card-title">Vulnerability Checklist Configuration</div>
      </div>
      <p class="text-sm text-muted mb-16">
        The vulnerability checklist is loaded from <code>config/vulnerabilities.json</code>.
        You can edit that file to add, remove or modify checklist items. After editing, click Reload.
      </p>
      <button class="btn btn-primary btn-sm" id="btn-reload-vulns">Reload Vulnerabilities from File</button>
      <div id="vulns-info" class="mt-16 text-sm text-muted"></div>
    </div>
    <div class="card mt-16">
      <div class="card-header">
        <div class="card-title">About</div>
      </div>
      <p class="text-sm text-muted">
        <strong>Target Manager</strong> is a manual tracking tool for security assessments.<br>
        Track targets, subdomains, ports/services, and work through a vulnerability checklist.<br>
        No automated scanning is performed — everything is entered manually.
      </p>
    </div>
  `;
}

function bindSettingsEvents() {
  $('#btn-reload-vulns')?.addEventListener('click', async () => {
    try {
      const res = await api('POST', '/vulnerabilities/reload');
      $('#vulns-info').textContent = `Loaded ${res.count} vulnerabilities successfully. New targets will use the updated list.`;
      toast('Vulnerabilities reloaded', 'success');
    } catch (e) {
      toast(e.message, 'error');
    }
  });
}

// ========== New Target Modal ==========
function showNewTargetModal() {
  openModal('New Target', `
    <div class="form-group">
      <label>Target Name *</label>
      <input class="form-control" id="new-target-name" placeholder="e.g. Acme Corp External" />
    </div>
    <div class="form-group">
      <label>Domain *</label>
      <input class="form-control" id="new-target-domain" placeholder="e.g. example.com" />
    </div>
    <div class="form-group">
      <label>Description</label>
      <textarea class="form-control" id="new-target-desc" rows="3" placeholder="Optional description or scope notes"></textarea>
    </div>
  `, `
    <button class="btn btn-secondary" onclick="closeModal()">Cancel</button>
    <button class="btn btn-primary" id="btn-confirm-new-target">Create Target</button>
  `);

  $('#btn-confirm-new-target').addEventListener('click', async () => {
    const name = $('#new-target-name').value.trim();
    const domain = $('#new-target-domain').value.trim();
    if (!name || !domain) {
      toast('Name and domain are required', 'error');
      return;
    }
    try {
      const target = await api('POST', '/targets', {
        name,
        domain,
        description: $('#new-target-desc').value
      });
      closeModal();
      toast('Target created', 'success');
      currentTargetId = target.id;
      currentTab = 'overview';
      render();
    } catch (e) {
      toast(e.message, 'error');
    }
  });
}

// ========== Helpers ==========
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Make showNewTargetModal available globally for onclick
window.showNewTargetModal = showNewTargetModal;
window.closeModal = closeModal;

// ========== Init ==========
render();
