/* ============================================================
   STORE.JS — Escuela de Pádel V16
   Base de datos localStorage + helpers globales
   ============================================================ */

const DB_KEY     = 'chemaPadelDB';
const DB_VERSION = '2.1';

const defaultDB = {
  version:    DB_VERSION,
  alumnos:    [],
  grupos:     [],
  ejercicios: [],
  clases:     [],
  torneos:    [],
  cobros:     []
};

function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return { ...defaultDB };
    return { ...defaultDB, ...JSON.parse(raw) };
  } catch(e) { return { ...defaultDB }; }
}

function saveDB(db) {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); return true; }
  catch(e) { return false; }
}

function generarId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
}

function getGrupoPorId(db, id) { return db.grupos.find(g => g.id === id) || null; }
function getAlumnoPorId(db, id) { return db.alumnos.find(a => a.id === id) || null; }
function getAlumnosPorGrupo(db, grupoId) {
  const g = getGrupoPorId(db, grupoId);
  if (!g) return [];
  return g.alumnos.map(aid => db.alumnos.find(a => a.id === aid)).filter(Boolean);
}

function asignarAlumnoAGrupo(db, alumnoId, nuevoGrupoId) {
  const alumno = getAlumnoPorId(db, alumnoId);
  if (!alumno) return db;
  if (alumno.grupoId) {
    const ga = getGrupoPorId(db, alumno.grupoId);
    if (ga) ga.alumnos = ga.alumnos.filter(id => id !== alumnoId);
  }
  alumno.grupoId = nuevoGrupoId || null;
  if (nuevoGrupoId) {
    const ng = getGrupoPorId(db, nuevoGrupoId);
    if (ng && !ng.alumnos.includes(alumnoId)) ng.alumnos.push(alumnoId);
  }
  return db;
}

function eliminarAlumnoDeDB(db, alumnoId) {
  db.grupos.forEach(g => { g.alumnos = g.alumnos.filter(id => id !== alumnoId); });
  db.clases.forEach(c => { if (c.asistentes) c.asistentes = c.asistentes.filter(id => id !== alumnoId); });
  db.alumnos = db.alumnos.filter(a => a.id !== alumnoId);
  return db;
}

function eliminarGrupoDB(db, grupoId, accion, destinoId = null) {
  const grupo = getGrupoPorId(db, grupoId);
  if (!grupo) return db;
  if (accion === 'mover' && destinoId) {
    const dest = getGrupoPorId(db, destinoId);
    if (dest) {
      grupo.alumnos.forEach(aid => {
        const a = getAlumnoPorId(db, aid);
        if (a) a.grupoId = destinoId;
        if (!dest.alumnos.includes(aid)) dest.alumnos.push(aid);
      });
    }
  } else {
    grupo.alumnos.forEach(aid => {
      const a = getAlumnoPorId(db, aid);
      if (a) a.grupoId = null;
    });
  }
  db.grupos = db.grupos.filter(g => g.id !== grupoId);
  return db;
}

function exportarDatos() {
  const json = JSON.stringify(loadDB(), null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], {type:'application/json'}));
  a.download = `padel_backup_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
}

function importarDatos(jsonStr) {
  try {
    const data = JSON.parse(jsonStr);
    if (!data.alumnos && !data.grupos) return false;
    saveDB({ ...defaultDB, ...data });
    return true;
  } catch(e) { return false; }
}

function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

const AVATAR_COLORES = ['#2ecc71','#3498db','#9b59b6','#e67e22','#e74c3c','#1abc9c','#f39c12','#2980b9'];

function avatarIniciales(nombre) {
  if (!nombre) return { iniciales:'?', color: AVATAR_COLORES[0] };
  const p = nombre.trim().split(/\s+/);
  const iniciales = p.length >= 2 ? (p[0][0]+p[p.length-1][0]).toUpperCase() : nombre.slice(0,2).toUpperCase();
  return { iniciales, color: AVATAR_COLORES[nombre.charCodeAt(0) % AVATAR_COLORES.length] };
}

function showToast(msg, tipo = 'toast-success') {
  const el = document.getElementById('toast');
  if (!el) return;
  clearTimeout(window._toastTimer);
  el.textContent = msg;
  el.className = `show ${tipo}`;
  window._toastTimer = setTimeout(() => { el.className = ''; }, 2800);
}

function confirmar(titulo, subtexto, onConfirm, textoBoton = '🗑️ Eliminar') {
  let modal = document.getElementById('_confirmModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = '_confirmModal';
    modal.className = 'confirm-modal';
    modal.innerHTML = `<div class="confirm-box">
      <div class="confirm-title" id="_confirmTitle"></div>
      <div class="confirm-text"  id="_confirmText"></div>
      <div class="confirm-btns" id="_confirmBtns" style="display:flex;flex-direction:column;gap:8px;"></div>
    </div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', e => { if (e.target === modal) _cerrarConfirm(); });
  }
  document.getElementById('_confirmTitle').textContent = titulo;
  document.getElementById('_confirmText').innerHTML    = subtexto;
  document.getElementById('_confirmBtns').innerHTML    = `
    <button class="btn btn-danger-ghost" id="_confirmOk">${textoBoton}</button>
    <button class="btn btn-secondary" onclick="_cerrarConfirm()">Cancelar</button>`;
  document.getElementById('_confirmOk').onclick = () => { _cerrarConfirm(); onConfirm(); };
  modal.classList.add('open');
}

function _cerrarConfirm() {
  const m = document.getElementById('_confirmModal');
  if (m) m.classList.remove('open');
}
