const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const port = 3000; // выберите любой порт

app.use(cors());
app.use(express.json());
app.use(express.static('game'));

// Открытие базы данных (или создание файла базы)
const db = new sqlite3.Database('./mydb.sqlite', (err) => {
  if (err) {
    console.error('Ошибка при открытии базы', err);
  } else {
    console.log('Подключено к базе данных');
  }
});

// Создаем таблицу, если не существует
db.run(`
  CREATE TABLE IF NOT EXISTS leaderboards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id TEXT NOT NULL,
    name TEXT NOT NULL,
    moves INTEGER NOT NULL,
    money INTEGER NOT NULL
  )
`);

// Получить результат
function add_result(id, name, moves, money) {
    db.run(`INSERT INTO leaderboards (profile_id, name, moves, money) VALUES (?, ?, ?, ?)`,
  [id, name, moves, money],
  function (err) {
    if (err) {
      console.error('Ошибка при вставке:', err);
    } else {
      console.log('Вставлена запись с ID:', this.lastID);
    }
  });
}

// Получить cписок лидеров
function get_leaderboard(id) {
    const response = {};

    const leadersPromise = new Promise((resolve, reject) => {
        db.all('SELECT * FROM leaderboards LIMIT 100', [], (err, rows) => {
        if (err) {
            return reject(err);
        }
        response.leaders = rows;
        resolve();
        });
    });

    const profilePromise = new Promise((resolve, reject) => {
        db.all(`SELECT * FROM leaderboards WHERE profile_id = ?`, [id], (err, rows) => {
        if (err) {
            return reject(err);
        }
        response.profile = rows;
        resolve();
        });
    });

  // Ждем завершения обеих
  return Promise.all([leadersPromise, profilePromise])
    .then(() => response)
    .catch((err) => {
      console.error('Ошибка при запросе:', err);
      throw err; 
    });
}

app.get("/", (req, res) => {
  res.sendFile(__dirname + '/game/index.html');
})

// Обработчик для отправления списка лидеров
app.post('/leader-board', async (req, res) => {
  const { id } = req.body;

  const response = await get_leaderboard(id);

  res.send(JSON.stringify(response));
  res.end();
});

app.post('/add-result', (req, res) => {
    const { id, name, moves, money } = req.body;

    add_result(id, name, +moves, +money);

    res.send({});
    res.end();
})

// Запуск сервера
app.listen(port, () => {
  console.log(`Сервер запущен на http://localhost:${port}`);
});