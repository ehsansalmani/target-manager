const express = require('express');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const bodyParser = require('body-parser');
const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

// Database setup
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const adapter = new FileSync(path.join(dataDir, 'db.json'));
const db = low(adapter);

// Default data structure
db.defaults({
  targets: [],
  settings: {
    appName: 'Target Manager'
  }
}).write();

// Load vulnerabilities config
const vulnsPath = path.join(__dirname, 'config', 'vulnerabilities.json');
let vulnerabilitiesList = [];
try {
  const vulnsData = JSON.parse(fs.readFileSync(vulnsPath, 'utf8'));
  vulnerabilitiesList = vulnsData.vulnerabilities || [];
} catch (e) {
  console.error('Failed to load vulnerabilities config:', e.message);
}

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ========== API ROUTES ==========

// Get all targets (summary)
app.get('/api/targets', (req, res) => {
  const targets = db.get('targets').value();
  const summary = targets.map(t => ({
    id: t.id,
    name: t.name,
    domain: t.domain,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    status: t.status || 'Active',
    reportStatus: t.reportStatus || 'Not Started',
    subdomainCount: (t.subdomains || []).length,
    portCount: (t.ports || []).length,
    openPortCount: (t.ports || []).filter(p => p.status === 'Open').length,
    vulnChecked: (t.checklist || []).filter(c => c.status === 'Checked' || c.status === 'Vulnerable' || c.status === 'Not Vulnerable').length,
    vulnTotal: (t.checklist || []).length || vulnerabilitiesList.length,
    notesCount: (t.notes || []).length
  }));
  res.json(summary);
});

// Get single target (full)
app.get('/api/targets/:id', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id }).value();
  if (!target) return res.status(404).json({ error: 'Target not found' });
  res.json(target);
});

// Create new target
app.post('/api/targets', (req, res) => {
  const { name, domain, description } = req.body;
  if (!name || !domain) {
    return res.status(400).json({ error: 'Name and domain are required' });
  }

  // Initialize checklist from config
  const checklist = vulnerabilitiesList.map(v => ({
    id: v.id,
    name: v.name,
    category: v.category,
    severity: v.severity,
    description: v.description,
    status: 'Not Checked', // Not Checked | Checked | Vulnerable | Not Vulnerable | N/A
    notes: '',
    evidence: ''
  }));

  const newTarget = {
    id: uuidv4(),
    name: name.trim(),
    domain: domain.trim().toLowerCase(),
    description: description || '',
    status: 'Active',
    reportStatus: 'Not Started', // Not Started | In Progress | Completed | Delivered
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    subdomains: [],
    ports: [],
    checklist: checklist,
    notes: []
  };

  db.get('targets').push(newTarget).write();
  res.status(201).json(newTarget);
});

// Update target basic info
app.put('/api/targets/:id', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const { name, domain, description, status, reportStatus } = req.body;
  const updates = { updatedAt: new Date().toISOString() };
  if (name !== undefined) updates.name = name.trim();
  if (domain !== undefined) updates.domain = domain.trim().toLowerCase();
  if (description !== undefined) updates.description = description;
  if (status !== undefined) updates.status = status;
  if (reportStatus !== undefined) updates.reportStatus = reportStatus;

  target.assign(updates).write();
  res.json(target.value());
});

// Delete target
app.delete('/api/targets/:id', (req, res) => {
  const exists = db.get('targets').find({ id: req.params.id }).value();
  if (!exists) return res.status(404).json({ error: 'Target not found' });
  db.get('targets').remove({ id: req.params.id }).write();
  res.json({ success: true });
});

// ===== Subdomains =====
app.post('/api/targets/:id/subdomains', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const { subdomain, notes } = req.body;
  if (!subdomain) return res.status(400).json({ error: 'Subdomain is required' });

  const newSub = {
    id: uuidv4(),
    subdomain: subdomain.trim().toLowerCase(),
    notes: notes || '',
    status: 'Active',
    createdAt: new Date().toISOString()
  };

  target.get('subdomains').push(newSub).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.status(201).json(newSub);
});

app.put('/api/targets/:id/subdomains/:subId', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const sub = target.get('subdomains').find({ id: req.params.subId });
  if (!sub.value()) return res.status(404).json({ error: 'Subdomain not found' });

  const { subdomain, notes, status } = req.body;
  const updates = {};
  if (subdomain !== undefined) updates.subdomain = subdomain.trim().toLowerCase();
  if (notes !== undefined) updates.notes = notes;
  if (status !== undefined) updates.status = status;

  sub.assign(updates).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.json(sub.value());
});

app.delete('/api/targets/:id/subdomains/:subId', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  target.get('subdomains').remove({ id: req.params.subId }).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.json({ success: true });
});

// ===== Ports =====
app.post('/api/targets/:id/ports', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const { port, protocol, service, status, notes } = req.body;
  if (!port) return res.status(400).json({ error: 'Port is required' });

  const newPort = {
    id: uuidv4(),
    port: parseInt(port, 10),
    protocol: protocol || 'TCP',
    service: service || '',
    status: status || 'Open', // Open | Closed | Filtered | Unknown
    notes: notes || '',
    createdAt: new Date().toISOString()
  };

  target.get('ports').push(newPort).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.status(201).json(newPort);
});

app.put('/api/targets/:id/ports/:portId', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const p = target.get('ports').find({ id: req.params.portId });
  if (!p.value()) return res.status(404).json({ error: 'Port not found' });

  const { port, protocol, service, status, notes } = req.body;
  const updates = {};
  if (port !== undefined) updates.port = parseInt(port, 10);
  if (protocol !== undefined) updates.protocol = protocol;
  if (service !== undefined) updates.service = service;
  if (status !== undefined) updates.status = status;
  if (notes !== undefined) updates.notes = notes;

  p.assign(updates).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.json(p.value());
});

app.delete('/api/targets/:id/ports/:portId', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  target.get('ports').remove({ id: req.params.portId }).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.json({ success: true });
});

// ===== Checklist =====
app.put('/api/targets/:id/checklist/:vulnId', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const item = target.get('checklist').find({ id: req.params.vulnId });
  if (!item.value()) return res.status(404).json({ error: 'Checklist item not found' });

  const { status, notes, evidence } = req.body;
  const updates = {};
  if (status !== undefined) updates.status = status;
  if (notes !== undefined) updates.notes = notes;
  if (evidence !== undefined) updates.evidence = evidence;

  item.assign(updates).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.json(item.value());
});

// Bulk update checklist statuses
app.put('/api/targets/:id/checklist', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const { updates } = req.body; // array of { id, status, notes, evidence }
  if (!Array.isArray(updates)) return res.status(400).json({ error: 'updates must be an array' });

  updates.forEach(u => {
    const item = target.get('checklist').find({ id: u.id });
    if (item.value()) {
      const data = {};
      if (u.status !== undefined) data.status = u.status;
      if (u.notes !== undefined) data.notes = u.notes;
      if (u.evidence !== undefined) data.evidence = u.evidence;
      item.assign(data).write();
    }
  });

  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.json(target.get('checklist').value());
});

// ===== Notes =====
app.post('/api/targets/:id/notes', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  const { content, title } = req.body;
  if (!content) return res.status(400).json({ error: 'Content is required' });

  const newNote = {
    id: uuidv4(),
    title: title || 'Note',
    content: content,
    createdAt: new Date().toISOString()
  };

  target.get('notes').push(newNote).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.status(201).json(newNote);
});

app.delete('/api/targets/:id/notes/:noteId', (req, res) => {
  const target = db.get('targets').find({ id: req.params.id });
  if (!target.value()) return res.status(404).json({ error: 'Target not found' });

  target.get('notes').remove({ id: req.params.noteId }).write();
  target.assign({ updatedAt: new Date().toISOString() }).write();
  res.json({ success: true });
});

// ===== Settings / Vulnerabilities config =====
app.get('/api/vulnerabilities', (req, res) => {
  res.json(vulnerabilitiesList);
});

// Reload vulnerabilities from file (in case user edited the JSON)
app.post('/api/vulnerabilities/reload', (req, res) => {
  try {
    const vulnsData = JSON.parse(fs.readFileSync(vulnsPath, 'utf8'));
    vulnerabilitiesList = vulnsData.vulnerabilities || [];
    res.json({ success: true, count: vulnerabilitiesList.length });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// Serve frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  Target Manager is running at http://localhost:${PORT}\n`);
});
