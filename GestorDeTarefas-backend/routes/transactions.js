// routes/transactions.js - Rotas para gerenciar transações financeiras

const express = require('express');
const router = express.Router();
const db = require('../database');
const transactionsRouter = require('./routes/transactions');

const createTransactionsTable = () => {
  const sql = `
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      description TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('receita', 'despesa')),
      category TEXT NOT NULL,
      category_name TEXT NOT NULL,
      date TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )
  `;
  
  db.run(sql, (err) => {
    if (err) {
      console.error("Erro ao criar tabela transactions:", err.message);
    } else {
      console.log("Tabela transactions criada/verificada com sucesso.");
    }
  });
};

// Chamar a função para criar a tabela
createTransactionsTable();

// Validações
const validateTransactionType = (type) => {
  return ['receita', 'despesa'].includes(type);
};

const validateCategory = (category) => {
  const validCategories = [
    // Receitas
    'salario', 'freelance', 'investimento', 'presente', 'venda', 'outros_receita',
    // Despesas
    'alimentacao', 'transporte', 'moradia', 'saude', 'educacao', 
    'lazer', 'roupas', 'servicos', 'outros_despesa'
  ];
  return validCategories.includes(category);
};

const validateDate = (dateString) => {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) return false;
  
  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date);
};

// Middleware de autenticação (assumindo que já existe no index.js)
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; 

  if (token == null) {
    return res.sendStatus(401); 
  }

  const jwt = require('jsonwebtoken');
  const JWT_SECRET = 'Heyyo,itsTustAnotherBombtrackugh'; // Mesmo secredo do index.js

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.sendStatus(403); 
    }
    req.user = user; 
    next(); 
  });
};

// ================= ROTAS =================

// Obter resumo das transações (DEVE vir antes da rota /:id)
router.get('/summary', authenticateToken, (req, res) => {
  const userId = req.user.userId;

  // Calcular totais de receitas e despesas
  const summaryPromises = [
    new Promise((resolve, reject) => {
      db.get('SELECT SUM(amount) as total FROM transactions WHERE user_id = ? AND type = "receita"', [userId], (err, result) => {
        if (err) reject(err);
        else resolve({ receitas: result.total || 0 });
      });
    }),
    new Promise((resolve, reject) => {
      db.get('SELECT SUM(amount) as total FROM transactions WHERE user_id = ? AND type = "despesa"', [userId], (err, result) => {
        if (err) reject(err);
        else resolve({ despesas: result.total || 0 });
      });
    }),
    new Promise((resolve, reject) => {
      db.all('SELECT category_name, SUM(amount) as total FROM transactions WHERE user_id = ? AND type = "despesa" GROUP BY category_name', [userId], (err, results) => {
        if (err) reject(err);
        else resolve({ categorias_despesas: results.map(r => ({ categoria: r.category_name, total: r.total })) });
      });
    }),
    new Promise((resolve, reject) => {
      db.all('SELECT category_name, SUM(amount) as total FROM transactions WHERE user_id = ? AND type = "receita" GROUP BY category_name', [userId], (err, results) => {
        if (err) reject(err);
        else resolve({ categorias_receitas: results.map(r => ({ categoria: r.category_name, total: r.total })) });
      });
    })
  ];

  Promise.all(summaryPromises)
    .then(results => {
      const receitas = results[0].receitas;
      const despesas = results[1].despesas;
      const saldo = receitas - despesas;

      res.json({
        saldo: saldo,
        total_receitas: receitas,
        total_despesas: despesas,
        categorias_despesas: results[2].categorias_despesas,
        categorias_receitas: results[3].categorias_receitas
      });
    })
    .catch(err => {
      console.error('Erro ao calcular resumo:', err.message);
      res.status(500).json({ error: 'Erro interno do servidor' });
    });
});

// Criar uma nova transação
router.post('/', authenticateToken, (req, res) => {
  const { amount, description, type, category, category_name, date } = req.body;
  const userId = req.user.userId;

  // Validações
  if (!amount || !description || !type || !category || !category_name || !date) {
    return res.status(400).json({ error: 'Todos os campos são obrigatórios' });
  }

  if (isNaN(amount) || parseFloat(amount) <= 0) {
    return res.status(400).json({ error: 'O valor deve ser um número maior que zero' });
  }

  if (!validateTransactionType(type)) {
    return res.status(400).json({ error: 'Tipo de transação inválido. Use "receita" ou "despesa"' });
  }

  if (!validateCategory(category)) {
    return res.status(400).json({ error: 'Categoria inválida' });
  }

  if (!validateDate(date)) {
    return res.status(400).json({ error: 'Data inválida. Use o formato YYYY-MM-DD' });
  }

  const sql = `
    INSERT INTO transactions (user_id, amount, description, type, category, category_name, date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  db.run(sql, [userId, parseFloat(amount), description.trim(), type, category, category_name, date], function(err) {
    if (err) {
      console.error('Erro ao criar transação:', err.message);
      return res.status(500).json({ error: 'Erro interno do servidor' });
    }

    // Buscar a transação criada para retornar
    db.get('SELECT * FROM transactions WHERE id = ?', [this.lastID], (err, transaction) => {
      if (err) {
        console.error('Erro ao buscar transação criada:', err.message);
        return res.status(500).json({ error: 'Erro interno do servidor' });
      }

      res.status(201).json({
        message: 'Transação criada com sucesso',
        transaction: transaction
      });
    });
  });
});

// Listar transações do usuário
router.get('/', authenticateToken, (req, res) => {
  const userId = req.user.userId;
  const { page = 1, per_page = 50, type, category } = req.query;

  let sql = 'SELECT * FROM transactions WHERE user_id = ?';
  const params = [userId];

  // Filtros opcionais
  if (type) {
    sql += ' AND type = ?';
    params.push(type);
  }

  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }

  // Ordenação
  sql += ' ORDER BY date DESC, created_at DESC';

  // Paginação
  const limit = parseInt(per_page);
  const offset = (parseInt(page) - 1) * limit;
  sql += ' LIMIT ? OFFSET ?';
  params.push(limit, offset);

  db.all(sql, params, (err, transactions) => {
    if (err) {
      console.error('Erro ao buscar transações:', err.message);
      return res.status(500).json({ error: 'Erro interno do servidor' });
    }

    // Contar total de transações para paginação
    let countSql = 'SELECT COUNT(*) as total FROM transactions WHERE user_id = ?';
    const countParams = [userId];

    if (type) {
      countSql += ' AND type = ?';
      countParams.push(type);
    }

    if (category) {
      countSql += ' AND category = ?';
      countParams.push(category);
    }

    db.get(countSql, countParams, (err, countResult) => {
      if (err) {
        console.error('Erro ao contar transações:', err.message);
        return res.status(500).json({ error: 'Erro interno do servidor' });
      }

      const total = countResult.total;
      const pages = Math.ceil(total / limit);

      res.json({
        transactions: transactions,
        total: total,
        pages: pages,
        current_page: parseInt(page),
        per_page: limit
      });
    });
  });
});

// Obter uma transação específica
router.get('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.userId;

  db.get('SELECT * FROM transactions WHERE id = ? AND user_id = ?', [id, userId], (err, transaction) => {
    if (err) {
      console.error('Erro ao buscar transação:', err.message);
      return res.status(500).json({ error: 'Erro interno do servidor' });
    }

    if (!transaction) {
      return res.status(404).json({ error: 'Transação não encontrada' });
    }

    res.json({ transaction: transaction });
  });
});

// Atualizar uma transação
router.put('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.userId;
  const { amount, description, type, category, category_name, date } = req.body;

  // Verificar se a transação existe e pertence ao usuário
  db.get('SELECT * FROM transactions WHERE id = ? AND user_id = ?', [id, userId], (err, transaction) => {
    if (err) {
      console.error('Erro ao buscar transação:', err.message);
      return res.status(500).json({ error: 'Erro interno do servidor' });
    }

    if (!transaction) {
      return res.status(404).json({ error: 'Transação não encontrada' });
    }

    // Preparar campos para atualização
    const updates = [];
    const params = [];

    if (amount !== undefined) {
      if (isNaN(amount) || parseFloat(amount) <= 0) {
        return res.status(400).json({ error: 'O valor deve ser um número maior que zero' });
      }
      updates.push('amount = ?');
      params.push(parseFloat(amount));
    }

    if (description !== undefined) {
      updates.push('description = ?');
      params.push(description.trim());
    }

    if (type !== undefined) {
      if (!validateTransactionType(type)) {
        return res.status(400).json({ error: 'Tipo de transação inválido' });
      }
      updates.push('type = ?');
      params.push(type);
    }

    if (category !== undefined) {
      if (!validateCategory(category)) {
        return res.status(400).json({ error: 'Categoria inválida' });
      }
      updates.push('category = ?');
      params.push(category);
    }

    if (category_name !== undefined) {
      updates.push('category_name = ?');
      params.push(category_name);
    }

    if (date !== undefined) {
      if (!validateDate(date)) {
        return res.status(400).json({ error: 'Data inválida. Use o formato YYYY-MM-DD' });
      }
      updates.push('date = ?');
      params.push(date);
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'Nenhum campo para atualizar' });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    params.push(id, userId);

    const sql = `UPDATE transactions SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`;

    db.run(sql, params, function(err) {
      if (err) {
        console.error('Erro ao atualizar transação:', err.message);
        return res.status(500).json({ error: 'Erro interno do servidor' });
      }

      // Buscar a transação atualizada
      db.get('SELECT * FROM transactions WHERE id = ?', [id], (err, updatedTransaction) => {
        if (err) {
          console.error('Erro ao buscar transação atualizada:', err.message);
          return res.status(500).json({ error: 'Erro interno do servidor' });
        }

        res.json({
          message: 'Transação atualizada com sucesso',
          transaction: updatedTransaction
        });
      });
    });
  });
});

// Excluir uma transação
router.delete('/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.userId;

  db.run('DELETE FROM transactions WHERE id = ? AND user_id = ?', [id, userId], function(err) {
    if (err) {
      console.error('Erro ao excluir transação:', err.message);
      return res.status(500).json({ error: 'Erro interno do servidor' });
    }

    if (this.changes === 0) {
      return res.status(404).json({ error: 'Transação não encontrada' });
    }

    res.json({ message: 'Transação excluída com sucesso' });
  });
});

module.exports = router;

