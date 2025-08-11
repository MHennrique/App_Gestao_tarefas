// index_debug.js - Versão com debug para diagnosticar problema de transações

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const db = require('./database');

// Importar as rotas de transações com debug
const transactionsRouter = require('./routes/transactions_debug');

const app = express();
app.use(express.json());
app.use(cors());
const PORT = 3000;
const JWT_SECRET = 'HeyYo,itsTustAnotherBombtrackugh';

// Log de inicialização
console.log('🚀 Iniciando servidor com debug de transações...');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; 

  if (token == null) {
    return res.sendStatus(401); 
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.sendStatus(403); 
    }
    req.user = user; 
    next(); 
  });
};

// ------------------- ROTAS DE AUTENTICAÇÃO -------------------

// Rota de Cadastro (Register) 
app.post('/api/register', async (req, res) => {
  const { email, password } = req.body;

  // Validações
  if (!email || !password) {
    return res.status(400).json({ message: 'Email e senha são obrigatórios.' });
  }
  const emailRegex = /\S+@\S+\.\S+/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ message: 'Formato de email inválido.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ message: 'A senha deve ter pelo menos 8 caracteres.' });
  }
  const uppercaseRegex = /[A-Z]/;
  if (!uppercaseRegex.test(password)) {
    return res.status(400).json({ message: 'A senha deve conter pelo menos uma letra maiúscula.' });
  }
  const numberRegex = /[0-9]/;
  if (!numberRegex.test(password)) {
    return res.status(400).json({ message: 'A senha deve conter pelo menos um número.' });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const sql = 'INSERT INTO users (email, password) VALUES (?, ?)';
    db.run(sql, [email, hashedPassword], function (err) {
      if (err) {
        if (err.code === 'SQLITE_CONSTRAINT') {
          return res.status(409).json({ message: 'Este email já está cadastrado.' });
        }
        return res.status(500).json({ message: 'Erro ao cadastrar usuário.' });
      }
      res.status(201).json({ message: 'Usuário cadastrado com sucesso!', userId: this.lastID });
    });
  } catch (error) {
    res.status(500).json({ message: 'Erro interno no servidor.' });
  }
});

// Rota de Login 
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const sql = 'SELECT * FROM users WHERE email = ?';
  db.get(sql, [email], async (err, user) => {
    if (err) {
      return res.status(500).json({ message: 'Erro no servidor.' });
    }
    if (!user) {
      return res.status(404).json({ message: 'Usuário não encontrado.' });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Senha incorreta.' });
    }
    const token = jwt.sign({ userId: user.id }, JWT_SECRET, { expiresIn: '1h' });
    
    // Log do login para debug
    console.log('✅ Login realizado:', { userId: user.id, email: user.email });
    
    res.json({ message: 'Login bem-sucedido!', token });
  });
});

// ------------------- ROTAS DE TAREFAS (TASKS)  -------------------

// Obter todas as tarefas DO USUÁRIO LOGADO
app.get('/api/tasks', authenticateToken, (req, res) => {
  const userId = req.user.userId;
  db.all('SELECT * FROM tasks WHERE user_id = ?', [userId], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.json({ tasks: rows });
  });
});

// Adicionar uma nova tarefa PARA O USUÁRIO LOGADO
app.post('/api/tasks', authenticateToken, (req, res) => {
  const { title } = req.body;
  const userId = req.user.userId;
  db.run('INSERT INTO tasks (title, user_id) VALUES (?, ?)', [title, userId], function (err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    res.status(201).json({ id: this.lastID, title, completed: 0, user_id: userId });
  });
});

app.put('/api/tasks/:id', authenticateToken, (req, res) => {
  const { title, completed } = req.body;
  const { id } = req.params;
  const userId = req.user.userId;

  let sql = 'UPDATE tasks SET ';
  const params = [];
  
  if (title !== undefined) {
    sql += 'title = ?, ';
    params.push(title);
  }
  if (completed !== undefined) {
    sql += 'completed = ?, ';
    params.push(completed ? 1 : 0);
  }

  sql = sql.slice(0, -2);
  sql += ' WHERE id = ? AND user_id = ?'; 
  params.push(id, userId);

  db.run(sql, params, function (err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      return res.status(404).json({ message: 'Tarefa não encontrada ou você não tem permissão para alterá-la.' });
    }
    res.json({ message: 'Tarefa atualizada com sucesso' });
  });
});

// Deletar uma tarefa DO USUÁRIO LOGADO
app.delete('/api/tasks/:id', authenticateToken, (req, res) => {
  const { id } = req.params;
  const userId = req.user.userId;
  db.run('DELETE FROM tasks WHERE id = ? AND user_id = ?', [id, userId], function (err) {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    if (this.changes === 0) {
      return res.status(404).json({ message: 'Tarefa não encontrada ou você não tem permissão para deletá-la.' });
    }
    res.json({ message: 'Tarefa deletada com sucesso' });
  });
});

// ------------------- ROTAS DE TRANSAÇÕES FINANCEIRAS (DEBUG) -------------------

// Usar as rotas de transações com debug
app.use('/api/transactions', transactionsRouter);

// Rota adicional para debug geral do banco
app.get('/api/debug/database', authenticateToken, (req, res) => {
  console.log('\n🔍 === DEBUG GERAL DO BANCO ===');
  
  db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
    if (err) {
      console.error('❌ Erro ao listar tabelas:', err.message);
      return res.status(500).json({ error: err.message });
    }
    
    console.log('📋 Tabelas no banco:', tables);
    
    // Verificar se a tabela transactions existe
    const hasTransactions = tables.some(table => table.name === 'transactions');
    console.log('🔍 Tabela transactions existe:', hasTransactions);
    
    res.json({
      tables: tables,
      hasTransactions: hasTransactions,
      userId: req.user.userId
    });
  });
});

// ------------------- INICIALIZAÇÃO DO SERVIDOR  -------------------
app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT} (modo debug)`);
  console.log('📊 Para debug do banco: GET /api/debug/database');
  console.log('📊 Para debug de transações: GET /api/transactions/debug');
});