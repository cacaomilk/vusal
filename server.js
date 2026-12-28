/* VUSAL — standalone server.
 * Serves the game files and hosts online rooms over plain HTTP long-polling
 * (no dependencies, works behind the preview proxy without WebSocket upgrades).
 */
'use strict';
var http = require('http');
var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var engine = require('./engine.js');
var TutorCoach = require('./tutor_coach.js');
var MatchAnalysis = require('./move_analysis.js');
var JAZZ_TRACKS = require('./jazz_data.js');

var ROOT = __dirname;
var JAZZ_PROBE = path.join(ROOT, 'assets', 'jazz', '026.mp3');
if ((!fs.existsSync(path.join(ROOT, 'assets', 'cards', 'bc1.png')) || !fs.existsSync(JAZZ_PROBE)) &&
    fs.existsSync(path.join(ROOT, 'unpack-assets.js')) &&
    fs.existsSync(path.join(ROOT, 'assets.zip'))) {
  try { require('./unpack-assets.js'); } catch (e) { console.error('unpack-assets:', e.message); }
}

var PORT = Number(process.env.PORT || 3000);
var STORE = path.join(ROOT, 'rooms.json');
var rooms = Object.create(null);
var waiters = [];

var TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.csv': 'text/csv; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.zip': 'application/zip', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

function code() {
  var alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var s = '';
  for (var i = 0; i < 5; i++) s += alphabet[crypto.randomInt(alphabet.length)];
  return s;
}
function token() { return crypto.randomBytes(18).toString('hex'); }
function blankJazz() {
  return { on: false, track: null, startedAt: 0, revision: 0, startedBy: null };
}
function validJazzTrack(id) {
  return JAZZ_TRACKS.some(function (track) { return track.id === String(id); });
}
function normalizeJazz(value) {
  var result = blankJazz();
  if (!value || typeof value !== 'object') return result;
  if (validJazzTrack(value.track)) result.track = String(value.track);
  result.on = !!(value.on && result.track);
  result.startedAt = Number(value.startedAt) || 0;
  result.revision = Math.max(0, Number(value.revision) || 0);
  result.startedBy = Number.isInteger(value.startedBy) ? value.startedBy : null;
  return result;
}
function roomJazz(room) { return room.jazz || blankJazz(); }
function chooseJazzTrack(requested) {
  if (validJazzTrack(requested)) return String(requested);
  return JAZZ_TRACKS[crypto.randomInt(JAZZ_TRACKS.length)].id;
}
function send(res, status, obj, type) {
  res.writeHead(status, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });
  res.end(type && type.indexOf('json') < 0 ? obj : JSON.stringify(obj));
}
function json(res, status, obj) { send(res, status, obj); }
function body(req) {
  return new Promise(function (resolve) {
    var b = '';
    req.on('data', function (c) { b += c; if (b.length > 64000) req.destroy(); });
    req.on('end', function () { try { resolve(JSON.parse(b || '{}')); } catch (e) { resolve({}); } });
  });
}
function publicRoom(room, seat) {
  var v = engine.view(room.state, seat);
  // Raw milestones are intentionally removed by engine.view(). Supply only
  // the public, whitelisted timeline needed by the post-drill lesson watch.
  v.publicMilestones = TutorCoach.publicMilestones(room.state);
  v.takenSeats = Object.keys(room.tokens).map(Number);
  v.seatActive = room.seatActive || {};
  v.serverNow = Date.now();
  v.tutorAllPlayers = !!room.tutorAllPlayers;
  // Coaching and match analysis are separate, whitelisted payloads. The
  // browser never receives the raw room state or another seat's tutor session.
  // Analysis moves are filtered to the requesting seat; rankings use only
  // observable decisions and contain no hand, deck, or private-prompt data.
  var tutorPayload = TutorCoach.roomPayload(room.tutor && room.tutor[seat]);
  if (tutorPayload.enabled) tutorPayload.allPlayers = !!room.tutorAllPlayers;
  return { state: v, version: room.version, jazz: roomJazz(room),
    analysis: analysisPayload(room, seat),
    tutor: tutorPayload };
}

var saveTimer = null;
function persist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(function () {
    try {
      var out = {};
      Object.keys(rooms).forEach(function (k) {
        var r = rooms[k];
        var s = JSON.parse(JSON.stringify(r.state));
        delete s.history;
        out[k] = { state: s, tokens: r.tokens, version: r.version, names: r.names, cfg: r.cfg, jazz: roomJazz(r),
          tutor: TutorCoach.normalizeTutor(r.tutor), tutorOptOut: r.tutorOptOut || {}, tutorAllPlayers: !!r.tutorAllPlayers,
          analysis: normalizedAnalysis(r.analysis), seatActive: r.seatActive || {} };
      });
      fs.writeFileSync(STORE, JSON.stringify(out));
    } catch (e) { console.error('persist:', e.message); }
  }, 350);
}
function load() {
  try {
    var raw = JSON.parse(fs.readFileSync(STORE, 'utf8'));
    Object.keys(raw).forEach(function (k) {
      var r = raw[k];
      if (r && r.state && r.tokens) {
        if (!r.state.history) r.state.history = [];
        rooms[k] = {
          code: k,
          state: r.state,
          tokens: r.tokens,
          version: r.version || 1,
          names: r.names || {},
          cfg: r.cfg || {},
          jazz: normalizeJazz(r.jazz),
          tutor: TutorCoach.normalizeTutor(r.tutor),
          tutorOptOut: r.tutorOptOut || {},
          tutorAllPlayers: !!r.tutorAllPlayers,
          analysis: normalizedAnalysis(r.analysis),
          seatActive: r.seatActive || {}
        };
        ensureTutorSessions(rooms[k]);
      }
    });
    console.log('restored ' + Object.keys(rooms).length + ' room(s)');
  } catch (e) { /* no saved rooms */ }
}
function changed(room) {
  room.version = (room.version || 1) + 1;
  persist();
  waiters = waiters.filter(function (w) {
    if (w.code !== room.code) return true;
    clearTimeout(w.timer);
    try { json(w.res, 200, publicRoom(room, w.seat)); } catch (e) {}
    w.done = true;
    return false;
  });
}
function seatName(room, seat) { return room.state.players[seat] ? room.state.players[seat].name : 'Player ' + (seat + 1); }
function allSeatsJoined(room) {
  for (var i = 0; i < room.state.players.length; i++) if (!room.tokens[i]) return false;
  return true;
}
function freshStartedState(room) {
  // START and NEW GAME always begin from a clean state. This also recovers a
  // restored/persisted room whose last saved phase was gameover.
  var fresh = engine.newGame(room.cfg);
  Object.keys(room.names).forEach(function (k) {
    engine.apply(fresh, { type: 'SET_NAME', pid: Number(k), name: room.names[k] });
  });
  engine.apply(fresh, { type: 'START' });
  return fresh;
}

function ensureAnalysis(room) {
  if (!room.analysis || (room.state.phase === 'lobby' && room.analysis.configKey &&
      room.analysis.configKey !== MatchAnalysis.configKey(room.state))) {
    room.analysis = MatchAnalysis.createSession(room.state);
  }
  return room.analysis;
}
function analysisPayload(room, seat) {
  try { return MatchAnalysis.roomPayload(ensureAnalysis(room), room.state, seat); }
  catch (e) {
    // Analysis is optional review metadata; never let a malformed legacy
    // session prevent the underlying game state from being served.
    console.error('match analysis payload:', e.message);
    return { enabled: false };
  }
}
function normalizedAnalysis(session) {
  try { return MatchAnalysis.normalizeSession(session); }
  catch (e) { return null; }
}
function ensureTutorSession(room, seat) {
  seat = Number(seat);
  room.tutor = room.tutor || {};
  if (!room.tutor[seat] || !room.tutor[seat].enabled) {
    room.tutor[seat] = TutorCoach.createSession(room.state, seat, { online: true });
    if (room.state.gameover) room.tutor[seat].summary = TutorCoach.summarize(room.state, room.tutor[seat]);
  }
  return room.tutor[seat];
}
function ensureTutorSessions(room) {
  // Room-wide observation is a creation-time default. Individual seats can
  // still opt out through the existing endpoint; joining or resetting a room
  // re-enables the default for seats that have not explicitly opted out.
  if (!room.tutorAllPlayers) return;
  room.tutorOptOut = room.tutorOptOut || {};
  room.state.players.forEach(function (p, i) { if (room.tokens[i] && !room.tutorOptOut[i]) ensureTutorSession(room, i); });
}

function serveStatic(req, res, pathname) {
  var rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { rel = pathname; }
  if (rel === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(req.method === 'HEAD' ? undefined : 'OK\n');
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  var file = path.resolve(ROOT, '.' + rel);
  if (file !== ROOT && file.indexOf(ROOT + path.sep) !== 0) { res.writeHead(403); return res.end('forbidden'); }
  fs.stat(file, function (err, st) {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404'); }
    var cacheControl = /\.(html|js|css)$/.test(file) ? 'no-store' : 'no-cache';
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': cacheControl,
      'Access-Control-Allow-Origin': '*'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' }); return res.end(); }
  var parts = url.pathname.split('/').filter(Boolean); // api, rooms, [code, action]
  var data = req.method === 'POST' ? await body(req) : {};

  if (parts[1] === 'rooms' && !parts[2] && req.method === 'POST') {
    var c;
    do { c = code(); } while (rooms[c]);
    var players = Math.max(2, Math.min(4, Number(data.players) || 4));
    var cfg = {
      players: players, online: true,
      manualDice: !!data.manualDice, exactFinish: data.exactFinish !== false,
      sequenceWin: data.sequenceWin !== false, showMarkers: !!data.showMarkers
    };
    var state = engine.newGame(cfg);
    var t = token();
    var tutorAllPlayers = !!data.tutorAllPlayers;
    var room = { code: c, state: state, tokens: { 0: t }, version: 1, names: { 0: data.name || 'Player 1' }, cfg: cfg,
      jazz: blankJazz(), tutor: {}, tutorOptOut: {}, tutorAllPlayers: tutorAllPlayers,
      analysis: MatchAnalysis.createSession(state), seatActive: { '0': Date.now() } };
    engine.apply(state, { type: 'SET_NAME', pid: 0, name: data.name || 'Player 1' });
    if (tutorAllPlayers) ensureTutorSession(room, 0);
    rooms[c] = room;
    persist();
    return json(res, 200, Object.assign({ code: c, seat: 0, token: t }, publicRoom(room, 0)));
  }

  var c2 = (parts[2] || '').toUpperCase();
  var room = rooms[c2];
  if (!room) return json(res, 404, { error: 'Room not found.' });

  if (parts[3] === 'join' && req.method === 'POST') {
    if (room.state.phase !== 'lobby') return json(res, 409, { error: 'That game has already started.' });
    var free = -1;
    for (var i = 0; i < room.state.players.length; i++) if (!room.tokens[i]) { free = i; break; }
    if (free < 0) return json(res, 409, { error: 'That room is full.' });
    var t2 = token();
    room.tokens[free] = t2;
    room.names[free] = data.name || ('Player ' + (free + 1));
    room.seatActive = room.seatActive || {};
    room.seatActive[String(free)] = Date.now();
    room.tutorOptOut = room.tutorOptOut || {};
    delete room.tutorOptOut[free];
    engine.apply(room.state, { type: 'SET_NAME', pid: free, name: data.name || ('Player ' + (free + 1)) });
    if (room.tutorAllPlayers) ensureTutorSession(room, free);
    changed(room);
    return json(res, 200, Object.assign({ code: c2, seat: free, token: t2 }, publicRoom(room, free)));
  }

  var seat = Number(url.searchParams.has('seat') ? url.searchParams.get('seat') : data.seat);
  var tok = url.searchParams.get('token') || data.token || '';
  if (!Number.isInteger(seat) || room.tokens[seat] !== tok || tok === '') return json(res, 401, { error: 'Invalid seat or token.' });
  room.seatActive = room.seatActive || {};
  room.seatActive[String(seat)] = Date.now();

  if (parts[3] === 'tutor' && req.method === 'POST') {
    if (typeof data.enabled !== 'boolean') return json(res, 400, { error: 'Tutor opt-in must be true or false.' });
    room.tutor = room.tutor || {};
    room.tutorOptOut = room.tutorOptOut || {};
    if (data.enabled) {
      delete room.tutorOptOut[seat];
      ensureTutorSession(room, seat);
    } else {
      // Opting out removes the seat's review events and summary as well as
      // disabling future observation. The room-wide default remains a default,
      // not a way to override this seat's explicit opt-out.
      room.tutorOptOut[seat] = true;
      delete room.tutor[seat];
    }
    changed(room);
    return json(res, 200, publicRoom(room, seat));
  }

  if (parts[3] === 'state' && req.method === 'GET') {
    var version = Number(url.searchParams.get('version') || 0);
    if (version !== room.version) return json(res, 200, publicRoom(room, seat));
    var w = { code: c2, seat: seat, res: res, done: false };
    w.timer = setTimeout(function () {
      if (w.done) return;
      waiters = waiters.filter(function (x) { return x !== w; });
      try { json(res, 200, publicRoom(room, seat)); } catch (e) {}
    }, 8000);
    waiters.push(w);
    res.on('close', function () { clearTimeout(w.timer); w.done = true; waiters = waiters.filter(function (x) { return x !== w; }); });
    return;
  }

  function kickSeatFn(kickSeat) {
    if (seat !== 0) return { status: 403, error: 'Only the host can kick.' };
    if (room.state.phase !== 'lobby') return { status: 409, error: 'Can only kick players in the lobby.' };
    if (!Number.isInteger(kickSeat) || kickSeat < 0 || kickSeat >= room.state.players.length) {
      return { status: 400, error: 'Invalid seat to kick.' };
    }
    if (kickSeat === 0) return { status: 403, error: 'Cannot kick the host.' };
    if (!room.tokens[kickSeat]) return { status: 409, error: 'That seat is empty.' };
    delete room.tokens[kickSeat];
    if (room.tutor) delete room.tutor[kickSeat];
    if (room.tutorOptOut) delete room.tutorOptOut[kickSeat];
    delete room.names[kickSeat];
    if (room.seatActive) delete room.seatActive[String(kickSeat)];
    engine.apply(room.state, { type: 'SET_NAME', pid: kickSeat, name: '' });
    return null;
  }

  if (parts[3] === 'action' && req.method === 'POST') {
    if (Number(data.seat) !== seat) return json(res, 401, { error: 'Seat mismatch.' });
    var a = Object.assign({}, data.action || {});
    var analysisBefore = null;
    try {
      ensureAnalysis(room);
      analysisBefore = MatchAnalysis.capture(room.state, seat);
    } catch (e) { console.error('match analysis capture:', e.message); }
    var tutorBefore = {};
    if (room.tutor) Object.keys(room.tutor).forEach(function (k) {
      if (room.tutor[k] && room.tutor[k].enabled) tutorBefore[k] = TutorCoach.capture(room.state, Number(k));
    });
    var tutorReset = false;
    if (a.type === 'JAZZ') {
      var previousJazz = normalizeJazz(room.jazz);
      var jazzOn = a.on !== false;
      var jazzTrack = jazzOn ? chooseJazzTrack(a.track) : previousJazz.track;
      room.jazz = {
        on: jazzOn && !!jazzTrack,
        track: jazzTrack,
        startedAt: jazzOn ? Date.now() : previousJazz.startedAt,
        revision: previousJazz.revision + 1,
        startedBy: jazzOn ? seat : previousJazz.startedBy
      };
      changed(room);
      return json(res, 200, publicRoom(room, seat));
    }
    if (a.type === 'START' || a.type === 'RESET') {
      if (seat !== 0) return json(res, 403, { error: 'Only the host can do that.' });
      if (!allSeatsJoined(room)) {
        var missingSeat = room.state.phase !== 'lobby' && room.state.players.some(function (p, i) { return !room.tokens[i]; });
        return json(res, 409, { error: missingSeat
          ? 'A seat is open. Create a new room to play again.'
          : 'Wait for all ' + room.state.players.length + ' selected seats to join before starting.' });
      }
      if (a.type === 'RESET' || room.state.phase === 'lobby' || room.state.phase === 'gameover' || room.state.gameover) {
        room.state = freshStartedState(room);
        tutorReset = true;
      }
      if (tutorReset) {
        room.tutor = room.tutor || {};
        room.tutorOptOut = room.tutorOptOut || {};
        Object.keys(room.tutor).forEach(function (k) {
          if (room.tutor[k] && room.tutor[k].enabled && !room.tutorOptOut[k]) {
            room.tutor[k] = TutorCoach.createSession(room.state, Number(k), { online: true });
          }
        });
        ensureTutorSessions(room);
        room.analysis = MatchAnalysis.createSession(room.state);
      }
      // A repeated START during an active turn is ignored, never replayed.
    } else if (a.type === 'KICK') {
      var kickErr = kickSeatFn(Number(a.seatToKick));
      if (kickErr) return json(res, kickErr.status, { error: kickErr.error });
    } else if (a.type === 'SET_CONFIG') {
      if (seat !== 0) return json(res, 403, { error: 'Only the host can do that.' });
      if (room.state.phase !== 'lobby') return json(res, 409, { error: 'Can only change room settings in the lobby.' });
      var nextCfg = Object.assign({}, room.cfg, a.cfg || {});
      var n = Math.max(2, Math.min(4, Number(nextCfg.players) || room.state.players.length));
      nextCfg.players = n;
      room.cfg = nextCfg;
      for (var pid = n; pid < room.state.players.length; pid++) {
        delete room.tokens[pid];
        if (room.tutor) delete room.tutor[pid];
        if (room.tutorOptOut) delete room.tutorOptOut[pid];
        delete room.names[pid];
        if (room.seatActive) delete room.seatActive[String(pid)];
      }
      engine.apply(room.state, { type: 'SET_CONFIG', cfg: nextCfg });
      room.analysis = MatchAnalysis.createSession(room.state);
      ensureTutorSessions(room);
    } else if ((String(a.type || '').indexOf('DM_') === 0 || a.type === 'UNDO') && seat !== 0) {
      return json(res, 403, { error: 'Only the host can do that.' });
    } else {
      a.seat = seat;
      var beforeVer = room.state.version;
      engine.apply(room.state, a);
      if (room.state.version !== beforeVer) {
        // The analysis recorder receives the transient full engine snapshots
        // at the server boundary. Only its sanitized event is retained.
        try { MatchAnalysis.recordAction(room.analysis, analysisBefore, room.state, a); }
        catch (e) { console.error('match analysis:', e.message); }
      }
      if (room.state.version !== beforeVer && room.tutor) {
        var tutorAfter = null;
        Object.keys(tutorBefore).forEach(function (k) {
          var session = room.tutor[k];
          if (!session || !session.enabled) return;
          if (!tutorAfter) tutorAfter = {};
          tutorAfter[k] = TutorCoach.capture(room.state, Number(k));
          TutorCoach.recordAction(session, tutorBefore[k], tutorAfter[k], Number(k) === seat ? a : { type: 'OBSERVE' });
        });
      }
      if (room.state.version === beforeVer) return json(res, 200, publicRoom(room, seat));
    }
    changed(room);
    return json(res, 200, publicRoom(room, seat));
  }

  if (parts[3] === 'leave' && req.method === 'POST') {
    var wasLobby = room.state.phase === 'lobby';
    if (room.tutor) delete room.tutor[seat];
    if (room.tutorOptOut) delete room.tutorOptOut[seat];
    delete room.tokens[seat];
    if (room.seatActive) delete room.seatActive[String(seat)];
    if (wasLobby) {
      delete room.names[seat];
      engine.apply(room.state, { type: 'SET_NAME', pid: seat, name: '' });
    }
    if (seat === 0) {
      // There is no safe host handoff in the current seat-based protocol. End
      // the room cleanly for the remaining players instead of stranding them
      // without a host who can start, reset, or moderate the match.
      if (wasLobby) {
        room.state.gameover = true;
        room.state.phase = 'gameover';
        room.state.winner = null;
        room.state.endReason = 'The host left the room.';
        room.state.roomClosed = true;
        room.state.prompt = null; room.state.reveal = null;
        room.state.queue.length = 0; room.state.banners.length = 0;
        room.state.lastElimination = null; room.state.canEndTurn = false;
      } else if (!room.state.gameover) {
        // Use the engine's explicit close path so a two-player host departure
        // cannot be mistaken for a last-player-standing or VC20 result.
        engine.apply(room.state, { type: 'DM_LEAVE', pid: 0, closeRoom: true });
        room.state.roomClosed = true;
      }
      // If the match was already over, preserve its actual result when the
      // host leaves; only the host's seat token is removed.
    } else if (!wasLobby && !room.state.gameover) {
      // A non-host departure removes their seat and advances the turn if needed.
      engine.apply(room.state, { type: 'DM_LEAVE', pid: seat });
    }
    changed(room);
    return json(res, 200, { ok: true, hostLeft: seat === 0 });
  }

  if (parts[3] === 'kick' && req.method === 'POST') {
    var kickSeat2 = Number(data.seatToKick);
    var kickErr2 = kickSeatFn(kickSeat2);
    if (kickErr2) return json(res, kickErr2.status, { error: kickErr2.error });
    changed(room);
    return json(res, 200, { ok: true, kicked: kickSeat2 });
  }

  return json(res, 404, { error: 'Unknown endpoint.' });
}

var server = http.createServer(function (req, res) {
  var url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  if (url.pathname.indexOf('/api/') === 0) {
    handleApi(req, res, url).catch(function (e) { console.error(e); json(res, 500, { error: e.message }); });
  } else serveStatic(req, res, url.pathname);
});

load();
server.listen(PORT, '0.0.0.0', function () {
  console.log('VUSAL running on http://0.0.0.0:' + PORT);
});
