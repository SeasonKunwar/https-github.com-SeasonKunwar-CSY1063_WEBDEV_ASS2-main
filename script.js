'use strict';

/* Snack Man - assignment implementation.
   The supplied 10 x 10 maze is retained as the starting layout. */
const BASE_MAZE = [
  [1,1,1,1,1,1,1,1,1,1],
  [1,2,0,1,0,0,0,0,3,1],
  [1,0,0,0,0,0,0,1,1,1],
  [1,0,0,0,0,0,0,0,0,1],
  [1,0,1,1,0,0,0,0,0,1],
  [1,0,0,0,0,0,0,1,1,1],
  [1,0,0,1,0,3,0,0,0,1],
  [1,0,0,0,0,0,0,1,0,1],
  [1,3,1,0,0,0,0,0,0,1],
  [1,1,1,1,1,1,1,1,1,1]
];
const SIZE = 10;
const START = { x: 1, y: 1 };
const DIRECTIONS = [
  { name: 'up', x: 0, y: -1 }, { name: 'down', x: 0, y: 1 },
  { name: 'left', x: -1, y: 0 }, { name: 'right', x: 1, y: 0 }
];
const mazeElement = document.querySelector('#maze');
const startScreen = document.querySelector('#startScreen');
const startButton = document.querySelector('#startButton');
const scoreElement = document.querySelector('#scoreValue');
const levelElement = document.querySelector('#levelValue');
const livesElement = document.querySelector('#livesList');
const messageElement = document.querySelector('#gameMessage');
const leaderboardElement = document.querySelector('#leaderboardList');

let maze = [];
let player = { ...START };
let enemies = [];
let score = 0;
let level = 1;
let lives = 3;
let pointsRemaining = 0;
let gameStarted = false;
let gameOver = false;
let invulnerable = false;
let moveLocked = false;
let playerDirection = 'right';
let enemyTimer = null;
let playerTimer = null;
let hitTimeout = null;
let heldDirection = null;
let lastMoveAt = 0;

function cloneBaseMaze() { return BASE_MAZE.map(row => row.slice()); }
function inBounds(x, y) { return x >= 0 && y >= 0 && x < SIZE && y < SIZE; }
function isWalkable(x, y) { return inBounds(x, y) && maze[y][x] !== 1; }
function randomItem(items) { return items[Math.floor(Math.random() * items.length)]; }

function createLevel(levelNumber) {
  const source = cloneBaseMaze();
  maze = Array.from({ length: SIZE }, () => Array(SIZE).fill(1));
  // Rotate/reflect the supplied maze between levels so each level has a new layout.
  const variant = (levelNumber - 1) % 4;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let targetX = x; let targetY = y;
      if (variant === 1) { targetX = SIZE - 1 - x; targetY = SIZE - 1 - y; }
      else if (variant === 2) { targetX = SIZE - 1 - x; }
      else if (variant === 3) { targetY = SIZE - 1 - y; }
      maze[targetY][targetX] = source[y][x];
    }
  }
  const startY = maze.findIndex(row => row.includes(2));
  const startX = startY >= 0 ? maze[startY].indexOf(2) : START.x;
  player = { x: startX, y: startY >= 0 ? startY : START.y };
  enemies = [];
  // Clear the original player/enemy markers; enemies are selected randomly below.
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) if (maze[y][x] === 3 || maze[y][x] === 2) maze[y][x] = 0;
  }
  const candidates = [];
  for (let y = 1; y < SIZE - 1; y++) {
    for (let x = 1; x < SIZE - 1; x++) {
      if (maze[y][x] === 0 && !(x === player.x && y === player.y)) candidates.push({ x, y });
    }
  }
  // Preserve the supplied level layout while increasing enemy count each level.
  const enemyCount = Math.min(levelNumber, candidates.length);
  for (let i = 0; i < enemyCount && candidates.length; i++) {
    const index = Math.floor(Math.random() * candidates.length);
    const position = candidates.splice(index, 1)[0];
    enemies.push({ ...position, direction: randomItem(DIRECTIONS), lastTurn: 0 });
  }
  pointsRemaining = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) if (maze[y][x] === 0 && !(x === player.x && y === player.y)) pointsRemaining++;
  }
  renderMaze();
  renderStatus();
}

function renderMaze() {
  mazeElement.replaceChildren();
  mazeElement.style.setProperty('--maze-size', SIZE);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const cell = document.createElement('div');
      cell.className = 'block';
      cell.dataset.x = x;
      cell.dataset.y = y;
      if (maze[y][x] === 1) cell.classList.add('wall');
      else if (maze[y][x] === 0) {
        cell.classList.add('floor');
        if (gameStarted && !(x === player.x && y === player.y) && !enemies.some(e => e.x === x && e.y === y)) {
          cell.classList.add('point');
        }
      }
      if (x === player.x && y === player.y) {
        const playerElement = document.createElement('div');
        playerElement.id = 'player';
        playerElement.classList.add(playerDirection);
        if (invulnerable) playerElement.classList.add('hit');
        const mouth = document.createElement('span');
        mouth.className = 'mouth';
        playerElement.append(mouth);
        cell.append(playerElement);
      }
      const enemy = enemies.find(e => e.x === x && e.y === y);
      if (enemy) {
        const enemyElement = document.createElement('div');
        enemyElement.className = 'enemy';
        cell.append(enemyElement);
      }
      mazeElement.append(cell);
    }
  }
}

function renderStatus() {
  scoreElement.textContent = String(score);
  levelElement.textContent = String(level);
  livesElement.replaceChildren();
  for (let i = 0; i < 3; i++) {
    const life = document.createElement('li');
    if (i >= lives) life.classList.add('lost');
    life.setAttribute('aria-label', i < lives ? 'Life remaining' : 'Life lost');
    livesElement.append(life);
  }
  livesElement.parentElement.setAttribute('aria-label', `${lives} of 3 lives remaining`);
}

function setMessage(message) { messageElement.textContent = message; }
function updateLeaderboard() {
  let entries = [];
  try {
    const stored = JSON.parse(localStorage.getItem('snackManScores') || '[]');
    if (Array.isArray(stored)) entries = stored.filter(item => item && typeof item.name === 'string' && Number.isFinite(Number(item.score)));
  } catch (error) { console.warn('Leaderboard data could not be read; starting with an empty list.', error); }
  entries.sort((a, b) => Number(b.score) - Number(a.score));
  entries = entries.slice(0, 5);
  leaderboardElement.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('li'); empty.textContent = 'No scores yet'; leaderboardElement.append(empty); return;
  }
  entries.forEach(entry => {
    const item = document.createElement('li');
    const name = document.createElement('span'); name.textContent = entry.name;
    const points = document.createElement('strong'); points.textContent = String(entry.score);
    item.append(name, points); leaderboardElement.append(item);
  });
}

function saveScore() {
  const rawName = window.prompt(`Game over! Your score is ${score}. Enter your name for the leaderboard:`);
  if (rawName === null || !rawName.trim()) return;
  const name = rawName.trim().slice(0, 20);
  let entries = [];
  try {
    const stored = JSON.parse(localStorage.getItem('snackManScores') || '[]');
    if (Array.isArray(stored)) entries = stored;
  } catch (_) { entries = []; }
  entries.push({ name, score, date: new Date().toISOString() });
  entries.sort((a, b) => Number(b.score) - Number(a.score));
  try { localStorage.setItem('snackManScores', JSON.stringify(entries.slice(0, 20))); }
  catch (error) { console.warn('Could not save leaderboard to local storage.', error); }
  updateLeaderboard();
}

function stopTimers() {
  clearInterval(enemyTimer); clearInterval(playerTimer); clearTimeout(hitTimeout);
  enemyTimer = null; playerTimer = null; hitTimeout = null;
}
function startGame() {
  stopTimers();
  score = 0; level = 1; lives = 3; gameOver = false; gameStarted = true;
  invulnerable = false; moveLocked = false; heldDirection = null;
  startScreen.classList.add('hidden');
  createLevel(level);
  setMessage('Collect every snack and avoid the enemies!');
  playerTimer = setInterval(movePlayer, 115);
  enemyTimer = setInterval(moveEnemies, Math.max(260, 620 - level * 35));
}
function endGame(won = false) {
  if (gameOver) return;
  gameOver = true; gameStarted = false; heldDirection = null; stopTimers();
  if (!won) {
    const playerElement = document.querySelector('#player');
    if (playerElement) playerElement.classList.add('dead');
  }
  setMessage(won ? `You completed level ${level}!` : 'Game over! Select Restart to play again.');
  if (!won) saveScore();
  showRestartButton();
}
function showRestartButton() {
  startButton.querySelector('span').textContent = 'Restart';
  startScreen.classList.remove('hidden');
  startScreen.querySelector('p').textContent = 'Ready for another run?';
}
function collectPoint(x, y) {
  if (maze[y][x] !== 0) return;
  maze[y][x] = 4; // collected marker; it is no longer a point.
  score += 10; pointsRemaining--;
  renderStatus();
  if (pointsRemaining <= 0) completeLevel();
}
function completeLevel() {
  if (gameOver) return;
  level++;
  score += 100 * (level - 1);
  setMessage(`Level complete! Welcome to level ${level}.`);
  createLevel(level);
}
function movePlayer() {
  if (!gameStarted || gameOver || moveLocked || !heldDirection) return;
  const direction = DIRECTIONS.find(item => item.name === heldDirection);
  if (!direction) return;
  const nextX = player.x + direction.x;
  const nextY = player.y + direction.y;
  playerDirection = direction.name;
  if (!isWalkable(nextX, nextY)) { renderMaze(); return; }
  player = { x: nextX, y: nextY };
  collectPoint(nextX, nextY);
  if (gameOver) return;
  if (enemies.some(enemy => enemy.x === player.x && enemy.y === player.y)) {
    handleCollision();
  }

  if (gameOver) return;

  renderMaze();
}
function handleCollision() {
  if (invulnerable || gameOver) return;
  lives--; invulnerable = true; moveLocked = true; heldDirection = null;
  renderStatus();
  const playerElement = document.querySelector('#player');
  if (playerElement) playerElement.classList.add('hit');
  setMessage(`Ouch! ${lives} ${lives === 1 ? 'life' : 'lives'} remaining.`);
  if (lives <= 0) { endGame(false); return; }
  hitTimeout = setTimeout(() => {
    invulnerable = false; moveLocked = false;
    renderMaze(); setMessage('Keep going! Collect the remaining snacks.');
  }, 1500);
}
function moveEnemies() {
  if (!gameStarted || gameOver) return;
  enemies.forEach(enemy => {
    const possible = DIRECTIONS.filter(direction => isWalkable(enemy.x + direction.x, enemy.y + direction.y));
    if (!possible.length) return;
    let direction = enemy.direction;
    const forwardAvailable = isWalkable(enemy.x + direction.x, enemy.y + direction.y);
    if (!forwardAvailable || Math.random() < 0.32) direction = randomItem(possible);
    enemy.direction = direction;
    enemy.x += direction.x; enemy.y += direction.y;
  });
  if (enemies.some(enemy => enemy.x === player.x && enemy.y === player.y)) {
    handleCollision();
  }

  if (gameOver) return;

  renderMaze();
}

function setDirection(direction) { if (gameStarted && !moveLocked && !gameOver) heldDirection = direction; }
function clearDirection(direction) { if (heldDirection === direction) heldDirection = null; }
document.addEventListener('keydown', event => {
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  if (map[event.key]) { event.preventDefault(); setDirection(map[event.key]); }
});
document.addEventListener('keyup', event => {
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  if (map[event.key]) clearDirection(map[event.key]);
});
window.addEventListener('blur', () => { heldDirection = null; });
startButton.addEventListener('click', startGame);
const controls = [ ['lbttn','left'], ['ubttn','up'], ['rbttn','right'], ['dbttn','down'] ];
controls.forEach(([id, direction]) => {
  const button = document.getElementById(id);
  button.addEventListener('pointerdown', event => { event.preventDefault(); setDirection(direction); });
  ['pointerup','pointerleave','pointercancel'].forEach(type => button.addEventListener(type, () => clearDirection(direction)));
});
maze = cloneBaseMaze();

updateLeaderboard();
renderStatus();
renderMaze();
