const $ = s => document.querySelector(s);
const screens = ["home","difficulty","game","result","online"];
const chances = {"muito-facil":30,"facil":12,"normal":5,"dificil":3,"muito-dificil":1};
const names = {"muito-facil":"Muito Fácil","facil":"Fácil","normal":"Normal","dificil":"Difícil","muito-dificil":"Muito Difícil"};
let level="normal", game=null, socket=null, roomCode=null, player="Jogador";
function screen(id){screens.forEach(s=>$("#"+s).classList.toggle("active",s===id));window.scrollTo({top:0,behavior:"smooth"});}
function notify(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.classList.remove("show"),2500);}
document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>screen(b.dataset.back));
$("#playLocal").onclick=()=>screen("difficulty");
$("#openOnline").onclick=()=>{screen("online");connect();};
document.querySelectorAll(".level").forEach(b=>b.onclick=()=>{level=b.dataset.level;document.querySelectorAll(".level").forEach(x=>x.classList.toggle("selected",x===b));});
$("#startGame").onclick=start;
$("#giveUp").onclick=()=>end(false,true);
$("#again").onclick=()=>screen("difficulty");
$("#toHome").onclick=()=>screen("home");
$("#refresh").onclick=loadRecords;
function start(){
  player="Jogador";
  game={level:level,remaining:chances[level],attempts:0,target:Math.floor(Math.random()*25),done:false};
  $("#modeLabel").textContent="MODO LOCAL";$("#difficultyLabel").textContent=names[level];
  $("#remaining").textContent=game.remaining;$("#attemptLabel").textContent="0 tentativas";
  $("#message").textContent="A capivara está escondida! Escolha uma moita.";
  makeBoard(false);screen("game");
}
function makeBoard(online){
  const board=$("#board");board.innerHTML="";
  for(let i=0;i<25;i++){
    const b=document.createElement("button");b.className="cell";b.textContent="🌿";b.setAttribute("aria-label","Moita "+(i+1));
    b.onclick=()=>online?socket.emit("room_guess",{code:roomCode,cell:i}):guess(i,b);
    board.appendChild(b);
  }
}
function guess(i,b){
  if(game.done||b.disabled)return;
  game.attempts++;game.remaining--;b.disabled=true;
  $("#remaining").textContent=game.remaining;$("#attemptLabel").textContent=game.attempts+" tentativa(s)";
  if(i===game.target){b.textContent="🦫";b.classList.add("hit");end(true,false);}
  else{b.textContent="🍂";b.classList.add("miss");$("#message").textContent="Não estava aqui. Continue procurando!";if(game.remaining<=0)end(false,false);}
}
async function end(won,gaveUp){
  if(!game||game.done)return;game.done=true;
  $("#resultEmoji").textContent=won?"🎉":"🌿";
  $("#resultTitle").textContent=won?"Você encontrou!":"A capivarinha escapou!";
  $("#resultText").textContent=won?"Muito bem! Você encontrou em "+game.attempts+" tentativa(s).":(gaveUp?"Partida encerrada. Tente novamente!":"Suas chances acabaram. Tente mais uma vez!");
  $("#resultAttempts").textContent=game.attempts;$("#resultDifficulty").textContent=names[game.level];
  if(!won){const cells=document.querySelectorAll(".cell");cells[game.target].textContent="🦫";cells[game.target].classList.add("hit");}
  try{await fetch("/api/records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({player:player,difficulty:game.level,result:won?"vitória":"derrota",attempts:game.attempts})});}catch(e){}
  await loadRecords();screen("result");
}
async function loadRecords(){
  try{const r=await fetch("/api/records");const rows=await r.json();$("#recordsList").innerHTML=rows.length?rows.map(x=>"<div class='record-row'><b>"+safe(x.player)+"</b><span>"+(names[x.difficulty]||x.difficulty)+"</span><span>"+x.attempts+" tentativa(s)</span><strong>"+(x.result==="vitória"?"🏆 Vitória":"↻ Derrota")+"</strong></div>").join(""):"<p class='muted'>Ainda não há partidas registradas.</p>";}
  catch(e){$("#recordsList").textContent="Não foi possível carregar os recordes.";}
}
function safe(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function connect(){
  if(socket&&socket.connected)return;
  if(typeof io==="undefined"){notify("Socket.IO não carregou. Verifique a conexão.");return;}
  socket=io();
  socket.on("connect",()=>notify("Conectado ao modo online."));
  socket.on("connect_error",()=>notify("Falha ao conectar ao servidor."));
  socket.on("room_error",d=>notify(d.message));
  socket.on("room_created",r=>{roomCode=r.code;$("#roomStatus").classList.remove("hidden");$("#roomStatus").innerHTML="<b>Sala "+r.code+" criada!</b><br>Compartilhe o código e aguarde outra pessoa.";});
  socket.on("room_joined",enterGame);
  socket.on("room_update",r=>{if(r.status==="playing"){$("#roomStatus").classList.remove("hidden");$("#roomStatus").textContent="Jogadores: "+r.players.join(" • ");}});
  socket.on("room_guess_result",d=>{
    const cells=document.querySelectorAll(".cell");
    if(d.result==="continue"){if(cells[d.cell]){cells[d.cell].textContent="🍂";cells[d.cell].disabled=true;cells[d.cell].classList.add("miss");}}
    else{if(cells[d.target]){cells[d.target].textContent="🦫";cells[d.target].classList.add("hit");}$("#message").textContent=d.result==="vitória"?"A capivara foi encontrada!":"As chances acabaram!";}
    $("#remaining").textContent=d.remaining;$("#attemptLabel").textContent=d.attempts+" tentativas";
  });
}
function enterGame(r){
  roomCode=r.code;$("#modeLabel").textContent="MODO ONLINE · SALA "+r.code;
  $("#difficultyLabel").textContent=names[r.difficulty];$("#remaining").textContent=r.remaining;
  $("#attemptLabel").textContent="Partida compartilhada";$("#message").textContent="Os palpites são compartilhados entre os jogadores.";
  makeBoard(true);screen("game");
}
$("#createRoom").onclick=()=>{connect();if(socket)socket.emit("create_room",{name:$("#hostName").value.trim()||"Capivara",difficulty:$("#onlineLevel").value});};
$("#joinRoom").onclick=()=>{connect();const code=$("#roomCode").value.trim().toUpperCase();if(code.length!==5){notify("Digite um código de 5 caracteres.");return;}if(socket)socket.emit("join_room",{name:$("#guestName").value.trim()||"Visitante",code:code});};
$("#roomCode").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5));
loadRecords();
