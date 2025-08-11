const express = require('express');
const router = express.Router();
const db = require('../database');

const createTransactionsTable = () => {
  console.log('🔧 Iniciando criação/verificação da tabela transactions...');
  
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
      console.error("❌ Erro ao criar tabela transactions:", err.message);
    } else {
      console.log("✅ Tabela transactions criada/verificada com sucesso.");
      
      // Verificar se a tabela realmente existe
      db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='transactions'", (err, row) => {
        if (err) {
          console.error("❌ Erro ao verificar existência da tabela:", err.message);
        } else if (row) {
          console.log("✅ Tabela transactions confirmada no banco de dados.");
          
          // Verificar estrutura da tabela
          db.all("PRAGMA table_info(transactions)", (err, columns) => {
            if (err) {
              console.error("❌ Erro ao verificar estrutura da tabela:", err.message);
            } else {
              console.log("📋 Estrutura da tabela transactions:", columns);
            }
          });
        } else {
          console.error("❌ Tabela transactions não foi encontrada após criação!");
        }
      });
    }
  });
};

// Chamar a função para criar a tabela
createTransactionsTable();

// Validações (mantidas iguais)
const validateTransactionType = (type) => {
  return ['receita', 'despesa'].includes(type);
};

const validateCategory = (category) => {
  const validCategories = [
    'salario', 'freelance', 'investimento', 'presente', 'venda', 'outros_receita',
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

// Middleware de autenticação
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; 

  console.log('🔐 Token recebido:', token ? 'Presente' : 'Ausente');

  if (token == null) {
    console.log('❌ Token não fornecido');
    return res.sendStatus(401); 
  }

  const jwt = require('jsonwebtoken');
  const JWT_SECRET = 'seu-segredo-super-secreto-aqui';

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      console.log('❌ Token inválido:', err.message);
      return res.sendStatus(403); 
    }
    console.log('✅ Token válido, usuário:', user);
    req.user = user; 
    next(); 
  });
};

// ================= ROTAS COM DEBUG =================

// Criar uma nova transação (com logs detalhados)
router.post('/', authenticateToken, (req, res) => {
  console.log('\n🚀 === INICIANDO CRIAÇÃO DE TRANSAÇÃO ===');
  console.log('📥 Dados recebidos:', req.body);
  console.log('👤 Usuário autenticado:', req.user);

  const { amount, description, type, category, category_name, date } = req.body;
  const userId = req.user.userId;

  console.log('🔍 Validando dados...');

  // Validações
  if (!amount || !description || !type || !category || !category_name || !date) {
    console.log('❌ Validação falhou: campos obrigatórios ausentes');
    return res.status(400).json({ error: 'Todos os campos são obrigatórios' });
  }

  if (isNaN(amount) || parseFloat(amount) <= 0) {
    console.log('❌ Validação falhou: valor inválido');
    return res.status(400).json({ error: 'O valor deve ser um número maior que zero' });
  }

  if (!validateTransactionType(type)) {
    console.log('❌ Validação falhou: tipo inválido');
    return res.status(400).json({ error: 'Tipo de transação inválido. Use "receita" ou "despesa"' });
  }

  if (!validateCategory(category)) {
    console.log('❌ Validação falhou: categoria inválida');
    return res.status(400).json({ error: 'Categoria inválida' });
  }

  if (!validateDate(date)) {
    console.log('❌ Validação falhou: data inválida');
    return res.status(400).json({ error: 'Data inválida. Use o formato YYYY-MM-DD' });
  }

  console.log('✅ Todas as validações passaram');

  const sql = `
    INSERT INTO transactions (user_id, amount, description, type, category, category_name, date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `;

  const params = [userId, parseFloat(amount), description.trim(), type, category, category_name, date];
  console.log('📝 SQL:', sql);
  console.log('📝 Parâmetros:', params);

  db.run(sql, params, function(err) {
    if (err) {
      console.error('❌ Erro ao inserir transação:', err.message);
      console.error('❌ Código do erro:', err.code);
      console.error('❌ Stack trace:', err.stack);
      return res.status(500).json({ error: 'Erro interno do servidor: ' + err.message });
    }

    console.log('✅ Transação inserida com sucesso!');
    console.log('🆔 ID da transação criada:', this.lastID);
    console.log('📊 Linhas afetadas:', this.changes);

    // Verificar se realmente foi inserida
    db.get('SELECT * FROM transactions WHERE id = ?', [this.lastID], (err, transaction) => {
      if (err) {
        console.error('❌ Erro ao buscar transação criada:', err.message);
        return res.status(500).json({ error: 'Erro interno do servidor' });
      }

      if (!transaction) {
        console.error('❌ Transação não encontrada após inserção!');
        return res.status(500).json({ error: 'Transação não foi salva corretamente' });
      }

      console.log('✅ Transação confirmada no banco:', transaction);
      console.log('=== FIM DA CRIAÇÃO DE TRANSAÇÃO ===\n');

      res.status(201).json({
        message: 'Transação criada com sucesso',
        transaction: transaction
      });
    });
  });
});

// Rota de teste para verificar o banco
router.get('/debug', authenticateToken, (req, res) => {
  console.log('\n🔍 === DEBUG DO BANCO DE DADOS ===');
  
  const queries = [
    {
      name: 'Verificar tabelas',
      sql: "SELECT name FROM sqlite_master WHERE type='table'"
    },
    {
      name: 'Estrutura da tabela transactions',
      sql: "PRAGMA table_info(transactions)"
    },
    {
      name: 'Contar transações',
      sql: "SELECT COUNT(*) as total FROM transactions"
    },
    {
      name: 'Últimas 5 transações',
      sql: "SELECT * FROM transactions ORDER BY created_at DESC LIMIT 5"
    }
  ];

  const results = {};
  let completed = 0;

  queries.forEach(query => {
    db.all(query.sql, (err, rows) => {
      if (err) {
        console.error(`❌ Erro em ${query.name}:`, err.message);
        results[query.name] = { error: err.message };
      } else {
        console.log(`✅ ${query.name}:`, rows);
        results[query.name] = rows;
      }
      
      completed++;
      if (completed === queries.length) {
        console.log('=== FIM DO DEBUG ===\n');
        res.json(results);
      }
    });
  });
});

// Listar transações (versão simplificada para debug)
router.get('/', authenticateToken, (req, res) => {
  console.log('\n📋 === LISTANDO TRANSAÇÕES ===');
  const userId = req.user.userId;
  console.log('👤 Usuário:', userId);

  const sql = 'SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC';
  
  db.all(sql, [userId], (err, transactions) => {
    if (err) {
      console.error('❌ Erro ao buscar transações:', err.message);
      return res.status(500).json({ error: 'Erro interno do servidor' });
    }

    console.log('📊 Transações encontradas:', transactions.length);
    console.log('📋 Transações:', transactions);
    console.log('=== FIM DA LISTAGEM ===\n');

    res.json({
      transactions: transactions,
      total: transactions.length
    });
  });
});

module.exports = router;

