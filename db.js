const { Pool } = require('pg');

const pool = new Pool({
  user: 'postgres',
  host: '127.0.0.1',
  database: 'transport_db',
  password: '1234',
  port: 5432,
});

pool.connect((err) => {
  if (err) {
    console.error('Bağlantı hatası:', err.stack);
  } else {
    console.log('Başarıyla bağlandın!');
  }
});