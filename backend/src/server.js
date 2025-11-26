const express = require('express');
const cors = require('cors');
const connection = require('./db');
require('dotenv').config();
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, '..', '..', 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'public', 'index.html'));
});

app.get('/index', (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'public', 'index.html'));
});

// Init Config Table
connection.query(`
  CREATE TABLE IF NOT EXISTS configuracion (
    clave VARCHAR(50) PRIMARY KEY,
    valor VARCHAR(255)
  )
`, (err) => {
  if (err) console.error('Error creating config table:', err);
  else {
    // Insert default if not exists
    connection.query("INSERT IGNORE INTO configuracion (clave, valor) VALUES ('min_aprobatoria', '70')", (err) => {
      if (err) console.error('Error init config:', err);
    });
  }
});

/* ============================================================
   CONFIGURACIÓN
   ============================================================ */
app.get('/api/config', (req, res) => {
  connection.query('SELECT * FROM configuracion', (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    const config = {};
    results.forEach(row => config[row.clave] = row.valor);
    res.json(config);
  });
});

app.put('/api/config', (req, res) => {
  const { clave, valor } = req.body;
  const query = 'INSERT INTO configuracion (clave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = ?';
  connection.query(query, [clave, valor, valor], (err) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json({ message: 'Config updated' });
  });
});

/* ============================================================
   CRUD ALUMNOS (tabla: alumnos)
   columnas: registro, nombre, apaterno, amaterno, grupo
   ============================================================ */
app.post('/api/alumnos', (req, res) => {
  const { registro, nombre, apaterno, amaterno, grupo } = req.body;
  const query =
    'INSERT INTO alumnos (registro, nombre, apaterno, amaterno, grupo) VALUES (?, ?, ?, ?, ?)';
  connection.query(
    query,
    [registro, nombre, apaterno, amaterno, grupo],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });

      res.status(201).json({ registro, nombre, apaterno, amaterno, grupo });
    }
  );
});

app.get('/api/alumnos', (req, res) => {
  const { q } = req.query;
  let query = 'SELECT * FROM alumnos';
  let params = [];

  if (q) {
    query += ' WHERE nombre LIKE ? OR apaterno LIKE ? OR amaterno LIKE ? OR registro LIKE ? OR grupo LIKE ?';
    const like = `%${q}%`;
    params = [like, like, like, like, like];
  }

  connection.query(query, params, (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.status(200).json(results);
  });
});

app.put('/api/alumnos/:registro', (req, res) => {
  const { registro } = req.params;
  const { nombre, apaterno, amaterno, grupo } = req.body;

  const query =
    'UPDATE alumnos SET nombre=?, apaterno=?, amaterno=?, grupo=? WHERE registro=?';
  connection.query(
    query,
    [nombre, apaterno, amaterno, grupo, registro],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (results.affectedRows === 0)
        return res.status(404).json({ error: 'Alumno not found' });

      res.json({ message: 'Alumno actualizado' });
    }
  );
});

app.delete('/api/alumnos/:registro', (req, res) => {
  const { registro } = req.params;

  connection.query(
    'DELETE FROM alumnos WHERE registro=?',
    [registro],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (results.affectedRows === 0)
        return res.status(404).json({ error: 'Alumno not found' });

      res.json({ message: 'Alumno eliminado' });
    }
  );
});

/* ============================================================
   CRUD MATERIAS (tabla: materias)
   columnas: id_materia, materia, profesor, noAlumnos
   ============================================================ */
app.post('/api/materias', (req, res) => {
  const { materia, profesor, noAlumnos } = req.body;

  const query =
    'INSERT INTO materias (materia, profesor, noAlumnos) VALUES (?, ?, ?)';
  connection.query(
    query,
    [materia, profesor, noAlumnos || 0],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });

      res.status(201).json({
        id_materia: results.insertId,
        materia,
        profesor,
        noAlumnos: noAlumnos || 0,
      });
    }
  );
});

app.get('/api/materias', (req, res) => {
  const { q, grupo } = req.query;
  let query = 'SELECT DISTINCT m.* FROM materias m';
  let params = [];
  let whereClauses = [];

  if (grupo) {
    query += ' JOIN notas n ON m.id_materia = n.id_materia JOIN alumnos a ON n.registro = a.registro';
    whereClauses.push('a.grupo LIKE ?');
    params.push(`%${grupo}%`);
  }

  if (q) {
    whereClauses.push('(m.materia LIKE ? OR m.profesor LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  if (whereClauses.length > 0) {
    query += ' WHERE ' + whereClauses.join(' AND ');
  }

  connection.query(query, params, (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

/* ============================================================
   ASIGNACIÓN GRUPAL
   ============================================================ */
app.post('/api/asignar-grupo', (req, res) => {
  const { grupo, id_materia } = req.body;
  if (!grupo || !id_materia) {
    return res.status(400).json({ error: 'Grupo and id_materia are required' });
  }

  // 1. Get all students in the group
  const getStudentsQuery = 'SELECT registro FROM alumnos WHERE grupo = ?';
  connection.query(getStudentsQuery, [grupo], (err, students) => {
    if (err) return res.status(500).json({ error: 'Database error finding students' });
    if (students.length === 0) return res.status(404).json({ error: 'No students found in this group' });

    // 2. Prepare bulk insert values
    // We use INSERT IGNORE or ON DUPLICATE KEY UPDATE to avoid duplicates if they already have the subject
    // Assuming (registro, id_materia) should be unique. If not enforced by DB, we might get duplicates.
    // Let's check if we can just insert. Ideally we should check existence.
    // For simplicity in this stack, let's do a loop or a bulk insert with IGNORE if the table has a unique constraint.
    // If no unique constraint, we might duplicate. Let's try to be safe and check first or use NOT EXISTS logic.
    // A simple way: INSERT INTO notas (registro, id_materia, nota) SELECT registro, ?, 0 FROM alumnos WHERE grupo = ? AND registro NOT IN (SELECT registro FROM notas WHERE id_materia = ?)

    const insertQuery = `
      INSERT INTO notas (registro, id_materia, nota)
      SELECT registro, ?, 0
      FROM alumnos
      WHERE grupo = ?
      AND registro NOT IN (
        SELECT registro FROM notas WHERE id_materia = ?
      )
    `;

    connection.query(insertQuery, [id_materia, grupo, id_materia], (err, result) => {
      if (err) return res.status(500).json({ error: 'Database error assigning subjects' });
      res.json({ message: `Assigned subject to ${result.affectedRows} students` });
    });
  });
});

app.put('/api/materias/:id_materia', (req, res) => {
  const { id_materia } = req.params;
  const { materia, profesor, noAlumnos } = req.body;

  const query =
    'UPDATE materias SET materia=?, profesor=?, noAlumnos=? WHERE id_materia=?';

  connection.query(
    query,
    [materia, profesor, noAlumnos, id_materia],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (results.affectedRows === 0)
        return res.status(404).json({ error: 'Materia not found' });

      res.json({ message: 'Materia actualizada' });
    }
  );
});

app.delete('/api/materias/:id_materia', (req, res) => {
  const { id_materia } = req.params;

  connection.query(
    'DELETE FROM materias WHERE id_materia=?',
    [id_materia],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (results.affectedRows === 0)
        return res.status(404).json({ error: 'Materia not found' });

      res.json({ message: 'Materia eliminada' });
    }
  );
});

/* ============================================================
   CRUD NOTAS (tabla: notas)
   columnas: id_notas, registro, id_materia, nota
   ============================================================ */
app.post('/api/notas', (req, res) => {
  const { registro, id_materia, nota } = req.body;

  const query =
    'INSERT INTO notas (registro, id_materia, nota) VALUES (?, ?, ?)';

  connection.query(query, [registro, id_materia, nota], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });

    res.status(201).json({
      id_nota: results.insertId,
      registro,
      id_materia,
      nota,
    });
  });
});

app.get('/api/notas', (req, res) => {
  connection.query('SELECT * FROM notas', (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });
    res.json(results);
  });
});

app.put('/api/notas/:id_nota', (req, res) => {
  const { id_nota } = req.params;
  const { registro, id_materia, nota } = req.body;

  const query =
    'UPDATE notas SET registro=?, id_materia=?, nota=? WHERE id_notas=?';

  connection.query(
    query,
    [registro, id_materia, nota, id_nota],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (results.affectedRows === 0)
        return res.status(404).json({ error: 'Nota not found' });

      res.json({ message: 'Nota actualizada' });
    }
  );
});

app.delete('/api/notas/:id_nota', (req, res) => {
  const { id_nota } = req.params;

  connection.query(
    'DELETE FROM notas WHERE id_notas=?',
    [id_nota],
    (err, results) => {
      if (err) return res.status(500).json({ error: 'Database error' });
      if (results.affectedRows === 0)
        return res.status(404).json({ error: 'Nota not found' });

      res.json({ message: 'Nota eliminada' });
    }
  );
});

/* ============================================================
   PROMEDIOS → ahora usando la tabla: notas
   columna de calificación se llama: nota
   ============================================================ */
app.get('/api/promedios/:registro', (req, res) => {
  const { registro } = req.params;
  const query =
    'SELECT AVG(nota) AS promedio FROM notas WHERE registro = ?';

  connection.query(query, [registro], (err, results) => {
    if (err) return res.status(500).json({ error: 'Database error' });

    res.json({ promedio: results[0].promedio });
  });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
