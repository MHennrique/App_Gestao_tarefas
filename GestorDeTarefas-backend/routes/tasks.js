// routes/tasks.js

const express = require('express');
const router = express.Router();
const db = require('../database'); // Importa a conexão com o banco

// Rota para BUSCAR todas as tarefas de um usuário
// GET /api/tasks
router.get('/', (req, res) => {
  const userId = 1; // ID fixo para teste. No futuro, virá do token.
  const sql = 'SELECT * FROM tasks WHERE user_id = ? ORDER BY id DESC';
  db.all(sql, [userId], (err, rows) => {
    if (err) return res.status(500).json({ message: 'Erro no servidor.' });
    res.json(rows);
  });
});

// Rota para ADICIONAR uma nova tarefa
// POST /api/tasks
router.post('/', (req, res) => {
  const { title } = req.body;
  const userId = 1; // ID fixo para teste
  if (!title) return res.status(400).json({ message: 'O título é obrigatório.' });
  const sql = 'INSERT INTO tasks (title, user_id, completed) VALUES (?, ?, 0)';
  db.run(sql, [title, userId], function (err) {
    if (err) return res.status(500).json({ message: 'Erro ao adicionar tarefa.' });
    res.status(201).json({ id: this.lastID, title, completed: false, user_id: userId });
  });
});

// Rota para ATUALIZAR uma tarefa
// PUT /api/tasks/:id
router.put('/:id', (req, res) => {
  const { id } = req.params;
  const { title, completed } = req.body;
  let sql = 'UPDATE tasks SET title = ?, completed = ? WHERE id = ?';
  db.run(sql, [title, completed, id], function (err) {
    if (err) return res.status(500).json({ message: 'Erro ao atualizar tarefa.' });
    res.json({ message: 'Tarefa atualizada com sucesso.' });
  });
});

// Rota para EXCLUIR uma tarefa
// DELETE /api/tasks/:id
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  const sql = 'DELETE FROM tasks WHERE id = ?';
  db.run(sql, [id], function (err) {
    if (err) return res.status(500).json({ message: 'Erro ao excluir tarefa.' });
    res.json({ message: 'Tarefa excluída com sucesso.' });
  });
});

module.exports = router;
