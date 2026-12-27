// Запуск: npm start
const path = require('node:path'), { Database } = require('./db.js'), { createApp } = require('./app.js');
const db = new Database(process.env.DB_FILE || path.join(__dirname, '..', 'data', 'wallcalc.db')), port = +process.env.PORT || 3200;
createApp(db, { secure: process.env.HTTPS === '1' }).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
