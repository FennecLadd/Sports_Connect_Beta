// ─── SportsConnect – Admin Page ───────────────────────────────────────────────
// Depends on: api.js
// ─────────────────────────────────────────────────────────────────────────────

// ══════════════════════════════════════════════════════════
//  INIT – verify session on load
// ══════════════════════════════════════════════════════════
window.addEventListener('load', async () => {
  const session = await API.verifySession();

  if (session) {
    if (session.role !== 'admin') {
      // Logged in but not admin → redirect to user page
      location.href = 'user.html';
      return;
    }
    showDashboard(session);
  }
  // else: show login form
});

// ══════════════════════════════════════════════════════════
//  SHOW DASHBOARD
// ══════════════════════════════════════════════════════════
function showDashboard(session) {
  document.getElementById('loginPage').style.display  = 'none';
  document.getElementById('adminPage').style.display  = 'block';
  document.getElementById('adminWelcome').textContent = '🛡️ ' + session.username;
  updateAdminStats();
  loadAdminBookings();
  loadAdminTeams();
  loadAdminUsers();
}

// ══════════════════════════════════════════════════════════
//  LOGIN FORM
// ══════════════════════════════════════════════════════════
document.getElementById('adminLoginForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  const errEl = document.getElementById('adminLoginError');
  errEl.style.display = 'none';

  const username = document.getElementById('adminUsername').value.trim();
  const password = document.getElementById('adminPassword').value;

  if (!username || !password) {
    errEl.textContent = 'Please enter both username and password.';
    errEl.style.display = 'block';
    return;
  }

  const btn = document.getElementById('loginButton');
  btn.textContent = 'Signing in…';
  btn.disabled = true;

  const res = await API.login(username, password);

  btn.textContent = 'Login as Admin';
  btn.disabled = false;

  if (!res.success) {
    errEl.textContent = res.offline
      ? '⚠️ Cannot reach server. Please make sure it is running.'
      : (res.message || 'Invalid credentials.');
    errEl.style.display = 'block';
    return;
  }

  if (res.role !== 'admin') {
    API.logout();
    errEl.textContent = 'This account does not have admin privileges.';
    errEl.style.display = 'block';
    return;
  }

  showDashboard({ username: res.username, role: res.role });
});

// ══════════════════════════════════════════════════════════
//  LOGOUT
// ══════════════════════════════════════════════════════════
document.getElementById('logoutTabAdmin').addEventListener('click', function () {
  API.logout();
  document.getElementById('adminPage').style.display  = 'none';
  document.getElementById('loginPage').style.display  = 'flex';
  document.getElementById('adminLoginForm').reset();
  document.getElementById('adminLoginError').style.display = 'none';
});

// ══════════════════════════════════════════════════════════
//  STATS
// ══════════════════════════════════════════════════════════
async function updateAdminStats() {
  const res = await API.getStats();
  if (!res.success) return;
  document.getElementById('totalBookings').textContent    = res.total            ?? '–';
  document.getElementById('todayBookings').textContent    = res.today            ?? '–';
  document.getElementById('upcomingBookings').textContent = res.upcoming         ?? '–';
  document.getElementById('mostPopularVenue').textContent = res.mostPopularVenue ?? '–';
  if (res.userCount !== undefined) {
    document.getElementById('totalUsers').textContent = res.userCount;
  }
}

// ══════════════════════════════════════════════════════════
//  ALL BOOKINGS  (admin sees everyone's)
// ══════════════════════════════════════════════════════════
async function loadAdminBookings() {
  const tableDiv = document.getElementById('adminBookingsTable');
  tableDiv.innerHTML = '<div class="loading-spinner">Loading…</div>';

  const filters = {};
  const fv = document.getElementById('filterVenue').value;
  const fs = document.getElementById('filterSport').value;
  const fd = document.getElementById('filterDate').value;
  if (fv) filters.venue = fv;
  if (fs) filters.sport = fs;
  if (fd) filters.date  = fd;

  const bookings = await API.getBookings(filters);

  if (!bookings.length) {
    tableDiv.innerHTML = '<div class="no-bookings">No bookings found.</div>';
    return;
  }

  let html = `
    <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>#</th><th>User</th><th>Name</th><th>Sport</th>
          <th>Venue</th><th>Date</th><th>Time</th><th>Notes</th><th>Action</th>
        </tr>
      </thead>
      <tbody>`;

  bookings.forEach((b, idx) => {
    const id = b._id || b.id;
    const dateStr = formatDate(b.date);
    const isPast  = b.date < new Date().toISOString().split('T')[0];
    html += `
      <tr class="${isPast ? 'row-past' : ''}">
        <td class="row-num">${idx + 1}</td>
        <td><span class="badge">${esc(b.username)}</span></td>
        <td>${esc(b.name)}</td>
        <td>${esc(b.sport)}</td>
        <td>${esc(b.venue)}</td>
        <td>${dateStr}${isPast ? ' <span class="tag-past">Past</span>' : ''}</td>
        <td>${esc(b.time)}</td>
        <td class="notes-cell">${esc(b.notes || '–')}</td>
        <td><button class="delete-btn" data-id="${id}">Delete</button></td>
      </tr>`;
  });

  html += `</tbody></table></div>
    <div class="bookings-footer">Total: <strong>${bookings.length}</strong></div>`;
  tableDiv.innerHTML = html;

  tableDiv.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete this booking permanently?')) return;
      this.textContent = '…';
      this.disabled = true;
      const res = await API.deleteBooking(this.getAttribute('data-id'));
      if (!res.success && !res.offline) {
        alert(res.message || 'Failed to delete.');
        this.textContent = 'Delete';
        this.disabled = false;
        return;
      }
      updateAdminStats();
      loadAdminBookings();
    });
  });
}

// ══════════════════════════════════════════════════════════
//  TEAM REQUESTS
// ══════════════════════════════════════════════════════════
async function loadAdminTeams() {
  const tableDiv = document.getElementById('adminTeamsTable');
  tableDiv.innerHTML = '<div class="loading-spinner">Loading…</div>';

  const teams = await API.getTeams(false);

  if (!teams.length) {
    tableDiv.innerHTML = '<div class="no-bookings">No open team requests.</div>';
    return;
  }

  let html = `
    <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>#</th><th>Posted By</th><th>Sport</th><th>Playground</th>
          <th>Players Needed</th><th>Slot</th><th>Notes</th><th>Status</th><th>Action</th>
        </tr>
      </thead>
      <tbody>`;

  teams.forEach((t, idx) => {
    const id = t._id || t.id;
    html += `
      <tr>
        <td class="row-num">${idx + 1}</td>
        <td><span class="badge badge--purple">${esc(t.username)}</span></td>
        <td>${esc(t.sport)}</td>
        <td>${esc(t.playground)}</td>
        <td>${t.playersNeeded}</td>
        <td>${esc(t.slot)}</td>
        <td class="notes-cell">${esc(t.notes || '–')}</td>
        <td><span class="status-pill status-pill--open">${esc(t.status)}</span></td>
        <td><button class="delete-btn" data-id="${id}">Delete</button></td>
      </tr>`;
  });

  html += `</tbody></table></div>`;
  tableDiv.innerHTML = html;

  tableDiv.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async function () {
      if (!confirm('Delete this team post?')) return;
      this.textContent = '…';
      this.disabled = true;
      await API.deleteTeam(this.getAttribute('data-id'));
      loadAdminTeams();
    });
  });
}

// ══════════════════════════════════════════════════════════
//  REGISTERED USERS
// ══════════════════════════════════════════════════════════
async function loadAdminUsers() {
  const tableDiv = document.getElementById('adminUsersTable');
  if (!tableDiv) return;
  tableDiv.innerHTML = '<div class="loading-spinner">Loading…</div>';

  const users = await API.getUsers();

  if (!users.length) {
    tableDiv.innerHTML = '<div class="no-bookings">No registered users.</div>';
    return;
  }

  let html = `
    <div class="table-wrap">
    <table>
      <thead>
        <tr><th>#</th><th>Username</th><th>Role</th><th>Registered</th></tr>
      </thead>
      <tbody>`;

  users.forEach((u, idx) => {
    const role = u.role === 'admin'
      ? '<span class="badge badge--purple">admin</span>'
      : '<span class="badge">user</span>';
    const date = u.createdAt
      ? new Date(u.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      : '–';
    html += `
      <tr>
        <td class="row-num">${idx + 1}</td>
        <td><strong>${esc(u.username)}</strong></td>
        <td>${role}</td>
        <td>${date}</td>
      </tr>`;
  });

  html += `</tbody></table></div>
    <div class="bookings-footer">Total users: <strong>${users.length}</strong></div>`;
  tableDiv.innerHTML = html;
}

// ══════════════════════════════════════════════════════════
//  EXPORT JSON
// ══════════════════════════════════════════════════════════
document.getElementById('exportJSON').addEventListener('click', async function () {
  const bookings = await API.getBookings();
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(bookings, null, 2));
  const a = document.createElement('a');
  a.setAttribute('href', dataStr);
  a.setAttribute('download', 'sports_bookings.json');
  document.body.appendChild(a);
  a.click();
  a.remove();
});

// ══════════════════════════════════════════════════════════
//  CLEAR ALL BOOKINGS
// ══════════════════════════════════════════════════════════
document.getElementById('clearDatabase').addEventListener('click', async function () {
  if (!confirm('⚠️ Delete ALL bookings permanently? This cannot be undone.')) return;
  this.textContent = 'Clearing…';
  this.disabled = true;
  await API.clearAllBookings();
  this.textContent = '🗑 Clear All';
  this.disabled = false;
  updateAdminStats();
  loadAdminBookings();
});

// ══════════════════════════════════════════════════════════
//  FILTERS
// ══════════════════════════════════════════════════════════
['filterVenue', 'filterSport', 'filterDate'].forEach(id => {
  document.getElementById(id).addEventListener('change', loadAdminBookings);
});

document.getElementById('clearFilters').addEventListener('click', function () {
  document.getElementById('filterVenue').value = '';
  document.getElementById('filterSport').value = '';
  document.getElementById('filterDate').value  = '';
  loadAdminBookings();
});

// ══════════════════════════════════════════════════════════
//  UTILITIES
// ══════════════════════════════════════════════════════════
function formatDate(dateStr) {
  if (!dateStr) return '–';
  try {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
  } catch { return dateStr; }
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
