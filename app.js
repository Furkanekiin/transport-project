const express = require('express');
const { Pool } = require('pg');
const path = require('path');
const session = require('express-session');

const app = express();
const pool = new Pool({
    user: 'postgres', host: '127.0.0.1', database: 'transport_db', password: '1234', port: 5432,
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({ secret: 'secret-key', resave: false, saveUninitialized: true }));

const requireLogin = (req, res, next) => { if (!req.session.user) return res.redirect('/'); next(); };

// --- GİRİŞ VE ÇIKIŞ ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'login.html')));

app.post('/login', (req, res) => {
    if (req.body.username === 'admin' && req.body.password === '1234') {
        req.session.user = 'admin';
        res.redirect('/dashboard');
    } else res.send('Hatalı giriş! <a href="/">Geri dön</a>');
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

app.get('/dashboard', requireLogin, (req, res) => res.sendFile(path.join(__dirname, 'dashboard.html')));

// --- API VERİ LİSTELEME ---
app.get('/api/araclar', requireLogin, async (req, res) => { 
    // Sorguya iptal işlemi için atama ID'si (a.id as assignment_id) eklendi
    const query = `
        SELECT v.*, 
               a.id as assignment_id,
               a.route_info, 
               a.start_time, 
               a.end_time,
               (d.first_name || ' ' || d.last_name) as driver_name,
               CASE 
                   WHEN NOW() BETWEEN a.start_time AND a.end_time THEN 'Görevde'
                   ELSE 'Müsait'
               END as current_status
        FROM vehicles v
        LEFT JOIN assignments a ON v.id = a.vehicle_id AND a.id = (
            SELECT id FROM assignments WHERE vehicle_id = v.id ORDER BY id DESC LIMIT 1
        )
        LEFT JOIN drivers d ON a.driver_id = d.id
        ORDER BY v.id DESC
    `;
    const result = await pool.query(query); 
    res.json(result.rows); 
});

app.get('/api/suruculer', requireLogin, async (req, res) => { 
    const result = await pool.query('SELECT * FROM drivers ORDER BY id DESC'); 
    res.json(result.rows); 
});

app.get('/api/guzergahlar', requireLogin, async (req, res) => {
    const result = await pool.query('SELECT * FROM routes ORDER BY id DESC');
    res.json(result.rows);
});

app.get('/api/atamalar', requireLogin, async (req, res) => {
    const result = await pool.query(`
        SELECT a.*, d.first_name, d.last_name, v.license_plate, v.brand, v.model 
        FROM assignments a 
        JOIN drivers d ON a.driver_id = d.id 
        JOIN vehicles v ON a.vehicle_id = v.id 
        ORDER BY a.id DESC
    `);
    res.json(result.rows);
});

// --- SİLME VE GÜNCELLEME İŞLEMLERİ ---
app.delete('/api/araclar/:id', requireLogin, async (req, res) => {
    await pool.query('DELETE FROM vehicles WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

app.delete('/api/suruculer/:id', requireLogin, async (req, res) => {
    await pool.query('DELETE FROM drivers WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

app.delete('/api/guzergahlar/:id', requireLogin, async (req, res) => {
    await pool.query('DELETE FROM routes WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

// Görev İptal Etme Uç Noktası (YENİ)
app.delete('/api/atamalar/:id', requireLogin, async (req, res) => {
    await pool.query('DELETE FROM assignments WHERE id = $1', [req.params.id]);
    res.json({ success: true });
});

app.post('/api/suruculer/update-license', requireLogin, async (req, res) => {
    const { id, level } = req.body;
    await pool.query('UPDATE drivers SET license_level = $1 WHERE id = $2', [level, id]);
    res.json({ success: true });
});

// --- VERİ EKLEME VE KONTROLLER ---
app.post('/araclar', requireLogin, async (req, res) => {
    const { lp, brand, model, cap, req_level } = req.body;
    await pool.query('INSERT INTO vehicles (license_plate, brand, model, capacity, required_license_level, status) VALUES ($1, $2, $3, $4, $5, $6)', 
        [lp, brand, model, cap, req_level, 'Aktif']);
    res.redirect('/dashboard');
});

app.post('/suruculer', requireLogin, async (req, res) => {
    const { fn, ln, level, no } = req.body;
    await pool.query('INSERT INTO drivers (first_name, last_name, license_level, license_number) VALUES ($1, $2, $3, $4)', [fn, ln, level, no]);
    res.redirect('/dashboard');
});

app.post('/guzergahlar', requireLogin, async (req, res) => {
    const { route_name, start_point, end_point, distance, duration } = req.body;
    await pool.query('INSERT INTO routes (route_name, start_point, end_point, distance_km, est_duration_min, status) VALUES ($1, $2, $3, $4, $5, $6)', 
        [route_name, start_point, end_point, distance, duration, 'Aktif']);
    res.redirect('/dashboard');
});

app.post('/atamalar', requireLogin, async (req, res) => {
    const { driver_id, vehicle_id, start_time, end_time, route_info } = req.body;

    const d = await pool.query('SELECT license_level FROM drivers WHERE id = $1', [driver_id]);
    const v = await pool.query('SELECT required_license_level FROM vehicles WHERE id = $1', [vehicle_id]);
    
    if (d.rows[0].license_level !== v.rows[0].required_license_level) {
        return res.send('<h2>HATA: Sürücü ehliyeti bu araç sınıfına uygun değil!</h2><a href="/dashboard">Geri Dön</a>');
    }

    const conflict = await pool.query(
        'SELECT * FROM assignments WHERE (vehicle_id = $1 OR driver_id = $2) AND ($3 < end_time AND $4 > start_time)',
        [vehicle_id, driver_id, start_time, end_time]
    );

    if (conflict.rows.length > 0) {
        return res.send('<h2>HATA: Seçilen araç veya sürücü belirtilen saatlerde zaten görevde!</h2><a href="/dashboard">Geri Dön</a>');
    }

    await pool.query('INSERT INTO assignments (driver_id, vehicle_id, start_time, end_time, route_info) VALUES ($1, $2, $3, $4, $5)', 
        [driver_id, vehicle_id, start_time, end_time, route_info]);
    res.redirect('/dashboard');
});

app.listen(3000, () => console.log('Sistem http://localhost:3000 adresinde aktif.'));