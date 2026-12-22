// Test helpers: each test file makes its own people and sites with unique
// names, and removes them afterwards, so the tests can run on any database
// that has the migrations applied (CI uses a fresh one).
const { query, pool } = require('../src/config/database');
const { generateAccessToken } = require('../src/utils/jwt.util');

const run = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const made = { users: [], sites: [] };

async function makeUser(role, label = role) {
  const email = `${label}-${run}@test.sitego.dev`;
  const { rows } = await query(
    "INSERT INTO users (email, name, role, status) VALUES ($1, $2, $3, 'active') RETURNING id, email, role",
    [email, `${label} ${run}`, role]
  );
  made.users.push(rows[0].id);
  const user = rows[0];
  user.token = generateAccessToken({ id: user.id, email: user.email, role: user.role });
  user.auth = { Authorization: `Bearer ${user.token}` };
  return user;
}

async function makeSite(name, members = []) {
  const square = [
    { lat: 13.0, lng: 80.0 },
    { lat: 13.0, lng: 80.01 },
    { lat: 13.01, lng: 80.01 },
    { lat: 13.01, lng: 80.0 },
  ];
  const { rows } = await query(
    "INSERT INTO sites (name, address, geofence, status, start_date) VALUES ($1, 'Test address', $2, 'active', CURRENT_DATE) RETURNING id",
    [`${name} ${run}`, JSON.stringify(square)]
  );
  const siteId = rows[0].id;
  made.sites.push(siteId);
  for (const m of members) {
    await query('INSERT INTO site_users (site_id, user_id) VALUES ($1, $2)', [siteId, m.id]);
  }
  return { id: siteId };
}

async function cleanUp() {
  if (made.sites.length) await query('DELETE FROM sites WHERE id = ANY($1)', [made.sites]);
  if (made.users.length) await query('DELETE FROM users WHERE id = ANY($1)', [made.users]);
  await pool.end();
}

module.exports = { makeUser, makeSite, cleanUp };
