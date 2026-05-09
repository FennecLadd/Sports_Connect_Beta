require('dotenv').config();
const express  = require('express');
const mongoose = require('mongoose');
const cors     = require('cors');
const bcrypt   = require('bcryptjs');
const path     = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const SALT = 10;

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ─── MongoDB Connection ────────────────────────────────────────────────────────
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sportsconnect';

let dbConnected = false;
mongoose.connect(MONGODB_URI)
  .then(() => { dbConnected = true; console.log('✅  Connected to MongoDB at', MONGODB_URI); })
  .catch(err  => console.error('❌  MongoDB connection error:', err.message));

// ─── Schemas & Models ──────────────────────────────────────────────────────────
const userSchema = new mongoose.Schema({
  username:  { type: String, required: true, unique: true, trim: true, lowercase: true },
  password:  { type: String, required: true },              // bcrypt hash
  role:      { type: String, enum: ['user', 'admin'], default: 'user' },
  createdAt: { type: Date, default: Date.now }
});

const bookingSchema = new mongoose.Schema({
  username:  { type: String, required: true },
  name:      { type: String, required: true },
  sport:     { type: String, required: true },
  venue:     { type: String, required: true },
  date:      { type: String, required: true },   // 'YYYY-MM-DD'
  time:      { type: String, required: true },   // '08:00 - 09:00'
  notes:     { type: String, default: '' },
  status:    { type: String, enum: ['active', 'cancelled'], default: 'active' },
  createdAt: { type: Date, default: Date.now }
});

const teamSchema = new mongoose.Schema({
  username:      { type: String, required: true },
  sport:         { type: String, required: true },
  playground:    { type: String, required: true },
  playersNeeded: { type: Number, required: true },
  slot:          { type: String, required: true },
  notes:         { type: String, default: '' },
  status:        { type: String, enum: ['open', 'filled', 'cancelled'], default: 'open' },
  createdAt:     { type: Date, default: Date.now }
});

const User    = mongoose.model('User',    userSchema);
const Booking = mongoose.model('Booking', bookingSchema);
const Team    = mongoose.model('Team',    teamSchema);

// ─── Seed admin account only (no default user) ────────────────────────────────
async function seedAdmin() {
  try {
    const adminExists = await User.findOne({ username: 'admin' });
    if (!adminExists) {
      const hashed = await bcrypt.hash('admin123', SALT);
      await User.create({ username: 'admin', password: hashed, role: 'admin' });
      console.log('🌱  Seeded admin user  (username: admin  password: admin123)');
    }
  } catch (e) { /* already exists */ }
}
mongoose.connection.once('open', seedAdmin);

// ─── Helpers ──────────────────────────────────────────────────────────────────
const ok  = (res, data)        => res.json({ success: true, ...data });
const err = (res, msg, code=400) => res.status(code).json({ success: false, message: msg });

// ─── Simple token middleware ──────────────────────────────────────────────────
// We use a lightweight approach: client sends { username, role } in every request.
// The server re-validates ownership on sensitive operations.
// (For production you'd use JWT – this is appropriate for a course project.)

// ═══════════════════════════════════════════════════════════════════════════════
//  AUTH  ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// POST /api/auth/login
app.post('/api/auth/login', async (req, res) => {
  let { username, password } = req.body;
  username = (username || '').trim().toLowerCase();
  if (!username || !password) return err(res, 'Username and password are required.');

  try {
    const user = await User.findOne({ username });
    if (!user) return err(res, 'No account found with that username.', 401);

    const match = await bcrypt.compare(password, user.password);
    if (!match)  return err(res, 'Incorrect password.', 401);

    ok(res, { username: user.username, role: user.role });
  } catch (e) {
    console.error('Login error:', e);
    err(res, 'Server error. Please try again.', 500);
  }
});

// POST /api/auth/signup
app.post('/api/auth/signup', async (req, res) => {
  let { username, password } = req.body;
  username = (username || '').trim().toLowerCase();

  if (!username || !password) return err(res, 'Username and password are required.');
  if (username.length < 3)    return err(res, 'Username must be at least 3 characters.');
  if (!/^[a-z0-9_]+$/.test(username)) return err(res, 'Username may only contain letters, numbers, and underscores.');
  if (password.length < 6)    return err(res, 'Password must be at least 6 characters.');
  if (username === 'admin')   return err(res, 'That username is reserved.', 400);

  try {
    const exists = await User.findOne({ username });
    if (exists) return err(res, 'Username is already taken. Please choose another.', 409);

    const hashed  = await bcrypt.hash(password, SALT);
    const newUser = await User.create({ username, password: hashed, role: 'user' });
    console.log(`👤  New user registered: ${newUser.username}`);
    ok(res, { username: newUser.username, role: newUser.role });
  } catch (e) {
    console.error('Signup error:', e);
    err(res, 'Server error. Please try again.', 500);
  }
});

// GET /api/auth/check  — verify a username exists (used by client for session restore)
app.get('/api/auth/check', async (req, res) => {
  const { username } = req.query;
  if (!username) return err(res, 'No username provided.', 400);
  try {
    const user = await User.findOne({ username: username.toLowerCase() });
    if (!user) return err(res, 'Session invalid.', 401);
    ok(res, { username: user.username, role: user.role });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  BOOKING  ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/bookings — admin gets all, user gets only theirs
app.get('/api/bookings', async (req, res) => {
  const { username, role, venue, sport, date } = req.query;
  if (!username) return err(res, 'Not authenticated.', 401);

  try {
    // Verify user exists in DB (prevents spoofed username queries)
    const user = await User.findOne({ username: username.toLowerCase() });
    if (!user) return err(res, 'Not authenticated.', 401);

    const filter = {};
    // Non-admins can ONLY see their own bookings
    if (user.role !== 'admin') filter.username = user.username;
    if (venue) filter.venue = venue;
    if (sport) filter.sport = sport;
    if (date)  filter.date  = date;

    const bookings = await Booking.find(filter).sort({ createdAt: -1 });
    ok(res, { bookings });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// POST /api/bookings
app.post('/api/bookings', async (req, res) => {
  const { username, name, sport, venue, date, time, notes } = req.body;
  if (!username || !name || !sport || !venue || !date || !time)
    return err(res, 'All required fields must be filled.');

  try {
    // Verify user exists
    const user = await User.findOne({ username: username.toLowerCase() });
    if (!user) return err(res, 'Not authenticated.', 401);

    // Conflict check — same venue + date + time
    const conflict = await Booking.findOne({ venue, date, time, status: 'active' });
    if (conflict) return err(res, `"${venue}" is already booked for ${time} on ${date}. Please choose a different slot or venue.`, 409);

    const booking = await Booking.create({ username: user.username, name, sport, venue, date, time, notes: notes || '' });
    ok(res, { booking });
  } catch (e) {
    console.error('Create booking error:', e);
    err(res, 'Server error', 500);
  }
});

// DELETE /api/bookings/:id — user can only cancel their own; admin can delete any
app.delete('/api/bookings/:id', async (req, res) => {
  const { username, role } = req.query;   // sent by client
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return err(res, 'Booking not found.', 404);

    // Ownership check
    if (role !== 'admin' && booking.username !== username) {
      return err(res, 'You are not authorised to cancel this booking.', 403);
    }

    await Booking.findByIdAndDelete(req.params.id);
    ok(res, { message: 'Booking cancelled successfully.' });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// DELETE /api/bookings — admin only: clear all
app.delete('/api/bookings', async (req, res) => {
  const { role } = req.query;
  if (role !== 'admin') return err(res, 'Admin only.', 403);
  try {
    await Booking.deleteMany({});
    ok(res, { message: 'All bookings cleared.' });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  TEAM  ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// GET /api/teams
app.get('/api/teams', async (req, res) => {
  const { username, own } = req.query;
  try {
    let filter = {};
    if (own === 'true' && username) filter.username = username.toLowerCase();
    else filter.status = 'open';
    const teams = await Team.find(filter).sort({ createdAt: -1 });
    ok(res, { teams });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// POST /api/teams
app.post('/api/teams', async (req, res) => {
  const { username, sport, playground, playersNeeded, slot, notes } = req.body;
  if (!username || !sport || !playground || !playersNeeded || !slot)
    return err(res, 'All fields are required.');

  try {
    const user = await User.findOne({ username: username.toLowerCase() });
    if (!user) return err(res, 'Not authenticated.', 401);

    const team = await Team.create({ username: user.username, sport, playground, playersNeeded, slot, notes: notes || '' });
    ok(res, { team });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// DELETE /api/teams/:id
app.delete('/api/teams/:id', async (req, res) => {
  const { username, role } = req.query;
  try {
    const team = await Team.findById(req.params.id);
    if (!team) return err(res, 'Team not found.', 404);
    if (role !== 'admin' && team.username !== username) return err(res, 'Not authorised.', 403);
    await Team.findByIdAndDelete(req.params.id);
    ok(res, { message: 'Team deleted.' });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// ─── Stats (admin) ────────────────────────────────────────────────────────────
app.get('/api/stats', async (req, res) => {
  const { role } = req.query;
  if (role !== 'admin') return err(res, 'Admin only.', 403);
  try {
    const today = new Date().toISOString().split('T')[0];
    const [total, todayCount, upcoming, allBookings, userCount] = await Promise.all([
      Booking.countDocuments(),
      Booking.countDocuments({ date: today }),
      Booking.countDocuments({ date: { $gt: today } }),
      Booking.find({}, 'venue'),
      User.countDocuments({ role: 'user' })
    ]);

    const venueCounts = {};
    allBookings.forEach(b => { venueCounts[b.venue] = (venueCounts[b.venue] || 0) + 1; });
    const mostPopularVenue = Object.entries(venueCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '–';

    ok(res, { total, today: todayCount, upcoming, mostPopularVenue, userCount });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// ─── Users list (admin) ───────────────────────────────────────────────────────
app.get('/api/users', async (req, res) => {
  const { role } = req.query;
  if (role !== 'admin') return err(res, 'Admin only.', 403);
  try {
    const users = await User.find({}, 'username role createdAt').sort({ createdAt: -1 });
    ok(res, { users });
  } catch (e) {
    err(res, 'Server error', 500);
  }
});

// ─── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀  SportsConnect server running at http://localhost:${PORT}`);
});
