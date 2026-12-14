'use strict';
const $ = id => document.getElementById(id);
const storageKey = 'libro-vuelo-v9';
const emptyBook = () => ({profile:{name:'',tip:'',ocr:''}, flights:[]});
const fields = [
  ['date','Fecha','date',10], ['min','Duración en minutos','number',0],
  ['place','Lugar de operación','textarea',150], ['aircraft','Marca y modelo','text',100],
  ['category','Categoría UAS','text',60], ['registration','Matrícula','text',60],
  ['day','Aterrizajes de día','number',0], ['night','Aterrizajes de noche','number',0],
  ['activity','Actividad y condiciones','textarea',600], ['notes','Observaciones','textarea',600]
];
function validDate(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(+date) && date.toISOString().slice(0,10) === value && value >= '1900-01-01';
}
const localDate = (date = new Date()) => [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n => String(n).padStart(2,'0')).join('-');
const hm = minutes => `${Math.floor(minutes/60)} h ${String(minutes%60).padStart(2,'0')} min`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const dateLabel = date => date.split('-').reverse().join('/');
const monthLabel = value => new Intl.DateTimeFormat('es-ES',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(value+'-01T12:00:00Z'));
const makeId = () => crypto.randomUUID?.() || String(Date.now())+'-'+Math.random().toString(36).slice(2);
const status = message => { $('status').textContent = message; };
function uasClassification(aircraft, category = '') {
  if (/^vector(?:\s+v2)?$/i.test(aircraft)) return {aircraft:'Vector',category:'V2'};
  if (/^dji\b/i.test(aircraft) || /^(?:multi-?rrotor|multi-?rotor|m1)$/i.test(category)) {
    return {aircraft,category:'M1'};
  }
  return {aircraft,category:/^v2$/i.test(category) ? 'V2' : category};
}
function normalizeFlight(raw) {
  if (!raw || typeof raw !== 'object') throw Error('Hay una fila de vuelo inválida.');
  const flight = {id:String(raw.id ?? makeId()).slice(0,120), review:String(raw.review ?? '').trim().slice(0,300)};
  for (const [key,label,type,max] of fields) {
    const value = raw[key];
    if (type !== 'number') {
      flight[key] = String(value ?? '').trim().slice(0,max);
      continue;
    }
    const number = Number(value ?? (key === 'min' ? NaN : 0));
    if (!Number.isInteger(number) || number < (key === 'min' ? 1 : 0) || number > (key === 'min' ? 1440 : 999)) throw Error('Revisa «'+label+'».');
    flight[key] = number;
  }
  if (!validDate(flight.date)) throw Error('Revisa la fecha del vuelo.');
  Object.assign(flight,uasClassification(flight.aircraft,flight.category));
  return flight;
}
function fromClaude(raw) {
  return normalizeFlight({
    id: 'v8-'+raw.id, date:raw.fecha, min:raw.min, place:raw.lugar, aircraft:raw.dron,
    registration:raw.serie, day:raw.luz === 'Noche' ? 0 : raw.aterrizajes,
    night:raw.luz === 'Noche' ? raw.aterrizajes : 0, activity:[raw.modo,raw.categoria].filter(Boolean).join(' · '), notes:raw.obs
  });
}
function readBackup(raw) {
  if (Array.isArray(raw)) return {profile:{}, flights:raw.map(fromClaude)};
  if (!raw || raw.version !== 1 || !Array.isArray(raw.flights)) throw Error('El archivo no corresponde a una copia del libro de vuelo.');
  const profile = raw.profile || {};
  return {profile:{name:String(profile.name ?? '').slice(0,100),tip:String(profile.tip ?? '').slice(0,40)}, flights:raw.flights.map(normalizeFlight)};
}
let book = emptyBook();
let storageError = false;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) {
    const data = JSON.parse(saved);
    book = {...readBackup(data),profile:{...emptyBook().profile,...data.profile}};
  } else {
    const old = localStorage.getItem('vuelos');
    const initial = document.getElementById('initial-book');
    if (old || initial) {
      const previous = readBackup(JSON.parse(old || initial.textContent));
      const personal = initial ? readBackup(JSON.parse(initial.textContent)) : {profile:{},flights:[]};
      const flights = new Map([...personal.flights,...previous.flights].map(flight=>[flight.id,flight]));
      book = {profile:{...emptyBook().profile,...personal.profile,...previous.profile},flights:[...flights.values()]};
      localStorage.setItem(storageKey,JSON.stringify({version:1,...book}));
    }
  }
} catch {
  storageError = true;
  status('No se pudo abrir el libro guardado. Puedes recuperar una copia desde Ajustes.');
}
function commit(next, recover = false) {
  if (storageError && !recover) throw Error('Importa una copia desde Ajustes para recuperar el almacenamiento.');
  try { localStorage.setItem(storageKey, JSON.stringify({version:1,...next})); }
  catch { throw Error('El dispositivo no pudo guardar los cambios. Comprueba el espacio y los permisos.'); }
  storageError = false;
  book = next;
  render();
}
function aggregate(flights, key) {
  const groups = new Map();
  for (const flight of flights) {
    const label = key(flight);
    const group = groups.get(label) || {label,minutes:0,count:0,day:0,night:0};
    group.minutes += flight.min;
    group.count++;
    group.day += flight.day;
    group.night += flight.night;
    groups.set(label,group);
  }
  return [...groups.values()].sort((a,b)=>b.minutes-a.minutes);
}
const periodName = value => !value ? 'Todos los vuelos' : value.length === 4 ? 'Año '+value : monthLabel(value);
const visibleFlights = () => book.flights.filter(flight=>flight.date.startsWith($('period').value));
function render() {
  $('identity').textContent = [book.profile.name,book.profile.tip && 'TIP '+book.profile.tip].filter(Boolean).join(' · ') || 'Registro personal UAS';
  const period = $('period').value;
  const months = [...new Set(book.flights.map(flight=>flight.date.slice(0,7)))].sort().reverse();
  const years = [...new Set(months.map(month=>month.slice(0,4)))];
  $('period').innerHTML = '<option value="">Todo el historial</option>'+years.map(year=>`<optgroup label="${year}"><option value="${year}">Año ${year}</option>${months.filter(month=>month.startsWith(year)).map(month=>`<option value="${month}">${monthLabel(month)}</option>`).join('')}</optgroup>`).join('');
  $('period').value = [...years,...months].includes(period) ? period : '';
  const flights = visibleFlights();
  const [total] = aggregate(flights,()=> '');
  const {minutes=0, day=0, night=0} = total || {};
  $('time').textContent = hm(minutes);
  $('count').textContent = flights.length;
  $('landings').textContent = day + night;
  $('light').textContent = `${day} día · ${night} noche`;
  const fleet = aggregate(flights,flight=>flight.aircraft || 'Sin aeronave');
  $('fleet').innerHTML = fleet.map(group=>`<div><span>${esc(group.label)}</span><progress aria-label="${esc(group.label)}" max="${minutes}" value="${group.minutes}"></progress><span>${hm(group.minutes)}</span></div>`).join('');
  $('export').disabled = !flights.length;
  const dates = [...flights].sort((a,b)=>b.date.localeCompare(a.date));
  let month = '';
  $('records').innerHTML = dates.map(flight=>{
    const current = flight.date.slice(0,7);
    const heading = month === current ? '' : `<h3 class="month">${monthLabel(current)}</h3>`;
    month = current;
    return heading+`<button class="record" data-id="${esc(flight.id)}"><span><strong>${esc(flight.place || 'Lugar sin indicar')}</strong><small>${esc(flight.aircraft || 'Aeronave sin indicar')}${flight.category ? ' · '+esc(flight.category) : ''}${flight.registration ? ' · '+esc(flight.registration) : ''}</small>${flight.review ? '<em>Pendiente de revisar</em>' : ''}</span><span><b>${hm(flight.min)}</b><time datetime="${flight.date}">${dateLabel(flight.date)}</time></span></button>`;
  }).join('') || '<p class="muted">Todavía no hay vuelos en este periodo.</p>';
}
let draft;
let sourceIndex;
function edit(flight = {}, index = null) {
  const existing = book.flights.some(item=>item.id === flight.id);
  draft = {date:localDate(), day:0, night:0, ...flight};
  sourceIndex = index;
  $('edit-title').textContent = existing ? 'Editar vuelo' : 'Nuevo vuelo';
  $('review-note').textContent = draft.review || '';
  $('remove').hidden = !existing;
  $('dictate').hidden = existing || $('picture').open;
  $('fields').innerHTML = fields.map(([key,label,type,max])=>{
    const input = type === 'textarea'
      ? `<textarea name="${key}" maxlength="${max}" rows="2">${esc(draft[key])}</textarea>`
      : `<input name="${key}" type="${type}" ${max ? 'maxlength="'+max+'"' : 'min="'+(key==='min'?1:0)+'" max="'+(key==='min'?1440:999)+'" step="1"'} ${['date','min'].includes(key)?'required':''} value="${esc(draft[key])}">`;
    return `<label class="${type==='textarea' ? 'wide' : ''} field-${key}">${label}${input}</label>`;
  }).join('')+(draft.review ? '<label class="wide review-check"><input type="checkbox" name="checked"> He comprobado los datos pendientes</label>' : '');
  const form = $('flight-form').elements;
  function updateCategory() {
    const classification = uasClassification(form.aircraft.value.trim());
    if (classification.category) {
      form.aircraft.value = classification.aircraft;
      form.category.value = classification.category;
    }
  }
  form.aircraft.onchange = updateCategory;
  updateCategory();
  const reference = $('photo-reference');
  reference.hidden = !$('picture').open;
  reference.open = false;
  if (reference.hidden) $('editor-photo').removeAttribute('src');
  else $('editor-photo').src = photoUrl;
  $('editor').showModal();
}
$('flight-form').onsubmit = event => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.target));
  const error = $('review-note');
  try {
    const flight = normalizeFlight({...draft,...values,review:values.checked ? '' : draft.review});
    const found = book.flights.some(item=>item.id === flight.id);
    commit({...book,flights:found ? book.flights.map(item=>item.id === flight.id ? flight : item) : [...book.flights,flight]});
    if (sourceIndex !== null) { photoQueue.splice(sourceIndex,1); renderQueue(); }
    $('editor').close();
    if (!flight.date.startsWith($('period').value)) { $('period').value = flight.date.slice(0,7); render(); }
    status('Vuelo guardado.');
  } catch (problem) { error.textContent = problem.message; }
};
$('remove').onclick = () => {
  if (!confirm('¿Eliminar este vuelo del historial?')) return;
  try {
    commit({...book,flights:book.flights.filter(flight=>flight.id !== draft.id)});
    $('editor').close();
    status('Vuelo eliminado.');
  } catch (problem) { $('review-note').textContent = problem.message; }
};
document.querySelectorAll('[data-close]').forEach(button=>{button.onclick=() => $(button.dataset.close).close();});
$('new').onclick = () => edit();
$('period').onchange = render;
$('records').onclick = event => {
  const button = event.target.closest('[data-id]');
  if (button) edit(book.flights.find(flight=>flight.id===button.dataset.id));
};
let activeSpeech;
const keyboardFallback = 'Dicta el vuelo completo en «Texto del vuelo» con el micrófono del teclado, o escríbelo. Después pulsa «Rellenar ficha».';
function voiceState(message, listening = false, retry = false) {
  $('voice-status').textContent = message;
  $('voice-stop').hidden = !listening;
  $('voice-retry').hidden = !retry;
  $('spoken').readOnly = listening;
  $('preview-voice').disabled = listening;
}
function startSpeech() {
  if (activeSpeech) return;
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    voiceState('El navegador no ofrece dictado directo. '+keyboardFallback);
    return;
  }
  try {
    const recognition = new Recognition();
    recognition.lang = 'es-ES';
    recognition.interimResults = true;
    let failed = false;
    let receivedSpeech = false;
    activeSpeech = recognition;
    voiceState('Activando el micrófono…',true);
    recognition.onstart = () => {
      if (activeSpeech === recognition) voiceState('Escuchando… Describe el vuelo en una frase.',true);
    };
    recognition.onresult = event => {
      if (activeSpeech !== recognition) return;
      const segments = Array.from(event.results, result => result[0].transcript);
      if (segments.length) {
        $('spoken').value = segments.join(' ').trim();
        receivedSpeech = !!$('spoken').value;
      }
    };
    recognition.onerror = event => {
      if (activeSpeech !== recognition) return;
      failed = true;
      const reason = event.error === 'not-allowed'
        ? 'No se ha concedido acceso al micrófono.'
        : event.error === 'no-speech' ? 'No se ha detectado voz.' : 'No se pudo completar el dictado directo.';
      voiceState(reason+' '+keyboardFallback);
    };
    recognition.onend = () => {
      if (activeSpeech !== recognition) return;
      activeSpeech = undefined;
      if (failed) {
        $('voice-retry').hidden = false;
      } else if (receivedSpeech) {
        fillVoiceDraft($('spoken').value.trim());
      } else {
        voiceState('No se ha detectado voz. '+keyboardFallback,false,true);
      }
    };
    recognition.start();
  } catch {
    activeSpeech = undefined;
    voiceState('El navegador no pudo activar el micrófono. '+keyboardFallback,false,true);
  }
}
$('dictate').onclick = () => {
  $('spoken').value = '';
  $('voice').showModal();
  startSpeech();
};
$('voice-retry').onclick = startSpeech;
$('voice-stop').onclick = () => {
  if (!activeSpeech) return;
  try { activeSpeech.stop(); }
  catch {
    activeSpeech = undefined;
    voiceState('No se pudo terminar el dictado. '+keyboardFallback,false,true);
  }
};
$('voice').addEventListener('close', () => {
  const recognition = activeSpeech;
  activeSpeech = undefined;
  if (recognition) recognition.abort();
});
const voiceNumbers = {
  cero:0,un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,
  diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,
  dieciocho:18,diecinueve:19,veinte:20,veintiun:21,veintiuno:21,veintiuna:21,
  veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,
  veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60
};
function parseVoice(text) {
  const draft = {};
  const folded = text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const number = new RegExp('\\b('+Object.keys(voiceNumbers).join('|')+')(?: y (un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?\\b','g');
  const spoken = folded.replace(number, (whole, base, units) =>
    units && voiceNumbers[base] < 30 ? whole : String(voiceNumbers[base]+(voiceNumbers[units] || 0)));
  const numeric = spoken.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4}|\d{2})\b/);
  const months = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
  const named = spoken.match(new RegExp('\\b(\\d{1,2}) de ('+months.join('|')+')(?: de(?:l)? (\\d{4}))?'));
  const now = new Date();
  if (numeric || named) {
    const [,day,month,year] = numeric || named;
    const yyyy = year?.length === 2 ? '20'+year : year || now.getFullYear();
    const mm = numeric ? month : String(months.indexOf(month)+1);
    const date = `${yyyy}-${mm.padStart(2,'0')}-${day.padStart(2,'0')}`;
    if (validDate(date)) draft.date = date;
  } else if (/\b(hoy|ayer|anteayer)\b/.test(spoken)) {
    now.setDate(now.getDate() - (/\banteayer\b/.test(spoken) ? 2 : /\bayer\b/.test(spoken) ? 1 : 0));
    draft.date = localDate(now);
  }
  const hours = +(spoken.match(/(\d+)\s*horas?\b/)?.[1] || 0);
  const minutes = +(spoken.match(/(\d+)\s*min(?:uto)?s?\b/)?.[1] || 0);
  const duration = hours*60+minutes+(/\bmedia hora\b|horas? y media\b/.test(spoken) ? 30 : 0);
  if (duration > 0 && duration <= 1440) draft.min = duration;
  const capture = regex => text.match(regex)?.[1]?.trim().replace(/[.。;]+$/,'');
  draft.place = capture(/\b(?:en|lugar\s*[:：]?)\s+(.+?)(?=\s+con\b|\s+durante\b|\s+(?:marca|modelo|matr[ií]cula|duraci[oó]n|actividad|observaciones)\b|[,;]|$)/i);
  if (/^saint[- ]louis(?:\s+senegal)?$/i.test(draft.place || '') && /\bsenegal\b/.test(folded)) draft.place = 'Saint-Louis (Senegal)';
  const matrice = spoken.match(/\bmatrice\s*4\s*(t\s*d|t)\b/);
  const mavic = spoken.match(/\bmavic\s*3\s*t\b/);
  if (matrice) draft.aircraft = 'DJI Matrice 4'+matrice[1].replace(/\s/g,'').toUpperCase();
  else if (mavic) draft.aircraft = 'DJI Mavic 3T';
  else if (/\bvector\b/.test(spoken)) draft.aircraft = 'Vector';
  else draft.aircraft = capture(/\b(?:con\s+(?:el\s+|un\s+)?|modelo\s*[:：]?\s+)(.+?)(?=,|;|\s+durante\b|\s+(?:matr[ií]cula|duraci[oó]n|actividad|observaciones)\b|\s+\d+\s+(?:min|hora)|$)/i);
  const registration = spoken.match(/\bmatricula\s*:?\s*([a-z](?:[ -]*[a-z]){0,2}[ -]*\d(?:[ -]*\d){1,5}[ -]*[a-z](?:[ -]*[a-z]){0,2})\b/);
  if (registration) draft.registration = registration[1].replace(/[ -]/g,'').toUpperCase();
  for (const match of spoken.matchAll(/(\d+)\s+(?:aterrizajes?\s+)?(?:de\s+)?(dia|noche|diurn[oa]s?|nocturn[oa]s?)\b/g)) {
    if (!/aterriz/.test(match[0]) && !/nocturn|diurn/.test(match[2])) continue;
    const field = /^(dia|diurn)/.test(match[2]) ? 'day' : 'night';
    draft[field] = (draft[field] || 0)+Number(match[1]);
  }
  draft.activity = capture(/\bactividad\s*[:：]?\s+(.+?)(?=\s*[,;.]*\s*(?:observaciones|sin observaciones)\b|$)/i);
  if (/\bsin observaciones\b/.test(folded)) draft.notes = '';
  else draft.notes = capture(/\bobservaciones\s*[:：]?\s+(.+)$/i);
  return Object.fromEntries(Object.entries(draft).filter(([,value])=>value !== undefined));
}
function fillVoiceDraft(text) {
  const current = Object.fromEntries(new FormData($('flight-form')));
  const parsed = parseVoice(text);
  const missing = [['date','fecha'],['place','lugar'],['aircraft','modelo'],['min','duración']]
    .filter(([field])=>parsed[field] === undefined).map(([,label])=>label);
  if (parsed.day === undefined && parsed.night === undefined) missing.push('aterrizajes');
  const review = missing.length
    ? 'Revisa el dictado. Pendiente de comprobar: '+missing.join(', ')+'.'
    : 'Revisa los datos del dictado antes de guardar.';
  $('voice').close();
  $('editor').close();
  edit({...draft,...current,...parsed,review});
}
$('preview-voice').onclick = () => {
  const text = $('spoken').value.trim();
  if (text) fillVoiceDraft(text);
  else $('spoken').focus();
};
async function download(name, contents, type, share = false) {
  const file = new File([contents],name,{type});
  if (share && navigator.canShare?.({files:[file]})) {
    try { await navigator.share({files:[file]}); return; }
    catch (problem) { if (problem.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement('a'), {href:url,download:name});
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('export').onclick = async () => {
  try {
    const value = $('period').value;
    await download('libro-vuelo-'+(value || 'historial')+'.pdf',crearPDF(visibleFlights(),book.profile,periodName(value)),'application/pdf',true);
  } catch { status('No se pudo generar el PDF.'); }
};
$('settings').onclick = () => {
  for (const key of ['name','tip','ocr']) $('profile-form').elements[key].value = book.profile[key] || '';
  $('settings-status').textContent = '';
  $('preferences').showModal();
};
$('profile-form').onsubmit = event => {
  event.preventDefault();
  const profile = Object.fromEntries(new FormData(event.target));
  try {
    if (profile.ocr && new URL(profile.ocr).protocol !== 'https:') throw Error('Usa una URL HTTPS para el lector de fotos.');
    commit({...book,profile});
    $('preferences').close();
    status('Ajustes guardados.');
  } catch (problem) { $('settings-status').textContent = problem.message; }
};
$('backup').onclick = () => {
  const {name,tip} = book.profile;
  download('copia-libro-vuelo-'+localDate()+'.json',JSON.stringify({version:1,profile:{name,tip},flights:book.flights},null,2),'application/json',true);
};
$('restore').onclick = () => $('backup-file').click();
$('backup-file').onchange = async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    if (file.size > 10_000_000) throw Error('La copia supera el tamaño admitido.');
    const incoming = readBackup(JSON.parse(await file.text()));
    const merged = new Map(book.flights.map(flight=>[flight.id,flight]));
    const before = merged.size;
    for (const flight of incoming.flights) if (!merged.has(flight.id)) merged.set(flight.id,flight);
    const profile = {...book.profile};
    for (const key of ['name','tip']) if (incoming.profile[key] && !profile[key]) profile[key] = incoming.profile[key];
    commit({profile,flights:[...merged.values()]},true);
    $('preferences').close();
    status(`${merged.size-before} vuelos importados. Los registros existentes se han conservado.`);
  } catch (problem) { $('settings-status').textContent = problem instanceof SyntaxError ? 'No se pudo leer el JSON.' : problem.message; }
};
let photoFile;
let photoUrl;
let photoQueue = [];
function renderQueue() {
  $('queue').innerHTML = photoQueue.map((flight,index)=>`<button data-row="${index}">${esc(flight.date || 'Sin fecha')} · ${esc(flight.place || 'Sin lugar')} · ${esc(flight.min || '?')} min</button>`).join('');
}
$('upload').onclick = () => $('photo').click();
$('photo').onchange = event => {
  [photoFile] = event.target.files;
  event.target.value = '';
  if (!photoFile) return;
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = URL.createObjectURL(photoFile);
  $('preview').src = photoUrl;
  photoQueue = [];
  renderQueue();
  $('photo-status').textContent = book.profile.ocr ? 'Puedes leer la foto y revisar cada fila antes de guardarla.' : 'Puedes copiar los datos de la foto a mano. La lectura automática requiere configurar un lector en Ajustes.';
  $('scan').hidden = !book.profile.ocr;
  $('picture').showModal();
};
$('picture').addEventListener('close', () => {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  $('preview').removeAttribute('src');
});
$('photo-manual').onclick = () => edit({date:'',review:'Comprueba esta fila con la foto.'});
$('queue').onclick = event => {
  const button = event.target.closest('[data-row]');
  if (button) edit(photoQueue[button.dataset.row],Number(button.dataset.row));
};
async function imageData() {
  const image = new Image();
  image.src = photoUrl;
  await image.decode();
  const scale = Math.min(1,2400/Math.max(image.width,image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1,Math.round(image.width*scale));
  canvas.height = Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/jpeg',.9).split(',')[1];
}
$('scan').onclick = async () => {
  if (!confirm('¿Enviar esta foto al lector configurado? Revisa que puedas compartir su contenido.')) return;
  const output = $('photo-status');
  $('scan').disabled = true;
  output.textContent = 'Leyendo foto…';
  const current = photoUrl;
  try {
    const image = await imageData();
    const headers = {'Content-Type':'application/json'};
    const token = prompt('Código de acceso al lector');
    if (!token) { output.textContent = 'Lectura cancelada.'; return; }
    headers.Authorization = 'Bearer '+token.trim();
    const response = await fetch(book.profile.ocr,{method:'POST',headers,body:JSON.stringify({image}),signal:AbortSignal.timeout(90000)});
    if (!response.ok) throw Error('El lector devolvió un error ('+response.status+').');
    const incoming = await response.json();
    if (!Array.isArray(incoming) || incoming.length>100 || !incoming.every(row=>row && typeof row==='object')) throw Error('El lector devolvió un formato inesperado.');
    if (current !== photoUrl || !$('picture').open) return;
    photoQueue = incoming.map(row=>({date:'',...row,id:makeId(),review:['Comprueba todos los campos y si la fila ya existe.',row.review].filter(Boolean).join(' ')}));
    renderQueue();
    output.textContent = photoQueue.length ? `${photoQueue.length} filas detectadas. Abre cada fila para comprobarla y guardarla.` : 'No se encontraron vuelos en esta foto.';
  } catch (problem) { if (current === photoUrl) output.textContent = 'No se pudo leer la foto. '+problem.message; }
  finally { $('scan').disabled = false; }
};
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:' && !document.getElementById('initial-book')) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{});
}
