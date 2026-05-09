require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/sportsconnect';

const userSchema = new mongoose.Schema({
  username:  { type: String, required: true, unique: true, trim: true, lowercase: true },
  password:  { type: String, required: true },
  role:      { type: String, enum: ['user', 'admin'], default: 'user' },
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

mongoose.connect(MONGODB_URI).then(async () => {
  console.log('Connected to MongoDB...');

  // Remove old plain-text admin and default 'user' account
  const deleted = await User.deleteMany({ username: { $in: ['admin', 'user'] } });
  console.log(`Deleted ${deleted.deletedCount} old account(s).`);

  // Re-create admin with bcrypt hash
  const hash = await bcrypt.hash('admin123', 10);
  await User.create({ username: 'admin', password: hash, role: 'admin' });
  console.log('✅  Admin re-seeded  (username: admin  password: admin123)');

  process.exit(0);
}).catch(e => {
  console.error('Error:', e.message);
  process.exit(1);
});
