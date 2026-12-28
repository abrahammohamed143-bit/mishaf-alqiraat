'use strict';
/* مصحف القراءات العشر — تطبيق ساكن، يعمل بلا إنترنت بعد أول تحميل.
   كل نص قرآني أو قراءة أو تفسير أو إعراب أو متشابه هنا مأخوذ كما هو من مصدره المنشور،
   ولا يُولَّد نص ولا يُعاد كتابته. */

const $ = (s) => document.querySelector(s);
const appEl = $('#app');
const titleEl = $('#title');
const backBtn = $('#backBtn');

const S = {
  catalog: null,
  tab: 'home',
  riwaya: null,       // {key, name, qiraa, rawis, hasText}
  surah: null,
  stack: [],
  quran: {},          // key -> data
  cache: {},          // url -> json
};

const LS = {
  get(k, d) { try { const v = localStorage.getItem('mishaf:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mishaf:' + k, JSON.stringify(v)); } catch (e) {} },
};

async function getJSON(url) {
  if (S.cache[url]) return S.cache[url];
  const r = await fetch(url, { cache: 'force-cache' });
  if (!r.ok) throw new Error('تعذّر تحميل ' + url);
  const j = await r.json();
  S.cache[url] = j;
  return j;
}

/* ============================ مواقيت الصلاة ============================ */
const DEG = Math.PI / 180;
const dsin = (d) => Math.sin(d * DEG), dcos = (d) => Math.cos(d * DEG), dtan = (d) => Math.tan(d * DEG);
const dasin = (x) => Math.asin(x) / DEG, dacos = (x) => Math.acos(x) / DEG;
const datan2 = (y, x) => Math.atan2(y, x) / DEG, dacot = (x) => Math.atan(1 / x) / DEG;
const fixAngle = (a) => { a = a - 360 * Math.floor(a / 360); return a < 0 ? a + 360 : a; };
const fixHour = (a) => { a = a - 24 * Math.floor(a / 24); return a < 0 ? a + 24 : a; };

function julian(y, m, d) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}
function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * dsin(g) + 0.020 * dsin(2 * g));
  const e = 23.439 - 0.00000036 * D;
  const RA = datan2(dcos(e) * dsin(L), dcos(L)) / 15;
  return { decl: dasin(dsin(e) * dsin(L)), eqt: q / 15 - fixHour(RA) };
}
function midDay(jd, t) { return fixHour(12 - sunPosition(jd + t).eqt); }
function sunAngleTime(jd, lat, angle, t, dir) {
  const decl = sunPosition(jd + t).decl, noon = midDay(jd, t);
  const v = (-dsin(angle) - dsin(decl) * dsin(lat)) / (dcos(decl) * dcos(lat));
  if (v > 1 || v < -1) return NaN;
  const dt = dacos(v) / 15;
  return noon + (dir === 'ccw' ? -dt : dt);
}
function asrTime(jd, lat, factor, t) {
  const decl = sunPosition(jd + t).decl;
  return sunAngleTime(jd, lat, -dacot(factor + dtan(Math.abs(lat - decl))), t, 'cw');
}

const METHODS = {
  egypt:     { name: 'الهيئة المصرية العامة للمساحة', fajr: 19.5, isha: 17.5 },
  makkah:    { name: 'أم القرى (مكة المكرمة)', fajr: 18.5, ishaMin: 90 },
  mwl:       { name: 'رابطة العالم الإسلامي', fajr: 18, isha: 17 },
  isna:      { name: 'أمريكا الشمالية (ISNA)', fajr: 15, isha: 15 },
  karachi:   { name: 'جامعة العلوم الإسلامية بكراتشي', fajr: 18, isha: 18 },
  dubai:     { name: 'الإمارات', fajr: 18.2, isha: 18.2 },
  kuwait:    { name: 'الكويت', fajr: 18, isha: 17.5 },
  qatar:     { name: 'قطر', fajr: 18, ishaMin: 90 },
  singapore: { name: 'سنغافورة', fajr: 20, isha: 18 },
  turkey:    { name: 'تركيا (ديانت)', fajr: 18, isha: 17 },
  morocco:   { name: 'المغرب', fajr: 19, isha: 17 },
  tunisia:   { name: 'تونس', fajr: 18, isha: 18 },
  algeria:   { name: 'الجزائر', fajr: 18, isha: 17 },
  jordan:    { name: 'الأردن', fajr: 18, isha: 18 },
  tehran:    { name: 'طهران', fajr: 17.7, isha: 14 },
};

const COUNTRIES = [
  { c: 'مصر', m: 'egypt' }, { c: 'السعودية', m: 'makkah' }, { c: 'الإمارات', m: 'dubai' },
  { c: 'الكويت', m: 'kuwait' }, { c: 'قطر', m: 'qatar' }, { c: 'البحرين', m: 'makkah' },
  { c: 'عُمان', m: 'makkah' }, { c: 'الأردن', m: 'jordan' }, { c: 'فلسطين', m: 'jordan' },
  { c: 'سوريا', m: 'mwl' }, { c: 'لبنان', m: 'mwl' }, { c: 'العراق', m: 'mwl' },
  { c: 'السودان', m: 'egypt' }, { c: 'ليبيا', m: 'mwl' }, { c: 'تونس', m: 'tunisia' },
  { c: 'الجزائر', m: 'algeria' }, { c: 'المغرب', m: 'morocco' }, { c: 'موريتانيا', m: 'mwl' },
  { c: 'اليمن', m: 'makkah' }, { c: 'تركيا', m: 'turkey' }, { c: 'باكستان', m: 'karachi' },
  { c: 'الهند', m: 'karachi' }, { c: 'إندونيسيا', m: 'singapore' }, { c: 'ماليزيا', m: 'singapore' },
  { c: 'نيجيريا', m: 'mwl' }, { c: 'الصومال', m: 'mwl' }, { c: 'بريطانيا', m: 'mwl' },
  { c: 'ألمانيا', m: 'mwl' }, { c: 'فرنسا', m: 'mwl' }, { c: 'أمريكا', m: 'isna' },
  { c: 'كندا', m: 'isna' }, { c: 'أستراليا', m: 'mwl' },
];

const CITIES = [
  ['مصر', 'القاهرة', 30.0444, 31.2357], ['مصر', 'الجيزة', 30.0131, 31.2089],
  ['مصر', 'الإسكندرية', 31.2001, 29.9187], ['مصر', 'السويس', 29.9668, 32.5498],
  ['مصر', 'بورسعيد', 31.2653, 32.3019], ['مصر', 'الإسماعيلية', 30.5965, 32.2715],
  ['مصر', 'المنصورة', 31.0409, 31.3785], ['مصر', 'طنطا', 30.7865, 31.0004],
  ['مصر', 'الزقازيق', 30.5877, 31.5020], ['مصر', 'دمنهور', 31.0341, 30.4682],
  ['مصر', 'كفر الشيخ', 31.1107, 30.9388], ['مصر', 'بنها', 30.4667, 31.1833],
  ['مصر', 'الفيوم', 29.3084, 30.8428], ['مصر', 'بني سويف', 29.0744, 31.0979],
  ['مصر', 'المنيا', 28.1099, 30.7503], ['مصر', 'أسيوط', 27.1809, 31.1837],
  ['مصر', 'سوهاج', 26.5591, 31.6957], ['مصر', 'قنا', 26.1642, 32.7261],
  ['مصر', 'الأقصر', 25.6872, 32.6396], ['مصر', 'أسوان', 24.0889, 32.8998],
  ['مصر', 'الغردقة', 27.2579, 33.8116], ['مصر', 'شرم الشيخ', 27.9158, 34.3300],
  ['مصر', 'العريش', 31.1316, 33.7984], ['مصر', 'مرسى مطروح', 31.3543, 27.2373],
  ['مصر', 'دمياط', 31.4165, 31.8133], ['مصر', 'مدينة السادس من أكتوبر', 29.9285, 30.9188],
  ['مصر', 'القاهرة الجديدة', 30.0086, 31.4913], ['مصر', 'العين السخنة', 29.6000, 32.3300],
  ['السعودية', 'مكة المكرمة', 21.4225, 39.8262], ['السعودية', 'المدينة المنورة', 24.4672, 39.6111],
  ['السعودية', 'الرياض', 24.7136, 46.6753], ['السعودية', 'جدة', 21.4858, 39.1925],
  ['السعودية', 'الدمام', 26.4207, 50.0888], ['الإمارات', 'دبي', 25.2048, 55.2708],
  ['الإمارات', 'أبو ظبي', 24.4539, 54.3773], ['الكويت', 'مدينة الكويت', 29.3759, 47.9774],
  ['قطر', 'الدوحة', 25.2854, 51.5310], ['البحرين', 'المنامة', 26.2285, 50.5860],
  ['عُمان', 'مسقط', 23.5880, 58.3829], ['الأردن', 'عمّان', 31.9539, 35.9106],
  ['فلسطين', 'القدس', 31.7683, 35.2137], ['فلسطين', 'غزة', 31.5017, 34.4668],
  ['سوريا', 'دمشق', 33.5138, 36.2765], ['لبنان', 'بيروت', 33.8938, 35.5018],
  ['العراق', 'بغداد', 33.3152, 44.3661], ['السودان', 'الخرطوم', 15.5007, 32.5599],
  ['ليبيا', 'طرابلس', 32.8872, 13.1913], ['تونس', 'تونس', 36.8065, 10.1815],
  ['الجزائر', 'الجزائر', 36.7538, 3.0588], ['المغرب', 'الدار البيضاء', 33.5731, -7.5898],
  ['المغرب', 'الرباط', 34.0209, -6.8416], ['اليمن', 'صنعاء', 15.3694, 44.1910],
  ['تركيا', 'إستنبول', 41.0082, 28.9784], ['باكستان', 'كراتشي', 24.8607, 67.0011],
  ['الهند', 'دلهي', 28.6139, 77.2090], ['إندونيسيا', 'جاكرتا', -6.2088, 106.8456],
  ['ماليزيا', 'كوالالمبور', 3.1390, 101.6869], ['بريطانيا', 'لندن', 51.5074, -0.1278],
  ['ألمانيا', 'برلين', 52.5200, 13.4050], ['فرنسا', 'باريس', 48.8566, 2.3522],
  ['أمريكا', 'نيويورك', 40.7128, -74.0060], ['كندا', 'تورونتو', 43.6532, -79.3832],
  ['أستراليا', 'سيدني', -33.8688, 151.2093],
];

function computeTimes(date, lat, lng, tzHours, methodKey, asrHanafi, adjust) {
  const p = METHODS[methodKey] || METHODS.egypt;
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const factor = asrHanafi ? 2 : 1;
  let t = { fajr: 5 / 24, sunrise: 6 / 24, dhuhr: 12 / 24, asr: 13 / 24, maghrib: 18 / 24, isha: 18 / 24 };
  for (let i = 0; i < 3; i++) {
    t.fajr = sunAngleTime(jd, lat, p.fajr, t.fajr, 'ccw') / 24;
    t.sunrise = sunAngleTime(jd, lat, 0.833, t.sunrise, 'ccw') / 24;
    t.dhuhr = midDay(jd, t.dhuhr) / 24;
    t.asr = asrTime(jd, lat, factor, t.asr) / 24;
    const sunset = sunAngleTime(jd, lat, 0.833, t.maghrib, 'cw') / 24;
    t.maghrib = sunset;
    t.isha = p.ishaMin ? sunset + p.ishaMin / 1440 : sunAngleTime(jd, lat, p.isha, t.isha, 'cw') / 24;
  }
  const out = {};
  for (const k of Object.keys(t)) {
    let h = t[k] * 24 + tzHours - lng / 15;
    h = fixHour(h) + ((adjust && adjust[k]) || 0) / 60;
    h = fixHour(h);
    out[k] = { h: Math.floor(h), m: Math.round((h - Math.floor(h)) * 60) };
    if (out[k].m === 60) { out[k].m = 0; out[k].h = (out[k].h + 1) % 24; }
  }
  return out;
}

const PRAYER_NAMES = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };

function prayerSettings() {
  return LS.get('prayer', {
    mode: 'city', country: 'مصر', city: 'السويس', lat: 29.9668, lng: 32.5498,
    method: 'egypt', methodManual: false, asrHanafi: false,
    adjust: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
  });
}
function tzOffset() { return -new Date().getTimezoneOffset() / 60; }
function todayTimes(st) {
  return computeTimes(new Date(), st.lat, st.lng, tzOffset(), st.method, st.asrHanafi, st.adjust);
}
function nextPrayer(times) {
  const now = new Date(); const mins = now.getHours() * 60 + now.getMinutes();
  const order = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (const k of order) {
    const t = times[k]; const m = t.h * 60 + t.m;
    if (m > mins) return { key: k, mins: m - mins };
  }
  const f = times.fajr; return { key: 'fajr', mins: 24 * 60 - mins + f.h * 60 + f.m };
}
function fmtTime(t) {
  const h12 = ((t.h + 11) % 12) + 1;
  return h12 + ':' + String(t.m).padStart(2, '0') + ' ' + (t.h < 12 ? 'ص' : 'م');
}
function fmtDur(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  return (h ? h + ' س ' : '') + m + ' د';
}

/* ============================ التاريخ الهجري ============================ */
function hijriDate() {
  try {
    return new Intl.DateTimeFormat('ar-EG-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
  } catch (e) { return ''; }
}
function gregDate() {
  try { return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date()); } catch (e) { return ''; }
}


/* ============================ الصوت ============================ */

/* ===== أيقونات مرسومة داخل الصفحة (SVG) — لا تعتمد على أي خط في الجهاز ===== */
const ICON_PATHS = {
  home: 'M3.2 11 12 3.4 20.8 11M5.6 9.6V20h12.8V9.6',
  book: 'M12 5.6C10 4.4 7.4 4.1 4.2 4.1v14.2c3.2 0 5.8.3 7.8 1.5 2-1.2 4.6-1.5 7.8-1.5V4.1c-3.2 0-5.8.3-7.8 1.5zM12 5.6v14.2',
  moon: 'M15.4 3.2a9 9 0 1 0 5.4 12.4A7.6 7.6 0 0 1 15.4 3.2z',
  dhikr: 'M12 3.4l2.3 5.1 5.5.6-4.1 3.7 1.1 5.4L12 15.6l-4.8 2.6 1.1-5.4-4.1-3.7 5.5-.6z',
  tasbih: 'M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8zM12 10.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z',
  kaaba: 'M12 2.8 20 7v10l-8 4.2L4 17V7zM4 7l8 4.2L20 7M12 11.2v10',
  note: 'M4.5 19.5l1-4 9.6-9.6 3 3-9.6 9.6zM13.6 6.4l3 3',
  play: 'M8 5.2l11 6.8-11 6.8z',
  pause: 'M7.4 5h3.4v14H7.4zM13.2 5h3.4v14h-3.4z',
  stop: 'M6.4 6.4h11.2v11.2H6.4z',
  rec: 'M12 7.4a4.6 4.6 0 1 0 0 9.2 4.6 4.6 0 0 0 0-9.2z',
  close: 'M6.4 6.4l11.2 11.2M17.6 6.4L6.4 17.6',
  info: 'M12 3.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8zM12 10.8v5.2M12 7.9v.1',
  chevronRight: 'M9.5 5.5 16 12l-6.5 6.5',
  chevronLeft: 'M14.5 5.5 8 12l6.5 6.5',
  headphones: 'M4.5 14.5v-2a7.5 7.5 0 0 1 15 0v2M4.5 14.5h2.6v5H5.6a1.1 1.1 0 0 1-1.1-1.1zM19.5 14.5h-2.6v5h1.5a1.1 1.1 0 0 0 1.1-1.1z',
  bookOpen: 'M12 5.6C10 4.4 7.4 4.1 4.2 4.1v14.2c3.2 0 5.8.3 7.8 1.5 2-1.2 4.6-1.5 7.8-1.5V4.1c-3.2 0-5.8.3-7.8 1.5zM12 5.6v14.2',
  mic: 'M12 3.4a2.9 2.9 0 0 1 2.9 2.9v4.6a2.9 2.9 0 0 1-5.8 0V6.3A2.9 2.9 0 0 1 12 3.4zM6.8 11.4a5.2 5.2 0 0 0 10.4 0M12 16.6V20',
  compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.9 8.1 13.5 13.5 8.1 15.9 10.5 10.5z',
  list: 'M5 6.6h14M5 12h14M5 17.4h14',
  bookmark: 'M7 4.2h10v15.6L12 16l-5 3.8z',
  gear: 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM12 3.4v2M12 18.6v2M4.6 12h2M17.4 12h2M6.7 6.7l1.4 1.4M15.9 15.9l1.4 1.4M17.3 6.7l-1.4 1.4M8.1 15.9l-1.4 1.4',
};
const ICON_FILLED = { play: 1, pause: 1, stop: 1, rec: 1 };
function icon(name, size) {
  const d = ICON_PATHS[name];
  if (!d) return '';
  const n = size || 18;
  const filled = ICON_FILLED[name];
  return '<svg viewBox="0 0 24 24" width="' + n + '" height="' + n + '" aria-hidden="true" fill="' + (filled ? 'currentColor' : 'none') +
    '" stroke="' + (filled ? 'none' : 'currentColor') + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
}

const A = new Audio();
A.preload = 'none';
let audioState = { riwaya: null, surah: null, mode: 'surah', ayah: 1, reciter: null, playing: false, single: false };
let audioTick = null;
let loadedKey = null; // riwaya:surah:mode:ayah للمقطع المحمّل فعلاً

function pad3(n) { return String(n).padStart(3, '0'); }
function recitersFor(label) {
  const list = (S.audio || {})[label] || [];
  // قارئ الآيات أولًا دائمًا، عشان زر تلاوة الآية يشتغل من غير ما يختار حاجة
  return list.filter((r) => r.perSurah || r.perAyah)
    .slice().sort((a, b) => (b.perAyah ? 1 : 0) - (a.perAyah ? 1 : 0));
}
function verseReciters(label) {
  return recitersFor(label).filter((r) => r.perAyah);
}
function chosenReciter(label) {
  const list = recitersFor(label);
  if (!list.length) return null;
  const saved = LS.get('reciter:' + label, null);
  return list.find((r) => r.reciter === saved) || list.find((r) => r.perAyah) || list[0];
}
function audioUrl(rec, mode, s, a) {
  const base = rec.server.replace(/\/+$/, '');
  return mode === 'ayah' ? base + '/' + pad3(s) + pad3(a) + '.mp3' : base + '/' + pad3(s) + '.mp3';
}
function online() { return navigator.onLine !== false; }
function posKey() { return 'pos:' + audioState.riwaya + ':' + audioState.surah; }
function savePos() {
  if (audioState.single) return; // تشغيل آية واحدة لا يُسجَّل كموضع متابعة
  if (!audioState.riwaya || !audioState.surah) return;
  LS.set(posKey(), { mode: audioState.mode, ayah: audioState.ayah, time: A.currentTime || 0, reciter: audioState.reciter && audioState.reciter.reciter });
}
function loadPos(riwaya, surah) {
  return LS.get('pos:' + riwaya + ':' + surah, null);
}

function stopAudio() {
  try { A.pause(); } catch (e) {}
  A.removeAttribute('src'); A.load();
  loadedKey = null;
  audioState.playing = false;
  audioState.single = false;
  clearInterval(audioTick); audioTick = null;
  document.querySelectorAll('.ayah.playing').forEach((x) => x.classList.remove('playing'));
  updatePlayerBar();
}

function playAt(riwayaLabel, surah, ayah, mode, reciter, opts) {
  if (!online()) { showToast('التلاوة تحتاج اتصالًا بالإنترنت. النص والتفسير يعملان بلا نت.'); return; }
  const rec = reciter || chosenReciter(riwayaLabel);
  if (!rec) { showToast('لا يوجد تسجيل موثّق لهذه الرواية.'); return; }
  const single = !!(opts && opts.single);
  if (mode === 'ayah' && !rec.perAyah) mode = 'surah';
  if (mode === 'surah' && !rec.perSurah) mode = 'ayah';
  audioState = Object.assign(audioState, { riwaya: riwayaLabel, surah, ayah, mode, reciter: rec, single: single && mode === 'ayah' });
  const url = audioUrl(rec, mode, surah, ayah);
  // تصفير حقيقي للعنصر قبل تحميل مقطع آخر: لو تركنا الموضع القديم ظهر «الموضع أكبر من المدة»
  try { A.pause(); } catch (e) {}
  A.removeAttribute('src'); A.load();
  loadedKey = riwayaLabel + ':' + surah + ':' + mode + ':' + (mode === 'ayah' ? ayah : 0);
  A.src = url;
  A.play().then(() => { audioState.playing = true; updatePlayerBar(); }).catch(() => showToast('تعذّر تشغيل التلاوة.'));
  if (!audioTick) audioTick = setInterval(updatePlayerBar, 500);
  highlightAyah();
  LS.set('reciter:' + riwayaLabel, rec.reciter);
}
function playVerse(riwayaLabel, surah, ayah) {
  const rec = chosenReciter(riwayaLabel);
  if (!rec) { showToast('لا يوجد تسجيل موثّق لهذه الرواية.'); return; }
  if (!rec.perAyah) {
    // ما نبدأش السورة من أولها بدل الآية: نقولها صريحة ونعرض البديلين
    const alt = verseReciters(riwayaLabel).filter((r) => r.reciter !== rec.reciter)[0];
    const msg = alt
      ? ('القارئ الحالي (' + rec.reciter + ') متاح سورة كاملة فقط، فلا يمكن تشغيل الآية وحدها. في هذه الرواية قارئ متاح آية آية.')
      : ('لا يوجد في هذه الرواية أي قارئ متاح آية آية، فتشغيل الآية وحدها غير ممكن. يمكنك تشغيل السورة كاملة.');
    showToast(msg);
    const bar = document.getElementById('player');
    if (bar) {
      let n = bar.querySelector('[data-p="vehnote"]');
      if (!n) { n = document.createElement('div'); n.setAttribute('data-p', 'vehnote'); n.className = 'note'; n.style.marginTop = '8px'; bar.appendChild(n); }
      n.innerHTML = msg
        + (alt ? ' <button class="primary" id="play-alt" style="font-size:.78rem;padding:4px 10px">' + icon('play', 14) + ' الآية ' + ayah + ' بصوت ' + alt.reciter + '</button>' : '')
        + ' <button class="ghost" id="play-surah" style="font-size:.78rem;padding:4px 10px">' + icon('play', 14) + ' تشغيل السورة كاملة</button>';
      const ba = n.querySelector('#play-alt');
      if (ba && alt) ba.addEventListener('click', () => {
        LS.set('reciter:' + riwayaLabel, alt.reciter);
        playAt(riwayaLabel, surah, ayah, 'ayah', alt, { single: true });
        if (S.view) render(S.view, { skipPush: true });
      });
      const b = n.querySelector('#play-surah');
      if (b) b.addEventListener('click', () => { playAt(riwayaLabel, surah, 1, 'surah', rec, { single: false }); });
    }
    return;
  }
  playAt(riwayaLabel, surah, ayah, 'ayah', rec, { single: true });
}

function highlightAyah() {
  document.querySelectorAll('.ayah.playing').forEach((x) => x.classList.remove('playing'));
  if (audioState.mode === 'ayah') {
    const el = document.querySelector('.ayah[data-a="' + audioState.ayah + '"]');
    if (el) { el.classList.add('playing'); if (el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  }
}
A.addEventListener('ended', () => {
  if (audioState.single) { stopAudio(); showToast('انتهت الآية.'); return; }
  if (audioState.mode === 'ayah') {
    const surah = currentSurahData();
    const max = surah ? surah.ayahs.length : 0;
    if (audioState.ayah < max) { audioState.ayah += 1; playAt(audioState.riwaya, audioState.surah, audioState.ayah, 'ayah', audioState.reciter); }
    else { stopAudio(); }
  } else { stopAudio(); }
});
function currentSurahData() {
  const q = S.quran[S.riwaya && S.riwaya.key];
  return q ? q.surahs.find((x) => x.n === S.surah) : null;
}
function fmtSec(t) {
  t = Math.max(0, Math.floor(t || 0));
  const m = Math.floor(t / 60), s = t % 60;
  return m + ':' + String(s).padStart(2, '0');
}
function updatePlayerBar() {
  const bar = document.getElementById('player');
  if (!bar) return;
  const play = bar.querySelector('[data-p="toggle"]');
  if (play) play.innerHTML = A.paused ? icon('play', 18) : icon('pause', 18);
  const pageKey = S.riwaya && S.surah ? (S.riwaya.rawisKey + ':' + S.surah + ':') : null;
  const onThisPage = !pageKey || !loadedKey || loadedKey.indexOf(pageKey) === 0;
  const seek = bar.querySelector('[data-p="seek"]');
  if (seek && onThisPage && isFinite(A.duration) && A.duration > 0) {
    seek.max = Math.floor(A.duration); seek.value = Math.min(Math.floor(A.currentTime || 0), Math.floor(A.duration));
  }
  const t = bar.querySelector('[data-p="time"]');
  if (t) {
    if (!onThisPage) { t.textContent = '0:00 / —'; }
    else {
      const dur = isFinite(A.duration) && A.duration > 0 ? A.duration : 0;
      const cur = dur ? Math.min(A.currentTime || 0, dur) : (A.currentTime || 0);
      t.textContent = fmtSec(cur) + ' / ' + (dur ? fmtSec(dur) : '—');
    }
  }
  const now = bar.querySelector('[data-p="now"]');
  if (now) now.textContent = audioState.mode === 'ayah' ? ('الآية ' + audioState.ayah + (audioState.single ? ' وحدها' : '')) : 'السورة كاملة';
  savePosThrottled();
}
let lastSave = 0;
function savePosThrottled() {
  const now = Date.now();
  if (now - lastSave > 3000) { lastSave = now; savePos(); }
}
function showToast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 3200);
}

function playerBarHTML() {
  const rec = chosenReciter(S.riwaya.rawisKey);
  if (!rec) return `<div class="note">لا يوجد تسجيل صوتي موثّق لهذه الرواية في المصادر المتاحة، ولا نستبدله بتلاوة رواية أخرى.</div>`;
  const canAyah = rec.perAyah;
  return `<div class="card" id="player">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <div><b>التلاوة</b> <span class="muted" data-p="now">${audioState.mode === 'ayah' ? 'الآية ' + audioState.ayah : 'السورة كاملة'}</span></div>
      <span class="muted" style="font-size:.78rem;direction:ltr;unicode-bidi:isolate;font-variant-numeric:tabular-nums" data-p="time">0:00 / —</span>
    </div>
    <div class="muted" style="font-size:.8rem;margin:2px 0 6px">${rec.reciter} — ${rec.perAyah ? 'تلاوة آية آية' : 'سورة كاملة فقط'} · ${rec.surahs} سورة · عبر ${rec.source === 'mp3quran' ? 'mp3quran.net' : 'الموسوعة القرآنية'}</div>
    ${recitersFor(S.riwaya.rawisKey).length > 1 ? `<label class="field" style="margin-bottom:8px">القارئ
      <select data-p="reciter">${recitersFor(S.riwaya.rawisKey).map((r) => `<option value="${r.reciter}" ${r.reciter === rec.reciter ? 'selected' : ''}>${r.reciter} — ${r.perAyah ? 'تلاوة آية آية' : 'سورة كاملة'} (${r.surahs} سورة)</option>`).join('')}</select>
    </label>` : ''}
    <div style="display:flex;gap:8px;align-items:center">
      <button class="primary" data-p="toggle" style="min-width:52px">${icon('play',18)}</button>
      <button class="ghost" data-p="stop">${icon('stop',16)}</button>
      ${canAyah && rec.perSurah ? `<button class="ghost" data-p="mode" data-mode="ayah" style="font-size:.78rem">آية آية</button>
      <button class="ghost" data-p="mode" data-mode="surah" style="font-size:.78rem">السورة</button>` : `<span class="muted" style="font-size:.75rem">${canAyah ? 'آية آية' : 'السورة كاملة'}</span>`}
      <input type="range" data-p="seek" min="0" max="100" value="0" style="flex:1">
    </div>
    <div class="muted" style="font-size:.72rem;margin-top:6px">${rec.perAyah ? 'هذا القارئ متاح آية آية: زر «تلاوة» عند أي آية يشغّل الآية وحدها ويتوقف عند نهايتها، والإبراز يتبع الآية أثناء التلاوة. لا يتوفر في هذا المصدر توقيت كلمة بكلمة، فلا نُبرز الكلمات.' : 'هذا القارئ متاح سورة كاملة فقط، ولا توقيتات آيات منشورة له، فلا يمكن تشغيل آية وحدها. اختر قارئًا مكتوب عليه «تلاوة آية آية» للاستماع آية آية.'}<br>التلاوة تحتاج إنترنت؛ النص والطبقات الأخرى تعمل بلا نت.</div>
  </div>`;
}

function bindPlayer(root) {
  const bar = root.querySelector('#player');
  if (!bar) return;
  bar.querySelector('[data-p="toggle"]').addEventListener('click', () => {
    if (!A.src) { playAt(S.riwaya.rawisKey, S.surah || 1, audioState.ayah || 1, audioState.mode || 'surah', null, { single: false }); return; }
    if (A.paused) { A.play().then(() => updatePlayerBar()).catch(() => showToast('تعذّر التشغيل.')); }
    else { A.pause(); savePos(); }
    updatePlayerBar();
  });
  bar.querySelector('[data-p="stop"]').addEventListener('click', stopAudio);
  bar.querySelector('[data-p="seek"]').addEventListener('input', (e) => { A.currentTime = Number(e.target.value); });
  bar.querySelectorAll('[data-p="mode"]').forEach((b) => b.addEventListener('click', () => {
    playAt(S.riwaya.rawisKey, S.surah || 1, audioState.ayah || 1, b.dataset.mode, null, { single: false });
  }));
  const sel = bar.querySelector('[data-p="reciter"]');
  if (sel) sel.addEventListener('change', () => {
    const list = recitersFor(S.riwaya.rawisKey);
    const r = list.find((x) => x.reciter === sel.value);
    LS.set('reciter:' + S.riwaya.rawisKey, sel.value);
    stopAudio();
    render(S.view, { skipPush: true });
    if (r) setTimeout(() => playAt(S.riwaya.rawisKey, S.surah || 1, audioState.ayah || 1, audioState.mode || 'surah', r), 100);
  });
}


/* ============================ تسجيل الصوت ============================ */
function idbOpen() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('mishaf-rec', 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('clips')) r.result.createObjectStore('clips'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function idbPut(key, blob) {
  const db = await idbOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction('clips', 'readwrite');
    tx.objectStore('clips').put(blob, key);
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  });
}
async function idbGet(key) {
  const db = await idbOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction('clips', 'readonly');
    const rq = tx.objectStore('clips').get(key);
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  });
}
async function idbDel(key) {
  const db = await idbOpen();
  return new Promise((res, rej) => {
    const tx = db.transaction('clips', 'readwrite');
    tx.objectStore('clips').delete(key);
    tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
  });
}
function recsAll() { return LS.get('recs', []); }
function recsFor(riwaya, surah, ayah) { return recsAll().filter((r) => r.riwaya === riwaya && r.surah === surah && r.ayah === ayah); }
let mediaRec = null, mediaChunks = [], recTimer = null, recStart = 0;

async function startRec(riwaya, surah, ayah) {
  if (!navigator.mediaDevices || !window.MediaRecorder) { showToast('التسجيل غير متاح في هذا المتصفح.'); return null; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { showToast('لم يُسمح باستخدام الميكروفون. اسمح بالوصول ثم أعد المحاولة.'); return null; }
  mediaChunks = [];
  mediaRec = new MediaRecorder(stream);
  mediaRec.ondataavailable = (e) => { if (e.data && e.data.size) mediaChunks.push(e.data); };
  mediaRec.start();
  recStart = Date.now();
  return mediaRec;
}
function stopRec(riwaya, surah, ayah) {
  return new Promise((resolve) => {
    if (!mediaRec) return resolve(null);
    const rec = mediaRec;
    rec.onstop = async () => {
      const blob = new Blob(mediaChunks, { type: mediaChunks[0] ? mediaChunks[0].type : 'audio/webm' });
      const id = 'r' + Date.now();
      await idbPut(id, blob);
      const all = recsAll();
      all.push({ id, riwaya, surah, ayah, ts: Date.now(), mime: blob.type, size: blob.size });
      LS.set('recs', all);
      rec.stream.getTracks().forEach((t) => t.stop());
      mediaRec = null; mediaChunks = [];
      resolve(id);
    };
    rec.stop();
  });
}
async function playRec(id) {
  const blob = await idbGet(id);
  if (!blob) { showToast('التسجيل غير موجود.'); return; }
  const url = URL.createObjectURL(blob);
  A.src = url; A.play().catch(() => showToast('تعذّر التشغيل.'));
  audioState = { riwaya: null, surah: null, mode: 'rec', ayah: 0, reciter: null, playing: true };
  updatePlayerBar();
}
async function deleteRec(id) {
  await idbDel(id);
  LS.set('recs', recsAll().filter((r) => r.id !== id));
}

function recPanelHTML(riwaya, surah, ayah) {
  const list = recsFor(riwaya, surah, ayah);
  return `<div class="card" style="padding:12px">
    <div class="muted" style="font-size:.8rem">تسجيل بصوتك لهذه الآية (يُحفظ على جهازك فقط)</div>
    <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
      <button class="primary" id="recStart">${icon('rec',12)} بدء التسجيل</button>
      <button class="ghost" id="recStop" disabled>${icon('stop',12)} إيقاف</button>
    </div>
    <div id="recList" style="margin-top:10px">${list.length ? list.map((r) => `
      <div class="row"><div class="muted" style="font-size:.8rem">${new Date(r.ts).toLocaleString('ar-EG')}</div>
      <div style="display:flex;gap:6px"><button class="ghost" data-replay="${r.id}">تشغيل</button>
      <button class="ghost" data-redel="${r.id}">حذف</button></div></div>`).join('') : '<div class="muted" style="font-size:.8rem">لا توجد تسجيلات لهذه الآية.</div>'}</div>
  </div>`;
}
function bindRecPanel(root, riwaya, surah, ayah, rerender) {
  const st = root.querySelector('#recStart'), sp = root.querySelector('#recStop');
  if (!st) return;
  st.addEventListener('click', async () => {
    const r = await startRec(riwaya, surah, ayah);
    if (r) { st.disabled = true; sp.disabled = false; showToast('جاري التسجيل…'); }
  });
  sp.addEventListener('click', async () => {
    await stopRec(riwaya, surah, ayah);
    st.disabled = false; sp.disabled = true;
    showToast('تم حفظ التسجيل على جهازك');
    rerender();
  });
  root.querySelectorAll('[data-replay]').forEach((b) => b.addEventListener('click', () => playRec(b.dataset.replay)));
  root.querySelectorAll('[data-redel]').forEach((b) => b.addEventListener('click', async () => {
    await deleteRec(b.dataset.redel); showToast('تم حذف التسجيل'); rerender();
  }));
}

/* ============================ الملاحظات ============================ */
function notesAll() { return LS.get('notes', []); }
function noteFor(riwaya, surah, ayah) {
  return notesAll().find((n) => n.riwaya === riwaya && n.surah === surah && n.ayah === ayah);
}
function saveNote(riwaya, surah, ayah, text) {
  const all = notesAll();
  const i = all.findIndex((n) => n.riwaya === riwaya && n.surah === surah && n.ayah === ayah);
  if (!text.trim()) { if (i >= 0) all.splice(i, 1); }
  else if (i >= 0) { all[i].text = text; all[i].ts = Date.now(); }
  else all.push({ riwaya, surah, ayah, text, ts: Date.now() });
  LS.set('notes', all);
}

/* ============================ التنقل ============================ */
function setTitle(t) { titleEl.textContent = t; }
function showBack(show) { backBtn.classList.toggle('hidden', !show); }
function nav(view, opts) {
  S.stack.push({ view: S.view, riwaya: S.riwaya, surah: S.surah });
  render(view, opts || {});
}
function back() {
  const prev = S.stack.pop();
  if (!prev) return;
  S.riwaya = prev.riwaya; S.surah = prev.surah;
  render(prev.view || 'home', { skipPush: true });
}
backBtn.addEventListener('click', back);

document.querySelectorAll('.tab').forEach((b) => {
  b.addEventListener('click', () => {
    S.stack = [];
    document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    render(b.dataset.tab);
  });
});

function render(view, opts) {
  if (S.view === 'qibla' && view !== 'qibla') stopQiblaWatch();
  S.view = view;
  showBack(['home', 'mushaf', 'qiraat', 'prayer', 'qibla', 'adhkar', 'tasbih', 'fihris', 'bookmarks', 'settings'].indexOf(view) < 0);
  window.scrollTo(0, 0);
  const f = {
    home: viewHome, qiraat: viewQiraat, riwaya: viewRiwaya, reader: viewReader,
    prayer: viewPrayer, qibla: viewQibla, usool: viewUsool, usoolTopic: viewUsoolTopic, tajweed: viewTajweed, tajweedTopic: viewTajweedTopic, adhkar: viewAdhkar, tasbih: viewTasbih, sources: viewSources, notes: viewNotes, tasmee: viewTasmee, tasmeeSession: viewTasmeeSession, lessons: viewLessons, hajj: viewHajj, mushaf: viewMushaf, search: viewSearch, fihris: viewFihris, bookmarks: viewBookmarks, settings: viewSettings,
  }[view];
  if (!f) return;
  f(opts || {});
}

/* ============================ الرئيسية ============================ */
function viewHome() {
  setTitle('مصحف القراءات العشر');
  const st = prayerSettings();
  let times = null;
  try { times = todayTimes(st); } catch (e) {}
  const np = times ? nextPrayer(times) : null;
  appEl.innerHTML = `
    <div class="card hero">
      <div class="muted">${gregDate()}</div>
      <div style="font-size:1.15rem;font-weight:700;margin:4px 0 2px">${hijriDate()}</div>
      ${np ? `<hr class="sep" style="border-color:rgba(255,255,255,.18)">
        <div class="muted">الصلاة القادمة</div>
        <div style="display:flex;align-items:baseline;gap:10px">
          <div style="font-size:1.5rem;font-weight:800">${PRAYER_NAMES[np.key]}</div>
          <div>${fmtTime(times[np.key])}</div>
        </div>
        <div class="muted">بعد ${fmtDur(np.mins)} · ${st.city}</div>` : ''}
    </div>
    <div class="grid">
      <button class="tile" data-go="mushaf"><b class="ico">${icon('bookOpen',24)}</b>المصحف</button>
      <button class="tile" data-go="qiraat"><b class="ico">${icon('book',24)}</b>القراءات</button>
      <button class="tile" data-go="prayer"><b class="ico">${icon('moon',24)}</b>مواقيت الصلاة</button>
      <button class="tile" data-go="qibla"><b class="ico"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M15.9 8.1 13.5 13.5 8.1 15.9 10.5 10.5Z" fill="currentColor"/></svg></b>القبلة</button>
      <button class="tile" data-go="adhkar"><b class="ico">${icon('dhikr',24)}</b>الأذكار</button>
      <button class="tile" data-go="tasbih"><b class="ico">${icon('tasbih',24)}</b>التسبيح</button>
      <button class="tile" data-go="notes"><b class="ico">${icon('note',24)}</b>ملاحظاتي</button>
      <button class="tile" data-go="lessons"><b class="ico">${icon('play',24)}</b>دروس القراءات</button>
      <button class="tile" data-go="hajj"><b class="ico">${icon('kaaba',24)}</b>الحج والعمرة</button>
      <button class="tile" data-go="usool"><b class="ico">${icon('book',24)}</b>أصول الروايات</button>
      <button class="tile" data-go="tajweed"><b class="ico">${icon('bookOpen',24)}</b>التجويد النظري</button>
    </div>
    <div class="card" style="margin-top:12px">
      <h2>عن التطبيق</h2>
      <p class="muted" style="margin:0">كل نص في هذا التطبيق مأخوذ كما هو من مصدره المنشور: نصوص المصاحف الثمانية برواياتها من إصدارات مجمع الملك فهد لطباعة المصحف الشريف عبر «الموسوعة القرآنية»، والقراءات في كل آية والتفسير والإعراب والمتشابهات من الموسوعة نفسها. لا يُولَّد نص ولا يُعاد كتابته.</p>
      <div class="chips"><span class="chip">${(S.catalog ? S.catalog.qiraat.length : 10)} قراءات</span><span class="chip">${S.catalog ? S.catalog.qiraat.reduce((n, q) => n + q.rawis.filter((r) => r.has_text).length, 0) : 8} رواية بنص كامل</span><span class="chip">الفرش لكل العشرين</span></div>
    </div>`;
  appEl.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === b.dataset.go));
    if (b.dataset.go === 'mushaf') ensureRiwaya();
    render(b.dataset.go);
  }));
}

/* ============================ الروايات ============================ */
function viewQiraat() {
  setTitle('القراءات');
  const cat = S.catalog;
  if (!cat) { appEl.innerHTML = '<div class="spinner">…</div>'; return; }
  const cur = S.riwaya ? S.riwaya.rawisKey : null;
  appEl.innerHTML = '<div class="muted" style="font-size:.8rem;margin:0 2px 10px">عشر قراءات، وتحت كل قراءة رواياتها. اختر رواية لتقرأ فيها.</div>' +
    cat.qiraat.map((q, i) => {
      const sel = q.rawis.some((r) => (r.name + ' عن ' + q.short_name) === cur);
      return '<div class="qcard' + (sel ? ' sel' : '') + '">' +
        '<div class="qhead"><span class="qnum">' + arNum(i + 1) + '</span>' +
        '<span class="qname">' + q.short_name + '</span>' +
        '<span class="qcount">' + arNum(q.rawis.length) + ' روايات</span></div>' +
        '<div class="qsub muted">' + q.name + '</div>' +
        '<div class="qrawis">' + q.rawis.map((r) => {
          const on = (r.name + ' عن ' + q.short_name) === cur;
          return '<button class="qrawi' + (on ? ' on' : '') + '" data-open="' + q.id + ':' + r.name + '">' + r.name +
            '<span class="qmark">' + (r.has_text ? 'نص' : 'صوت وفرش') + '</span></button>';
        }).join('') + '</div></div>';
    }).join('') +
    '<div class="note"><b>لماذا رواية بلا نص؟</b> النص الكامل المتوفر لدينا بثماني روايات فقط (حفص، شعبة، ورش، قالون، الدوري، السوسي، البزي، قنبل). الروايات العشر الأخرى لها تسجيلات صوتية وقراءات موثّقة في الفرش، لكن لا يوجد لها نص مصحف رقمي منشور يمكن التحقق منه، فلا نعرض فيها نصًّا.</div>';
  appEl.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
    const [qid, rname] = b.dataset.open.split(':');
    const q = S.catalog.qiraat.find((x) => String(x.id) === qid);
    const r = q.rawis.find((x) => x.name === rname);
    S.riwaya = { key: r.mushafKey, name: r.name + ' عن ' + q.short_name, rawisKey: r.name + ' عن ' + q.short_name, hasText: r.has_text, qiraa: q.short_name };
    S.riwaya.key = r.has_text ? mushafKeyFor(r.mushaf_key) : null;
    nav('riwaya');
  }));
}

function mushafKeyFor(name) {
  const map = { 'مصحف حفص': 'hafs', 'مصحف ورش': 'warsh', 'مصحف قالون': 'qalun', 'مصحف شعبة': 'shubah', 'مصحف الدوري': 'duri', 'مصحف السوسي': 'susi', 'مصحف البزي': 'bazzi', 'مصحف قنبل': 'qunbul' };
  return map[name] || null;
}

// لا يُترك المستخدم في طريق مسدود: لو مفيش رواية لها نص، نفتح حفص بهدوء ونقول اسمه في العنوان
function ensureRiwaya() {
  const cur = S.riwaya;
  if (cur && cur.hasText && cur.key) return cur;
  let pick = { key: 'hafs', name: 'حفص عن عاصم', rawisKey: 'حفص عن عاصم', hasText: true, qiraa: 'عاصم' };
  if (S.catalog) {
    for (const q of S.catalog.qiraat) {
      for (const rw of q.rawis) {
        const k = rw.has_text ? mushafKeyFor(rw.mushaf_key) : null;
        if (k && rw.name === 'حفص') pick = { key: k, name: rw.name + ' عن ' + q.short_name, rawisKey: rw.name + ' عن ' + q.short_name, hasText: true, qiraa: q.short_name };
      }
    }
  }
  S.riwaya = pick;
  return pick;
}

function viewRiwaya() {
  const r = S.riwaya;
  setTitle(r.name);
  appEl.innerHTML = `
    <div class="card">
      <h2>${r.name}</h2>
      <div class="muted">قراءة ${r.qiraa}</div>
      <div class="tabs" style="margin-top:10px">
        <button class="active" data-t="text">النص</button>
        <button data-t="farsh">الفرش</button>
        <button data-t="usul">الأصول</button>
        <button data-t="tahrirat">التحريرات</button>
      </div>
      ${r.hasText ? '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap"><button class="ghost" id="tasmeeBtn">' + icon('headphones', 15) + ' وضع التسميع</button><button class="ghost" id="mushafBtn">' + icon('bookOpen', 15) + ' عرض المصحف (صفحات)</button></div>' : ''}
      <div id="rtab"></div>
    </div>
    ${playerBarHTML()}`;
  const tabEl = appEl.querySelector('#rtab');
  const buttons = appEl.querySelectorAll('.tabs button');
  buttons.forEach((b) => b.addEventListener('click', () => {
    buttons.forEach((x) => x.classList.remove('active')); b.classList.add('active');
    riwayaTab(b.dataset.t, tabEl);
  }));
  riwayaTab('text', tabEl);
  bindPlayer(appEl);
  const tb = appEl.querySelector('#tasmeeBtn');
  if (tb) tb.addEventListener('click', () => nav('tasmee'));
  const mb = appEl.querySelector('#mushafBtn');
  if (mb) mb.addEventListener('click', () => { S.mushafPage = 1; nav('mushaf'); });
}

async function riwayaTab(tab, el) {
  const r = S.riwaya;
  if (tab === 'text') {
    if (!r.hasText) {
      el.innerHTML = `<div class="note"><b>لا يوجد نص مصحف رقمي لهذه الرواية.</b><br>
        لا نعرض نصًّا لهذه الرواية لأننا لم نجد نسخة رقمية منشورة يمكن التحقق منها. ما يتوفر لها هنا: الفرش (مواضع الاختلاف الموثّقة في الآيات) والتسجيلات الصوتية في المصدر.</div>`;
      return;
    }
    el.innerHTML = '<div class="spinner">…</div>';
    try {
      const q = await loadQuran(r.key);
      el.innerHTML = `<div class="muted" style="margin-bottom:8px">${q.surahs.length} سورة · ${q.ayah_count} آية · ${q.name}</div>
        <div class="surah-grid">${q.surahs.map((s) => `<button data-s="${s.n}">${s.name.replace('سورة ', '')}<small>${s.ayahs.length} آية</small></button>`).join('')}</div>`;
      el.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => {
        S.surah = Number(b.dataset.s); nav('reader');
      }));
    } catch (e) { el.innerHTML = '<div class="note">تعذّر تحميل النص.</div>'; }
  } else if (tab === 'farsh') {
    el.innerHTML = '<div class="spinner">…</div>';
    try {
      const idx = await getJSON('data/farsh-index.json');
      const n = idx.counts[r.rawisKey] || 0;
      el.innerHTML = `<div class="muted">${n} موضعًا في ${r.name}</div>
        <p class="muted" style="font-size:.82rem">الفرش هنا مأخوذ من «القراءات في كل آية» في الموسوعة القرآنية: نصّ الاختلاف كما ورد، والروايات القائلة به. افتح سورة لعرض المواضع آيةً آية.</p>
        <div id="fsurah"></div>`;
      const q = r.hasText ? await loadQuran(r.key) : null;
      const names = q ? q.surahs : surahNamesFallback();
      const box = el.querySelector('#fsurah');
      box.innerHTML = `<div class="surah-grid">${names.map((s) => `<button data-fs="${s.n}">${String(s.name).replace('سورة ', '')}</button>`).join('')}</div>`;
      box.querySelectorAll('[data-fs]').forEach((b) => b.addEventListener('click', () => {
        showFarshSurah(Number(b.dataset.fs), box);
      }));
    } catch (e) { el.innerHTML = '<div class="note">تعذّر تحميل الفرش.</div>'; }
  } else if (tab === 'usul') {
    el.innerHTML = `<div class="note"><b>الأصول: لا تتوفر لدينا بعد.</b><br>
      أصول كل رواية (كالإمالة والفتح، وتقليل المد، وتسهيل الهمز، والإدغام، والوقف على المرسوم…) مسألة علمية تحتاج نقلًا موثوقًا عن كتاب معتمد. لم نجد مصدرًا رقميًا منشورًا يصلح لإعادة النشر، ولا نكتبها من أنفسنا.
      <br><br>المراجع التي يُبنى عليها هذا الباب (للاقتباس والإحالة، لا لإعادة النشر):
      <div class="chips">
        <span class="chip">النشر في القراءات العشر — ابن الجزري</span>
        <span class="chip">طيبة النشر في القراءات العشر — ابن الجزري</span>
        <span class="chip">الإتحاف بفضائل القراءات العشر — ابن الجزري</span>
        <span class="chip">هداية القاري إلى تجويد كلام الباري — عبد الفتاح المرصفي</span>
        <span class="chip">البدور الزاهرة — عبد الفتاح القاضي</span>
      </div></div>`;
  } else if (tab === 'tahrirat') {
    el.innerHTML = `<div class="note"><b>التحريرات: لا تتوفر لدينا بعد.</b><br>
      التحريرات (الجمع بين طرق الرواية وتحرير الأوجه) لا توجد لها قاعدة بيانات رقمية منشورة موثوقة نستطيع التحقق منها. مواقع مثل tahrirat.net تعرض كتبًا ودورات مدفوعة، ونصوصها ليست مفتوحة لإعادة النشر.
      <br><br>لا نضع هنا نصًّا مؤلَّفًا. إن توفّر مصدر مرخّص أو مراجعة شيخ متخصص، يُضاف هذا الباب كما هو.</div>`;
  }
}

function surahNamesFallback() {
  const names = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];
  return names.map((n, i) => ({ n: i + 1, name: 'سورة ' + n }));
}

async function loadQuran(key) {
  if (S.quran[key]) return S.quran[key];
  const q = await getJSON('data/quran-' + key + '.json');
  S.quran[key] = q;
  return q;
}

async function showFarshSurah(sn, box) {
  box.innerHTML = '<div class="spinner">…</div>';
  let f;
  try { f = await getJSON('data/farsh/' + sn + '.json'); }
  catch (e) { box.innerHTML = '<div class="note">لا توجد قراءات مسجّلة لهذه السورة في المصدر.</div>'; return; }
  const q = S.riwaya.hasText ? await loadQuran(S.riwaya.key) : null;
  const surah = q ? q.surahs.find((s) => s.n === sn) : null;
  const keys = Object.keys(f).map(Number).sort((a, b) => a - b);
  box.innerHTML = keys.map((a) => {
    const ayahText = surah && surah.ayahs[a - 1] ? surah.ayahs[a - 1].t : '';
    const items = f[a].map((it) => `
      <div style="margin:6px 0">
        <div class="muted" style="font-size:.78rem">${it.w}</div>
        ${it.v.map((v) => `<div style="font-size:.92rem">• ${v.t}<div class="muted" style="font-size:.72rem">${v.r.join(' · ')}</div></div>`).join('')}
      </div>`).join('');
    return `<div class="card" style="padding:12px">
      <div class="muted" style="font-size:.78rem">الآية ${a}</div>
      ${ayahText ? `<div class="txt" style="font-size:1.15rem;line-height:1.9">${ayahText}</div>` : ''}
      <hr class="sep">${items}</div>`;
  }).join('');
}

/* ============================ القارئ ============================ */
async function viewReader() {
  ensureRiwaya();
  const r = S.riwaya, sn = S.surah;
  const q = await loadQuran(r.key);
  const surah = q.surahs.find((s) => s.n === sn);
  setTitle(surah.name + ' — ' + r.name);
  const pos = loadPos(r.rawisKey, sn);
  const rec = chosenReciter(r.rawisKey);
  const defMode = rec && rec.perAyah ? 'ayah' : 'surah';
  // لو المقطع الشغّال بالفعل لنفس الرواية والسورة، منصفّرش حالته: العنوان لازم يوصف اللي بيشتغل فعلًا
  const keepTrack = loadedKey && loadedKey.indexOf(r.rawisKey + ':' + sn + ':') === 0;
  if (!keepTrack) {
    audioState = { riwaya: r.rawisKey, surah: sn, mode: pos ? pos.mode : defMode, ayah: pos ? pos.ayah : 1, reciter: rec, playing: false, single: false };
  }
  appEl.innerHTML = `
    <div id="rBadge" class="r-badge">صفحة ${arNum((surah.ayahs[0] || {}).p || 1)}</div>
    ${playerBarHTML()}
    ${pos ? `<div class="muted" style="font-size:.78rem;margin:-4px 0 8px">آخر موضع: ${pos.mode === 'ayah' ? 'الآية ' + pos.ayah : 'السورة'} · <button class="ghost" id="resume" style="padding:2px 8px;font-size:.75rem">متابعة</button></div>` : ''}
    ${sn !== 1 && sn !== 9 ? `<div class="bismillah">${q.bismillah}</div>` : ''}
    ${surah.ayahs.map((a) => `
      <div class="ayah" data-a="${a.n}">
        <div class="txt">${a.t} <span class="num">${a.n}</span></div>
        <div class="acts">
          <button data-layer="tafsir" data-a="${a.n}">التفسير</button>
          <button data-layer="irab" data-a="${a.n}">الإعراب</button>
          <button data-layer="similar" data-a="${a.n}">المتشابهات</button>
          <button data-layer="farsh" data-a="${a.n}">القراءات</button>
          <button data-play="${a.n}" title="${rec && rec.perAyah ? 'تشغيل هذه الآية وحدها' : 'هذا القارئ سورة كاملة فقط'}">${icon('play',13)} تلاوة</button>
          <button data-layer="note" data-a="${a.n}">${icon('note',13)} ملاحظة</button>
          <button data-mark="${a.n}">${icon('bookmark',13)} علامة</button>
        </div>
      </div>`).join('')}`;
  appEl.querySelectorAll('[data-layer]').forEach((b) => b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    openSheet(Number(b.dataset.a), b.dataset.layer);
  }));
  appEl.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    playVerse(r.rawisKey, sn, Number(b.dataset.play));
  }));
  appEl.querySelectorAll('[data-mark]').forEach((b) => b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const an = Number(b.dataset.mark);
    const ay = surah.ayahs.find((x) => x.n === an) || {};
    const on = markToggle({ rawisKey: r.rawisKey, name: r.name, qiraa: r.qiraa, page: ay.p || 0, s: sn, a: an, surahName: surah.name, ts: Date.now() });
    showToast(on ? 'أُضيفت الآية ' + arNum(an) + ' إلى العلامات' : 'أُزيلت العلامة');
  }));
  const rb = appEl.querySelector('#resume');
  if (rb) rb.addEventListener('click', () => {
    playAt(r.rawisKey, sn, pos.ayah, pos.mode);
    const wantKey = loadedKey;
    const restore = () => {
      if (loadedKey !== wantKey) return;
      const dur = isFinite(A.duration) && A.duration > 0 ? A.duration : 0;
      if (!pos.time || !dur) return;
      A.currentTime = Math.max(0, Math.min(pos.time, dur - 1));
      updatePlayerBar();
    };
    A.addEventListener('loadedmetadata', restore, { once: true });
    setTimeout(restore, 1200);
  });
  bindPlayer(appEl);
  if (audioState.playing) updatePlayerBar();

  // صفحات السورة بالترتيب: كل صفحة وأول آية فيها
  const pages = [];
  surah.ayahs.forEach((a) => { const p = a.p || 1; if (!pages.length || pages[pages.length - 1].p !== p) pages.push({ p: p, a: a.n }); });
  const badge = appEl.querySelector('#rBadge');
  const currentPage = () => {
    let cur = pages.length ? pages[0].p : 1;
    for (const ay of appEl.querySelectorAll('.ayah')) {
      const r2 = ay.getBoundingClientRect();
      if (r2.top >= -30) { const n = Number(ay.dataset.a); const found = surah.ayahs.find((x) => x.n === n); if (found) cur = found.p || cur; break; }
    }
    return cur;
  };
  const goPageInSurah = (dir) => {
    const cur = currentPage();
    const i = pages.findIndex((x) => x.p === cur);
    const j = dir === 'next' ? i + 1 : i - 1;
    if (j < 0 || j >= pages.length) { showToast(dir === 'next' ? 'آخر صفحة في السورة' : 'أول صفحة في السورة'); return; }
    const target = appEl.querySelector('.ayah[data-a="' + pages[j].a + '"]');
    if (target) target.scrollIntoView({ block: 'start' });
    if (badge) badge.textContent = 'صفحة ' + arNum(pages[j].p);
    LS.set('rpos:' + r.rawisKey + ':' + sn, pages[j].a);
  };
  attachSwipe(appEl, { next: () => goPageInSurah('next'), prev: () => goPageInSurah('prev') });
  if (badge) {
    let tick = null;
    const onScroll = () => {
      if (tick) return;
      tick = setTimeout(() => {
        tick = null;
        const cp = currentPage();
        badge.textContent = 'صفحة ' + arNum(cp);
        let topAyah = null;
        for (const ay of appEl.querySelectorAll('.ayah')) {
          if (ay.getBoundingClientRect().top >= -30) { topAyah = Number(ay.dataset.a); break; }
        }
        if (topAyah) LS.set('rpos:' + r.rawisKey + ':' + sn, topAyah);
      }, 250);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  const savedAyah = Number(LS.get('rpos:' + r.rawisKey + ':' + sn, 0));
  if (savedAyah > 1) {
    const t = appEl.querySelector('.ayah[data-a="' + savedAyah + '"]');
    if (t) setTimeout(() => t.scrollIntoView({ block: 'start' }), 60);
  }
}

function hafsNumber(ayah) {
  if (ayah.h == null) return null;
  return Array.isArray(ayah.h) ? ayah.h[0] : ayah.h;
}

async function openSheet(ayahNum, layer) {
  const r = S.riwaya, sn = S.surah;
  const q = await loadQuran(r.key);
  const surah = q.surahs.find((s) => s.n === sn);
  const ayah = surah.ayahs[ayahNum - 1];
  const hn = hafsNumber(ayah);
  $('#sheetTitle').textContent = `${surah.name} — الآية ${ayahNum}`;
  const body = $('#sheetBody');
  body.innerHTML = '<div class="spinner">…</div>';
  $('#sheet').classList.remove('hidden');
  const tabs = [['ayah', 'نص الآية'], ['tafsir', 'التفسير الميسر'], ['irab', 'الإعراب'], ['similar', 'المتشابهات'], ['farsh', 'القراءات'], ['note', 'ملاحظة'], ['rec', 'تسجيلي']];
  body.innerHTML = `<div class="tabs">${tabs.map((t) => `<button data-l="${t[0]}" class="${t[0] === layer ? 'active' : ''}">${t[1]}</button>`).join('')}</div><div id="layerBox"></div>`;
  body.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => {
    body.querySelectorAll('[data-l]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    showLayer(b.dataset.l, sn, ayah, hn);
  }));
  showLayer(layer, sn, ayah, hn);
}

async function showLayer(layer, sn, ayah, hn) {
  const box = $('#layerBox');
  if (layer === 'ayah') {
    box.innerHTML = `<div class="quote txt" style="font-size:1.35rem;line-height:2.1">${ayah.t}</div>
      <div class="muted" style="margin-top:8px">${S.riwaya.name} · ${S.riwaya.qiraa}</div>`;
    return;
  }
  if (layer === 'rec') {
    box.innerHTML = recPanelHTML(S.riwaya.rawisKey, sn, ayah.n);
    bindRecPanel(box, S.riwaya.rawisKey, sn, ayah.n, () => showLayer('rec', sn, ayah, hn));
    return;
  }
  if (layer === 'note') {
    const hn2 = hn;
    const existing = noteFor(S.riwaya.rawisKey, sn, ayah.n) || noteFor(S.riwaya.rawisKey, sn, hn2);
    box.innerHTML = `<div class="muted" style="font-size:.8rem;margin-bottom:6px">${S.riwaya.name} · ${surahLabel(sn)} · الآية ${ayah.n}</div>
      <textarea id="noteText" rows="5" style="width:100%;font-family:inherit;font-size:.95rem;padding:10px;border:1px solid var(--line);border-radius:10px">${existing ? existing.text.replace(/</g,'&lt;') : ''}</textarea>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="primary" id="noteSave">حفظ</button>
        ${existing ? '<button class="ghost" id="noteDel">حذف</button>' : ''}
      </div>`;
    box.querySelector('#noteSave').addEventListener('click', () => {
      saveNote(S.riwaya.rawisKey, sn, ayah.n, box.querySelector('#noteText').value);
      showToast('تم حفظ الملاحظة');
    });
    const del = box.querySelector('#noteDel');
    if (del) del.addEventListener('click', () => { saveNote(S.riwaya.rawisKey, sn, ayah.n, ''); showToast('تم حذف الملاحظة'); box.querySelector('#noteText').value = ''; });
    return;
  }
  if (hn == null) { box.innerHTML = '<div class="note">لا يوجد مقابل لهذه الآية في ترقيم حفص، فلا يمكن ربطها بهذه الطبقة.</div>'; return; }
  box.innerHTML = '<div class="spinner">…</div>';
  try {
    if (layer === 'tafsir' || layer === 'irab') {
      const dir = layer === 'tafsir' ? 'tafsir' : 'irab';
      const arr = await getJSON(`data/${dir}/${sn}.json`);
      const txt = arr[hn - 1];
      box.innerHTML = txt ? `<div class="quote">${txt}</div>
        <div class="muted" style="margin-top:10px">المصدر: ${layer === 'tafsir' ? 'التفسير الميسر — مجمع الملك فهد لطباعة المصحف الشريف' : 'التبيان في إعراب القرآن — أبو البقاء العكبري'}</div>`
        : '<div class="note">لا يوجد نص لهذه الآية في هذا الكتاب.</div>';
    } else if (layer === 'similar') {
      const m = await getJSON('data/similar/' + sn + '.json');
      const g = m[hn];
      if (!g) { box.innerHTML = '<div class="note">لا يوجد لهذه الآية نظائر مسجّلة في المصدر.</div>'; return; }
      box.innerHTML = g.map((grp) => `
        ${grp.notes ? `<div class="muted" style="margin-bottom:6px">${grp.notes}</div>` : ''}
        ${grp.items.map((it) => `<div class="card" style="padding:10px;margin-bottom:8px">
          <div class="muted" style="font-size:.75rem">${surahLabel(it.s)} : ${it.a}</div>
          <div class="txt" style="font-size:1.15rem;line-height:1.9">${it.t}</div></div>`).join('')}
      `).join('') + '<div class="muted" style="margin-top:8px">المصدر: المتشابهات — الموسوعة القرآنية</div>';
    } else if (layer === 'farsh') {
      const f = await getJSON('data/farsh/' + sn + '.json');
      const items = f[hn];
      if (!items) { box.innerHTML = '<div class="note">لا توجد قراءات مسجّلة لهذه الآية في المصدر.</div>'; return; }
      box.innerHTML = items.map((it) => `
        <div class="card" style="padding:10px;margin-bottom:8px">
          <div class="muted" style="font-size:.78rem">${it.w}</div>
          ${it.v.map((v) => `<div style="margin:6px 0"><div style="font-size:.95rem">${v.t}</div>
            <div class="muted" style="font-size:.72rem">${v.r.join(' · ')}</div></div>`).join('')}
        </div>`).join('') + '<div class="muted">المصدر: القراءات في كل آية — الموسوعة القرآنية</div>';
    }
  } catch (e) { box.innerHTML = '<div class="note">تعذّر تحميل هذه الطبقة.</div>'; }
}

function surahLabel(n) { return 'سورة ' + n; }
$('#sheetClose').addEventListener('click', () => $('#sheet').classList.add('hidden'));
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') $('#sheet').classList.add('hidden'); });


/* ============================ أصول الروايات ============================ */
function srcLine(book, chapter) {
  const parts = [book.name];
  if (book.author) parts.push(book.author);
  if (book.investigator) parts.push('تحقيق: ' + book.investigator);
  if (book.publisher) parts.push(book.publisher);
  if (book.edition) parts.push('الطبعة ' + book.edition);
  return '<div class="muted" style="font-size:.7rem;margin-top:6px">المصدر: ' + parts.join(' — ') +
    (chapter ? ' — ' + chapter : '') + '</div>';
}
async function viewUsool() {
  setTitle('أصول الروايات');
  appEl.innerHTML = '<div class="spinner">…</div>';
  let d;
  try { d = await getJSON('data/usool.json'); } catch (e) { appEl.innerHTML = '<div class="note">تعذّر تحميل القسم.</div>'; return; }
  appEl.innerHTML = '<div class="note" style="margin-bottom:12px">هذا القسم للفرق بين الروايات في الأصول: كل موضوع تحته بطاقة لكل رواية بما ذكره المصدر عنها نصًّا. وهو غير قسم «التجويد النظري» الذي يشرح القاعدة العامة.</div>' +
    d.topics.map((t) => '<div class="card">' +
      '<h2 style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>' + t.title + '</span><span class="muted" style="font-size:.75rem">' + t.cards.filter((c) => c.text).length + '/' + t.cards.length + ' رواية</span></h2>' +
      '<div class="muted" style="font-size:.78rem;margin-bottom:8px">' + t.chapters.join(' · ') + '</div>' +
      '<button class="ghost" data-utopic="' + t.id + '" style="padding:7px 12px">فتح الموضوع</button></div>').join('') +
    '<div class="card"><h2>المصدر</h2>' +
      '<div class="muted" style="font-size:.8rem">' + d.book.name + '</div>' +
      '<div class="muted" style="font-size:.75rem">' + d.book.author + (d.book.investigator ? ' — تحقيق: ' + d.book.investigator : '') + '</div>' +
      '<div class="muted" style="font-size:.75rem">' + d.book.publisher + (d.book.edition ? ' — الطبعة ' + d.book.edition : '') + '</div>' +
      '<div class="muted" style="font-size:.72rem;word-break:break-all">' + d.book.site + ' — ' + d.book.url + '</div></div>';
  appEl.querySelectorAll('[data-utopic]').forEach((b) => b.addEventListener('click', () => {
    S.usoolId = b.dataset.utopic; nav('usoolTopic');
  }));
}
async function viewUsoolTopic() {
  let d;
  try { d = await getJSON('data/usool.json'); } catch (e) { appEl.innerHTML = '<div class="note">تعذّر التحميل.</div>'; return; }
  const t = d.topics.find((x) => x.id === S.usoolId) || d.topics[0];
  setTitle(t.title);
  const withText = t.cards.filter((c) => c.text);
  const blocks = (d.matnTopics && d.matnTopics[t.id]) || [];
  appEl.innerHTML = '<div class="note" style="margin-bottom:12px">«' + t.title + '» — ' + t.chapters.join(' · ') + '. النصوص مقتبسة كما هي من المصدر، وما لم يذكره المصدر مكتوب صريحًا أنه يحتاج مراجعة شيخ.</div>' +
    (blocks.length ? blocks.map((b) => '<div class="card" style="padding:12px">' +
        '<div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font-size:.95rem">المتن: ' + b.book + '</b></div>' +
        '<div class="muted" style="font-size:.78rem;margin-bottom:6px">' + b.chapter + '</div>' +
        (b.note ? '<div class="muted" style="font-size:.74rem;margin-bottom:6px">' + b.note + '</div>' : '') +
        b.verses.map((v) => '<div class="matn-line"><span class="matn-n">' + v.n + '</span>' + v.t + '</div>').join('') +
        '<div class="muted" style="font-size:.7rem;margin-top:8px">' + b.bookFull + ' — ' + b.author + (b.investigator ? ' — تحقيق: ' + b.investigator : '') + ' — ' + b.publisher + ' — الطبعة ' + b.edition + '</div>' +
        '<div class="muted" style="font-size:.68rem;word-break:break-all">' + b.url + '</div></div>').join('') +
      '<div class="note" style="margin-bottom:12px">المتون تعتمد رموزًا للقراء لا أسماءهم، وشرح الرموز في مقدمة كل متن؛ فما لم يُذكر فيه اسم الراوي صريحًا لم يُنسب إليه بيت بعينه.</div>' : '') +
    t.cards.map((c) => '<div class="card" style="padding:12px">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font-size:.95rem">' + c.riwaya + '</b>' +
      (c.text && /اختلف|الخلاف|بخلف/.test(c.text) ? '<span class="badge" style="font-size:.65rem;background:#f4ece2;color:#8a6a3a">المصدر يذكر خلافًا</span>' : '') + '</div>' +
      (c.text ? '<div style="font-size:.92rem;line-height:1.85;margin-top:6px">' + c.text + '</div>'
              : '<div class="muted" style="font-size:.85rem;margin-top:6px">لم يذكر المصدر هذه الرواية في هذا الباب — تحتاج مراجعة شيخ.</div>') +
      srcLine(d.book, t.chapters[0]) +
      (c.matn && c.matn.length ? '<div class="matn-in-card">' + c.matn.map((m) => '<div class="muted" style="font-size:.7rem">من ' + m.book + ' — ' + m.chapter + ' — البيت ' + m.n + '</div><div class="matn-line">' + m.t + '</div>').join('') + '</div>' : '') +
      '</div>').join('') +
    '<div class="muted" style="font-size:.75rem;margin:6px 0 20px">روابط المصادر: <span style="word-break:break-all">' + d.book.url + (d.matnSources ? ' — ' + d.matnSources.map((s) => s.url).join(' — ') : '') + '</span> — روايات ذُكرت في الشرح: ' + withText.length + ' من ' + t.cards.length + '.</div>';
}

/* ============================ التجويد النظري ============================ */
async function viewTajweed() {
  setTitle('التجويد النظري');
  appEl.innerHTML = '<div class="spinner">…</div>';
  let d;
  try { d = await getJSON('data/tajweed.json'); } catch (e) { appEl.innerHTML = '<div class="note">تعذّر تحميل القسم.</div>'; return; }
  appEl.innerHTML = '<div class="note" style="margin-bottom:12px">قواعد عامة لكل قارئ، من كتابين منشورين، وليست أحكامًا خاصة برواية. أحكام كل رواية على حدة في قسم «أصول الروايات».</div>' +
    d.topics.map((t) => '<div class="card"><h2 style="display:flex;justify-content:space-between;align-items:center;gap:8px"><span>' + t.title + '</span><span class="muted" style="font-size:.72rem">' + t.book + '</span></h2>' +
      '<div style="font-size:.9rem;line-height:1.8">' + (t.paragraphs[0] || '').slice(0, 150) + '…</div>' +
      '<button class="ghost" data-ttopic="' + t.id + '" style="padding:7px 12px;margin-top:8px">اقرأ الموضوع</button></div>').join('') +
    '<div class="card"><h2>المصادر</h2>' + d.sources.map((s) => '<div style="margin-bottom:10px"><div>' + s.name + '</div>' +
      '<div class="muted" style="font-size:.75rem">' + s.author + (s.investigator ? ' — تحقيق: ' + s.investigator : '') + (s.publisher ? ' — ' + s.publisher : '') + (s.edition ? ' — الطبعة ' + s.edition : '') + '</div>' +
      '<div class="muted" style="font-size:.72rem;word-break:break-all">' + s.site + ' — ' + s.url + '</div></div>').join('') + '</div>';
  appEl.querySelectorAll('[data-ttopic]').forEach((b) => b.addEventListener('click', () => {
    S.tajweedId = b.dataset.ttopic; nav('tajweedTopic');
  }));
}
async function viewTajweedTopic() {
  let d;
  try { d = await getJSON('data/tajweed.json'); } catch (e) { appEl.innerHTML = '<div class="note">تعذّر التحميل.</div>'; return; }
  const t = d.topics.find((x) => x.id === S.tajweedId) || d.topics[0];
  const src = d.sources.find((s) => s.name === t.book) || { name: t.book };
  setTitle(t.title);
  appEl.innerHTML = '<div class="card"><h2>' + t.title + '</h2>' +
      t.paragraphs.map((p) => '<p style="font-size:.95rem;line-height:1.9;margin:0 0 8px">' + p + '</p>').join('') +
      srcLine(src, t.chapter) + '</div>' +
    (t.examples && t.examples.length ? '<div class="card"><h2>أمثلة من المصدر</h2>' +
      t.examples.map((e) => '<p style="font-size:.92rem;line-height:1.9;margin:0 0 8px">' + e + '</p>').join('') +
      '<div class="muted" style="font-size:.72rem">الأمثلة منقولة كما هي من المصدر نفسه.</div></div>' : '') +
    '<div class="note">هذه القواعد عامة. أما اختلاف الروايات في الأصول (المدود، الإمالة، الهمزات…) فمكانه قسم «أصول الروايات».</div>';
}

/* ============================ العلامات والإعدادات والفهرس ============================ */
function mushafFont() {
  const v = Number(LS.get('mfont', 1.5));
  return (v >= 1.1 && v <= 2.4) ? v : 1.5;
}
function marksAll() { return LS.get('marks', []); }
function markKey(m) { return m.rawisKey + '|' + m.s + '|' + m.a; }
function markToggle(rec) {
  const all = marksAll();
  const k = markKey(rec);
  const i = all.findIndex((x) => markKey(x) === k);
  let added;
  if (i >= 0) { all.splice(i, 1); added = false; } else { all.unshift(rec); added = true; }
  LS.set('marks', all.slice(0, 300));
  return added;
}
function setRiwayaByKey(rawisKey) {
  if (!S.catalog) return false;
  for (const q of S.catalog.qiraat) {
    for (const r of q.rawis) {
      if (r.name + ' عن ' + q.short_name === rawisKey) {
        S.riwaya = { key: r.has_text ? mushafKeyFor(r.mushaf_key) : null, name: r.name + ' عن ' + q.short_name,
          rawisKey: rawisKey, hasText: r.has_text, qiraa: q.short_name };
        return true;
      }
    }
  }
  return false;
}

async function viewFihris() {
  setTitle('الفهرس');
  const r = S.riwaya;
  let q = null;
  if (r && r.hasText) { try { q = await loadQuran(r.key); } catch (e) {} }
  let idxNote = r && r.hasText ? 'ترقيم ' + r.name : '';
  if (!q) { try { q = await loadQuran('hafs'); idxNote = 'ترقيم مصحف حفص (مصحف المدينة)'; } catch (e) {} }
  const list = q ? q.surahs : surahNamesFallback();
  appEl.innerHTML = '<div class="card"><h2>الانتقال إلى صفحة</h2>' +
      '<div class="muted" style="font-size:.8rem;margin-bottom:8px">اكتب رقم الصفحة بنفس ترقيم المصحف (' + (q ? arNum(q.page_count) : '٦٠٤') + ' صفحة).</div>' +
      '<div style="display:flex;gap:8px"><input id="fJump" inputmode="numeric" placeholder="رقم الصفحة" style="flex:1;font-family:inherit;font-size:.95rem;padding:9px;border:1px solid var(--line);border-radius:10px">' +
      '<button class="primary" id="fGo">انتقال</button></div>' +
      '<div id="fHint" class="muted" style="font-size:.75rem;margin-top:6px">' + idxNote + (r && r.hasText ? '' : ' — للانتقال في مصحف رواية معينة اخترها من «القراءات».') + '</div></div>' +
    '<div class="card"><h2>السور</h2>' +
      '<input id="fFilter" placeholder="ابحث باسم السورة أو رقمها" style="width:100%;font-family:inherit;font-size:.9rem;padding:9px;border:1px solid var(--line);border-radius:10px;margin-bottom:8px">' +
      '<div id="fList">' + list.map((s) => {
        const first = s.ayahs && s.ayahs[0] ? (s.ayahs[0].p || 1) : 0;
        return '<div class="row frow" data-s="' + s.n + '" data-name="' + s.name + '" style="cursor:pointer">' +
          '<div><div>' + s.name + '</div><div class="muted" style="font-size:.75rem">' + (s.ayahs.length ? arNum(s.ayahs.length) + ' آية' : '') + (first ? ' · تبدأ في صفحة ' + arNum(first) : '') + '</div></div>' +
          '<span class="badge">' + arNum(s.n) + '</span></div>';
      }).join('') + '</div></div>';
  const go = (val) => {
    const n = arToNum(val);
    if (!n) { showToast('اكتب رقم صفحة'); return; }
    ensureRiwaya();
    const total = q ? q.page_count : 604;
    const p2 = Math.max(1, Math.min(total, n));
    S.mushafPage = p2; S.mushafFocus = null; nav('mushaf');
  };
  appEl.querySelector('#fGo').addEventListener('click', () => go(appEl.querySelector('#fJump').value));
  appEl.querySelector('#fJump').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e.target.value); });
  const filter = appEl.querySelector('#fFilter');
  filter.addEventListener('input', () => {
    const v = normAr(filter.value);
    appEl.querySelectorAll('.frow').forEach((el) => {
      const hit = !v || normAr(el.dataset.name).indexOf(v) >= 0 || String(el.dataset.s) === v || arNum(Number(el.dataset.s)) === filter.value.trim();
      el.style.display = hit ? '' : 'none';
    });
  });
  appEl.querySelectorAll('.frow').forEach((el) => el.addEventListener('click', () => {
    ensureRiwaya();
    S.surah = Number(el.dataset.s); nav('reader');
  }));
}

function viewBookmarks() {
  setTitle('العلامات');
  const all = marksAll();
  if (!all.length) {
    appEl.innerHTML = '<div class="note">لا توجد علامات بعد. من صفحة المصحف اضغط «علامة على الصفحة»، أو من قراءة السورة اضغط «علامة» تحت الآية.</div>';
    return;
  }
  appEl.innerHTML = all.map((m, i) => {
    const t = m.a ? (m.surahName ? m.surahName : surahLabel(m.s)) + ' · الآية ' + arNum(m.a) : 'صفحة ' + arNum(m.page);
    return '<div class="card" style="padding:12px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline">' +
      '<div><div><b>' + t + '</b></div><div class="muted" style="font-size:.75rem">' + m.name + (m.page ? ' · صفحة ' + arNum(m.page) : '') + '</div></div>' +
      '<div style="display:flex;gap:6px"><button class="ghost" data-bm-open="' + i + '" style="padding:6px 10px">فتح</button>' +
      '<button class="ghost" data-bm-del="' + i + '" style="padding:6px 10px">حذف</button></div></div></div>';
  }).join('');
  appEl.querySelectorAll('[data-bm-open]').forEach((b) => b.addEventListener('click', () => {
    const m = all[Number(b.dataset.bmOpen)];
    if (!setRiwayaByKey(m.rawisKey)) { showToast('الرواية غير متاحة'); return; }
    S.mushafPage = m.page || 1;
    S.mushafFocus = m.a ? { s: m.s, a: m.a } : null;
    if (!S.riwaya.hasText) { S.surah = m.s || 1; nav('reader'); return; }
    nav('mushaf');
  }));
  appEl.querySelectorAll('[data-bm-del]').forEach((b) => b.addEventListener('click', () => {
    const m = all[Number(b.dataset.bmDel)];
    markToggle(m);
    render('bookmarks', { skipPush: true });
  }));
}

function viewSettings() {
  setTitle('الإعدادات');
  const st = prayerSettings();
  appEl.innerHTML = '<div class="card"><h2>حجم خط صفحة المصحف</h2>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      [['صغير', 1.25], ['متوسط', 1.5], ['كبير', 1.8], ['كبير جدًا', 2.1]].map(([t, v]) =>
        '<button class="ghost' + (Math.abs(mushafFont() - v) < 0.01 ? ' on' : '') + '" data-font="' + v + '" style="padding:8px 14px">' + t + '</button>').join('') +
      '</div><div class="muted" style="font-size:.75rem;margin-top:8px">يُطبَّق على صفحة المصحف.</div></div>' +
    '<div class="card"><h2>مواقيت الصلاة</h2>' +
      '<div class="muted" style="font-size:.82rem">' + (st.mode === 'gps' ? 'الموقع الحالي' : st.city + ' — ' + st.country) + ' · ' + METHODS[st.method].name + '</div>' +
      '<button class="ghost" data-go2="prayer" style="margin-top:8px;padding:8px 14px">ضبط المواقيت</button></div>' +
    '<div class="card"><h2>المصادر</h2><div class="muted" style="font-size:.82rem">كل نص في التطبيق من مصدره المنشور، ومصادر كل قسم مذكورة داخله.</div>' +
      '<button class="ghost" data-go2="sources" style="margin-top:8px;padding:8px 14px">عرض المصادر</button></div>' +
    '<div class="card"><h2>النسخة</h2><div class="muted" style="font-size:.85rem">النسخة الحالية: ' + arNum(APP_VERSION) + '</div>' +
      '<div class="muted" style="font-size:.75rem;margin-top:4px">آخر ما أُضيف: انتقال برقم الصفحة، بحث عن آية، متون الأصول (الشاطبية والدرة وطيبة)، والقراءات عند الكلمة.</div>' +
      '<button class="ghost" id="chkUpd" style="margin-top:8px;padding:8px 14px">التحقق من تحديث</button></div>';
  appEl.querySelectorAll('[data-font]').forEach((b) => b.addEventListener('click', () => {
    LS.set('mfont', Number(b.dataset.font)); render('settings', { skipPush: true }); showToast('تم تغيير حجم الخط');
  }));
  appEl.querySelectorAll('[data-go2]').forEach((b) => b.addEventListener('click', () => nav(b.dataset.go2)));
  const cu = appEl.querySelector('#chkUpd');
  if (cu) cu.addEventListener('click', async () => {
    try {
      const v = await getJSON('version.json?x=' + Date.now());
      if (v && Number(v.version) > APP_VERSION) showToast('توجد نسخة أحدث: ' + arNum(v.version));
      else showToast('أنت على أحدث نسخة');
    } catch (e) { showToast('تعذّر التحقق الآن'); }
  });
}

/* ============================ التقليب باللمس ============================ */
function attachSwipe(el, handlers) {
  if (!el) return;
  let sx = 0, sy = 0, dx = 0, dy = 0, active = false, decided = '', t0 = 0;
  const TH = 55;
  const start = (x, y) => { sx = x; sy = y; dx = 0; dy = 0; active = true; decided = ''; t0 = Date.now(); el.classList.add('swiping'); };
  const move = (x, y, ev) => {
    if (!active) return;
    dx = x - sx; dy = y - sy;
    if (!decided) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      decided = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
      if (decided === 'y') { active = false; el.classList.remove('swiping'); el.style.transform = ''; el.style.opacity = ''; return; }
    }
    if (decided === 'x') {
      if (ev && ev.cancelable) ev.preventDefault();
      const lim = Math.max(-90, Math.min(90, dx));
      el.style.transform = 'translateX(' + lim + 'px)';
      el.style.opacity = String(1 - Math.min(0.3, Math.abs(lim) / 300));
    }
  };
  const end = () => {
    if (!active) { el.style.transform = ''; el.style.opacity = ''; return; }
    active = false;
    el.classList.remove('swiping');
    el.style.transform = ''; el.style.opacity = '';
    const passed = Math.abs(dx) > TH || (Math.abs(dx) > 26 && Date.now() - t0 < 260);
    if (decided === 'x' && passed) {
      // في المصحف العربي التالي على الشمال: السحب لليمين يقلب للصفحة التالية
      if (dx > 0) handlers.next(); else handlers.prev();
    }
  };
  el.addEventListener('touchstart', (e) => { if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  el.addEventListener('touchmove', (e) => { if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY, e); }, { passive: false });
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
  let down = false;
  el.addEventListener('mousedown', (e) => { if (e.button === 0) { down = true; start(e.clientX, e.clientY); } });
  window.addEventListener('mousemove', (e) => { if (down) move(e.clientX, e.clientY, null); });
  window.addEventListener('mouseup', () => { if (down) { down = false; end(); } });
}

/* ============================ أدوات البحث والكلمة ============================ */
function normAr(s) {
  return String(s == null ? '' : s)
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ').trim();
}
function arToNum(s) {
  const t = String(s == null ? '' : s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d]/g, '');
  return t ? parseInt(t, 10) : 0;
}

async function openWordPanel(sn, an, hn, word) {
  const box = $('#sheetBody');
  $('#sheetTitle').textContent = 'قراءة الكلمة عند القراء';
  $('#sheet').classList.remove('hidden');
  box.innerHTML = '<div class="spinner">…</div>';
  let f = null;
  try { f = await getJSON('data/farsh/' + sn + '.json'); } catch (e) {}
  const items = (f && f[hn]) || [];
  const w = normAr(word);
  const exact = items.filter((it) => it.w && normAr(it.w) === w);
  const part = items.filter((it) => it.w && normAr(it.w).indexOf(w) >= 0 && normAr(it.w) !== w);
  const groups = (arr) => arr.map((it) => '<div class="card" style="padding:10px;margin-top:8px">' +
      '<div class="muted" style="font-size:.72rem">موضع الخلاف عند المصدر: ' + it.w + '</div>' +
      it.v.map((v) => '<div style="margin:6px 0"><div style="font-size:.95rem;line-height:1.9">' + v.t + '</div>' +
        '<div class="muted" style="font-size:.72rem">' + v.r.join(' · ') + '</div></div>').join('') + '</div>').join('');
  let html = '<div class="muted" style="font-size:.78rem;margin-bottom:8px">' + (S.riwaya ? S.riwaya.name : '') + ' · ' + surahLabel(sn) + ' · الآية ' + arNum(an) + '</div>' +
    '<div class="quote txt" style="font-size:1.3rem">' + word + '</div>';
  if (exact.length) {
    html += groups(exact);
  } else if (part.length) {
    html += '<div class="note">المصدر لا يفصل هذه الكلمة وحدها؛ يسجّل الاختلاف في العبارة كلها كما بالأسفل.</div>' + groups(part);
  } else {
    html += '<div class="note">المصدر يسجّل اختلافًا في هذه الآية، لكنه لا ينسبه إلى هذه الكلمة بعينها. اضغط على هامش الآية لعرض نص المصدر كاملًا.</div>';
  }
  html += '<div class="muted" style="font-size:.72rem;margin-top:10px">المصدر: القراءات في كل آية — الموسوعة القرآنية. النص منقول كما هو، ولم تُنسب قراءة إلى كلمة لم يحددها المصدر.</div>';
  box.innerHTML = html;
}

function searchAyahs(q, val) {
  const out = [];
  const latin = String(val).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const m = latin.match(/^\s*(\d{1,3})\s*[:\/.\u060c ]\s*(\d{1,3})\s*$/);
  if (m) {
    const s = q.surahs.find((x) => x.n === Number(m[1]));
    const a = s && s.ayahs.find((x) => x.n === Number(m[2]));
    if (a) out.push({ s: s.n, a: a.n, page: a.p || 1, surah: s.name, text: a.t });
    return out;
  }
  const byName = latin.match(/^\s*(?:سورة\s+)?(.+?)\s+(\d{1,3})\s*$/);
  if (byName) {
    const s = q.surahs.find((x) => normAr(x.name.replace('سورة ', '')) === normAr(byName[1]));
    const a = s && s.ayahs.find((x) => x.n === Number(byName[2]));
    if (a) { out.push({ s: s.n, a: a.n, page: a.p || 1, surah: s.name, text: a.t }); return out; }
  }
  const needle = normAr(val);
  if (needle.length < 2) return out;
  const scan = (nd, loose) => {
    const res = [];
    for (const s of q.surahs) {
      for (const a of s.ayahs) {
        if (res.length >= 80) break;
        let hay = normAr(a.t);
        if (loose) hay = hay.replace(/[اأإآٱء]/g, '');
        if (hay.indexOf(nd) >= 0) res.push({ s: s.n, a: a.n, page: a.p || 1, surah: s.name, text: a.t });
      }
    }
    return res;
  };
  out.push(...scan(needle, false));
  if (!out.length) out.push(...scan(needle.replace(/[اأإآٱء]/g, ''), true));
  return out;
}

async function viewSearch() {
  const r = ensureRiwaya();
  setTitle('بحث عن آية');
  appEl.innerHTML = '<div class="card"><div class="muted" style="font-size:.8rem;margin-bottom:8px">اكتب كلمات من الآية، أو السورة ورقم الآية مثل «2:255» أو «البقرة 255». البحث في نص ' + r.name + ' داخل الآية الواحدة.</div>' +
    '<div style="display:flex;gap:8px"><input id="qIn" placeholder="…" style="flex:1;font-family:inherit;font-size:.95rem;padding:9px;border:1px solid var(--line);border-radius:10px"><button class="primary" id="qGo">ابحث</button></div>' +
    '<div id="qOut" style="margin-top:10px"></div></div>';
  const out = appEl.querySelector('#qOut');
  const run = async () => {
    const val = appEl.querySelector('#qIn').value.trim();
    if (!val) return;
    out.innerHTML = '<div class="spinner">…</div>';
    let q;
    try { q = await loadQuran(r.key); } catch (e) { out.innerHTML = '<div class="note">تعذّر تحميل النص.</div>'; return; }
    const res = searchAyahs(q, val);
    if (!res.length) { out.innerHTML = '<div class="note">لا نتيجة في نص هذه الرواية.</div>'; return; }
    out.innerHTML = res.slice(0, 40).map((h) => '<button type="button" class="qres" data-page="' + h.page + '" data-s="' + h.s + '" data-a="' + h.a + '">' +
      '<span class="muted" style="font-size:.75rem;display:block">' + h.surah + ' · الآية ' + arNum(h.a) + ' · صفحة ' + arNum(h.page) + '</span>' +
      '<span class="txt" style="font-size:1.05rem;line-height:1.9;display:block">' + h.text + '</span></button>').join('');
    const qi = appEl.querySelector('#qIn');
    if (qi && qi.blur) qi.blur();
    window.scrollTo(0, 0);
  };
  appEl.querySelector('#qGo').addEventListener('click', run);
  appEl.querySelector('#qIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
  const openHit = (el) => {
    if (!el) return;
    ensureRiwaya();
    S.mushafPage = Number(el.getAttribute('data-page')) || 1;
    S.mushafFocus = { s: Number(el.getAttribute('data-s')), a: Number(el.getAttribute('data-a')) };
    nav('mushaf');
  };
  out.addEventListener('click', (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest('[data-page]') : null;
    openHit(el);
  });
  out.addEventListener('touchend', (ev) => {
    const el = ev.target && ev.target.closest ? ev.target.closest('[data-page]') : null;
    if (!el) return;
    ev.preventDefault();
    openHit(el);
  });
}

/* ============================ القبلة ============================ */
const KAABA = { lat: 21.4225, lng: 39.8262 };
function qiblaBearing(lat, lng) {
  const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
  const p1 = rad(lat), p2 = rad(KAABA.lat), dl = rad(KAABA.lng - lng);
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}
function kaabaDistanceKm(lat, lng) {
  const rad = (d) => d * Math.PI / 180;
  const R = 6371, dLat = rad(KAABA.lat - lat), dLng = rad(KAABA.lng - lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(KAABA.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(a))));
}
function cardinalAr(d) {
  const names = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
  return names[Math.round(((d % 360) + 360) % 360 / 45) % 8];
}
let qiblaWatch = { listeners: [], heading: null, absolute: false };
function stopQiblaWatch() {
  (qiblaWatch.listeners || []).forEach((l) => { try { window.removeEventListener(l.evt, l.fn, true); } catch (e) {} });
  qiblaWatch = { listeners: [], heading: null, absolute: false };
}
function compassSupported() {
  return typeof window.DeviceOrientationEvent !== 'undefined' || 'ondeviceorientationabsolute' in window;
}
function startQiblaWatch(onHeading, onNone) {
  stopQiblaWatch();
  if (!compassSupported()) { onNone('unsupported'); return; }
  let got = false;
  const read = (e, assumeAbsolute) => {
    let deg = null, absolute = assumeAbsolute;
    if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) { deg = e.webkitCompassHeading; absolute = true; }
    else if (typeof e.alpha === 'number' && e.alpha !== null && !isNaN(e.alpha)) { deg = (360 - e.alpha) % 360; absolute = absolute || !!e.absolute; }
    if (deg === null) return;
    if (!absolute && got) return; // عندنا قراءة مطلقة بالفعل، فالنسبية لا تلغيها
    got = true; qiblaWatch.heading = deg; qiblaWatch.absolute = absolute;
    onHeading(deg, absolute);
  };
  const pairs = [['deviceorientationabsolute', (e) => read(e, true)], ['deviceorientation', (e) => read(e, false)]];
  pairs.forEach(([evt, fn]) => { window.addEventListener(evt, fn, true); qiblaWatch.listeners.push({ evt, fn }); });
  setTimeout(() => { if (!got) onNone('silent'); }, 2500);
}
function viewQibla() {
  setTitle('القبلة');
  const st = prayerSettings();
  const bearing = qiblaBearing(st.lat, st.lng);
  const dist = kaabaDistanceKm(st.lat, st.lng);
  const where = st.mode === 'gps' ? 'موقعك الحالي' : (st.city + ' — ' + st.country);
  appEl.innerHTML = `
    <div class="card hero">
      <div class="muted">${where}</div>
      <div style="font-size:1.7rem;font-weight:800;margin-top:4px">${Math.round(bearing)}°</div>
      <div class="muted">اتجاه الكعبة: ${cardinalAr(bearing)} · المسافة التقديرية ${dist.toLocaleString('ar-EG')} كم</div>
    </div>
    <div class="card">
      <div class="q-wrap">
        <div class="q-dial" id="qDial">
          <span class="q-lbl q-n">ش</span><span class="q-lbl q-e">ق</span><span class="q-lbl q-s">ج</span><span class="q-lbl q-w">غ</span>
          <div class="q-needle" id="qNeedle"><div class="q-arrow"></div><div class="q-kaaba">${icon('kaaba',17)}</div></div>
        </div>
      </div>
      <div id="qStatus" class="muted" style="text-align:center;margin-top:6px">جارٍ تجربة بوصلة الجهاز…</div>
      <div id="qNote"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="ghost" id="btnCompass">تفعيل البوصلة</button>
        <button class="ghost" id="btnLoc">تحديث موقعي</button>
      </div>
      <p class="muted" style="font-size:.78rem;margin:10px 0 0">الحساب يجري داخل التطبيق من إحداثيات موقعك إلى إحداثيات الكعبة، ويعمل بلا إنترنت.</p>
    </div>
    <div class="card">
      <h2>لو البوصلة مش متاحة</h2>
      <p class="muted" style="margin:0;font-size:.9rem">وجّه أعلى الشاشة ناحية ${cardinalAr(0)} (الشمال)، ثم لف التليفون حتى يقابل السهم أعلى الشاشة — ساعتها تكون متجهًا إلى القبلة (${Math.round(bearing)}° ${cardinalAr(bearing)}). ولو معاك بوصلة يدوية، اضبط الشمال ثم اتجه ${Math.round(bearing)}° من الشمال مع عقارب الساعة.</p>
    </div>`;
  const needle = appEl.querySelector('#qNeedle');
  const status = appEl.querySelector('#qStatus');
  const note = appEl.querySelector('#qNote');
  const paint = (heading, absolute) => {
    // البوصلة تعمل: السهم بيدور بفرق الاتجاه عن اتجاه الجهاز
    needle.style.transform = 'rotate(' + (bearing - heading) + 'deg)';
    status.textContent = 'اتجاه الجهاز الآن ' + Math.round(heading) + '° — السهم يشير إلى القبلة'
      + (absolute ? '' : ' (قراءة نسبية: حرّك التليفون على شكل ٨ لمعايرتها)');
    note.innerHTML = '';
  };
  const fallback = (why) => {
    needle.style.transform = 'rotate(' + bearing + 'deg)';
    status.textContent = 'البوصلة غير متاحة' + (why === 'unsupported' ? ' (الجهاز لا يدعم مستشعر الاتجاه)' : ' (لم يصل قراءة من المستشعر)') + ' — السهم مثبَّت على الشمال في أعلى الشاشة';
    note.innerHTML = '<div class="note">اقرأ الاتجاه من الرقم: <b>' + Math.round(bearing) + '° ' + cardinalAr(bearing) + '</b> من الشمال مع عقارب الساعة. البوصلة الحيّة تحتاج مستشعر اتجاه في الجهاز وإذن من النظام.</div>';
  };
  startQiblaWatch(paint, fallback);
  appEl.querySelector('#btnCompass').addEventListener('click', async () => {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') { fallback('denied'); note.innerHTML = '<div class="note">لم يُسمح باستخدام البوصلة. الاتجاه لسه ظاهر بالرقم: <b>' + Math.round(bearing) + '° ' + cardinalAr(bearing) + '</b>.</div>'; return; }
      }
    } catch (e) {}
    startQiblaWatch(paint, fallback);
  });
  appEl.querySelector('#btnLoc').addEventListener('click', () => {
    if (!navigator.geolocation) { showToast('الجهاز لا يدعم تحديد الموقع.'); return; }
    showToast('جاري تحديد موقعك…');
    navigator.geolocation.getCurrentPosition((pos) => {
      LS.set('prayer', Object.assign(prayerSettings(), { mode: 'gps', lat: pos.coords.latitude, lng: pos.coords.longitude }));
      render('qibla', { skipPush: true });
    }, () => showToast('تعذّر الحصول على الموقع. استخدم مدينة من قسم المواقيت.'), { timeout: 12000, maximumAge: 60000 });
  });
}

/* ============================ المواقيت ============================ */
function viewPrayer() {
  setTitle('مواقيت الصلاة');
  const st = prayerSettings();
  const times = todayTimes(st);
  const np = nextPrayer(times);
  const cities = CITIES.filter((c) => c[0] === st.country);
  appEl.innerHTML = `
    <div class="card hero">
      <div class="muted">${st.mode === 'gps' ? 'الموقع الحالي' : st.city + ' — ' + st.country}</div>
      <div style="font-size:1.1rem;font-weight:700;margin-top:4px">${PRAYER_NAMES[np.key]} ${fmtTime(times[np.key])}</div>
      <div class="muted">بعد ${fmtDur(np.mins)}</div>
    </div>
    <div class="card">
      <table class="times">
        ${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => `<tr class="${k === np.key ? 'next' : ''}"><td>${PRAYER_NAMES[k]}</td><td>${fmtTime(times[k])}</td></tr>`).join('')}
      </table>
      <div class="muted" style="margin-top:8px">الطريقة: ${METHODS[st.method].name} · العصر: ${st.asrHanafi ? 'الحنفي' : 'الشافعي'}</div>
    </div>
    <div class="card">
      <h2>الإعدادات</h2>
      <label class="field">الطريقة
        <select id="selMethod">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}" ${k === st.method ? 'selected' : ''}>${v.name}</option>`).join('')}</select>
      </label>
      <label class="field">المذهب في العصر
        <select id="selAsr"><option value="0" ${!st.asrHanafi ? 'selected' : ''}>الشافعي (ظل مثل المثل)</option><option value="1" ${st.asrHanafi ? 'selected' : ''}>الحنفي (ظل مثلا المثل)</option></select>
      </label>
      <label class="field">الدولة
        <select id="selCountry">${COUNTRIES.map((c) => `<option ${c.c === st.country ? 'selected' : ''}>${c.c}</option>`).join('')}</select>
      </label>
      <label class="field">المدينة
        <select id="selCity">${cities.map((c) => `<option value="${c[1]}" ${c[1] === st.city ? 'selected' : ''}>${c[1]}</option>`).join('')}</select>
      </label>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">
        <button class="ghost" id="btnGps">استخدم موقعي الحالي</button>
        <button class="ghost" id="btnReset">إرجاع الضبط</button>
      </div>
      <h2 style="margin-top:6px">ضبط الدقائق</h2>
      <div class="grid">
        ${['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => `
          <label class="field">${PRAYER_NAMES[k]}
            <input type="number" data-adj="${k}" value="${st.adjust[k] || 0}" min="-30" max="30" step="1">
          </label>`).join('')}
      </div>
      <p class="muted" style="font-size:.78rem">المواقيت تُحسب داخل التطبيق من موقعك (حساب فلكي) بلا إنترنت، فتصحّحها بدقائق إن اختلفت عن مسجدك.</p>
    </div>`;
  const save = (patch) => { LS.set('prayer', Object.assign(prayerSettings(), patch)); render('prayer', { skipPush: true }); };
  $('#selMethod').addEventListener('change', (e) => save({ method: e.target.value, methodManual: true }));
  $('#selAsr').addEventListener('change', (e) => save({ asrHanafi: e.target.value === '1' }));
  $('#selCountry').addEventListener('change', (e) => {
    const c = e.target.value;
    const list = CITIES.filter((x) => x[0] === c);
    const first = list[0] || ['', '—', 30, 31];
    const m = (COUNTRIES.find((x) => x.c === c) || {}).m || 'mwl';
    save({ country: c, city: first[1], lat: first[2], lng: first[3], method: m, mode: 'city' });
  });
  $('#selCity').addEventListener('change', (e) => {
    const c = CITIES.find((x) => x[0] === st.country && x[1] === e.target.value);
    if (c) save({ city: c[1], lat: c[2], lng: c[3], mode: 'city' });
  });
  $('#btnReset').addEventListener('click', () => save({ adjust: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 } }));
  $('#btnGps').addEventListener('click', () => {
    if (!navigator.geolocation) { alert('الجهاز لا يدعم تحديد الموقع'); return; }
    navigator.geolocation.getCurrentPosition((pos) => {
      save({ mode: 'gps', lat: pos.coords.latitude, lng: pos.coords.longitude, city: 'موقعي', country: st.country });
    }, () => alert('تعذّر الحصول على الموقع. اختر المدينة يدويًا.'), { timeout: 10000 });
  });
  appEl.querySelectorAll('[data-adj]').forEach((inp) => inp.addEventListener('change', () => {
    const adj = Object.assign({}, prayerSettings().adjust);
    adj[inp.dataset.adj] = Number(inp.value) || 0;
    LS.set('prayer', Object.assign(prayerSettings(), { adjust: adj }));
    render('prayer', { skipPush: true });
  }));
}

/* ============================ الأذكار ============================ */
async function viewAdhkar() {
  setTitle('الأذكار');
  appEl.innerHTML = '<div class="spinner">…</div>';
  const d = await getJSON('data/adhkar.json');
  const today = new Date().toISOString().slice(0, 10);
  const prog = LS.get('adhkar:' + today, {});
  appEl.innerHTML = d.groups.map((g, gi) => `
    <div class="card">
      <h2>${g.title}</h2>
      ${g.items.map((it, i) => {
        const k = gi + ':' + i, c = prog[k] || 0, done = c >= it.repeat;
        return `<div class="dhikr ${done ? 'done' : ''}" data-k="${k}">
          <div class="t">${it.text}</div>
          <div class="counter">
            <div class="muted">التكرار: ${it.repeat}</div>
            <div class="count">${c} / ${it.repeat}</div>
          </div>
        </div>`;
      }).join('')}
    </div>`).join('') + `<div class="muted" style="text-align:center">المصدر: حصن المسلم</div>`;
  appEl.querySelectorAll('.dhikr').forEach((el) => el.addEventListener('click', () => {
    const k = el.dataset.k;
    const p = LS.get('adhkar:' + today, {});
    const [gi, i] = k.split(':').map(Number);
    const item = d.groups[gi].items[i];
    p[k] = Math.min((p[k] || 0) + 1, item.repeat);
    LS.set('adhkar:' + today, p);
    el.querySelector('.count').textContent = p[k] + ' / ' + item.repeat;
    if (p[k] >= item.repeat) el.classList.add('done');
    if (navigator.vibrate) navigator.vibrate(12);
  }));
}

/* ============================ التسبيح ============================ */
const ADHKAR_TASBIH = ['سبحان الله', 'الحمد لله', 'الله أكبر', 'لا إله إلا الله', 'أستغفر الله', 'لا حول ولا قوة إلا بالله'];
function viewTasbih() {
  setTitle('التسبيح');
  const st = LS.get('tasbih', { current: 'سبحان الله', count: 0, totals: {} });
  appEl.innerHTML = `
    <div class="card" style="text-align:center">
      <div class="muted">${st.current}</div>
      <div class="big-count" id="cnt">${st.count}</div>
      <button class="primary" id="tap" style="width:100%;padding:22px;font-size:1.1rem">سبّح</button>
      <div style="display:flex;gap:8px;margin-top:10px">
        <button class="ghost" id="reset" style="flex:1">تصفير</button>
      </div>
      <div class="muted" style="margin-top:10px">مجموع هذا الذكر: <b id="tot">${st.totals[st.current] || 0}</b></div>
    </div>
    <div class="card">
      <h2>اختر الذكر</h2>
      <div class="chips" id="chips">
        ${ADHKAR_TASBIH.map((z) => `<span class="chip" data-z="${z}" style="${z === st.current ? 'background:#0d3b2e;color:#fff' : ''}">${z}</span>`).join('')}
      </div>
    </div>`;
  const save = (patch) => LS.set('tasbih', Object.assign(LS.get('tasbih', { current: 'سبحان الله', count: 0, totals: {} }), patch));
  $('#tap').addEventListener('click', () => {
    const s = LS.get('tasbih', { current: 'سبحان الله', count: 0, totals: {} });
    s.count += 1; s.totals[s.current] = (s.totals[s.current] || 0) + 1;
    LS.set('tasbih', s);
    $('#cnt').textContent = s.count; $('#tot').textContent = s.totals[s.current];
    if (navigator.vibrate) navigator.vibrate(10);
  });
  $('#reset').addEventListener('click', () => {
    const s = LS.get('tasbih', { current: 'سبحان الله', count: 0, totals: {} });
    s.count = 0; LS.set('tasbih', s); $('#cnt').textContent = 0;
  });
  appEl.querySelectorAll('[data-z]').forEach((c) => c.addEventListener('click', () => {
    const s = LS.get('tasbih', { current: 'سبحان الله', count: 0, totals: {} });
    s.current = c.dataset.z; s.count = 0; LS.set('tasbih', s); render('tasbih', { skipPush: true });
  }));
}


/* ============================ ملاحظاتي ============================ */
function viewNotes() {
  setTitle('ملاحظاتي وتسجيلاتي');
  const recs = recsAll().slice().sort((a, b) => b.ts - a.ts);
  const recBlock = recs.length ? `<div class="card"><h2>تسجيلاتي</h2>${recs.map((r) => `
      <div class="row"><div><div>${surahLabel(r.surah)} · الآية ${r.ayah}</div>
      <div class="muted" style="font-size:.75rem">${r.riwaya} · ${new Date(r.ts).toLocaleString('ar-EG')}</div></div>
      <div style="display:flex;gap:6px"><button class="ghost" data-replay="${r.id}">تشغيل</button>
      <button class="ghost" data-redel="${r.id}">حذف</button></div></div>`).join('')}</div>` : '';
  const all = notesAll().slice().sort((a, b) => b.ts - a.ts);
  if (!all.length) {
    appEl.innerHTML = recBlock + `<div class="note">لا توجد ملاحظات بعد. افتح آية من أي رواية ثم اضغط «ملاحظة».</div>`;
    bindRecList();
    return;
  }
  appEl.innerHTML = recBlock + all.map((n) => {
    const r = S.riwayaByKey && S.riwayaByKey[n.riwaya];
    return `<div class="card">
      <div class="muted" style="font-size:.78rem">${n.riwaya} · ${surahLabel(n.surah)} · الآية ${n.ayah}</div>
      <div style="white-space:pre-wrap;margin-top:6px">${n.text.replace(/</g,'&lt;')}</div>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="ghost" data-jump="${n.riwaya}|${n.surah}">فتح الآية</button>
        <button class="ghost" data-delnote="${n.riwaya}|${n.surah}|${n.ayah}">حذف</button>
      </div>
    </div>`;
  }).join('');
  bindRecList();
  appEl.querySelectorAll('[data-delnote]').forEach((b) => b.addEventListener('click', () => {
    const [r, s, a] = b.dataset.delnote.split('|');
    saveNote(r, Number(s), Number(a), '');
    render('notes', { skipPush: true });
  }));
  appEl.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
    const [rlabel, s] = b.dataset.jump.split('|');
    const info = (S.riwayaByKey || {})[rlabel];
    if (!info) { showToast('الرواية غير متاحة'); return; }
    S.riwaya = info; S.surah = Number(s);
    nav('reader');
  }));
}

function bindRecList() {
  appEl.querySelectorAll('[data-replay]').forEach((b) => b.addEventListener('click', () => playRec(b.dataset.replay)));
  appEl.querySelectorAll('[data-redel]').forEach((b) => b.addEventListener('click', async () => {
    await deleteRec(b.dataset.redel); showToast('تم حذف التسجيل'); render('notes', { skipPush: true });
  }));
}


/* ============================ التسميع ============================ */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
function arNorm(t) {
  return (t || '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ').trim();
}
function similarWords(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (Math.abs(a.length - b.length) > 2) return 0;
  let same = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] === b[i]) same++;
  return same / Math.max(a.length, b.length);
}
function matchRatio(spoken, verse) {
  const vw = arNorm(verse).split(' ').filter(Boolean);
  const sw = arNorm(spoken).split(' ').filter(Boolean);
  if (!vw.length || !sw.length) return 0;
  let used = new Array(sw.length).fill(false), hit = 0;
  vw.forEach((w) => {
    let best = -1, bestScore = 0;
    sw.forEach((x, i) => { if (used[i]) return; const sc = similarWords(w, x); if (sc > bestScore) { bestScore = sc; best = i; } });
    if (best >= 0 && bestScore >= 0.7) { used[best] = true; hit++; }
  });
  return hit / vw.length;
}

function viewTasmee() {
  setTitle('التسميع');
  ensureRiwaya();
  loadQuran(S.riwaya.key).then((q) => {
    appEl.innerHTML = `<div class="card"><h2>${S.riwaya.name}</h2>
      <div class="muted">يُخفى النص، وتُسمّع من حفظك. الكشف اليدوي هو الأساس، والتعرّف على الصوت مساعد عند توفره.</div></div>
      <div class="surah-grid">${q.surahs.map((s) => `<button data-ts="${s.n}">${s.name.replace('سورة ', '')}<small>${s.ayahs.length} آية</small></button>`).join('')}</div>`;
    appEl.querySelectorAll('[data-ts]').forEach((b) => b.addEventListener('click', () => { S.surah = Number(b.dataset.ts); nav('tasmeeSession'); }));
  });
}

async function viewTasmeeSession() {
  const r = S.riwaya, sn = S.surah;
  const q = await loadQuran(r.key);
  const surah = q.surahs.find((s) => s.n === sn);
  setTitle('تسميع ' + surah.name);
  const st = { revealed: new Set(), auto: new Set(), mistakes: new Set(), idx: 0 };
  const SR_OK = !!SR;

  function render() {
    appEl.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <b>${surah.name} — ${r.name}</b>
          <span class="muted">${st.revealed.size} / ${surah.ayahs.length}</span>
        </div>
        <div class="muted" style="font-size:.78rem;margin-top:4px">${SR_OK ? 'التعرّف على الصوت متاح في هذا المتصفح، وقد يخطئ في العربية؛ الكشف اليدوي هو الأساس.' : 'التعرّف على الصوت غير متاح في هذا الجهاز (شائع في WebView على أندرويد)؛ التسميع هنا بالكشف اليدوي.'}</div>
      </div>
      ${surah.ayahs.map((a, i) => {
        const shown = st.revealed.has(i);
        const isMistake = st.mistakes.has(i);
        return `<div class="ayah ${isMistake ? 'mistake' : ''}" data-i="${i}">
          <div class="txt" style="${shown ? '' : 'filter:blur(7px);user-select:none'}">${shown ? a.t : a.t.replace(/[^\s]/g, '•')} <span class="num">${a.n}</span></div>
          <div class="acts">
            ${shown ? '' : `<button data-reveal="${i}">اكشف الآية</button>`}
            ${SR_OK && !shown ? `<button data-listen="${i}">${icon('mic',13)} سمّع</button>` : ''}
            <button data-mistake="${i}">${isMistake ? 'إزالة وسم الخطأ' : 'وسم خطأ'}</button>
            <button data-layer2="tafsir" data-a="${a.n}">التفسير</button>
          </div>
          <div class="muted" data-hint="${i}" style="font-size:.75rem"></div>
        </div>`;
      }).join('')}
      <div class="card" id="summary"></div>`;

    appEl.querySelectorAll('[data-reveal]').forEach((b) => b.addEventListener('click', () => { st.revealed.add(Number(b.dataset.reveal)); render(); }));
    appEl.querySelectorAll('[data-mistake]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.mistake); st.mistakes.has(i) ? st.mistakes.delete(i) : st.mistakes.add(i); render();
    }));
    appEl.querySelectorAll('[data-layer2]').forEach((b) => b.addEventListener('click', () => openSheet(Number(b.dataset.a), b.dataset.layer2)));
    appEl.querySelectorAll('[data-listen]').forEach((b) => b.addEventListener('click', () => listen(Number(b.dataset.listen))));
    const sm = appEl.querySelector('#summary');
    sm.innerHTML = `<b>الملخّص</b><div class="muted" style="margin-top:6px">
      ظهرت بالتسميع: ${st.auto.size} · احتاجت كشفًا يدويًا: ${st.revealed.size - st.auto.size} · وُسمت خطأً: ${st.mistakes.size}</div>`;
  }

  function listen(i) {
    const a = surah.ayahs[i];
    const rec = new SR();
    rec.lang = 'ar-SA'; rec.interimResults = false; rec.maxAlternatives = 3; rec.continuous = false;
    const hint = () => appEl.querySelector('[data-hint="' + i + '"]');
    if (hint()) hint().textContent = 'جاري الاستماع…';
    rec.onresult = (ev) => {
      let best = 0, heard = '';
      for (const alt of ev.results[0]) {
        const ratio = matchRatio(alt.transcript, a.t);
        if (ratio > best) { best = ratio; heard = alt.transcript; }
      }
      if (best >= 0.6) {
        st.revealed.add(i); st.auto.add(i);
        showToast('ظهرت الآية بالتسميع (' + Math.round(best * 100) + '٪ تطابق)');
      } else {
        if (hint()) hint().textContent = 'لم يتعرّف بوضوح (' + Math.round(best * 100) + '٪). اكشف يدويًا أو أعد المحاولة.';
      }
      render();
    };
    rec.onerror = () => { if (hint()) hint().textContent = 'تعذّر الاستماع. استخدم الكشف اليدوي.'; };
    try { rec.start(); } catch (e) { if (hint()) hint().textContent = 'تعذّر بدء الاستماع.'; }
  }

  render();
}


/* ============================ دروس القراءات ============================ */
async function viewLessons() {
  setTitle('دروس القراءات');
  appEl.innerHTML = '<div class="spinner">…</div>';
  let d;
  try { d = await getJSON('data/lessons.json'); } catch (e) { appEl.innerHTML = '<div class="note">تعذّر تحميل الدروس.</div>'; return; }
  appEl.innerHTML = `<div class="note" style="margin-bottom:12px">${d.note}</div>` + d.groups.map((g, gi) => `
    <div class="card">
      <h2>${g.title}</h2>
      ${g.items.map((v, i) => `<div class="row" data-v="${v.id}" data-t="${encodeURIComponent(v.title)}">
        <div style="flex:1">
          <div>${v.label}</div>
          <div class="muted" style="font-size:.75rem">${v.channel} · ${v.dur}</div>
        </div>
        <button class="ghost" data-play="${v.id}">${icon('play',14)}</button>
      </div>`).join('')}
    </div>`).join('');
  appEl.querySelectorAll('[data-play]').forEach((b) => b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const row = b.closest('[data-v]');
    openVideo(b.dataset.play, decodeURIComponent(row.dataset.t));
  }));
}

function openVideo(id, title) {
  if (!online()) { showToast('الفيديوهات تحتاج إنترنت؛ بقية التطبيق يعمل بلا نت.'); return; }
  let ov = document.getElementById('videoOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'videoOverlay';
    ov.className = 'video-overlay';
    document.body.appendChild(ov);
  }
  ov.innerHTML = `<div class="video-box">
    <div class="video-head"><strong>${title}</strong><button id="videoClose" class="icon-btn">${icon('close',16)}</button></div>
    <div class="video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="${title}"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowfullscreen referrerpolicy="strict-origin-when-cross-origin" frameborder="0"></iframe></div>
    <div class="muted" style="font-size:.75rem;padding:8px 4px">المصدر: يوتيوب (youtube-nocookie). يحتاج إنترنت.</div>
  </div>`;
  ov.classList.add('show');
  ov.querySelector('#videoClose').addEventListener('click', closeVideo);
  ov.addEventListener('click', (e) => { if (e.target === ov) closeVideo(); });
}
function closeVideo() {
  const ov = document.getElementById('videoOverlay');
  if (!ov) return;
  ov.classList.remove('show');
  ov.innerHTML = '';
}


/* ============================ الحج والعمرة ============================ */
async function viewHajj() {
  setTitle('الحج والعمرة');
  appEl.innerHTML = '<div class="spinner">…</div>';
  let d;
  try { d = await getJSON('data/hajj.json'); } catch (e) { appEl.innerHTML = '<div class="note">تعذّر تحميل القسم.</div>'; return; }
  const srcName = (id) => (d.sources.find((x) => x.id === id) || {}).name || id;
  appEl.innerHTML = `<div class="note" style="margin-bottom:12px">${d.note}</div>` +
    d.sections.map((sec, i) => `
      <div class="card">
        <h2 class="hajj-head" data-sec="${i}" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer">
          <span>${sec.title}</span><span class="muted">${sec.items.length}</span>
        </h2>
        <div class="hajj-body ${i === 0 ? '' : 'hidden'}">
          ${sec.items.map((it) => `
            <div class="hajj-item">
              ${it.label ? `<div class="muted" style="font-size:.72rem">${it.label}</div>` : ''}
              <div class="hajj-txt">${it.t}</div>
              ${it.q ? `<div class="hajj-q">${it.q}</div>` : ''}
              ${it.dispute ? `<div class="muted" style="font-size:.75rem;color:#8a6a3a">مسألة خلافية: ${it.d || 'نبّه المصدر على الخلاف فيها.'}</div>` : ''}
              <div class="muted" style="font-size:.72rem">المصدر: ${srcName(it.src)}</div>
            </div>`).join('')}
        </div>
      </div>`).join('') +
    `<div class="card"><h2>المصادر</h2>${d.sources.map((s) => `<div class="row" style="align-items:flex-start">
      <div><div>${s.name}</div><div class="muted" style="font-size:.75rem">${s.note || ''}</div>
      <div class="muted" style="font-size:.72rem;word-break:break-all">${s.url}</div></div></div>`).join('')}</div>`;
  appEl.querySelectorAll('.hajj-head').forEach((h) => h.addEventListener('click', () => {
    const body = h.nextElementSibling;
    body.classList.toggle('hidden');
  }));
}


/* ============================ عرض المصحف (صفحات) ============================ */
const AR_DIGITS = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
function arNum(n) { return String(n).split('').map((d) => AR_DIGITS[+d] || d).join(''); }

async function viewMushaf() {
  const r = ensureRiwaya();
  let q;
  try { q = await loadQuran(r.key); } catch (e) {
    appEl.innerHTML = '<div class="note">تعذّر تحميل نص المصحف (' + (e && e.message ? e.message : 'خطأ') + '). تأكد من أن التطبيق مكتمل التحميل ثم أعد المحاولة.</div>';
    return;
  }
  setTitle('مصحف ' + r.name);
  const page = S.mushafPage || (Number(LS.get('mpage', 1)) || 1);
  S.mushafPage = page;
  LS.set('mpage', page);
  // اجمع آيات الصفحة من كل السور
  const items = [];
  q.surahs.forEach((s) => {
    s.ayahs.forEach((a) => { if ((a.p || 1) === page) items.push({ s, a }); });
  });
  const farsh = {};
  const withTimeout = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(() => res(null), ms))]);
  for (const sn of [...new Set(items.map((x) => x.s.n))]) {
    try {
      const part = await withTimeout(getJSON('data/farsh/' + sn + '.json'), 2500);
      if (part) Object.assign(farsh, part);
    } catch (e) {}
  }
  const html = [];
  let lastSurah = null;
  items.forEach(({ s, a }) => {
    if (s.n !== lastSurah) {
      lastSurah = s.n;
      html.push(`<div class="m-page-surah">سورة ${s.name.replace('سورة ', '')}</div>`);
      if (s.n !== 1 && s.n !== 9) html.push(`<div class="m-page-basmalah">${q.bismillah}</div>`);
    }
    const hn = Array.isArray(a.h) ? a.h[0] : a.h;
    const f = hn && farsh[hn] ? farsh[hn] : null;
    let txt = a.t;
    if (f) {
      // إبراز الكلمة فقط حين تنطبق عبارة المصدر على نص الآية انطباقًا تامًا
      f.forEach((it) => {
        if (it.w && txt.indexOf(it.w) >= 0) {
          txt = txt.replace(it.w, '<mark class="m-word">' + it.w + '</mark>');
        }
      });
    }
    html.push(`<span class="m-ayah ${f ? 'has-diff' : ''}" data-hn="${hn || ''}" data-s="${s.n}" data-a="${a.n}">${txt}<span class="m-num">${arNum(a.n)}</span></span> `);
  });
  appEl.innerHTML = `
    <div class="m-bar">
      <button class="ghost" id="mPrev">${icon('chevronRight',14)} السابقة</button>
      <span class="muted">صفحة ${arNum(page)} من ${arNum(q.page_count)}</span>
      <button class="ghost" id="mNext">التالية ${icon('chevronLeft',14)}</button>
    </div>
    <div class="m-tools">
      <input id="mJump" inputmode="numeric" placeholder="رقم الصفحة" aria-label="رقم الصفحة">
      <button class="ghost" id="mGo">انتقال إلى صفحة</button>
      <button class="ghost" id="mSearchBtn">بحث عن آية</button>
      <button class="ghost" id="mMark">${icon('bookmark',14)} علامة على الصفحة</button>
      <button class="ghost" id="mSurah">${icon('list',14)} السور</button>
      <button class="ghost" id="mRiwaya">${icon('book',14)} ${r.name}</button>
    </div>
    <div id="mWrap" class="m-wrap">
    <div class="m-page ${r.key === 'warsh' ? 'font-warsh' : ''}" style="font-size:${mushafFont()}rem">${html.join('')}
      <div class="m-page-foot">${arNum(page)}</div>
    </div>
    </div>
    <div class="muted" style="font-size:.75rem;text-align:center;margin:8px 0">
      حدود الصفحات وأرقامها من طبعة المصدر (${q.name} — ${q.page_count} صفحة). الآيات المظلَّلة فيها قراءة مختلفة مسجّلة في المصدر؛ اضغط عليها لعرض الأوجه في الهامش.
    </div>`;
  const goPage = (p, dir) => {
    const np = Math.max(1, Math.min(q.page_count, p));
    if (np === page) { showToast(dir === 'next' ? 'آخر صفحة في المصحف' : 'أول صفحة في المصحف'); return; }
    S.mushafPage = np; S.mushafFocus = null; S.mushafTurn = dir;
    render('mushaf', { skipPush: true });
  };
  appEl.querySelector('#mPrev').addEventListener('click', () => goPage(page - 1, 'prev'));
  appEl.querySelector('#mNext').addEventListener('click', () => goPage(page + 1, 'next'));
  attachSwipe(appEl.querySelector('#mWrap'), {
    next: () => goPage(page + 1, 'next'),
    prev: () => goPage(page - 1, 'prev'),
  });
  if (S.mushafTurn) {
    const w = appEl.querySelector('#mWrap');
    if (w) { w.classList.add(S.mushafTurn === 'next' ? 'm-turn-next' : 'm-turn-prev'); }
    S.mushafTurn = null;
  }
  const jumpTo = (val) => {
    const n = arToNum(val);
    if (!n) { showToast('اكتب رقم صفحة'); return; }
    const p2 = Math.max(1, Math.min(q.page_count, n));
    if (p2 !== n) showToast('الصفحات من ١ إلى ' + arNum(q.page_count) + '، فُتحت الصفحة ' + arNum(p2));
    S.mushafPage = p2; S.mushafFocus = null;
    render('mushaf', { skipPush: true });
  };
  const jEl = appEl.querySelector('#mJump');
  appEl.querySelector('#mGo').addEventListener('click', () => jumpTo(jEl.value));
  jEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') jumpTo(jEl.value); });
  appEl.querySelector('#mSearchBtn').addEventListener('click', () => nav('search'));
  const rwBtn = appEl.querySelector('#mRiwaya');
  if (rwBtn) rwBtn.addEventListener('click', () => nav('qiraat'));
  const sBtn = appEl.querySelector('#mSurah');
  if (sBtn) sBtn.addEventListener('click', () => openSurahPicker(q));
  appEl.querySelector('#mMark').addEventListener('click', () => {
    const on = markToggle({ rawisKey: r.rawisKey, name: r.name, qiraa: r.qiraa, page: page, s: 0, a: 0, ts: Date.now() });
    showToast(on ? 'أُضيفت الصفحة ' + arNum(page) + ' إلى العلامات' : 'أُزيلت العلامة');
  });
  appEl.querySelectorAll('.m-ayah.has-diff').forEach((el) => el.addEventListener('click', () => openFarshMargin(el.dataset.s, el.dataset.a, el.dataset.hn)));
  appEl.querySelectorAll('mark.m-word').forEach((mk) => mk.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const ay = mk.closest('.m-ayah');
    if (!ay) return;
    openWordPanel(Number(ay.dataset.s), Number(ay.dataset.a), ay.dataset.hn, mk.textContent);
  }));
  if (S.mushafFocus) {
    const el = appEl.querySelector('[data-s="' + S.mushafFocus.s + '"][data-a="' + S.mushafFocus.a + '"]');
    if (el) { el.classList.add('m-focus'); el.scrollIntoView({ block: 'center' }); }
  }
}

function openSurahPicker(q) {
  const box = $('#sheetBody');
  $('#sheetTitle').textContent = 'السور';
  $('#sheet').classList.remove('hidden');
  box.innerHTML = '<div class="muted" style="font-size:.78rem;margin-bottom:8px">اختر سورة للانتقال إلى أول صفحة فيها.</div>' +
    '<div class="sp-grid">' + q.surahs.map((s) => {
      const p = s.ayahs && s.ayahs[0] ? (s.ayahs[0].p || 1) : 1;
      return '<button class="sp-item" data-sp="' + p + '"><span>' + s.name.replace('سورة ', '') + '</span><small>' + arNum(p) + '</small></button>';
    }).join('') + '</div>';
  box.querySelectorAll('[data-sp]').forEach((b) => b.addEventListener('click', () => {
    $('#sheet').classList.add('hidden');
    S.mushafPage = Number(b.dataset.sp) || 1;
    S.mushafFocus = null;
    render('mushaf', { skipPush: true });
  }));
}

async function openFarshMargin(sn, an, hn) {
  let f;
  try { f = await getJSON('data/farsh/' + sn + '.json'); } catch (e) { return; }
  const items = f[hn];
  if (!items) { showToast('لا توجد قراءات مسجّلة لهذه الآية.'); return; }
  const q = await loadQuran(S.riwaya.key);
  const surah = q.surahs.find((x) => x.n === Number(sn));
  const ayah = surah && surah.ayahs.find((x) => x.n === Number(an));
  const text = ayah ? ayah.t : '';
  const body = $('#sheetBody');
  $('#sheetTitle').textContent = 'هامش القراءات — ' + (surah ? surah.name : '') + ' ' + an;
  $('#sheet').classList.remove('hidden');
  body.innerHTML = items.map((it) => {
    // هل يمكن تحديد الكلمة بدقة؟ نبحث عن العبارة كما وردت في المصدر داخل نص الآية
    let where = 'داخل الآية';
    let exact = false;
    if (it.w && text.indexOf(it.w) >= 0) { exact = true; where = 'الكلمة: ' + it.w; }
    return `<div class="card" style="padding:10px;margin-bottom:8px">
      <div class="muted" style="font-size:.75rem">${exact ? 'الموضع محدد بالكلمة' : 'الاختلاف داخل الآية (لم نستطع تحديد الكلمة بيقين)'}</div>
      <div style="font-size:.9rem;margin:4px 0">${where}</div>
      ${it.v.map((v) => `<div style="margin:6px 0">
        <div style="font-size:.95rem">${v.t}</div>
        <div class="muted" style="font-size:.72rem">${v.r.join(' · ')}</div>
      </div>`).join('')}
      <div class="muted" style="font-size:.72rem;color:#8a6a3a">الحكم: غير مذكور في بيانات المصدر — يحتاج مراجعة شيخ.</div>
    </div>`;
  }).join('') + `<div class="muted" style="font-size:.75rem">المصدر: «القراءات في كل آية» — الموسوعة القرآنية. النص والأوجه منقولة كما وردت، ولا نُضيف حكمًا من عندنا.</div>`;
}

/* ============================ المصادر ============================ */
function viewSources() {
  setTitle('المصادر');
  const cat = S.catalog || { sources: [] };
  appEl.innerHTML = `<div class="card"><h2>المصادر والتراخيص</h2>
    ${(cat.sources || []).map((s) => `<div class="row" style="align-items:flex-start">
      <div><div><b>${s.name}</b></div><div class="muted" style="font-size:.8rem">${s.used || ''}</div>
      <div class="muted" style="font-size:.75rem">${s.note || ''}</div></div>
    </div>`).join('')}
    <hr class="sep">
    <p class="muted" style="font-size:.82rem">نصوص المصاحف برواياتها كما أصدرها مجمع الملك فهد لطباعة المصحف الشريف، منشورة عبر الموسوعة القرآنية (quranpedia.net) بلا تعديل. القراءات في كل آية والتفسير الميسر والتبيان في إعراب القرآن والمتشابهات من الموسوعة نفسها. الأذكار من حصن المسلم (hisnmuslim.com).</p>
    <p class="muted" style="font-size:.82rem">ما لا يوجد له مصدر منشور لا نعرضه: أصول الروايات والتحريرات.</p>
    </div>`;
}
$('#srcBtn').addEventListener('click', () => nav('sources'));


/* ============================ تحديث التطبيق ============================ */
const APP_VERSION = 32;

window.addEventListener('unhandledrejection', (e) => {
  try { showToast('خطأ: ' + ((e.reason && e.reason.message) ? e.reason.message : String(e.reason))); } catch (_) {}
});
window.addEventListener('error', (e) => {
  try { showToast('خطأ: ' + (e.message || 'خطأ غير معروف')); } catch (_) {}
});
const APK_URL = 'https://github.com/abrahammohamed143-bit/mishaf-alqiraat/releases/latest/download/mishaf-qiraat.apk';

function showUpdateBanner(text, onClick, kind) {
  let b = document.getElementById('updateBar');
  if (!b) {
    b = document.createElement('div');
    b.id = 'updateBar';
    document.body.appendChild(b);
  }
  b.className = 'update-bar' + (kind === 'sw' ? ' sw' : '');
  b.innerHTML = `<span>${text}</span><button id="updGo">${kind === 'sw' ? 'إعادة تحميل' : 'تنزيل'}</button><button id="updX" aria-label="إغلاق">${icon('close',14)}</button>`;
  b.classList.add('show');
  b.querySelector('#updGo').addEventListener('click', onClick);
  b.querySelector('#updX').addEventListener('click', () => b.classList.remove('show'));
}

async function checkAppVersion() {
  if (!navigator.onLine) return;
  const last = LS.get('versionCheck', 0);
  if (Date.now() - last < 6 * 60 * 60 * 1000) return;
  LS.set('versionCheck', Date.now());
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = await r.json();
    if (v && Number(v.version) > APP_VERSION) {
      showUpdateBanner('فيه تحديث جديد للتطبيق', () => { window.location.href = v.apk || APK_URL; }, 'apk');
    }
  } catch (e) { /* بلا نت أو الملف غير موجود: نتجاهل بهدوء */ }
}

function watchServiceWorker(reg) {
  if (!reg) return;
  const notify = (worker) => {
    if (!worker) return;
    if (navigator.serviceWorker.controller) {
      showUpdateBanner('فيه نسخة جديدة من التطبيق — أعد التحميل لتظهر', () => {
        worker.postMessage({ type: 'SKIP_WAITING' });
        setTimeout(() => window.location.reload(), 300);
      }, 'sw');
    }
  };
  if (reg.waiting) notify(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    if (!w) return;
    w.addEventListener('statechange', () => { if (w.state === 'installed') notify(w); });
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => {});
  // فحص دوري خفيف مرة كل ساعة أثناء فتح التطبيق
  setInterval(() => { reg.update().catch(() => {}); }, 60 * 60 * 1000);
}

/* ============================ البدء ============================ */
window.__mishaf = () => ({ src: A.src, paused: A.paused, t: A.currentTime, dur: A.duration, err: A.error && A.error.code, state: audioState });

(async function boot() {
  try { S.catalog = await getJSON('data/catalog.json'); } catch (e) {}
  try { S.audio = await getJSON('data/audio.json'); } catch (e) { S.audio = {}; }
  S.riwayaByKey = {};
  if (S.catalog) {
    S.catalog.qiraat.forEach((q) => q.rawis.forEach((r) => {
      S.riwayaByKey[r.name + ' عن ' + q.short_name] = {
        key: r.has_text ? mushafKeyFor(r.mushaf_key) : null,
        name: r.name + ' عن ' + q.short_name,
        rawisKey: r.name + ' عن ' + q.short_name,
        hasText: r.has_text, qiraa: q.short_name,
      };
    }));
  }
  render('home');
  checkAppVersion();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(watchServiceWorker).catch(() => {});
  }
})();
