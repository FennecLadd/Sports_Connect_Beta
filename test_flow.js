async function runTest() {
  const API_BASE = 'http://localhost:3000/api';

  async function fetchJSON(path, method = 'GET', body = null) {
    const opts = { method, headers: { 'Content-Type': 'application/json' } };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(API_BASE + path, opts);
    return res.json();
  }

  console.log('--- Starting API Flow Test ---');

  // 1. Signup 'testuser1'
  console.log('\n1. Signing up testuser1...');
  let res = await fetchJSON('/auth/signup', 'POST', { username: 'testuser1', password: 'password123' });
  if (res.success) {
    console.log('✅ Signup successful:', res.username);
  } else if (res.message.includes('taken')) {
    console.log('⚠️ User already exists, trying login...');
    res = await fetchJSON('/auth/login', 'POST', { username: 'testuser1', password: 'password123' });
    console.log(res.success ? '✅ Login successful' : '❌ Login failed');
  }

  // 2. Create Booking for 'testuser1'
  console.log('\n2. Creating a booking for testuser1...');
  res = await fetchJSON('/bookings', 'POST', {
    username: 'testuser1',
    name: 'Test User One',
    sport: 'Basketball',
    venue: 'City Stadium',
    date: '2026-06-01',
    time: '10:00 - 11:00',
    notes: 'Test booking'
  });
  if (res.success) {
    console.log('✅ Booking created successfully:', res.booking._id);
  } else if (res.message.includes('already booked')) {
    console.log('⚠️ Booking slot already taken, continuing...');
  } else {
    console.error('❌ Failed to create booking:', res.message);
  }

  // 3. Fetch Bookings for 'testuser1'
  console.log('\n3. Fetching bookings for testuser1...');
  res = await fetchJSON('/bookings?username=testuser1&role=user');
  console.log(`✅ Found ${res.bookings.length} bookings for testuser1.`);

  // 4. Signup 'testuser2'
  console.log('\n4. Signing up testuser2...');
  res = await fetchJSON('/auth/signup', 'POST', { username: 'testuser2', password: 'password123' });
  if (res.success || res.message.includes('taken')) {
    console.log('✅ testuser2 ready');
  }

  // 5. Fetch Bookings for 'testuser2' (should not see testuser1's booking)
  console.log('\n5. Fetching bookings for testuser2...');
  res = await fetchJSON('/bookings?username=testuser2&role=user');
  console.log(`✅ Found ${res.bookings.length} bookings for testuser2. (Expected: 0 unless testuser2 has old bookings)`);
  if (res.bookings.some(b => b.username === 'testuser1')) {
    console.error('❌ Data leak: testuser2 saw testuser1\'s booking!');
  } else {
    console.log('✅ Privacy check passed: testuser2 cannot see testuser1\'s bookings.');
  }

  // 6. Login as Admin
  console.log('\n6. Logging in as Admin...');
  res = await fetchJSON('/auth/login', 'POST', { username: 'admin', password: 'admin123' });
  if (res.success) {
    console.log('✅ Admin login successful');
  } else {
    console.error('❌ Admin login failed:', res.message);
  }

  // 7. Admin fetches all bookings
  console.log('\n7. Admin fetching all bookings...');
  res = await fetchJSON('/bookings?username=admin&role=admin');
  console.log(`✅ Admin can see all ${res.bookings.length} bookings in the system.`);
  
  console.log('\n--- Test Completed ---');
}

runTest().catch(console.error);
