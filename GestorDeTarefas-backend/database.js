
const sqlite3 = require('sqlite3').verbose();
const DBSOURCE = "database.db";

const db = new sqlite3.Database(DBSOURCE, (err) => {
  if (err) {
    console.error(err.message);
    throw err;
  } else {
    console.log('Conectado ao banco de dados SQLite.');
    
    // Tabela de usuários 
    db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      password TEXT
    )`, (err) => {
      if (err) { console.error("Erro ao criar tabela users:", err.message); }
    });

    //tabela id
    db.run(`CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT,
      completed INTEGER DEFAULT 0,
      user_id INTEGER, 
      FOREIGN KEY (user_id) REFERENCES users (id) 
    )`, (err) => {
      if (err) { console.error("Erro ao criar tabela tasks:", err.message); }
    });
  }
});

module.exports = db;
