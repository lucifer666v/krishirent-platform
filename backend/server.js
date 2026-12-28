const express = require('express');
const cors = require('cors');
require('dotenv').config();
const db = require('./config/db');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// In-memory OTP store (college demo ke liye)
const otpStore = new Map();

// Helper: Fuzzy string matching (spelling mismatch handle karne ke liye)
function normalizeText(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isFuzzyMatch(target, query) {
  const t = normalizeText(target);
  const q = normalizeText(query);
  if (!q) return true;
  if (t.includes(q) || q.includes(t)) return true;

  // Simple Levenshtein distance for spelling mistakes (e.g. "umriya" vs "umaria")
  if (Math.abs(t.length - q.length) > 3) return false;
  const dp = Array.from({ length: t.length + 1 }, () => Array(q.length + 1).fill(0));
  for (let i = 0; i <= t.length; i++) dp[i][0] = i;
  for (let j = 0; j <= q.length; j++) dp[0][j] = j;
  for (let i = 1; i <= t.length; i++) {
    for (let j = 1; j <= q.length; j++) {
      const cost = t[i - 1] === q[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const threshold = q.length <= 4 ? 1 : 2;
  return dp[t.length][q.length] <= threshold;
}

// 1. Health Check
app.get('/api/health', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT COUNT(*) AS total_equipments FROM equipments');
    res.json({ status: 'OK', message: 'KrishiRent Backend & MySQL Connected!', total_equipments: rows[0].total_equipments });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', error: err.message });
  }
});

// 2. Send OTP (Farmer / Partner alag-alag login ke liye)
app.post('/api/auth/send-otp', async (req, res) => {
  const { mobile_number, role } = req.body;
  if (!mobile_number || mobile_number.length !== 10) {
    return res.status(400).json({ error: 'Sahi 10-digit mobile number daalein.' });
  }
  const otp = Math.floor(1000 + Math.random() * 9000).toString();
  otpStore.set(`${mobile_number}_${role}`, { otp, expiresAt: Date.now() + 5 * 60 * 1000 });

  // Check karein ki user pehle se DB mein hai ya naya hai
  const [users] = await db.query(
    'SELECT user_id, full_name, district, tehsil, village, pincode FROM users WHERE mobile_number = ?',
    [mobile_number]
  );
  res.json({
    message: 'OTP sent successfully!',
    otp, // Demo mode: real SMS gateway nahi hai isliye frontend par show karne ke liye
    is_existing: users.length > 0,
    existing_user: users[0] || null
  });
});

// 3. Verify OTP & Login/Register
app.post('/api/auth/verify-otp', async (req, res) => {
  const { mobile_number, role, otp, full_name, district, tehsil, village, pincode } = req.body;
  const key = `${mobile_number}_${role}`;
  const record = otpStore.get(key);

  if (!record || record.otp !== otp || Date.now() > record.expiresAt) {
    return res.status(400).json({ error: 'Galat ya expired OTP!' });
  }
  otpStore.delete(key);

  try {
    const [existing] = await db.query('SELECT * FROM users WHERE mobile_number = ?', [mobile_number]);
    if (existing.length > 0) {
      const user = existing[0];
      // Role update optional, ya user ka existing data return karein
      return res.json({ message: 'Login successful!', user });
    }

    // Naya user DB mein insert karein
    if (!full_name) {
      return res.status(400).json({ error: 'Naye user ke liye naam zaruri hai.' });
    }
    const [result] = await db.query(
      `INSERT INTO users (full_name, mobile_number, password_hash, role, district, tehsil, village, pincode, is_verified)
       VALUES (?, ?, 'otp_auth', ?, ?, ?, ?, ?, 1)`,
      [full_name, mobile_number, role || 'farmer', district || 'Umaria', tehsil || 'Bandhavgarh', village || 'Umaria', pincode || '484661']
    );
    const [created] = await db.query('SELECT * FROM users WHERE user_id = ?', [result.insertId]);
    res.json({ message: 'Account created & logged in!', user: created[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Get Equipments (With Fuzzy Village/District/Pincode Search + Ratings)
app.get('/api/equipments', async (req, res) => {
  const { search, category_id, show_all, owner_id } = req.query;
  try {
    let sql = `
      SELECT e.*, c.category_name, u.full_name AS owner_name, u.mobile_number AS owner_mobile,
             COALESCE(e.district, u.district) AS dist,
             COALESCE(e.tehsil, u.tehsil) AS teh,
             ROUND(AVG(r.rating), 1) AS avg_rating,
             COUNT(r.review_id) AS review_count
      FROM equipments e
      JOIN equipment_categories c ON e.category_id = c.category_id
      JOIN users u ON e.owner_id = u.user_id
      LEFT JOIN reviews r ON e.equipment_id = r.equipment_id
      WHERE 1=1
    `;
    const params = [];
    if (!show_all) sql += " AND e.availability_status = 'available'";
    if (category_id) {
      sql += ' AND e.category_id = ?';
      params.push(category_id);
    }
    if (owner_id) {
      sql += ' AND e.owner_id = ?';
      params.push(owner_id);
    }
    sql += ' GROUP BY e.equipment_id ORDER BY e.equipment_id DESC';

    const [rows] = await db.query(sql, params);

    // Fuzzy filter for village / district / tehsil / model / pincode
    const filtered = search
      ? rows.filter(e =>
          isFuzzyMatch(e.village_or_ward, search) ||
          isFuzzyMatch(e.dist, search) ||
          isFuzzyMatch(e.teh, search) ||
          isFuzzyMatch(e.brand_model, search) ||
          isFuzzyMatch(e.pincode, search)
        )
      : rows;

    res.json(filtered);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Add Equipment (Partner App)
app.post('/api/equipments', async (req, res) => {
  try {
    const {
      owner_id, category_id, brand_model, hp_power,
      pincode, rate_per_hour, rate_per_acre,
      district, tehsil, village_or_ward, fuel_included, image_url
    } = req.body;

    const finalImg = image_url && image_url.startsWith('data:image')
      ? image_url
      : 'https://placehold.co/600x400?text=KrishiRent+Machine';

    await db.query(
      `INSERT INTO equipments
       (owner_id, category_id, brand_model, hp_power, pincode, rate_per_hour, rate_per_acre, district, tehsil, village_or_ward, fuel_included, image_url, availability_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available')`,
      [owner_id, category_id, brand_model, hp_power, pincode, rate_per_hour, rate_per_acre, district, tehsil, village_or_ward, fuel_included ? 1 : 0, finalImg]
    );

    res.json({ message: 'Machine aur photo database mein save ho gayi!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Toggle Duty ON/OFF
app.patch('/api/equipments/:id/status', async (req, res) => {
  const { availability_status } = req.body;
  try {
    await db.query('UPDATE equipments SET availability_status = ? WHERE equipment_id = ?', [availability_status, req.params.id]);
    res.json({ message: `Status updated to ${availability_status}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Delete Equipment (Partner App)
app.delete('/api/equipments/:id', async (req, res) => {
  try {
    const [active] = await db.query(
      "SELECT booking_id FROM bookings WHERE equipment_id = ? AND booking_status IN ('pending', 'confirmed', 'in_progress')",
      [req.params.id]
    );
    if (active.length > 0) {
      return res.status(400).json({ error: 'Is machine par active booking hai, pehle use complete ya reject karein.' });
    }
    await db.query('DELETE FROM equipments WHERE equipment_id = ?', [req.params.id]);
    res.json({ message: 'Equipment deleted!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Create Booking
app.post('/api/bookings', async (req, res) => {
  const { equipment_id, farmer_id, booking_date, start_time, billing_type, duration_or_acres, estimated_amount } = req.body;
  try {
    const [existing] = await db.query(
      `SELECT booking_id FROM bookings
       WHERE equipment_id = ? AND booking_date = ? AND start_time = ?
       AND booking_status IN ('pending', 'confirmed', 'in_progress')`,
      [equipment_id, booking_date, start_time]
    );
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Yeh slot pehle se booked hai! Koi aur time ya machine chunein.' });
    }
    const start_otp = Math.floor(1000 + Math.random() * 9000).toString();
    const [result] = await db.query(
      `INSERT INTO bookings (equipment_id, farmer_id, booking_date, start_time, billing_type, duration_or_acres, estimated_amount, start_otp)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [equipment_id, farmer_id, booking_date, start_time, billing_type, duration_or_acres, estimated_amount, start_otp]
    );
    res.json({ message: 'Booking requested!', booking_id: result.insertId, start_otp });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Get Bookings (Farmer or Partner)
app.get('/api/bookings', async (req, res) => {
  const { farmer_id, owner_id } = req.query;
  try {
    let sql = `
      SELECT b.*, e.brand_model, e.hp_power,
             u_farmer.full_name AS farmer_name, u_farmer.mobile_number AS farmer_mobile,
             u_owner.full_name AS owner_name, u_owner.mobile_number AS owner_mobile,
             r.rating AS my_rating, r.comment AS my_comment
      FROM bookings b
      JOIN equipments e ON b.equipment_id = e.equipment_id
      JOIN users u_farmer ON b.farmer_id = u_farmer.user_id
      JOIN users u_owner ON e.owner_id = u_owner.user_id
      LEFT JOIN reviews r ON b.booking_id = r.booking_id
      WHERE 1=1
    `;
    const params = [];
    if (farmer_id) {
      sql += ' AND b.farmer_id = ?';
      params.push(farmer_id);
    }
    if (owner_id) {
      sql += ' AND e.owner_id = ?';
      params.push(owner_id);
    }
    sql += ' ORDER BY b.booking_id DESC';
    const [rows] = await db.query(sql, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Partner Action: Confirm, Reject, Start (OTP), Complete (No Timer Lock)
app.patch('/api/bookings/:id/action', async (req, res) => {
  const { action, otp } = req.body;
  const bookingId = req.params.id;
  try {
    const [rows] = await db.query('SELECT * FROM bookings WHERE booking_id = ?', [bookingId]);
    if (rows.length === 0) return res.status(404).json({ error: 'Booking not found' });
    const booking = rows[0];

    if (action === 'confirm') {
      await db.query("UPDATE bookings SET booking_status = 'confirmed' WHERE booking_id = ?", [bookingId]);
      return res.json({ message: 'Booking Confirmed!' });
    }
    if (action === 'reject') {
      await db.query("UPDATE bookings SET booking_status = 'rejected' WHERE booking_id = ?", [bookingId]);
      return res.json({ message: 'Booking Rejected.' });
    }
    if (action === 'start') {
      if (booking.start_otp !== otp) {
        return res.status(400).json({ error: 'Galat Start OTP! Kisan se sahi 4-digit OTP poochein.' });
      }
      await db.query("UPDATE bookings SET booking_status = 'in_progress' WHERE booking_id = ?", [bookingId]);
      return res.json({ message: 'Work Started (In Progress)!' });
    }
    if (action === 'complete') {
      await db.query("UPDATE bookings SET booking_status = 'completed' WHERE booking_id = ?", [bookingId]);
      await db.query(
        `INSERT INTO invoices (booking_id, final_amount, payment_mode, payment_status)
         VALUES (?, ?, 'cash_on_delivery', 'paid')
         ON DUPLICATE KEY UPDATE payment_status = 'paid'`,
        [bookingId, booking.estimated_amount]
      );
      return res.json({ message: 'Work Completed & Invoice Generated!' });
    }
    res.status(400).json({ error: 'Invalid action' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 11. Partner Dashboard Stats
app.get('/api/partner/:owner_id/stats', async (req, res) => {
  const ownerId = req.params.owner_id;
  try {
    const [[bookings]] = await db.query(
      `SELECT COUNT(*) AS total_bookings,
              COALESCE(SUM(CASE WHEN b.booking_status = 'completed' THEN b.estimated_amount ELSE 0 END), 0) AS total_earnings
       FROM bookings b
       JOIN equipments e ON b.equipment_id = e.equipment_id
       WHERE e.owner_id = ?`,
      [ownerId]
    );
    const [[machines]] = await db.query(
      "SELECT COUNT(*) AS active_machines FROM equipments WHERE owner_id = ? AND availability_status = 'available'",
      [ownerId]
    );
    res.json({
      total_bookings: bookings.total_bookings,
      total_earnings: Number(bookings.total_earnings),
      active_machines: machines.active_machines
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 12. Submit Review (Farmer App)
app.post('/api/reviews', async (req, res) => {
  const { booking_id, equipment_id, farmer_id, rating, comment } = req.body;
  try {
    await db.query(
      `INSERT INTO reviews (booking_id, equipment_id, farmer_id, rating, comment)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment)`,
      [booking_id, equipment_id, farmer_id, rating, comment || '']
    );
    res.json({ message: 'Rating submitted!' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`KrishiRent Server running on http://localhost:${PORT}`);
});