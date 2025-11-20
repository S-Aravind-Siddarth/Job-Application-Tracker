/* Job Application Tracker - Frontend-only
   Features:
   - Signup / Signin via localStorage (very simple)
   - Kanban board with drag & drop for cards between columns
   - Add / edit / delete cards
   - Add / rename / delete columns (customizable)
   - Analytics pane with Chart.js
   - All data persisted per-user in localStorage
*/

/* -------------------------
   Storage helpers
   -------------------------*/
const STORAGE_USERS = 'js_users_v1';
const STORAGE_CURUSER = 'js_cur_user_v1';

function loadUsers() {
  return JSON.parse(localStorage.getItem(STORAGE_USERS) || '[]');
}
function saveUsers(users) { localStorage.setItem(STORAGE_USERS, JSON.stringify(users)); }
function setCurrentUser(email) { localStorage.setItem(STORAGE_CURUSER, email); }
function getCurrentUser() { return localStorage.getItem(STORAGE_CURUSER); }

/* Each user object:
  {
    name, email, pass,
    board: { columns: [ {id, name, cards: [ {id, company, role, location, status, notes} ] } ] }
  }
*/

function getUserData(email) {
  const users = loadUsers();
  return users.find(u => u.email === email);
}
function saveUserData(updatedUser) {
  const users = loadUsers();
  const idx = users.findIndex(u => u.email === updatedUser.email);
  if (idx >= 0) users[idx] = updatedUser;
  else users.push(updatedUser);
  saveUsers(users);
}

/* -------------------------
   Initial default board
   -------------------------*/
function defaultBoard() {
  return {
    columns: [
      { id: genId('col'), name: 'Applied', cards: [] },
      { id: genId('col'), name: 'Interview', cards: [] },
      { id: genId('col'), name: 'Selected', cards: [] },
      { id: genId('col'), name: 'Rejected', cards: [] },
    ]
  };
}

/* -------------------------
   Utils
   -------------------------*/
function genId(prefix='id'){ return prefix + '_' + Math.random().toString(36).slice(2,9); }
function q(sel){ return document.querySelector(sel); }
function qa(sel){ return Array.from(document.querySelectorAll(sel)); }

/* -------------------------
   DOM refs
   -------------------------*/
const authScreen = q('#authScreen');
const authTitle = q('#authTitle');
const signupForm = q('#signupForm');
const signinForm = q('#signinForm');
const gotoSignup = q('#gotoSignup');
const gotoSignin = q('#gotoSignin');
const signupBtn = q('#signupBtn');
const signinBtn = q('#signinBtn');

const appRoot = q('#app');
const userGreeting = q('#userGreeting');
const logoutBtn = q('#logoutBtn');
const addCardBtn = q('#addCardBtn');
const addColumnBtn = q('#addColumnBtn');
const analyticsToggle = q('#analyticsToggle');
const analyticsPanel = q('#analyticsPanel');
const boardEl = q('#board');

const cardModal = q('#cardModal');
const cCompany = q('#cCompany');
const cRole = q('#cRole');
const cLocation = q('#cLocation');
const cNotes = q('#cNotes');
const cStatus = q('#cStatus');
const saveCardBtn = q('#saveCardBtn');
const cancelCardBtn = q('#cancelCardBtn');
const deleteCardBtn = q('#deleteCardBtn');
const cardModalTitle = q('#cardModalTitle');

const colModal = q('#colModal');
const colNameInput = q('#colNameInput');
const saveColBtn = q('#saveColBtn');
const delColBtn = q('#delColBtn');
const cancelColBtn = q('#cancelColBtn');

const statusChartEl = q('#statusChart');
const totalCountEl = q('#totalCount');
const appliedCountEl = q('#appliedCount');
const interviewCountEl = q('#interviewCount');
const selectedCountEl = q('#selectedCount');
const rejectedCountEl = q('#rejectedCount');

/* State */
let currentUser = null;
let board = null;
let editingCard = null; // {colId, cardId} or null
let editingColumn = null; // column id when editing

/* -------------------------
   Auth flows
   -------------------------*/
function showSignin(){ signinForm.classList.remove('hidden'); signupForm.classList.add('hidden'); authTitle.innerText='Sign in'; }
function showSignup(){ signupForm.classList.remove('hidden'); signinForm.classList.add('hidden'); authTitle.innerText='Create account'; }

gotoSignup.addEventListener('click', (e)=>{ e.preventDefault(); showSignup(); });
gotoSignin.addEventListener('click', (e)=>{ e.preventDefault(); showSignin(); });

signupBtn.addEventListener('click', ()=>{
  const name = q('#suName').value.trim();
  const email = q('#suEmail').value.trim().toLowerCase();
  const pass = q('#suPass').value;

  if(!name || !email || !pass) return alert('Fill all fields');
  const users = loadUsers();
  if(users.find(u=>u.email===email)) return alert('Email already registered');

  const newUser = { name, email, pass, board: defaultBoard() };
  users.push(newUser);
  saveUsers(users);
  setCurrentUser(email);
  initForUser(email);
});

signinBtn.addEventListener('click', ()=>{
  const email = q('#inEmail').value.trim().toLowerCase();
  const pass = q('#inPass').value;
  const users = loadUsers();
  const u = users.find(x => x.email===email && x.pass===pass);
  if(!u) return alert('Invalid credentials');
  setCurrentUser(email);
  initForUser(email);
});

logoutBtn.addEventListener('click', ()=>{
  localStorage.removeItem(STORAGE_CURUSER);
  location.reload();
});

/* -------------------------
   Init app for user
   -------------------------*/
function initForUser(email) {
  authScreen.classList.add('hidden');
  appRoot.classList.remove('hidden');
  currentUser = getUserData(email);
  if(!currentUser) { alert('User not found'); return; }
  userGreeting.innerText = `${currentUser.name} — ${currentUser.email}`;
  board = currentUser.board || defaultBoard();
  renderBoard();
  updateAnalytics();
}

/* check existing session */
(function(){
  const cur = getCurrentUser();
  if(cur && getUserData(cur)){
    // auto-login
    initForUser(cur);
  } else {
    // show auth
    authScreen.classList.remove('hidden');
    appRoot.classList.add('hidden');
    showSignin();
  }
})();

/* -------------------------
   Board rendering and interactions
   -------------------------*/
function renderBoard() {
  boardEl.innerHTML = '';
  board.columns.forEach(col => {
    const colEl = document.createElement('div');
    colEl.className = 'column';
    colEl.dataset.colId = col.id;

    // header
    const header = document.createElement('div');
    header.className = 'col-header';
    header.innerHTML = `
      <div>
        <div class="col-title">${col.name}</div>
        <div class="muted small">${col.cards.length} items</div>
      </div>
      <div class="col-actions">
        <button title="Rename" data-action="rename">✏️</button>
        <button title="Add card" data-action="add">➕</button>
      </div>
    `;
    colEl.appendChild(header);

    // list area (droppable)
    const list = document.createElement('div');
    list.className = 'col-list';
    list.dataset.colId = col.id;
    list.style.minHeight = '40px';
    list.style.marginTop = '8px';

    // cards
    col.cards.forEach(card => {
      const c = document.createElement('div');
      c.className = 'card-item';
      c.draggable = true;
      c.dataset.cardId = card.id;
      c.dataset.colId = col.id;
      c.innerHTML = `
        <div class="company">${escapeHtml(card.company)}</div>
        <div class="role">${escapeHtml(card.role)} ${card.location ? ' • ' + escapeHtml(card.location) : ''}</div>
        <div class="meta">${escapeHtml(card.notes || '')}</div>
        <div><span class="badge ${card.status}">${card.status}</span></div>
      `;
      // drag events
      c.addEventListener('dragstart', onDragStart);
      c.addEventListener('dblclick', ()=> openEditCard(col.id, card.id));
      list.appendChild(c);
    });

    // droppable events on list
    list.addEventListener('dragover', onDragOver);
    list.addEventListener('dragleave', onDragLeave);
    list.addEventListener('drop', onDrop);

    colEl.appendChild(list);
    boardEl.appendChild(colEl);

    // column action clicks
    header.querySelector('[data-action=rename]').addEventListener('click', ()=> openEditColumn(col.id));
    header.querySelector('[data-action=add]').addEventListener('click', ()=> openAddCardModal(col.id));
  });

  // after rendering persist to user
  syncBoardToUser();
}

/* -------------------------
   Drag & drop handlers
   -------------------------*/
let dragged = null;
function onDragStart(e){
  dragged = { cardId: this.dataset.cardId, fromCol: this.dataset.colId };
  e.dataTransfer.setData('text/plain', JSON.stringify(dragged));
  // small effect
  setTimeout(()=> this.classList.add('dragging'), 10);
}
function onDragOver(e){
  e.preventDefault();
  this.classList.add('drag-over');
}
function onDragLeave(e){ this.classList.remove('drag-over'); }
function onDrop(e){
  e.preventDefault();
  this.classList.remove('drag-over');
  let data = null;
  try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch(err){}
  if(!data) return;
  const toCol = this.dataset.colId;
  moveCard(data.cardId, data.fromCol, toCol);
}

/* move card between columns */
function moveCard(cardId, fromColId, toColId) {
  if(fromColId === toColId) return;
  const fromCol = board.columns.find(c=>c.id===fromColId);
  const toCol = board.columns.find(c=>c.id===toColId);
  if(!fromCol || !toCol) return;
  const idx = fromCol.cards.findIndex(cd => cd.id === cardId);
  if(idx<0) return;
  const card = fromCol.cards.splice(idx,1)[0];
  // update status automatically to column name (keeps analytics aligned)
  card.status = toCol.name;
  toCol.cards.unshift(card); // put top
  renderBoard();
  animateFlashColumn(toColId);
  updateAnalytics();
}

/* animate quick flash when moved */
function animateFlashColumn(colId) {
  const col = boardEl.querySelector(`[data-col-id="${colId}"]`);
  if(!col) return;
  col.style.transform = 'scale(1.02)';
  setTimeout(()=> col.style.transform = '', 220);
}

/* -------------------------
   Add/Edit Card modal
   -------------------------*/
function openAddCardModal(colId=null){
  editingCard = { colId, cardId: null };
  cardModalTitle.innerText = 'Add Job';
  cCompany.value = '';
  cRole.value = '';
  cLocation.value = '';
  cNotes.value = '';
  // default status to the column if provided
  if(colId){
    const col = board.columns.find(c=>c.id===colId);
    cStatus.value = col ? col.name : 'Applied';
  } else cStatus.value = 'Applied';
  deleteCardBtn.classList.add('hidden');
  cardModal.classList.remove('hidden');
}

function openEditCard(colId, cardId){
  editingCard = { colId, cardId };
  const col = board.columns.find(c=>c.id===colId);
  const card = col.cards.find(cd=>cd.id===cardId);
  if(!card) return;
  cardModalTitle.innerText = 'Edit Job';
  cCompany.value = card.company;
  cRole.value = card.role;
  cLocation.value = card.location || '';
  cNotes.value = card.notes || '';
  cStatus.value = card.status;
  deleteCardBtn.classList.remove('hidden');
  cardModal.classList.remove('hidden');
}

saveCardBtn.addEventListener('click', ()=>{
  const company = cCompany.value.trim();
  const role = cRole.value.trim();
  const location = cLocation.value.trim();
  const notes = cNotes.value.trim();
  const status = cStatus.value;

  if(!company || !role) return alert('Provide company and role');

  if(editingCard && editingCard.cardId){
    // update existing
    const col = board.columns.find(c=>c.id===editingCard.colId);
    const card = col.cards.find(cd=>cd.id===editingCard.cardId);
    card.company = company; card.role = role; card.location = location; card.notes = notes; card.status = status;

    // if status changed to another column name, move it
    if(col.name !== status) {
      // remove from current and add to target column
      const idx = col.cards.findIndex(cd=>cd.id===card.id);
      const moved = col.cards.splice(idx,1)[0];
      const toCol = board.columns.find(c=>c.name===status);
      if(toCol) toCol.cards.unshift(moved);
      else {
        // status not matching a column name -> keep it in same column but update name
        col.cards.unshift(moved);
      }
    }
  } else {
    // new card -> add to specified column or to column matching status
    const newCard = { id: genId('card'), company, role, location, notes, status };
    let targetCol = null;
    if(editingCard && editingCard.colId) targetCol = board.columns.find(c=>c.id===editingCard.colId);
    if(!targetCol) targetCol = board.columns.find(c=>c.name===status) || board.columns[0];
    targetCol.cards.unshift(newCard);
  }

  renderBoard();
  closeCardModal();
  updateAnalytics();
});

cancelCardBtn.addEventListener('click', closeCardModal);
deleteCardBtn.addEventListener('click', ()=>{
  if(!editingCard) return;
  const col = board.columns.find(c=>c.id===editingCard.colId);
  const idx = col.cards.findIndex(cd=>cd.id===editingCard.cardId);
  if(idx>=0) col.cards.splice(idx,1);
  renderBoard(); closeCardModal(); updateAnalytics();
});

function closeCardModal(){ editingCard = null; cardModal.classList.add('hidden'); }

/* -------------------------
   Columns: add / rename / delete
   -------------------------*/
addColumnBtn.addEventListener('click', ()=>{
  const name = prompt('Column name (e.g., Applied, Interview, On Hold)');
  if(!name) return;
  board.columns.push({ id: genId('col'), name: name.trim(), cards: [] });
  renderBoard();
});

function openEditColumn(colId){
  editingColumn = colId;
  const col = board.columns.find(c=>c.id===colId);
  colNameInput.value = col.name;
  colModal.classList.remove('hidden');
}

saveColBtn.addEventListener('click', ()=>{
  const val = colNameInput.value.trim();
  if(!val) return alert('Enter name');
  const col = board.columns.find(c=>c.id===editingColumn);
  // rename column and also update cards' status to match new name
  col.name = val;
  col.cards.forEach(cd => cd.status = val);
  renderBoard();
  closeColModal();
  updateAnalytics();
});
delColBtn.addEventListener('click', ()=>{
  if(!confirm('Delete column and all its cards?')) return;
  board.columns = board.columns.filter(c=>c.id!==editingColumn);
  renderBoard(); closeColModal(); updateAnalytics();
});
cancelColBtn.addEventListener('click', closeColModal);
function closeColModal(){ editingColumn = null; colModal.classList.add('hidden'); }

/* -------------------------
   Column add card from header
   -------------------------*/
function openAddCardModal(colId){
  openAddCardModalOriginal(colId);
}
function openAddCardModalOriginal(colId){
  editingCard = { colId, cardId: null };
  cardModalTitle.innerText = 'Add Job';
  cCompany.value = '';
  cRole.value = '';
  cLocation.value = '';
  cNotes.value = '';
  const col = board.columns.find(c=>c.id===colId);
  cStatus.value = col ? col.name : 'Applied';
  deleteCardBtn.classList.add('hidden');
  cardModal.classList.remove('hidden');
}

/* -------------------------
   Persist board
   -------------------------*/
function syncBoardToUser(){
  if(!currentUser) return;
  currentUser.board = board;
  saveUserData(currentUser);
}

/* -------------------------
   Analytics (Chart.js)
   -------------------------*/
let chart = null;
analyticsToggle.addEventListener('click', ()=>{
  analyticsPanel.classList.toggle('hidden');
});

function gatherCounts(){
  const counts = { Applied:0, Interview:0, Selected:0, Rejected:0 };
  board.columns.forEach(col=>{
    col.cards.forEach(card=>{
      const s = card.status;
      counts[s] = (counts[s] || 0) + 1;
    });
  });
  return counts;
}

function updateAnalytics(){
  const counts = gatherCounts();
  const total = Object.values(counts).reduce((a,b)=>a+b,0);
  totalCountEl.innerText = total;
  appliedCountEl.innerText = counts.Applied || 0;
  interviewCountEl.innerText = counts.Interview || 0;
  selectedCountEl.innerText = counts.Selected || 0;
  rejectedCountEl.innerText = counts.Rejected || 0;

  const data = [counts.Applied||0, counts.Interview||0, counts.Selected||0, counts.Rejected||0];

  if(!chart){
    chart = new Chart(statusChartEl.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels: ['Applied','Interview','Selected','Rejected'],
        datasets: [{
          data,
          hoverOffset: 8,
          borderWidth: 0
        }]
      },
      options: {
        plugins: {
          legend: { position: 'bottom' }
        }
      }
    });
  } else {
    chart.data.datasets[0].data = data;
    chart.update();
  }
}

/* -------------------------
   small helpers
   -------------------------*/
function escapeHtml(s){
  if(!s) return '';
  return s.replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":"&#39;"}[m]));
}

/* -------------------------
   Basic UI wiring
   -------------------------*/
addCardBtn.addEventListener('click', ()=> openAddCardModal(null));
cardModal.addEventListener('click', (e)=> { if(e.target === cardModal) closeCardModal(); });
colModal.addEventListener('click', (e)=> { if(e.target === colModal) closeColModal(); });

/* render after operations */
function renderBoard(){
  // ensure board exists
  if(!board) board = defaultBoard();
  boardEl.innerHTML = '';
  board.columns.forEach(col => {
    const colEl = document.createElement('div');
    colEl.className = 'column';
    colEl.dataset.colId = col.id;

    // header
    const header = document.createElement('div');
    header.className = 'col-header';
    header.innerHTML = `
      <div>
        <div class="col-title">${escapeHtml(col.name)}</div>
        <div class="muted small">${col.cards.length} items</div>
      </div>
      <div class="col-actions">
        <button title="Rename" data-action="rename">✏️</button>
        <button title="Add card" data-action="add">➕</button>
      </div>
    `;
    colEl.appendChild(header);

    // list area
    const list = document.createElement('div');
    list.className = 'col-list';
    list.dataset.colId = col.id;
    list.style.minHeight = '40px';
    list.style.marginTop = '8px';

    col.cards.forEach(card => {
      const c = document.createElement('div');
      c.className = 'card-item';
      c.draggable = true;
      c.dataset.cardId = card.id;
      c.dataset.colId = col.id;
      c.innerHTML = `
        <div class="company">${escapeHtml(card.company)}</div>
        <div class="role">${escapeHtml(card.role)} ${card.location ? ' • ' + escapeHtml(card.location) : ''}</div>
        <div class="meta">${escapeHtml(card.notes || '')}</div>
        <div><span class="badge ${card.status}">${escapeHtml(card.status)}</span></div>
      `;
      c.addEventListener('dragstart', onDragStart);
      c.addEventListener('dblclick', ()=> openEditCard(col.id, card.id));
      list.appendChild(c);
    });

    list.addEventListener('dragover', onDragOver);
    list.addEventListener('dragleave', onDragLeave);
    list.addEventListener('drop', onDrop);
    colEl.appendChild(list);
    boardEl.appendChild(colEl);

    header.querySelector('[data-action=rename]').addEventListener('click', ()=> openEditColumn(col.id));
    header.querySelector('[data-action=add]').addEventListener('click', ()=> openAddCardModal(col.id));
  });

  syncBoardToUser();
}

/* initial render if logged in */
(function initRender(){
  const cur = getCurrentUser();
  if(cur && getUserData(cur)){
    currentUser = getUserData(cur);
    board = currentUser.board || defaultBoard();
    renderBoard();
    updateAnalytics();
  }
})();
