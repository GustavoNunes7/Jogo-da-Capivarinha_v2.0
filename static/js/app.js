const $ = (s) => document.querySelector(s);
const screens = ["home", "difficulty", "game", "result", "online"];
const chances = {"muito-facil":10,"facil":6,"normal":3,"dificil":2,"muito-dificil":1};
const names = {"muito-facil":"Muito Fácil","facil":"Fácil","normal":"Normal","dificil":"Difícil","muito-dificil":"Impossível"};
let level = "normal", game = null, socket = null, roomCode = null, player = "Jogador", onlineMode = false;

const audioSettings={music:true,sfx:true,volume:.35};let audioContext=null,musicTimer=null,musicStep=0;
const melody=[392,440,523,587,523,440,392,330,349,392,440,523,440,392,349,330];
function audioReady(){if(!audioContext){const C=window.AudioContext||window.webkitAudioContext;if(C)audioContext=new C()}if(audioContext&&audioContext.state==="suspended")audioContext.resume()}
function tone(freq,duration,type,volume,delay){if(!audioContext)return;const t=audioContext.currentTime+(delay||0),o=audioContext.createOscillator(),g=audioContext.createGain();o.type=type||"sine";o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*audioSettings.volume),t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(audioContext.destination);o.start(t);o.stop(t+duration+.03)}
function startMusic(){audioReady();if(!audioContext||!audioSettings.music||musicTimer)return;function play(){if(!audioSettings.music)return;const n=melody[musicStep++%melody.length];tone(n,.34,"triangle",.10,0);if(musicStep%4===0)tone(n/2,.52,"sine",.045,0);musicTimer=setTimeout(function(){musicTimer=null;play()},390)}play()}
function stopMusic(){if(musicTimer)clearTimeout(musicTimer);musicTimer=null}
function sound(kind){if(!audioSettings.sfx)return;audioReady();if(kind==="guess")tone(660,.09,"sine",.10,0);if(kind==="low"){tone(390,.12,"triangle",.12,0);tone(330,.18,"triangle",.10,.12)}if(kind==="high"){tone(520,.12,"triangle",.12,0);tone(410,.18,"triangle",.10,.12)}if(kind==="danger"){tone(180,.25,"sawtooth",.12,0);tone(150,.28,"sawtooth",.10,.28)}if(kind==="win"){[523,659,784,1046].forEach((n,i)=>tone(n,.35,"triangle",.14,i*.13))}if(kind==="lose"){[330,262,196].forEach((n,i)=>tone(n,.42,"sine",.12,i*.2))}}
function syncSettings(){$("#musicToggle").checked=audioSettings.music;$("#sfxToggle").checked=audioSettings.sfx;$("#volumeControl").value=Math.round(audioSettings.volume*100);$("#volumeValue").textContent=Math.round(audioSettings.volume*100)+"%"}


function screen(id) {
  screens.forEach((name) => $("#"+name).classList.toggle("active", name === id));
  window.scrollTo({top:0, behavior:"smooth"});
}
function notify(message) {
  const toast = $("#toast"); toast.textContent = message; toast.classList.add("show");
  clearTimeout(notify.timer); notify.timer = setTimeout(() => toast.classList.remove("show"), 2800);
}
function setMessage(message, type="") {
  $("#message").textContent = message;
  $("#message").className = "game-prompt " + type;
}
function setCarProgress(remaining, total) {
  const progress = total <= 1 ? (remaining <= 0 ? 100 : 0) : ((total - remaining) / total) * 100;
  $("#trackCar").style.left = Math.min(89, 8 + progress * .81) + "%";
  $("#raceTrack").classList.toggle("danger", progress >= 60);
}
function resetTrack(total) {
  $("#trackCar").style.left = "8%"; $("#trackCar").classList.remove("danger");
  $("#trackCapy").classList.remove("rescued");
  $("#trackCapy").classList.remove("saved");
  setCarProgress(total, total);
}
function addHistory(guess, hint, correct=false) {
  const item = document.createElement("span");
  item.className = "guess-chip " + (correct ? "correct" : hint);
  item.textContent = guess + (correct ? " ✓" : hint === "alto" ? " ↑" : " ↓");
  $("#guessHistory").prepend(item);
}
document.querySelectorAll("[data-back]").forEach(b => b.onclick = () => screen(b.dataset.back));
$("#playLocal").onclick = () => { startMusic(); onlineMode=false; screen("difficulty"); };
$("#openOnline").onclick = () => { startMusic(); screen("online"); connect(); };
document.querySelectorAll(".level").forEach(b => b.onclick = () => {
  level = b.dataset.level;
  document.querySelectorAll(".level").forEach(x => x.classList.toggle("selected", x === b));
});
$("#startGame").onclick = () => { startMusic(); startLocal(); };
$("#guessForm").addEventListener("submit", (event) => { event.preventDefault(); submitGuess(); });
$("#again").onclick = () => { onlineMode=false; screen("difficulty"); };
$("#toHome").onclick = () => { onlineMode=false; screen("home"); };
$("#refresh").onclick = loadRecords;
$("#leaveGame").onclick = () => {
  if (onlineMode) { notify("Você saiu da tela da partida. A sala permanece ativa para o outro jogador."); }
  screen("home");
};

function startLocal() {
  player = "Jogador";
  onlineMode = false;
  game = {level, total:chances[level], remaining:chances[level], attempts:0, target:Math.floor(Math.random()*100)+1, done:false, used:new Set()};
  prepareGame("MODO SOLO", names[level], game.total, "Digite um número de 1 a 100. Cada erro aproxima o carro!");
}
function prepareGame(mode, difficulty, remaining, message) {
  $("#modeLabel").textContent = mode;
  $("#difficultyLabel").textContent = difficulty;
  $("#remaining").textContent = remaining;
  $("#attemptLabel").textContent = "0 palpites";
  $("#turnLabel").classList.add("hidden");
  $("#guessHistory").innerHTML = "";
  $("#hintBox").innerHTML = "💡 <span>Uma dica aparecerá depois do seu primeiro erro.</span>";
  $("#guessInput").value = ""; $("#guessInput").disabled = false; $("#guessButton").disabled = false;
  setMessage(message); resetTrack(remaining); screen("game"); $("#guessInput").focus();
}
function submitGuess() {
  if (!game || game.done) return;
  const value = Number($("#guessInput").value);
  if (!Number.isInteger(value) || value < 1 || value > 100) { notify("Digite um número inteiro entre 1 e 100."); return; }
  if (game.used.has(value)) { notify("Você já tentou esse número. Escolha outro!"); return; }
  if (onlineMode) {
    if (!socket || !socket.connected) { notify("Conexão perdida. Tente reconectar."); return; }
    socket.emit("room_guess", {code:roomCode, guess:value});
    $("#guessInput").value = "";
    return;
  }
  game.used.add(value); game.attempts++; sound("guess");
  if (value === game.target) {
    addHistory(value, "", true); endGame(true); return;
  }
  game.remaining--;
  const hint = value > game.target ? "alto" : "baixo"; sound(hint === "alto" ? "high" : "low");
  addHistory(value, hint);
  $("#remaining").textContent = game.remaining;
  $("#attemptLabel").textContent = game.attempts + " palpite(s)";
  setCarProgress(game.remaining, game.total);
  $("#hintBox").innerHTML = hint === "alto" ? "⬇️ <span>O número secreto é <b>MENOR</b>. Tente um valor mais baixo!</span>" : "⬆️ <span>O número secreto é <b>MAIOR</b>. Tente um valor mais alto!</span>";
  setMessage(hint === "alto" ? "Passou do número! Pense em um valor menor." : "Ainda não chegou! Tente um valor maior.", "warning");
  $("#guessInput").value = ""; $("#guessInput").focus();
  if (game.remaining <= 1) sound("danger");
  if (game.remaining <= 0) endGame(false);
}
async function endGame(won) {
  if (!game || game.done) return;
  game.done = true; $("#guessInput").disabled = true; $("#guessButton").disabled = true;
  if (won) { $("#trackCapy").classList.add("rescued","saved"); sound("win"); $("#raceTrack").classList.add("celebrate"); }
  else { $("#trackCar").style.left = "89%"; $("#raceTrack").classList.add("danger"); sound("lose"); }
  $("#resultEmoji").textContent = won ? "🎉" : "🥺";
  $("#resultTitle").textContent = won ? "Você salvou a capivarinha!" : "O carro chegou primeiro!";
  $("#resultText").textContent = won ? "Mandou bem! Seu raciocínio salvou a pequena capivara." : "Suas chances acabaram. O número secreto era " + game.target + ". Na próxima, tente usar as dicas!";
  $("#resultAttempts").textContent = game.attempts;
  $("#resultDifficulty").textContent = names[game.level];
  try {
    await fetch("/api/records", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({player, difficulty:game.level, result:won?"vitória":"derrota", attempts:game.attempts})});
  } catch (error) { /* O jogo continua mesmo sem salvar o placar. */ }
  await loadRecords(); screen("result");
}

async function loadRecords() {
  try {
    const response = await fetch("/api/records"); const rows = await response.json();
    $("#recordsList").innerHTML = rows.length ? rows.map(row =>
      "<div class='record-row'><b>"+safe(row.player)+"</b><span>"+(names[row.difficulty]||row.difficulty)+"</span><span>"+row.attempts+" palpite(s)</span><strong>"+(row.result==="vitória"?"🏆 Salvou!":"🚗 Não conseguiu")+"</strong></div>"
    ).join("") : "<p class='muted'>Ainda não há partidas. Seja o primeiro a salvar a capivarinha!</p>";
  } catch (error) { $("#recordsList").textContent = "Não foi possível carregar o placar."; }
}
function safe(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

function connect() {
  if (socket && socket.connected) return;
  if (typeof io === "undefined") { notify("Não foi possível carregar o modo online. Verifique sua conexão."); return; }
  if (!socket) {
    socket = io();
    socket.on("connect", () => notify("Conectado ao servidor!"));
    socket.on("connect_error", () => notify("Falha ao conectar. Confira se o servidor está aberto."));
    socket.on("room_error", data => notify(data.message || "Não foi possível entrar na sala."));
    socket.on("room_created", room => {
      roomCode = room.code; $("#roomStatus").classList.remove("hidden");
      $("#roomStatus").innerHTML = "<b>Sala "+safe(room.code)+" criada!</b><p>Envie este código para seu amigo. A partida começa quando ele entrar.</p><strong class='room-code'>"+safe(room.code)+"</strong>";
    });
    socket.on("room_joined", enterOnlineGame);
    socket.on("room_update", room => {
      if (room.status === "playing") {
        $("#roomStatus").classList.remove("hidden");
        $("#roomStatus").textContent = "Jogadores: " + room.players.join(" × ") + " · Vez de: " + room.turn;
        if (onlineMode && room.turn) $("#turnLabel").textContent = "VEZ DE: " + room.turn;
      }
    });
    socket.on("room_guess_result", handleOnlineGuess);
  }
}
function enterOnlineGame(room) {
  roomCode = room.code; onlineMode = true;
  game = {level:room.difficulty, total:chances[room.difficulty], remaining:room.remaining, attempts:0, done:false, used:new Set()};
  prepareGame("MODO ONLINE · SALA "+room.code, names[room.difficulty], room.remaining, "A partida começou! Os jogadores alternam os palpites.");
  $("#turnLabel").classList.remove("hidden"); $("#turnLabel").textContent = "VEZ DE: " + room.turn;
  $("#roomStatus").classList.remove("hidden");
}
function handleOnlineGuess(data) {
  if (!game || game.done) return;
  game.attempts = data.attempts; game.remaining = data.remaining;
  game.used.add(data.guess);
  const hint = data.hint;
  addHistory(data.guess, hint, data.result === "vitória");
  $("#remaining").textContent = data.remaining;
  $("#attemptLabel").textContent = data.attempts + " palpite(s)";
  $("#turnLabel").textContent = data.turn ? "VEZ DE: " + data.turn : "PARTIDA FINALIZADA";
  if (data.result === "continue") {
    setCarProgress(data.remaining, game.total);
    $("#hintBox").innerHTML = hint === "alto" ? "⬇️ <span>"+safe(data.by)+" chutou alto. O número secreto é <b>MENOR</b>.</span>" : "⬆️ <span>"+safe(data.by)+" chutou baixo. O número secreto é <b>MAIOR</b>.</span>";
    setMessage("Palpite de "+data.by+": "+data.guess+". "+(data.turn ? "Agora é a vez de "+data.turn+"." : ""));
    $("#guessInput").disabled = false; $("#guessButton").disabled = false;
  } else {
    game.done = true; $("#guessInput").disabled = true; $("#guessButton").disabled = true;
    const won = data.result === "vitória";
    $("#trackCar").style.left = won ? "8%" : "89%"; if(won){sound("win");$("#raceTrack").classList.add("celebrate")}else sound("lose");
    if (won) $("#trackCapy").classList.add("rescued","saved");
    $("#resultEmoji").textContent = won ? "🎉" : "🥺";
    $("#resultTitle").textContent = won ? "Vocês salvaram a capivarinha!" : "O carro chegou primeiro!";
    $("#resultText").textContent = won ? data.by+" acertou o número "+data.guess+". Trabalho em equipe!" : "As chances acabaram. O número secreto era "+data.target+".";
    $("#resultAttempts").textContent = data.attempts; $("#resultDifficulty").textContent = names[game.level];
    screen("result"); loadRecords();
  }
}
$("#createRoom").onclick = () => {
  connect(); if (!socket) return;
  socket.emit("create_room", {name:$("#hostName").value.trim() || "Capivara", difficulty:$("#onlineLevel").value});
};
$("#joinRoom").onclick = () => {
  connect(); const code = $("#roomCode").value.trim().toUpperCase();
  if (code.length !== 5) { notify("Digite um código de 5 caracteres."); return; }
  if (socket) socket.emit("join_room", {name:$("#guestName").value.trim() || "Visitante", code});
};
$("#roomCode").addEventListener("input", event => event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5));
loadRecords();

$("#settingsOpen").onclick=()=>{$("#settingsBackdrop").classList.remove("hidden");syncSettings()};$("#settingsClose").onclick=()=>$("#settingsBackdrop").classList.add("hidden");$("#settingsBackdrop").addEventListener("click",e=>{if(e.target.id==="settingsBackdrop")$("#settingsBackdrop").classList.add("hidden")});$("#musicToggle").addEventListener("change",e=>{audioSettings.music=e.target.checked;if(audioSettings.music)startMusic();else stopMusic()});$("#sfxToggle").addEventListener("change",e=>{audioSettings.sfx=e.target.checked;if(audioSettings.sfx)sound("guess")});$("#volumeControl").addEventListener("input",e=>{audioSettings.volume=Number(e.target.value)/100;$("#volumeValue").textContent=e.target.value+"%"});syncSettings();
