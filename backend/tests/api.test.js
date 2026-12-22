const request = require('supertest');
const app = require('../src/app');
const { makeUser, makeSite, cleanUp } = require('./helpers');

let admin, manager, supA, supB, workerA, workerB, siteA, siteB;

beforeAll(async () => {
  admin = await makeUser('admin');
  manager = await makeUser('manager');
  supA = await makeUser('supervisor', 'supa');
  supB = await makeUser('supervisor', 'supb');
  workerA = await makeUser('worker', 'workera');
  workerB = await makeUser('worker', 'workerb');
  siteA = await makeSite('Site A', [supA, workerA]);
  siteB = await makeSite('Site B', [supB, workerB]);
});

afterAll(cleanUp);

describe('routes with an id in the address', () => {
  it('accept a numeric id (these all used to fail with 400)', async () => {
    for (const path of [`/api/sites/${siteA.id}`, `/api/issues/site/${siteA.id}`, `/api/reports/site/${siteA.id}`, `/api/materials/inventory/${siteA.id}`, `/api/attendance/site/${siteA.id}`]) {
      const res = await request(app).get(path).set(admin.auth);
      expect([path, res.status]).toEqual([path, 200]);
    }
  });

  it('refuse an id that is not a number', async () => {
    const res = await request(app).get('/api/sites/abc').set(admin.auth);
    expect(res.status).toBe(400);
  });
});

describe('site access', () => {
  it('lets a supervisor work on their own site', async () => {
    const res = await request(app).get(`/api/issues/site/${siteA.id}`).set(supA.auth);
    expect(res.status).toBe(200);
  });

  it('keeps a supervisor out of a site they are not on', async () => {
    for (const path of [`/api/sites/${siteB.id}`, `/api/issues/site/${siteB.id}`, `/api/reports/site/${siteB.id}`, `/api/materials/logs/${siteB.id}`]) {
      const res = await request(app).get(path).set(supA.auth);
      expect([path, res.status]).toEqual([path, 403]);
    }
  });

  it('stops a daily report for another site', async () => {
    const body = { siteId: siteB.id, reportDate: '2026-12-01', workSummary: 'Poured the first floor slab.', workersCount: 6 };
    expect((await request(app).post('/api/reports/daily').set(supA.auth).send(body)).status).toBe(403);
    expect((await request(app).post('/api/reports/daily').set(supB.auth).send(body)).status).toBe(201);
  });

  it('lets managers and admins see every site', async () => {
    expect((await request(app).get(`/api/issues/site/${siteB.id}`).set(manager.auth)).status).toBe(200);
  });

  it('protects an issue on another site, but not from the person who raised it', async () => {
    const created = await request(app).post('/api/issues').set(workerB.auth).send({ siteId: siteB.id, title: 'Crack in the east wall' });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    expect((await request(app).get(`/api/issues/${id}`).set(supA.auth)).status).toBe(403);
    expect((await request(app).get(`/api/issues/${id}`).set(workerB.auth)).status).toBe(200);
    expect((await request(app).get(`/api/issues/${id}`).set(supB.auth)).status).toBe(200);
  });
});

describe('profiles', () => {
  it('are private to the person, their managers and admins', async () => {
    expect((await request(app).get(`/api/users/${workerB.id}`).set(workerA.auth)).status).toBe(403);
    expect((await request(app).get(`/api/users/${workerA.id}`).set(workerA.auth)).status).toBe(200);
    expect((await request(app).get(`/api/users/${workerA.id}`).set(manager.auth)).status).toBe(200);
  });
});

describe('tasks', () => {
  let taskId;

  it('a supervisor gives a task to a worker on the site', async () => {
    const res = await request(app).post('/api/tasks').set(supA.auth).send({ siteId: siteA.id, assignedTo: workerA.id, title: 'Cure the slab twice a day', dueDate: '2026-12-31' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'pending', assignedTo: workerA.id, siteId: siteA.id });
    taskId = res.body.data.id;
  });

  it('cannot go to someone who is not on the site', async () => {
    const res = await request(app).post('/api/tasks').set(supA.auth).send({ siteId: siteA.id, assignedTo: workerB.id, title: 'Check the scaffolding' });
    expect(res.status).toBe(400);
  });

  it('cannot be created on a site the supervisor is not on', async () => {
    const res = await request(app).post('/api/tasks').set(supA.auth).send({ siteId: siteB.id, assignedTo: workerB.id, title: 'Check the scaffolding' });
    expect(res.status).toBe(403);
  });

  it('workers cannot create tasks', async () => {
    const res = await request(app).post('/api/tasks').set(workerA.auth).send({ siteId: siteA.id, assignedTo: workerA.id, title: 'Take a long break' });
    expect(res.status).toBe(403);
  });

  it('shows up in the worker\'s list', async () => {
    const res = await request(app).get('/api/tasks/my').set(workerA.auth);
    expect(res.status).toBe(200);
    expect(res.body.data.map((t) => t.id)).toContain(taskId);
    expect((await request(app).get('/api/tasks/my').set(workerB.auth)).body.data.map((t) => t.id)).not.toContain(taskId);
  });

  it('the worker moves it forward and marks it done', async () => {
    let res = await request(app).put(`/api/tasks/${taskId}/status`).set(workerA.auth).send({ status: 'in_progress' });
    expect(res.status).toBe(200);
    res = await request(app).put(`/api/tasks/${taskId}/status`).set(workerA.auth).send({ status: 'completed' });
    expect(res.status).toBe(200);
    expect(res.body.data.completedAt).toBeTruthy();
  });

  it('a done task can only be reopened by a supervisor', async () => {
    expect((await request(app).put(`/api/tasks/${taskId}/status`).set(workerA.auth).send({ status: 'pending' })).status).toBe(400);
    const res = await request(app).put(`/api/tasks/${taskId}/status`).set(supA.auth).send({ status: 'pending' });
    expect(res.status).toBe(200);
    expect(res.body.data.completedAt).toBeNull();
  });

  it('nobody else can change it', async () => {
    expect((await request(app).put(`/api/tasks/${taskId}/status`).set(workerB.auth).send({ status: 'completed' })).status).toBe(403);
    expect((await request(app).put(`/api/tasks/${taskId}/status`).set(supB.auth).send({ status: 'cancelled' })).status).toBe(403);
  });

  it('the site list shows it to supervisors on that site only', async () => {
    expect((await request(app).get(`/api/tasks/site/${siteA.id}`).set(supA.auth)).body.data.map((t) => t.id)).toContain(taskId);
    expect((await request(app).get(`/api/tasks/site/${siteA.id}`).set(supB.auth)).status).toBe(403);
  });
});

describe('documents', () => {
  it('lists a site\'s documents for people on that site', async () => {
    const res = await request(app).get(`/api/documents/site/${siteA.id}`).set(supA.auth);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect((await request(app).get(`/api/documents/site/${siteA.id}`).set(supB.auth)).status).toBe(403);
  });

  it('says plainly when file storage is not set up', async () => {
    const res = await request(app).post('/api/documents/upload-url').set(supA.auth).send({ siteId: siteA.id, filename: 'plan.pdf', fileType: 'application/pdf' });
    expect(res.status).toBe(503);
  });

  it('only accepts keys in the documents folder', async () => {
    const res = await request(app).post('/api/documents').set(supA.auth).send({ siteId: siteA.id, title: 'Plan', key: '../secrets.txt', fileType: 'application/pdf' });
    expect(res.status).toBe(400);
  });
});

describe('check in and out', () => {
  it('refuses a check-in outside the site boundary and says how far away', async () => {
    const res = await request(app).post('/api/attendance/check-in').set(workerA.auth).send({ siteId: siteA.id, location: { lat: 13.2, lng: 80.2 } });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/m away from the site/);
  });

  it('checks in on site, then out with just a location', async () => {
    const inside = { lat: 13.005, lng: 80.005 };
    expect((await request(app).post('/api/attendance/check-in').set(workerA.auth).send({ siteId: siteA.id, location: inside })).status).toBe(201);
    const today = await request(app).get('/api/attendance/today').set(workerA.auth);
    expect(today.body.data.isCheckedIn).toBe(true);
    const out = await request(app).post('/api/attendance/check-out').set(workerA.auth).send({ location: inside });
    expect(out.status).toBe(200);
  });
});

describe('attendance history', () => {
  it('keeps the date filters', async () => {
    const res = await request(app).get('/api/attendance/history?startDate=2026-12-01&endDate=2026-12-31&limit=5').set(workerA.auth);
    expect(res.status).toBe(200);
  });
});
