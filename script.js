const DS_KEY = 'sentinel_pro_db_v1';
let db = {
  admin: { id: 'admin@sentinel.com', pass: 'Admin@123' },
  students: [], 
};
let currentUser = null; 
let sessionTimer = null;
let sessionStartTime = 0;

let lastActivityTime = Date.now();
let inactivityChecker = null;
let isWarningActive = false;
let countdownInterval = null;
let countdownSeconds = 120; 
const INACTIVITY_LIMIT = 3 * 60 * 1000; // 3 mins for testing

function init() {
  const stored = localStorage.getItem(DS_KEY);
  if (stored) {
    db = JSON.parse(stored);
  } else {
    localStorage.setItem(DS_KEY, JSON.stringify(db));
  }

  const activeDataStr = sessionStorage.getItem('sentinel_pro_active');
  if (activeDataStr) {
    let activeData = JSON.parse(activeDataStr);
    if(activeData.role === 'student'){
      const fresh = db.students.find(s => s.id === activeData.user.id);
      if(fresh) activeData.user = fresh;
    }
    loginSuccess(activeData.role, activeData.user, activeData.sessionStart);
  } else {
    showView('login-view');
  }
}

function saveDB() {
  localStorage.setItem(DS_KEY, JSON.stringify(db));
}

function generatePassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#*";
  let p = "";
  for(let i=0; i<10; i++) p += chars[Math.floor(Math.random() * chars.length)];
  return p;
}

function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  const icon = document.getElementById('toast-icon');
  document.getElementById('toast-msg').innerText = msg;
  
  if(type === 'success') {
    icon.className = 'fa-solid fa-circle-check text-success text-xl';
    t.style.borderColor = 'rgba(16, 185, 129, 0.3)';
    t.style.boxShadow = '0 10px 30px rgba(16, 185, 129, 0.15)';
  } else {
    icon.className = 'fa-solid fa-triangle-exclamation text-danger text-xl';
    t.style.borderColor = 'rgba(244, 63, 94, 0.3)';
    t.style.boxShadow = '0 10px 30px rgba(244, 63, 94, 0.15)';
  }

  t.classList.remove('toast-hidden');
  
  setTimeout(() => {
    t.classList.add('toast-hidden');
  }, 4000);
}

function formatTimeDisplay(ms) {
  if(ms < 0) ms = 0;
  let totalSeconds = Math.floor(ms / 1000);
  let hours = Math.floor(totalSeconds / 3600);
  let minutes = Math.floor((totalSeconds % 3600) / 60);
  let seconds = totalSeconds % 60;
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function showView(viewId) {
  document.querySelectorAll('.view-section').forEach(v => {
      v.classList.remove('active');
  });
  setTimeout(() => {
      document.getElementById(viewId).classList.add('active');
  }, 50);
}

function setLoginRole(role) {
  document.getElementById('login-role').value = role;
  const bS = document.getElementById('tab-student');
  const bA = document.getElementById('tab-admin');
  
  const activeClass = "flex-1 py-1.5 rounded-lg text-sm font-semibold transition-all shadow-[0_4px_10px_rgba(0,0,0,0.5)] bg-border text-white";
  const inactiveClass = "flex-1 py-1.5 rounded-lg text-sm font-semibold transition-all text-textMuted hover:text-white";
  
  if (role === 'student') {
    bS.className = activeClass;
    bA.className = inactiveClass;
    document.getElementById('login-id').placeholder = "Student ID";
  } else {
    bA.className = activeClass;
    bS.className = inactiveClass;
    document.getElementById('login-id').placeholder = "Admin Email";
  }
}

function handleLogin(e) {
  e.preventDefault();
  const role = document.getElementById('login-role').value;
  const id = document.getElementById('login-id').value.trim();
  const pass = document.getElementById('login-pass').value;

  if (role === 'admin') {
    if (id === db.admin.id && pass === db.admin.pass) {
      loginSuccess('admin', {id: 'Admin'}, Date.now());
    } else {
      showToast('Invalid Admin Credentials', 'error');
    }
  } else {
    const student = db.students.find(s => s.id === id);
    if (student && student.pass === pass) {
      if(new Date() > new Date(student.expiryDate)){
        showToast('ID Card Expired. Contact Administrator.', 'error');
        return;
      }
      loginSuccess('student', student, Date.now());
    } else {
      showToast('Invalid Student ID or Password', 'error');
    }
  }
}

function loginSuccess(role, userObj, startTime) {
  currentUser = { role, user: userObj };
  sessionStartTime = startTime;
  
  sessionStorage.setItem('sentinel_pro_active', JSON.stringify({
    role: role,
    user: userObj,
    sessionStart: startTime
  }));

  const form = document.getElementById('login-form');
  if(form) form.reset();

  if (role === 'admin') {
    initAdminView();
    showView('admin-view');
    showToast('Admin Logged In successfully');
  } else {
    initStudentView(userObj);
    showView('student-view');
    showToast(`Welcome, ${userObj.name.split(' ')[0]}`);
  }
}

function logout() {
  if(currentUser && currentUser.role === 'student') {
    finalizeStudentSession();
  }
  currentUser = null;
  sessionStorage.removeItem('sentinel_pro_active');
  stopTimers();
  showView('login-view');
  showToast('Securely logged out.');
}


function initAdminView() {
  renderStudentTable();
  updateAdminStats();
}

function handleRegister(e) {
  e.preventDefault();
  const name = document.getElementById('reg-name').value.trim();
  const id = document.getElementById('reg-id').value.trim();
  const course = document.getElementById('reg-course').value;
  const img = document.getElementById('reg-img').value.trim();

  if(db.students.find(s => s.id === id)) {
    showToast('Student ID already exists!', 'error');
    return;
  }

  const pass = generatePassword();
  const createdOn = new Date().toISOString();
  let expiry = new Date();
  expiry.setDate(expiry.getDate() + 365);
  const expiryDate = expiry.toISOString();

  const newStudent = { id, name, course, img, pass, createdOn, expiryDate, sessions: [] };
  db.students.push(newStudent);
  saveDB();
  
  document.getElementById('register-form').reset();
  initAdminView();
  
  document.getElementById('copy-id').innerText = id;
  document.getElementById('copy-pass').innerText = pass;
  
  const m = document.getElementById('creds-modal');
  m.classList.remove('opacity-0', 'pointer-events-none');
  const box = m.querySelector('.creds-box');
  box.classList.remove('scale-95');
  box.classList.add('scale-100');
}

function closeCredsModal() {
  const m = document.getElementById('creds-modal');
  const box = m.querySelector('.creds-box');
  m.classList.add('opacity-0', 'pointer-events-none');
  box.classList.remove('scale-100');
  box.classList.add('scale-95');
}

function renderStudentTable(searchTerm = '') {
  const tb = document.getElementById('student-table-body');
  tb.innerHTML = '';
  
  let q = document.getElementById('search-student')?.value.toLowerCase() || '';
  
  const filtered = db.students.filter(s => 
    s.name.toLowerCase().includes(q) || 
    s.id.toLowerCase().includes(q) || 
    s.course.toLowerCase().includes(q)
  );

  if(filtered.length === 0) {
    tb.innerHTML = `<tr><td colspan="5" class="py-10 text-center text-textMuted text-sm">No registry matching query.</td></tr>`;
    return;
  }

  filtered.forEach(s => {
    let totalMs = s.sessions.reduce((acc, sess) => acc + sess.duration, 0);
    let tr = document.createElement('tr');
    tr.className = "hover:bg-white hover:bg-opacity-[0.02] transition-colors group";
    tr.innerHTML = `
      <td class="py-4 px-5">
         <div class="flex items-center gap-4">
           <div class="w-10 h-10 rounded-xl bg-dark border border-border overflow-hidden flex-shrink-0 flex items-center justify-center">
             ${s.img ? `<img src="${s.img}" class="w-full h-full object-cover">` : `<i class="fa-solid fa-user text-textMuted text-sm"></i>`}
           </div>
           <div>
             <p class="font-bold text-white tracking-wide">${s.name}</p>
             <p class="text-xs text-textMuted font-mono mt-0.5">${s.id}</p>
           </div>
         </div>
      </td>
      <td class="py-4 px-5 text-textMuted">${s.course}</td>
      <td class="py-4 px-5 font-mono text-xs text-textMuted">
         <div class="flex items-center gap-2 group-hover:text-primary transition-colors">
            <span class="bg-dark border border-border px-2 py-1 rounded select-all cursor-text">${s.pass}</span>
         </div>
      </td>
      <td class="py-4 px-5 text-right font-mono text-white tracking-wider">
         ${formatTimeDisplay(totalMs)}
      </td>
      <td class="py-4 px-5 text-center">
         <button onclick="deleteStudent('${s.id}')" class="text-textMuted hover:text-danger hover:bg-danger hover:bg-opacity-10 p-2 rounded-lg transition-all" title="Remove Profile">
           <i class="fa-solid fa-trash-can"></i>
         </button>
      </td>
    `;
    tb.appendChild(tr);
  });
}

function deleteStudent(id) {
  if(confirm('Are you certain you want to purge this identity from the database? This is irreversible.')) {
    db.students = db.students.filter(s => s.id !== id);
    saveDB();
    initAdminView();
    showToast('Identity purged successfully', 'success');
  }
}

function updateAdminStats() {
  let totalSess = 0;
  let globalTime = 0;
  db.students.forEach(s => {
    totalSess += s.sessions.length;
    globalTime += s.sessions.reduce((sum, sx)=> sum + sx.duration, 0);
  });

  document.getElementById('stat-total-students').innerText = db.students.length;
  document.getElementById('stat-total-sessions').innerText = totalSess;
  
  let h = Math.floor(globalTime / (1000*60*60));
  let m = Math.floor((globalTime % (1000*60*60)) / (1000*60));
  document.getElementById('stat-global-time').innerText = `${h}H ${m}M`;
}

// Student Space
let qrInstance = null;

function initStudentView(student) {
  document.getElementById('card-name').innerText = student.name;
  document.getElementById('card-course').innerText = student.course;
  document.getElementById('card-id').innerText = student.id;
  document.getElementById('card-issued').innerText = formatDate(student.createdOn);
  document.getElementById('card-expiry').innerText = formatDate(student.expiryDate);
  
  const imgEl = document.getElementById('card-img');
  const fallback = document.getElementById('card-img-fallback');
  if(student.img) {
    imgEl.src = student.img;
    imgEl.style.display = 'block';
    fallback.style.display = 'none';
  } else {
    imgEl.style.display = 'none';
    fallback.style.display = 'block';
  }

  document.getElementById('card-qr').innerHTML = '';
  qrInstance = new QRCode(document.getElementById('card-qr'), {
    text: JSON.stringify({id: student.id, sig: "SmartSentinel-Auth"}),
    width: 136,
    height: 136,
    colorDark : "#050505",
    colorLight : "#ffffff",
    correctLevel : QRCode.CorrectLevel.H
  });

  renderSessionHistory(student);
  startTimers();
  setupPresenceListeners();
}

function renderSessionHistory(student) {
  const tb = document.getElementById('history-table-body');
  tb.innerHTML = '';
  
  if(!student.sessions || student.sessions.length === 0) {
    tb.innerHTML = `<tr><td colspan="3" class="py-8 text-center text-textMuted text-sm">No historical log data available.</td></tr>`;
    return;
  }

  const arr = [...student.sessions].reverse();

  arr.forEach(sx => {
    let tr = document.createElement('tr');
    tr.className = "hover:bg-white hover:bg-opacity-[0.02] transition-colors";
    tr.innerHTML = `
      <td class="py-3 px-6 whitespace-nowrap text-textMuted font-medium">${sx.date}</td>
      <td class="py-3 px-6 whitespace-nowrap text-textMuted font-mono text-xs">${sx.time}</td>
      <td class="py-3 px-6 font-mono text-white text-right font-medium tracking-wide">${formatTimeDisplay(sx.duration)}</td>
    `;
    tb.appendChild(tr);
  });
}

function startTimers() {
  stopTimers();
  lastActivityTime = Date.now();
  
  sessionTimer = setInterval(() => {
    let elapsed = Date.now() - sessionStartTime;
    document.getElementById('live-timer').innerText = formatTimeDisplay(elapsed);
    sessionStorage.setItem('sentinel_pro_active', JSON.stringify({
      role: currentUser.role,
      user: currentUser.user,
      sessionStart: sessionStartTime
    }));
  }, 1000);

  inactivityChecker = setInterval(checkInactivity, 2000);
}

function stopTimers() {
  if(sessionTimer) clearInterval(sessionTimer);
  if(inactivityChecker) clearInterval(inactivityChecker);
  if(countdownInterval) clearInterval(countdownInterval);
  isWarningActive = false;
}

function resetActivity() {
  if(!isWarningActive && currentUser && currentUser.role === 'student') {
    lastActivityTime = Date.now();
  }
}

function setupPresenceListeners() {
  window.addEventListener('mousemove', resetActivity);
  window.addEventListener('mousedown', resetActivity);
  window.addEventListener('keypress', resetActivity);
  window.addEventListener('scroll', resetActivity, true);
}

function checkInactivity() {
  if(!currentUser || currentUser.role !== 'student') return;
  if(isWarningActive) return;

  let idleMs = Date.now() - lastActivityTime;
  if(idleMs > INACTIVITY_LIMIT) {
    triggerWarningModal();
  }
}

function triggerWarningModal() {
  isWarningActive = true;
  countdownSeconds = 120; 
  document.getElementById('countdown-timer').innerText = "02:00";
  
  const modal = document.getElementById('warning-modal');
  const box = modal.querySelector('.warning-box');
  
  modal.classList.remove('opacity-0', 'pointer-events-none');
  box.classList.remove('scale-95');
  box.classList.add('scale-100', 'animate-shake');

  countdownInterval = setInterval(() => {
    countdownSeconds--;
    let m = Math.floor(countdownSeconds / 60);
    let s = countdownSeconds % 60;
    document.getElementById('countdown-timer').innerText = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    
    if(countdownSeconds <= 0) {
      clearInterval(countdownInterval);
      dismissWarning(true); 
      showToast('Session forcefully terminated (Inactivity)', 'error');
      logout(); 
    }
  }, 1000);
}

function dismissWarning(silent = false) {
  if(countdownInterval) clearInterval(countdownInterval);
  isWarningActive = false;
  lastActivityTime = Date.now();

  const modal = document.getElementById('warning-modal');
  const box = modal.querySelector('.warning-box');
  
  modal.classList.add('opacity-0', 'pointer-events-none');
  box.classList.remove('scale-100', 'animate-shake');
  box.classList.add('scale-95');
  
  if(!silent) showToast('Presence acknowledged. Session retained.');
}

function finalizeStudentSession() {
  if(!currentUser || currentUser.role !== 'student') return;
  
  const duration = Date.now() - sessionStartTime;
  const d = new Date(sessionStartTime);
  
  let sessionRec = {
    date: d.toLocaleDateString(),
    time: d.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}),
    duration: duration
  };

  let studentIdx = db.students.findIndex(s => s.id === currentUser.user.id);
  if(studentIdx > -1) {
    db.students[studentIdx].sessions.push(sessionRec);
    saveDB();
  }
}

window.addEventListener('DOMContentLoaded', init);
