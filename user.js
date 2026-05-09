// ─── SportsConnect – User Page ────────────────────────────────────────────────
// Depends on: api.js  (loaded before this script in user.html)
// ─────────────────────────────────────────────────────────────────────────────

// ══════════════════════════════════════════════════════════
//  INIT – verify session on every page load
// ══════════════════════════════════════════════════════════
window.addEventListener('load', async () => {
  const session = await API.verifySession();

  if (session) {
    if (session.role === 'admin') {
      // Admin accidentally landed here — redirect
      location.href = 'admin.html';
      return;
    }
    showDashboard(session);
  }
  // else: stay on login page
});

// ══════════════════════════════════════════════════════════
//  TAB SWITCHER  (Login ↔ Sign Up)
// ══════════════════════════════════════════════════════════
function switchTab(tab) {
  const loginTab  = document.getElementById('tabLogin');
  const signupTab = document.getElementById('tabSignup');
  const loginForm  = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');

  if (tab === 'login') {
    loginForm.style.display  = '';
    signupForm.style.display = 'none';
    loginTab.classList.add('auth-tab--active');
    signupTab.classList.remove('auth-tab--active');
  } else {
    loginForm.style.display  = 'none';
    signupForm.style.display = '';
    signupTab.classList.add('auth-tab--active');
    loginTab.classList.remove('auth-tab--active');
  }
  clearErrors();
}

// ══════════════════════════════════════════════════════════
//  SHOW DASHBOARD
// ══════════════════════════════════════════════════════════
function showDashboard(session) {
  document.getElementById('loginPage').style.display = 'none';
  document.getElementById('userPage').style.display  = 'block';
  document.getElementById('welcomeUser').textContent = '👤 ' + session.username;

  // Set minimum date to today
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('bookDate').min = today;

  loadUserBookings();
}

// ══════════════════════════════════════════════════════════
//  LOGIN FORM
// ══════════════════════════════════════════════════════════
document.getElementById('loginForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  clearErrors();

  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value;

  if (!username) return showError('loginError', 'Please enter your username.');
  if (!password) return showError('loginError', 'Please enter your password.');

  setLoading('loginButton', 'Signing in…', true);

  const res = await API.login(username, password);

  setLoading('loginButton', 'Login', false);

  if (!res.success) {
    if (res.offline) {
      showError('loginError', '⚠️ Server is offline. Please start the server and try again.');
    } else {
      showError('loginError', res.message || 'Login failed. Please check your credentials.');
    }
    return;
  }

  if (res.role === 'admin') {
    API.logout();
    return showError('loginError', 'This is a user login. Use the Admin page for admin access.');
  }

  showDashboard({ username: res.username, role: res.role });
});

// ══════════════════════════════════════════════════════════
//  SIGNUP FORM
// ══════════════════════════════════════════════════════════
document.getElementById('signupForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  clearErrors();

  const username = document.getElementById('signupUsername').value.trim();
  const password = document.getElementById('signupPassword').value;
  const confirm  = document.getElementById('signupConfirm').value;

  if (!username) return showError('signupError', 'Please choose a username.');
  if (!password) return showError('signupError', 'Please choose a password.');
  if (password !== confirm) return showError('signupError', 'Passwords do not match.');
  if (password.length < 6) return showError('signupError', 'Password must be at least 6 characters.');

  setLoading('signupButton', 'Creating account…', true);

  const res = await API.signup(username, password);

  setLoading('signupButton', 'Create Account', false);

  if (!res.success) {
    if (res.offline) {
      showError('signupError', '⚠️ Server is offline. Cannot create account without the server running.');
    } else {
      showError('signupError', res.message || 'Signup failed. Please try again.');
    }
    return;
  }

  showDashboard({ username: res.username, role: res.role });
});

// ══════════════════════════════════════════════════════════
//  LOGOUT
// ══════════════════════════════════════════════════════════
document.getElementById('logoutTabUser').addEventListener('click', function () {
  API.logout();
  // Reset UI
  document.getElementById('userPage').style.display  = 'none';
  document.getElementById('loginPage').style.display = 'flex';
  document.getElementById('loginForm').reset();
  document.getElementById('signupForm').reset();
  document.getElementById('bookingForm').style.display = '';
  document.getElementById('successMessage').style.display = 'none';
  clearErrors();
  switchTab('login');
});

// ══════════════════════════════════════════════════════════
//  BOOKING FORM SUBMIT
// ══════════════════════════════════════════════════════════
document.getElementById('bookingForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  clearErrors();

  const name  = document.getElementById('bookName').value.trim();
  const sport = document.getElementById('bookSport').value;
  const venue = document.getElementById('bookVenue').value;
  const date  = document.getElementById('bookDate').value;
  const time  = document.getElementById('bookTime').value;
  const notes = document.getElementById('bookNotes').value.trim();

  if (!name)  return showError('bookingError', 'Please enter your full name.');
  if (!sport) return showError('bookingError', 'Please select a sport.');
  if (!venue) return showError('bookingError', 'Please select a venue.');
  if (!date)  return showError('bookingError', 'Please choose a date.');
  if (!time)  return showError('bookingError', 'Please select a time slot.');

  setLoading('confirmBookingBtn', 'Booking…', true);

  const res = await API.createBooking({ name, sport, venue, date, time, notes });

  setLoading('confirmBookingBtn', 'Confirm Booking', false);

  if (!res.success) {
    showError('bookingError', res.message || 'Booking failed. Please try again.');
    return;
  }

  // Success — show confirmation, hide form
  this.style.display = 'none';
  document.getElementById('successMessage').style.display = 'block';

  // Refresh my bookings list
  loadUserBookings();
});

// ══════════════════════════════════════════════════════════
//  MAKE ANOTHER BOOKING
// ══════════════════════════════════════════════════════════
document.getElementById('newBookingBtn').addEventListener('click', function () {
  document.getElementById('successMessage').style.display = 'none';
  document.getElementById('bookingForm').style.display = '';
  document.getElementById('bookingForm').reset();
  clearErrors();
});

// ══════════════════════════════════════════════════════════
//  LOAD & DISPLAY USER'S OWN BOOKINGS
// ══════════════════════════════════════════════════════════
async function loadUserBookings() {
  const tableDiv = document.getElementById('userBookingsTable');
  tableDiv.innerHTML = '<div class="loading-spinner">Loading your bookings…</div>';

  // API.getBookings() is already scoped to the current user by the server
  const bookings = await API.getBookings();

  if (!bookings || !bookings.length) {
    tableDiv.innerHTML = `
      <div class="no-bookings">
        <div style="font-size:2.5rem;margin-bottom:10px;">📭</div>
        <p>You have no bookings yet.</p>
        <p style="font-size:0.85rem;margin-top:6px;">Use the form above to book a venue.</p>
      </div>`;
    return;
  }

  let html = `
    <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Name</th>
          <th>Sport</th>
          <th>Venue</th>
          <th>Date</th>
          <th>Time Slot</th>
          <th>Notes</th>
          <th>Action</th>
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
        <td>${esc(b.name)}</td>
        <td><span class="sport-tag">${esc(b.sport)}</span></td>
        <td>${esc(b.venue)}</td>
        <td>${dateStr}${isPast ? ' <span class="tag-past">Past</span>' : ''}</td>
        <td>${esc(b.time)}</td>
        <td class="notes-cell">${esc(b.notes || '–')}</td>
        <td>
          <button class="delete-btn cancel-booking-btn" data-id="${id}"
            ${isPast ? 'disabled title="Cannot cancel past bookings"' : ''}>
            ${isPast ? 'Past' : 'Cancel'}
          </button>
        </td>
      </tr>`;
  });

  html += `</tbody></table></div>
    <div class="bookings-footer">
      Showing <strong>${bookings.length}</strong> booking${bookings.length !== 1 ? 's' : ''}
    </div>`;

  tableDiv.innerHTML = html;

  // Attach cancel handlers
  tableDiv.querySelectorAll('.cancel-booking-btn:not([disabled])').forEach(btn => {
    btn.addEventListener('click', async function () {
      if (!confirm('Are you sure you want to cancel this booking?')) return;
      const id = this.getAttribute('data-id');
      this.textContent = '…';
      this.disabled = true;

      const res = await API.deleteBooking(id);
      if (!res.success && !res.offline) {
        alert(res.message || 'Failed to cancel booking.');
        this.textContent = 'Cancel';
        this.disabled = false;
        return;
      }
      loadUserBookings();
    });
  });
}

// ══════════════════════════════════════════════════════════
//  UTILITIES
// ══════════════════════════════════════════════════════════
function showError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  el.innerHTML = msg;
  el.style.display = 'block';
}

function clearErrors() {
  ['loginError', 'signupError', 'bookingError'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.style.display = 'none'; el.textContent = ''; }
  });
}

function setLoading(btnId, text, disabled) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.textContent = text;
  btn.disabled = disabled;
}

function formatDate(dateStr) {
  if (!dateStr) return '–';
  try {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-IN', {
      weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
    });
  } catch { return dateStr; }
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}