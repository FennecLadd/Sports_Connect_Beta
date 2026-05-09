// ─── SportsConnect – Team Creation (page1.js) ────────────────────────────────
// Depends on: api.js
// ─────────────────────────────────────────────────────────────────────────────

const session = API.Session.get();

// Show username in header
window.addEventListener('load', () => {
  const headerUser = document.getElementById('headerUser');
  if (session) {
    headerUser.textContent = '👤 ' + session.username;
  } else {
    headerUser.innerHTML = '<a href="user.html" style="color:inherit;">Login to post a team</a>';
  }
  loadOpenTeams();
  if (session) loadMyTeams();
});

// ── Team Form Submission ──────────────────────────────────────────────────────
document.getElementById('teamForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  const errEl = document.getElementById('teamFormError');
  errEl.style.display = 'none';

  if (!session) {
    errEl.textContent = 'You must be logged in to create a team. Please login first.';
    errEl.style.display = 'block';
    return;
  }

  const sport         = document.getElementById('teamSport').value;
  const playground    = document.getElementById('teamPlayground').value.trim();
  const playersNeeded = parseInt(document.getElementById('teamPlayersNeeded').value);
  const slot          = document.getElementById('teamSlot').value;
  const notes         = document.getElementById('teamNotes').value.trim();

  if (!sport || !playground || !playersNeeded || !slot) {
    errEl.textContent = 'Please fill in all required fields.';
    errEl.style.display = 'block';
    return;
  }

  const btn = document.getElementById('createTeamBtn');
  btn.textContent = 'Creating…';
  btn.disabled = true;

  const res = await API.createTeam({ sport, playground, playersNeeded, slot, notes });

  btn.textContent = 'Create Team';
  btn.disabled = false;

  if (!res.success) {
    errEl.textContent = res.message || 'Failed to create team. Try again.';
    errEl.style.display = 'block';
    return;
  }

  // Redirect to confirmation page with data
  const team = res.team;
  const params = new URLSearchParams({
    sport,
    playground,
    playersNeeded,
    slot,
    notes,
    username: session.username
  });
  location.href = 'p1_1.html?' + params.toString();
});

// ── Open teams to join ────────────────────────────────────────────────────────
async function loadOpenTeams() {
  const div = document.getElementById('openTeamsTable');
  div.innerHTML = '<div class="loading-spinner">Loading…</div>';

  const teams = await API.getTeams(false);

  if (!teams.length) {
    div.innerHTML = '<div class="no-data">No open teams right now. Be the first to create one!</div>';
    return;
  }

  let html = `
    <div class="table-wrap">
    <table>
      <thead><tr>
        <th>Posted By</th><th>Sport</th><th>Location</th>
        <th>Players Needed</th><th>Time Slot</th><th>Notes</th>
      </tr></thead>
      <tbody>`;

  teams.forEach(t => {
    html += `
      <tr>
        <td><span class="badge">${esc(t.username)}</span></td>
        <td>${esc(t.sport)}</td>
        <td>${esc(t.playground)}</td>
        <td>${t.playersNeeded}</td>
        <td>${esc(t.slot)}</td>
        <td>${esc(t.notes || '–')}</td>
      </tr>`;
  });

  html += `</tbody></table></div>`;
  div.innerHTML = html;
}

// ── My teams ──────────────────────────────────────────────────────────────────
async function loadMyTeams() {
  if (!session) return;
  const div = document.getElementById('myTeamsTable');
  div.innerHTML = '<div class="loading-spinner">Loading…</div>';

  const teams = await API.getTeams(true);

  if (!teams.length) {
    div.innerHTML = '<div class="no-data">You have not created any teams yet.</div>';
    return;
  }

  let html = `
    <div class="table-wrap">
    <table>
      <thead><tr>
        <th>Sport</th><th>Location</th><th>Players Needed</th>
        <th>Time Slot</th><th>Status</th><th>Action</th>
      </tr></thead>
      <tbody>`;

  teams.forEach(t => {
    const id = t._id || t.id;
    html += `
      <tr>
        <td>${esc(t.sport)}</td>
        <td>${esc(t.playground)}</td>
        <td>${t.playersNeeded}</td>
        <td>${esc(t.slot)}</td>
        <td><span class="status-pill status-pill--open">${esc(t.status)}</span></td>
        <td>
          <button class="delete-btn" data-id="${id}">Cancel</button>
        </td>
      </tr>`;
  });

  html += `</tbody></table></div>`;
  div.innerHTML = html;

  div.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async function () {
      if (!confirm('Cancel this team post?')) return;
      this.textContent = '…';
      this.disabled = true;
      await API.deleteTeam(this.getAttribute('data-id'));
      loadMyTeams();
      loadOpenTeams();
    });
  });
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
