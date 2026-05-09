// ─── SportsConnect API Client ─────────────────────────────────────────────────
// All auth goes through MongoDB. No hardcoded credentials anywhere.
// Bookings are always scoped to the logged-in user (server enforced).
// ─────────────────────────────────────────────────────────────────────────────
const API_BASE = 'http://localhost:3000/api';

// ══════════════════════════════════════════════════════════
//  SESSION  –  persists login across page refreshes
// ══════════════════════════════════════════════════════════
const Session = {
  _KEY: 'sc_session',

  get()      { return JSON.parse(localStorage.getItem(this._KEY) || 'null'); },
  set(data)  { localStorage.setItem(this._KEY, JSON.stringify(data)); },
  clear()    { localStorage.removeItem(this._KEY); },

  isAdmin()  { const s = this.get(); return s?.role === 'admin'; },
  isUser()   { const s = this.get(); return s?.role === 'user';  },
  username() { return this.get()?.username || null; },
  role()     { return this.get()?.role     || null; }
};

// ══════════════════════════════════════════════════════════
//  LOW-LEVEL FETCH
// ══════════════════════════════════════════════════════════
async function apiFetch(method, path, body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  try {
    const res  = await fetch(API_BASE + path, opts);
    const data = await res.json();
    return data;
  } catch (e) {
    return { success: false, offline: true, message: 'Cannot reach server. Please make sure the server is running.' };
  }
}

// ══════════════════════════════════════════════════════════
//  OFFLINE  FALLBACK  (localStorage – ONLY for bookings/teams)
//  Authentication always requires the server.
// ══════════════════════════════════════════════════════════
const LocalDB = {
  _bKey: 'sc_bookings',
  _tKey: 'sc_teams',
  _uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); },

  /* ── Bookings ── */
  getBookings(username, role, filters = {}) {
    let list = JSON.parse(localStorage.getItem(this._bKey) || '[]');
    // ALWAYS filter by username unless admin
    if (role !== 'admin') list = list.filter(b => b.username === username);
    if (filters.venue) list = list.filter(b => b.venue === filters.venue);
    if (filters.sport) list = list.filter(b => b.sport === filters.sport);
    if (filters.date)  list = list.filter(b => b.date  === filters.date);
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  addBooking(booking) {
    const list = JSON.parse(localStorage.getItem(this._bKey) || '[]');
    const b = { ...booking, _id: this._uid(), createdAt: new Date().toISOString(), status: 'active' };
    list.push(b);
    localStorage.setItem(this._bKey, JSON.stringify(list));
    return b;
  },

  removeBooking(id, username, role) {
    let list = JSON.parse(localStorage.getItem(this._bKey) || '[]');
    const target = list.find(b => b._id === id);
    if (!target) return false;
    if (role !== 'admin' && target.username !== username) return false; // ownership
    list = list.filter(b => b._id !== id);
    localStorage.setItem(this._bKey, JSON.stringify(list));
    return true;
  },

  clearAllBookings() { localStorage.removeItem(this._bKey); },

  /* ── Teams ── */
  getTeams(username, own) {
    let list = JSON.parse(localStorage.getItem(this._tKey) || '[]');
    if (own) list = list.filter(t => t.username === username);
    else     list = list.filter(t => t.status === 'open');
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  addTeam(team) {
    const list = JSON.parse(localStorage.getItem(this._tKey) || '[]');
    const t = { ...team, _id: this._uid(), createdAt: new Date().toISOString(), status: 'open' };
    list.push(t);
    localStorage.setItem(this._tKey, JSON.stringify(t));
    return t;
  },

  removeTeam(id, username, role) {
    let list = JSON.parse(localStorage.getItem(this._tKey) || '[]');
    const target = list.find(t => t._id === id);
    if (!target) return false;
    if (role !== 'admin' && target.username !== username) return false;
    list = list.filter(t => t._id !== id);
    localStorage.setItem(this._tKey, JSON.stringify(list));
    return true;
  },

  stats(username, role) {
    const bookings = role === 'admin'
      ? JSON.parse(localStorage.getItem(this._bKey) || '[]')
      : JSON.parse(localStorage.getItem(this._bKey) || '[]').filter(b => b.username === username);
    const today = new Date().toISOString().split('T')[0];
    const venueCounts = {};
    bookings.forEach(b => { venueCounts[b.venue] = (venueCounts[b.venue] || 0) + 1; });
    const mostPopularVenue = Object.entries(venueCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '–';
    return {
      total:            bookings.length,
      today:            bookings.filter(b => b.date === today).length,
      upcoming:         bookings.filter(b => b.date > today).length,
      mostPopularVenue
    };
  }
};

// ══════════════════════════════════════════════════════════
//  PUBLIC  API
// ══════════════════════════════════════════════════════════
const API = {

  // ── Auth ──────────────────────────────────────────────
  /**
   * Login — hits MongoDB via server. No fallback to hardcoded creds.
   * Returns { success, username, role } or { success: false, message }
   */
  async login(username, password) {
    if (!username || !password)
      return { success: false, message: 'Please enter your username and password.' };

    const res = await apiFetch('POST', '/auth/login', {
      username: username.trim(),
      password
    });

    if (res.success) {
      Session.set({ username: res.username, role: res.role });
    }
    return res;  // No fallback — wrong creds = error shown to user
  },

  /**
   * Signup — creates new account in MongoDB.
   * Returns { success, username, role } or { success: false, message }
   */
  async signup(username, password) {
    if (!username || !password)
      return { success: false, message: 'Please fill in all fields.' };

    const res = await apiFetch('POST', '/auth/signup', {
      username: username.trim(),
      password
    });

    if (res.success) {
      Session.set({ username: res.username, role: res.role });
    }
    return res;  // No offline fake-signup
  },

  /**
   * Verify stored session against server on page load.
   * Clears session if user no longer exists in DB.
   */
  async verifySession() {
    const s = Session.get();
    if (!s) return null;

    const res = await apiFetch('GET', `/auth/check?username=${encodeURIComponent(s.username)}`);
    if (res.success) {
      // Refresh session with up-to-date role from DB
      Session.set({ username: res.username, role: res.role });
      return Session.get();
    }
    if (res.offline) {
      // Server unreachable — trust the stored session
      return s;
    }
    // Session invalid (user deleted etc.) — force logout
    Session.clear();
    return null;
  },

  logout() { Session.clear(); },

  // ── Bookings ──────────────────────────────────────────
  /**
   * Get bookings scoped to the current user (server enforces this).
   * Admin gets all; regular user gets only their own.
   */
  async getBookings(filters = {}) {
    const s = Session.get();
    if (!s) return [];

    const params = new URLSearchParams({
      username: s.username,
      role:     s.role,
      ...filters
    });
    const res = await apiFetch('GET', `/bookings?${params}`);
    if (res.success) return res.bookings;

    // Offline fallback — still scoped by username
    if (res.offline) return LocalDB.getBookings(s.username, s.role, filters);
    return [];
  },

  async createBooking(data) {
    const s = Session.get();
    if (!s) return { success: false, message: 'You must be logged in to book a venue.' };

    const res = await apiFetch('POST', '/bookings', {
      ...data,
      username: s.username
    });

    if (res.offline) {
      // Offline — save locally with correct username
      const b = LocalDB.addBooking({ ...data, username: s.username });
      return { success: true, booking: b, offline: true };
    }
    return res;
  },

  async deleteBooking(id) {
    const s = Session.get();
    if (!s) return { success: false, message: 'Not logged in.' };

    const params = new URLSearchParams({ username: s.username, role: s.role });
    const res = await apiFetch('DELETE', `/bookings/${id}?${params}`);

    if (res.success || res.offline) {
      LocalDB.removeBooking(id, s.username, s.role);
    }
    return res;
  },

  async clearAllBookings() {
    const s = Session.get();
    if (!s || s.role !== 'admin') return { success: false, message: 'Admin only.' };

    const params = new URLSearchParams({ role: s.role });
    const res = await apiFetch('DELETE', `/bookings?${params}`);
    LocalDB.clearAllBookings();
    return res;
  },

  // ── Teams ─────────────────────────────────────────────
  async getTeams(own = false) {
    const s = Session.get();
    const params = new URLSearchParams({ username: s?.username || '', own: String(own) });
    const res = await apiFetch('GET', `/teams?${params}`);
    if (res.success) return res.teams;
    if (res.offline) return LocalDB.getTeams(s?.username, own);
    return [];
  },

  async createTeam(data) {
    const s = Session.get();
    if (!s) return { success: false, message: 'You must be logged in to create a team.' };

    const res = await apiFetch('POST', '/teams', { ...data, username: s.username });
    if (res.offline) {
      const t = LocalDB.addTeam({ ...data, username: s.username });
      return { success: true, team: t, offline: true };
    }
    return res;
  },

  async deleteTeam(id) {
    const s = Session.get();
    if (!s) return { success: false, message: 'Not logged in.' };

    const params = new URLSearchParams({ username: s.username, role: s.role });
    const res = await apiFetch('DELETE', `/teams/${id}?${params}`);
    if (res.success || res.offline) LocalDB.removeTeam(id, s.username, s.role);
    return res;
  },

  // ── Stats ─────────────────────────────────────────────
  async getStats() {
    const s = Session.get();
    if (!s || s.role !== 'admin') return { success: false };

    const params = new URLSearchParams({ role: s.role });
    const res = await apiFetch('GET', `/stats?${params}`);
    if (res.success) return res;
    if (res.offline) return { success: true, ...LocalDB.stats(s.username, s.role) };
    return { success: false };
  },

  // ── Users list (admin) ────────────────────────────────
  async getUsers() {
    const s = Session.get();
    if (!s || s.role !== 'admin') return [];
    const params = new URLSearchParams({ role: s.role });
    const res = await apiFetch('GET', `/users?${params}`);
    return res.success ? res.users : [];
  },

  Session
};
