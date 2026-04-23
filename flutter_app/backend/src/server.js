const path = require("path");
const fs = require("fs");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const Database = require("better-sqlite3");
require("dotenv").config();

const app = express();
app.use(express.json({ limit: "10mb" }));
app.use(cors({ origin: process.env.CORS_ORIGIN || "*" }));

const port = Number(process.env.PORT || 4000);
const uploadDir = path.resolve(
  process.cwd(),
  process.env.UPLOAD_DIR || "./uploads",
);
const dbPath = path.resolve(
  process.cwd(),
  process.env.DB_PATH || "./data/flip_attend.db",
);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password TEXT,
  role TEXT NOT NULL,
  companyName TEXT NOT NULL,
  department TEXT DEFAULT '',
  designation TEXT DEFAULT '',
  shiftStart TEXT DEFAULT '09:30',
  shiftEnd TEXT DEFAULT '18:30',
  faceDescriptor TEXT DEFAULT '[]',
  faceImagePath TEXT
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  userName TEXT NOT NULL,
  type TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  companyName TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leave_requests (
  id TEXT PRIMARY KEY,
  employeeId TEXT NOT NULL,
  employeeName TEXT NOT NULL,
  companyName TEXT NOT NULL,
  fromDate TEXT NOT NULL,
  toDate TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  reviewedAt TEXT,
  reviewedBy TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  targetUserId TEXT NOT NULL,
  companyName TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0
);
`);

function ensureColumn(table, name, typeDef) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  const has = cols.some((c) => c.name === name);
  if (!has) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${typeDef}`);
  }
}

ensureColumn("users", "department", "TEXT DEFAULT ''");
ensureColumn("users", "designation", "TEXT DEFAULT ''");
ensureColumn("users", "shiftStart", "TEXT DEFAULT '09:30'");
ensureColumn("users", "shiftEnd", "TEXT DEFAULT '18:30'");

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || ".jpg");
    cb(null, `${req.params.userId}-${Date.now()}${ext}`);
  },
});
const upload = multer({ storage: imageStorage });

const parseUser = (row) => ({
  ...row,
  faceDescriptor: JSON.parse(row.faceDescriptor || "[]"),
});

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "flip-attend-backend" });
});

app.post("/auth/login", (req, res) => {
  const { username, password, companyName } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: "username and password required" });
  }
  const row = db
    .prepare("SELECT * FROM users WHERE username = ? AND password = ?")
    .get(username, password);
  if (!row) return res.status(401).json({ error: "invalid credentials" });
  if (row.role === "admin" && companyName && companyName !== row.companyName) {
    return res.status(403).json({ error: "company mismatch for admin" });
  }
  return res.json({ user: parseUser(row) });
});

app.post("/users", (req, res) => {
  const {
    id,
    name,
    username,
    email,
    password,
    role,
    companyName,
    department = "",
    designation = "",
    shiftStart = "09:30",
    shiftEnd = "18:30",
    faceDescriptor = [],
  } = req.body;
  if (!id || !name || !username || !email || !role || !companyName) {
    return res.status(400).json({ error: "missing required fields" });
  }
  if (role === "admin" && !String(username).startsWith("admin@")) {
    return res.status(400).json({ error: "admin username must start with admin@" });
  }
  try {
    db.prepare(`
      INSERT INTO users (
        id, name, username, email, password, role, companyName,
        department, designation, shiftStart, shiftEnd, faceDescriptor
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name,
      username,
      email,
      password || null,
      role,
      companyName,
      department,
      designation,
      shiftStart,
      shiftEnd,
      JSON.stringify(faceDescriptor),
    );
    return res.status(201).json({ ok: true });
  } catch (error) {
    return res.status(409).json({ error: "username/email already exists", details: String(error.message) });
  }
});

app.get("/users", (req, res) => {
  const { companyName, role, requesterId } = req.query;
  if (!companyName) return res.status(400).json({ error: "companyName is required" });
  if (role === "admin") {
    const rows = db.prepare("SELECT * FROM users WHERE companyName = ?").all(companyName);
    return res.json({ users: rows.map(parseUser) });
  }
  const row = db.prepare("SELECT * FROM users WHERE id = ? AND companyName = ?").get(requesterId, companyName);
  if (!row) return res.json({ users: [] });
  return res.json({ users: [parseUser(row)] });
});

app.patch("/users/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "user not found" });
  const next = {
    ...row,
    ...req.body,
    faceDescriptor: JSON.stringify(req.body.faceDescriptor || JSON.parse(row.faceDescriptor || "[]")),
  };
  if (next.role === "admin" && !String(next.username).startsWith("admin@")) {
    return res.status(400).json({ error: "admin username must start with admin@" });
  }
  db.prepare(`
    UPDATE users
    SET name = ?, username = ?, email = ?, password = ?, role = ?, companyName = ?,
        department = ?, designation = ?, shiftStart = ?, shiftEnd = ?,
        faceDescriptor = ?, faceImagePath = ?
    WHERE id = ?
  `).run(
    next.name,
    next.username,
    next.email,
    next.password || null,
    next.role,
    next.companyName,
    next.department || row.department || "",
    next.designation || row.designation || "",
    next.shiftStart || row.shiftStart || "09:30",
    next.shiftEnd || row.shiftEnd || "18:30",
    next.faceDescriptor,
    next.faceImagePath || row.faceImagePath || null,
    req.params.id,
  );
  return res.json({ ok: true });
});

app.delete("/users/:id", (req, res) => {
  db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
  return res.json({ ok: true });
});

app.post("/users/:userId/face-image", upload.single("image"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "image file is required" });
  const relativePath = path.relative(process.cwd(), req.file.path);
  db.prepare("UPDATE users SET faceImagePath = ? WHERE id = ?").run(relativePath, req.params.userId);
  return res.status(201).json({ imagePath: relativePath });
});

app.use("/uploads", express.static(uploadDir));

app.post("/attendance", (req, res) => {
  const {
    id,
    userId,
    userName,
    type,
    timestamp,
    latitude,
    longitude,
    companyName,
  } = req.body;
  if (!id || !userId || !type || !timestamp || latitude == null || longitude == null || !companyName) {
    return res.status(400).json({ error: "missing required fields" });
  }
  db.prepare(`
    INSERT INTO attendance_records (id, userId, userName, type, timestamp, latitude, longitude, companyName)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, userName, type, timestamp, latitude, longitude, companyName);
  return res.status(201).json({ ok: true });
});

app.get("/attendance", (req, res) => {
  const { companyName, role, requesterId, search } = req.query;
  if (!companyName) return res.status(400).json({ error: "companyName is required" });
  let rows;
  if (role === "admin") {
    rows = db
      .prepare("SELECT * FROM attendance_records WHERE companyName = ? ORDER BY timestamp DESC")
      .all(companyName);
  } else {
    rows = db
      .prepare("SELECT * FROM attendance_records WHERE companyName = ? AND userId = ? ORDER BY timestamp DESC")
      .all(companyName, requesterId);
  }
  if (search) {
    const q = String(search).toLowerCase();
    rows = rows.filter((r) =>
      String(r.userName).toLowerCase().includes(q) ||
      String(r.type).toLowerCase().includes(q),
    );
  }
  return res.json({ records: rows });
});

app.post("/leaves", (req, res) => {
  const {
    id,
    employeeId,
    employeeName,
    companyName,
    fromDate,
    toDate,
    reason,
    status = "pending",
    createdAt,
  } = req.body;
  if (!id || !employeeId || !companyName || !fromDate || !toDate || !reason || !createdAt) {
    return res.status(400).json({ error: "missing required fields" });
  }
  db.prepare(`
    INSERT INTO leave_requests (id, employeeId, employeeName, companyName, fromDate, toDate, reason, status, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, employeeId, employeeName, companyName, fromDate, toDate, reason, status, createdAt);
  return res.status(201).json({ ok: true });
});

app.get("/leaves", (req, res) => {
  const { companyName, role, requesterId } = req.query;
  if (!companyName) return res.status(400).json({ error: "companyName is required" });
  const rows =
    role === "admin"
      ? db.prepare("SELECT * FROM leave_requests WHERE companyName = ? ORDER BY createdAt DESC").all(companyName)
      : db
          .prepare("SELECT * FROM leave_requests WHERE companyName = ? AND employeeId = ? ORDER BY createdAt DESC")
          .all(companyName, requesterId);
  return res.json({ leaveRequests: rows });
});

app.patch("/leaves/:id/review", (req, res) => {
  const { status, reviewedBy, reviewedAt, reviewerCompany } = req.body;
  if (!["approved", "rejected"].includes(status)) {
    return res.status(400).json({ error: "status must be approved or rejected" });
  }
  const row = db.prepare("SELECT * FROM leave_requests WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "leave request not found" });
  if (reviewerCompany && reviewerCompany !== row.companyName) {
    return res.status(403).json({ error: "cross-company access denied" });
  }
  db.prepare(`
    UPDATE leave_requests
    SET status = ?, reviewedBy = ?, reviewedAt = ?
    WHERE id = ?
  `).run(status, reviewedBy || null, reviewedAt || new Date().toISOString(), req.params.id);
  return res.json({ ok: true });
});

app.post("/notifications", (req, res) => {
  const { id, targetUserId, companyName, title, body, createdAt, read = false } = req.body;
  if (!id || !targetUserId || !companyName || !title || !body || !createdAt) {
    return res.status(400).json({ error: "missing required fields" });
  }
  db.prepare(`
    INSERT INTO notifications (id, targetUserId, companyName, title, body, createdAt, read)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, targetUserId, companyName, title, body, createdAt, read ? 1 : 0);
  return res.status(201).json({ ok: true });
});

app.get("/notifications", (req, res) => {
  const { targetUserId, companyName, role } = req.query;
  if (!targetUserId || !companyName) {
    return res.status(400).json({ error: "targetUserId and companyName are required" });
  }
  const companyTarget = `company:${companyName}`;
  let rows = db
    .prepare("SELECT * FROM notifications WHERE targetUserId = ? ORDER BY createdAt DESC")
    .all(targetUserId);
  if (role === "admin") {
    const companyRows = db
      .prepare("SELECT * FROM notifications WHERE targetUserId = ? ORDER BY createdAt DESC")
      .all(companyTarget);
    rows = [...rows, ...companyRows].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
  return res.json({
    notifications: rows.map((n) => ({ ...n, read: Boolean(n.read) })),
  });
});

app.patch("/notifications/read-all", (req, res) => {
  const { targetUserId, companyName, role } = req.body;
  if (!targetUserId || !companyName) {
    return res.status(400).json({ error: "targetUserId and companyName are required" });
  }
  db.prepare("UPDATE notifications SET read = 1 WHERE targetUserId = ?").run(targetUserId);
  if (role === "admin") {
    db.prepare("UPDATE notifications SET read = 1 WHERE targetUserId = ?").run(`company:${companyName}`);
  }
  return res.json({ ok: true });
});

app.get("/dashboard/admin", (req, res) => {
  const { companyName } = req.query;
  if (!companyName) return res.status(400).json({ error: "companyName is required" });
  const totalEmployees = db
    .prepare("SELECT COUNT(*) as c FROM users WHERE companyName = ? AND role != 'admin'")
    .get(companyName).c;
  const totalAdmins = db
    .prepare("SELECT COUNT(*) as c FROM users WHERE companyName = ? AND role = 'admin'")
    .get(companyName).c;
  const todayPrefix = new Date().toISOString().slice(0, 10);
  const checkInsToday = db
    .prepare("SELECT COUNT(*) as c FROM attendance_records WHERE companyName = ? AND type = 'check-in' AND timestamp LIKE ?")
    .get(companyName, `${todayPrefix}%`).c;
  const pendingLeaves = db
    .prepare("SELECT COUNT(*) as c FROM leave_requests WHERE companyName = ? AND status = 'pending'")
    .get(companyName).c;
  const approvedLeaves = db
    .prepare("SELECT COUNT(*) as c FROM leave_requests WHERE companyName = ? AND status = 'approved'")
    .get(companyName).c;
  const unreadCompanyNotifications = db
    .prepare("SELECT COUNT(*) as c FROM notifications WHERE companyName = ? AND read = 0")
    .get(companyName).c;

  return res.json({
    totalEmployees,
    totalAdmins,
    checkInsToday,
    pendingLeaves,
    approvedLeaves,
    unreadCompanyNotifications,
  });
});

app.use((err, _req, res, _next) => {
  // eslint-disable-next-line no-console
  console.error("Unhandled API error:", err);
  res.status(500).json({ error: "internal server error" });
});

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Flip Attend backend running on http://localhost:${port}`);
});
