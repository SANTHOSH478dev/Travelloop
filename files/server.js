const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3001;
const JWT_SECRET = 'traveloop_secret_2024_hackathon';
const DB_FILE = path.join(__dirname, 'db.json');

app.use(cors());
app.use(express.json());

// ─── DB helpers ────────────────────────────────────────────────────────────────
function loadDB() {
  if (!fs.existsSync(DB_FILE)) {
    const init = { users: [], trips: [], stops: [], activities: [], notes: [], checklists: [] };
    fs.writeFileSync(DB_FILE, JSON.stringify(init, null, 2));
    return init;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function saveDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// ─── Auth middleware ────────────────────────────────────────────────────────────
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// ─── AUTH ───────────────────────────────────────────────────────────────────────
app.post('/api/auth/signup', async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'All fields required' });
  const db = loadDB();
  if (db.users.find(u => u.email === email)) return res.status(400).json({ error: 'Email already exists' });
  const hash = await bcrypt.hash(password, 10);
  const user = { id: uuidv4(), name, email, password: hash, avatar: '', createdAt: new Date().toISOString() };
  db.users.push(user);
  saveDB(db);
  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar } });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.email === email);
  if (!user) return res.status(400).json({ error: 'Invalid credentials' });
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).json({ error: 'Invalid credentials' });
  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar } });
});

app.get('/api/auth/me', auth, (req, res) => {
  const db = loadDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ id: user.id, name: user.name, email: user.email, avatar: user.avatar });
});

app.put('/api/auth/profile', auth, (req, res) => {
  const { name, avatar } = req.body;
  const db = loadDB();
  const user = db.users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'Not found' });
  if (name) user.name = name;
  if (avatar !== undefined) user.avatar = avatar;
  saveDB(db);
  res.json({ id: user.id, name: user.name, email: user.email, avatar: user.avatar });
});

// ─── TRIPS ──────────────────────────────────────────────────────────────────────
app.get('/api/trips', auth, (req, res) => {
  const db = loadDB();
  const trips = db.trips.filter(t => t.userId === req.user.id).map(trip => ({
    ...trip,
    stopCount: db.stops.filter(s => s.tripId === trip.id).length
  }));
  res.json(trips);
});

app.post('/api/trips', auth, (req, res) => {
  const { name, startDate, endDate, description, coverPhoto } = req.body;
  if (!name) return res.status(400).json({ error: 'Name required' });
  const db = loadDB();
  const trip = {
    id: uuidv4(), userId: req.user.id, name, startDate, endDate,
    description, coverPhoto: coverPhoto || '', isPublic: false,
    budget: 0, createdAt: new Date().toISOString()
  };
  db.trips.push(trip);
  saveDB(db);
  res.json(trip);
});

app.get('/api/trips/:id', auth, (req, res) => {
  const db = loadDB();
  const trip = db.trips.find(t => t.id === req.params.id && (t.userId === req.user.id || t.isPublic));
  if (!trip) return res.status(404).json({ error: 'Not found' });
  const stops = db.stops.filter(s => s.tripId === trip.id).map(stop => ({
    ...stop,
    activities: db.activities.filter(a => a.stopId === stop.id)
  }));
  res.json({ ...trip, stops });
});

app.put('/api/trips/:id', auth, (req, res) => {
  const db = loadDB();
  const trip = db.trips.find(t => t.id === req.params.id && t.userId === req.user.id);
  if (!trip) return res.status(404).json({ error: 'Not found' });
  const allowed = ['name', 'startDate', 'endDate', 'description', 'coverPhoto', 'isPublic', 'budget'];
  allowed.forEach(k => { if (req.body[k] !== undefined) trip[k] = req.body[k]; });
  saveDB(db);
  res.json(trip);
});

app.delete('/api/trips/:id', auth, (req, res) => {
  const db = loadDB();
  const idx = db.trips.findIndex(t => t.id === req.params.id && t.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const tripId = db.trips[idx].id;
  db.trips.splice(idx, 1);
  const stopIds = db.stops.filter(s => s.tripId === tripId).map(s => s.id);
  db.stops = db.stops.filter(s => s.tripId !== tripId);
  db.activities = db.activities.filter(a => !stopIds.includes(a.stopId));
  db.notes = db.notes.filter(n => n.tripId !== tripId);
  db.checklists = db.checklists.filter(c => c.tripId !== tripId);
  saveDB(db);
  res.json({ success: true });
});

// Public trips
app.get('/api/trips/:id/public', (req, res) => {
  const db = loadDB();
  const trip = db.trips.find(t => t.id === req.params.id && t.isPublic);
  if (!trip) return res.status(404).json({ error: 'Not found or not public' });
  const stops = db.stops.filter(s => s.tripId === trip.id).map(stop => ({
    ...stop,
    activities: db.activities.filter(a => a.stopId === stop.id)
  }));
  const owner = db.users.find(u => u.id === trip.userId);
  res.json({ ...trip, stops, ownerName: owner?.name });
});

// ─── STOPS ──────────────────────────────────────────────────────────────────────
app.post('/api/trips/:tripId/stops', auth, (req, res) => {
  const db = loadDB();
  const trip = db.trips.find(t => t.id === req.params.tripId && t.userId === req.user.id);
  if (!trip) return res.status(404).json({ error: 'Trip not found' });
  const { city, country, startDate, endDate, notes, order } = req.body;
  const stop = {
    id: uuidv4(), tripId: req.params.tripId, city, country,
    startDate, endDate, notes: notes || '', order: order || 0,
    createdAt: new Date().toISOString()
  };
  db.stops.push(stop);
  saveDB(db);
  res.json({ ...stop, activities: [] });
});

app.put('/api/stops/:id', auth, (req, res) => {
  const db = loadDB();
  const stop = db.stops.find(s => s.id === req.params.id);
  if (!stop) return res.status(404).json({ error: 'Not found' });
  const trip = db.trips.find(t => t.id === stop.tripId && t.userId === req.user.id);
  if (!trip) return res.status(403).json({ error: 'Forbidden' });
  ['city', 'country', 'startDate', 'endDate', 'notes', 'order'].forEach(k => {
    if (req.body[k] !== undefined) stop[k] = req.body[k];
  });
  saveDB(db);
  res.json(stop);
});

app.delete('/api/stops/:id', auth, (req, res) => {
  const db = loadDB();
  const idx = db.stops.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const stop = db.stops[idx];
  const trip = db.trips.find(t => t.id === stop.tripId && t.userId === req.user.id);
  if (!trip) return res.status(403).json({ error: 'Forbidden' });
  db.stops.splice(idx, 1);
  db.activities = db.activities.filter(a => a.stopId !== stop.id);
  saveDB(db);
  res.json({ success: true });
});

// ─── ACTIVITIES ─────────────────────────────────────────────────────────────────
app.post('/api/stops/:stopId/activities', auth, (req, res) => {
  const db = loadDB();
  const stop = db.stops.find(s => s.id === req.params.stopId);
  if (!stop) return res.status(404).json({ error: 'Stop not found' });
  const { name, type, cost, duration, description, date, time } = req.body;
  const activity = {
    id: uuidv4(), stopId: req.params.stopId, name, type: type || 'sightseeing',
    cost: parseFloat(cost) || 0, duration: duration || '', description: description || '',
    date: date || '', time: time || '', createdAt: new Date().toISOString()
  };
  db.activities.push(activity);
  saveDB(db);
  res.json(activity);
});

app.put('/api/activities/:id', auth, (req, res) => {
  const db = loadDB();
  const activity = db.activities.find(a => a.id === req.params.id);
  if (!activity) return res.status(404).json({ error: 'Not found' });
  ['name', 'type', 'cost', 'duration', 'description', 'date', 'time'].forEach(k => {
    if (req.body[k] !== undefined) activity[k] = req.body[k];
  });
  saveDB(db);
  res.json(activity);
});

app.delete('/api/activities/:id', auth, (req, res) => {
  const db = loadDB();
  const idx = db.activities.findIndex(a => a.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.activities.splice(idx, 1);
  saveDB(db);
  res.json({ success: true });
});

// ─── NOTES ──────────────────────────────────────────────────────────────────────
app.get('/api/trips/:tripId/notes', auth, (req, res) => {
  const db = loadDB();
  const notes = db.notes.filter(n => n.tripId === req.params.tripId && n.userId === req.user.id);
  res.json(notes.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
});

app.post('/api/trips/:tripId/notes', auth, (req, res) => {
  const { content, stopId } = req.body;
  const db = loadDB();
  const note = {
    id: uuidv4(), tripId: req.params.tripId, userId: req.user.id,
    stopId: stopId || null, content, createdAt: new Date().toISOString()
  };
  db.notes.push(note);
  saveDB(db);
  res.json(note);
});

app.put('/api/notes/:id', auth, (req, res) => {
  const db = loadDB();
  const note = db.notes.find(n => n.id === req.params.id && n.userId === req.user.id);
  if (!note) return res.status(404).json({ error: 'Not found' });
  note.content = req.body.content;
  note.updatedAt = new Date().toISOString();
  saveDB(db);
  res.json(note);
});

app.delete('/api/notes/:id', auth, (req, res) => {
  const db = loadDB();
  const idx = db.notes.findIndex(n => n.id === req.params.id && n.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.notes.splice(idx, 1);
  saveDB(db);
  res.json({ success: true });
});

// ─── CHECKLIST ──────────────────────────────────────────────────────────────────
app.get('/api/trips/:tripId/checklist', auth, (req, res) => {
  const db = loadDB();
  const items = db.checklists.filter(c => c.tripId === req.params.tripId && c.userId === req.user.id);
  res.json(items);
});

app.post('/api/trips/:tripId/checklist', auth, (req, res) => {
  const { item, category } = req.body;
  const db = loadDB();
  const entry = {
    id: uuidv4(), tripId: req.params.tripId, userId: req.user.id,
    item, category: category || 'other', packed: false, createdAt: new Date().toISOString()
  };
  db.checklists.push(entry);
  saveDB(db);
  res.json(entry);
});

app.put('/api/checklist/:id', auth, (req, res) => {
  const db = loadDB();
  const entry = db.checklists.find(c => c.id === req.params.id && c.userId === req.user.id);
  if (!entry) return res.status(404).json({ error: 'Not found' });
  ['item', 'category', 'packed'].forEach(k => { if (req.body[k] !== undefined) entry[k] = req.body[k]; });
  saveDB(db);
  res.json(entry);
});

app.delete('/api/checklist/:id', auth, (req, res) => {
  const db = loadDB();
  const idx = db.checklists.findIndex(c => c.id === req.params.id && c.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  db.checklists.splice(idx, 1);
  saveDB(db);
  res.json({ success: true });
});

// ─── CITY SEARCH (mock data) ─────────────────────────────────────────────────
const CITIES = [
  { name: 'Paris', country: 'France', region: 'Europe', costIndex: 'High', popularity: 98, emoji: '🗼' },
  { name: 'Tokyo', country: 'Japan', region: 'Asia', costIndex: 'High', popularity: 97, emoji: '🗾' },
  { name: 'Bali', country: 'Indonesia', region: 'Asia', costIndex: 'Low', popularity: 94, emoji: '🌴' },
  { name: 'New York', country: 'USA', region: 'Americas', costIndex: 'Very High', popularity: 96, emoji: '🗽' },
  { name: 'Barcelona', country: 'Spain', region: 'Europe', costIndex: 'Medium', popularity: 92, emoji: '🎨' },
  { name: 'Dubai', country: 'UAE', region: 'Middle East', costIndex: 'High', popularity: 90, emoji: '🏙️' },
  { name: 'Rome', country: 'Italy', region: 'Europe', costIndex: 'Medium', popularity: 91, emoji: '🏛️' },
  { name: 'Singapore', country: 'Singapore', region: 'Asia', costIndex: 'High', popularity: 89, emoji: '🦁' },
  { name: 'Amsterdam', country: 'Netherlands', region: 'Europe', costIndex: 'High', popularity: 87, emoji: '🚲' },
  { name: 'Bangkok', country: 'Thailand', region: 'Asia', costIndex: 'Low', popularity: 93, emoji: '🛕' },
  { name: 'London', country: 'UK', region: 'Europe', costIndex: 'Very High', popularity: 95, emoji: '🎡' },
  { name: 'Sydney', country: 'Australia', region: 'Oceania', costIndex: 'High', popularity: 88, emoji: '🦘' },
  { name: 'Prague', country: 'Czech Republic', region: 'Europe', costIndex: 'Low', popularity: 85, emoji: '🏰' },
  { name: 'Istanbul', country: 'Turkey', region: 'Europe/Asia', costIndex: 'Low', popularity: 86, emoji: '🕌' },
  { name: 'Kyoto', country: 'Japan', region: 'Asia', costIndex: 'Medium', popularity: 88, emoji: '⛩️' },
  { name: 'Lisbon', country: 'Portugal', region: 'Europe', costIndex: 'Medium', popularity: 84, emoji: '🌊' },
  { name: 'Cairo', country: 'Egypt', region: 'Africa', costIndex: 'Low', popularity: 82, emoji: '🏺' },
  { name: 'Mexico City', country: 'Mexico', region: 'Americas', costIndex: 'Low', popularity: 81, emoji: '🌮' },
  { name: 'Seoul', country: 'South Korea', region: 'Asia', costIndex: 'Medium', popularity: 89, emoji: '🎭' },
  { name: 'Vienna', country: 'Austria', region: 'Europe', costIndex: 'High', popularity: 83, emoji: '🎻' },
  { name: 'Santorini', country: 'Greece', region: 'Europe', costIndex: 'High', popularity: 91, emoji: '🌅' },
  { name: 'Marrakech', country: 'Morocco', region: 'Africa', costIndex: 'Low', popularity: 80, emoji: '🕯️' },
  { name: 'Buenos Aires', country: 'Argentina', region: 'Americas', costIndex: 'Low', popularity: 79, emoji: '💃' },
  { name: 'Zürich', country: 'Switzerland', region: 'Europe', costIndex: 'Very High', popularity: 78, emoji: '🏔️' },
];

const ACTIVITIES_DB = [
  { name: 'Eiffel Tower Visit', city: 'Paris', type: 'sightseeing', cost: 25, duration: '2h', description: 'Iconic iron tower with panoramic views' },
  { name: 'Louvre Museum', city: 'Paris', type: 'culture', cost: 17, duration: '3h', description: 'World\'s largest art museum' },
  { name: 'Seine River Cruise', city: 'Paris', type: 'experience', cost: 15, duration: '1h', description: 'Scenic boat tour through Paris' },
  { name: 'Tokyo Skytree', city: 'Tokyo', type: 'sightseeing', cost: 20, duration: '2h', description: 'World\'s tallest broadcasting tower' },
  { name: 'Tsukiji Fish Market', city: 'Tokyo', type: 'food', cost: 0, duration: '2h', description: 'Famous outer market for fresh sushi' },
  { name: 'Shibuya Crossing', city: 'Tokyo', type: 'sightseeing', cost: 0, duration: '1h', description: 'World\'s busiest pedestrian crossing' },
  { name: 'Tanah Lot Temple', city: 'Bali', type: 'culture', cost: 5, duration: '2h', description: 'Sea temple at sunset' },
  { name: 'Rice Terraces Hike', city: 'Bali', type: 'adventure', cost: 10, duration: '3h', description: 'UNESCO heritage Tegalalang rice terraces' },
  { name: 'Cooking Class', city: 'Bali', type: 'food', cost: 35, duration: '4h', description: 'Learn traditional Balinese cooking' },
  { name: 'Times Square', city: 'New York', type: 'sightseeing', cost: 0, duration: '1h', description: 'The crossroads of the world' },
  { name: 'Central Park Walk', city: 'New York', type: 'nature', cost: 0, duration: '2h', description: 'Urban oasis in Manhattan' },
  { name: 'Sagrada Família', city: 'Barcelona', type: 'culture', cost: 26, duration: '2h', description: 'Gaudí\'s masterpiece basilica' },
  { name: 'Burj Khalifa Visit', city: 'Dubai', type: 'sightseeing', cost: 35, duration: '2h', description: 'World\'s tallest building' },
  { name: 'Colosseum Tour', city: 'Rome', type: 'culture', cost: 16, duration: '2h', description: 'Ancient amphitheater of Rome' },
  { name: 'Gardens by the Bay', city: 'Singapore', type: 'nature', cost: 28, duration: '3h', description: 'Futuristic supertree gardens' },
];

app.get('/api/cities/search', auth, (req, res) => {
  const { q = '', region } = req.query;
  let results = CITIES.filter(c =>
    c.name.toLowerCase().includes(q.toLowerCase()) ||
    c.country.toLowerCase().includes(q.toLowerCase())
  );
  if (region) results = results.filter(c => c.region === region);
  res.json(results);
});

app.get('/api/activities/search', auth, (req, res) => {
  const { q = '', city = '', type } = req.query;
  let results = ACTIVITIES_DB.filter(a =>
    (a.name.toLowerCase().includes(q.toLowerCase()) || a.description.toLowerCase().includes(q.toLowerCase())) &&
    (city ? a.city.toLowerCase().includes(city.toLowerCase()) : true) &&
    (type ? a.type === type : true)
  );
  res.json(results);
});

// ─── ANALYTICS (admin) ──────────────────────────────────────────────────────────
app.get('/api/admin/stats', auth, (req, res) => {
  const db = loadDB();
  const totalUsers = db.users.length;
  const totalTrips = db.trips.length;
  const totalStops = db.stops.length;
  const totalActivities = db.activities.length;
  const cityCounts = {};
  db.stops.forEach(s => { cityCounts[s.city] = (cityCounts[s.city] || 0) + 1; });
  const topCities = Object.entries(cityCounts)
    .sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([city, count]) => ({ city, count }));
  const recentTrips = db.trips.slice(-5).reverse().map(t => ({
    id: t.id, name: t.name, createdAt: t.createdAt,
    owner: db.users.find(u => u.id === t.userId)?.name || 'Unknown'
  }));
  res.json({ totalUsers, totalTrips, totalStops, totalActivities, topCities, recentTrips });
});

// Serve frontend
app.use(express.static(path.join(__dirname, '../frontend')));
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.listen(PORT, () => console.log(`✈️  Traveloop API running on http://localhost:${PORT}`));
