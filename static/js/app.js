const $=s=>document.querySelector(s);
const screens=["home","difficulty","scenarios","game","result","online","story","storyMap","shop","profile","auth","admin"];
const chances={"muito-facil":20,"facil":12,"normal":7,"dificil":3,"muito-dificil":1};
const names={"muito-facil":"Muito Fácil","facil":"Fácil","normal":"Normal","dificil":"Difícil","muito-dificil":"Impossível"};
let level="normal",game=null,socket=null,roomCode=null,player="Jogador",onlineMode=false,storyPhase=null,selectedScenario="classic",storySaves=[],selectedSave=null;
const audio={music:true,sfx:true,volume:.35};let audioContext=null,musicTimer=null,musicStep=0;
const melody=[392,440,523.25,587.33,523.25,440,392,329.63,349.23,392,440,523.25,440,392,349.23,329.63];
function audioReady(){if(!audioContext){const C=window.AudioContext||window.webkitAudioContext;if(C)audioContext=new C()}if(audioContext&&audioContext.state==="suspended")audioContext.resume()}
function tone(freq,duration=.16,type="sine",volume=.12,delay=0){if(!audioContext)return;const t=audioContext.currentTime+delay,o=audioContext.createOscillator(),g=audioContext.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*audio.volume),t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(audioContext.destination);o.start(t);o.stop(t+duration+.03)}
function startMusic(){audioReady();if(!audioContext||!audio.music||musicTimer)return;function play(){if(!audio.music)return;const n=melody[musicStep++%melody.length];tone(n,.34,"triangle",.075);if(musicStep%4===0)tone(n/2,.5,"sine",.035);musicTimer=setTimeout(()=>{musicTimer=null;play()},410)}play()}
function stopMusic(){if(musicTimer)clearTimeout(musicTimer);musicTimer=null}
function sound(k){if(!audio.sfx)return;audioReady();if(k==="guess")tone(660,.09,"sine",.1);if(k==="high"){tone(520,.12,"triangle",.12);tone(410,.18,"triangle",.1,.12)}if(k==="low"){tone(390,.12,"triangle",.12);tone(330,.18,"triangle",.1,.12)}if(k==="danger"){tone(180,.25,"sawtooth",.12);tone(150,.28,"sawtooth",.1,.28)}if(k==="win")[523,659,784,1046].forEach((n,i)=>tone(n,.35,"triangle",.14,i*.13));if(k==="lose")[330,262,196].forEach((n,i)=>tone(n,.42,"sine",.12,i*.2))}
function syncSettings(){$("#darkModeToggle").checked=document.body.classList.contains("dark-mode");$("#musicToggle").checked=audio.music;$("#sfxToggle").checked=audio.sfx;$("#volumeControl").value=Math.round(audio.volume*100);$("#volumeValue").textContent=Math.round(audio.volume*100)+"%"}
function screen(id){screens.forEach(s=>$("#"+s).classList.toggle("active",s===id));window.scrollTo({top:0,behavior:"smooth"})}
function notify(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.classList.remove("show"),2600)}
function safe(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>{if(b.dataset.back==="home"&&onlineMode&&socket)socket.disconnect();screen(b.dataset.back)});
$("#brandHome").onclick=e=>{e.preventDefault();screen("home")};
$("#playLocal").onclick=()=>{startMusic();onlineMode=false;screen("difficulty")};
$("#openOnline").onclick=()=>{startMusic();onlineMode=true;screen("online");connect()};
document.querySelectorAll(".level").forEach(b=>b.onclick=()=>{level=b.dataset.level;document.querySelectorAll(".level").forEach(x=>x.classList.toggle("selected",x===b))});
$("#startGame").onclick=async()=>{startMusic();await loadPlayerState();renderScenarioPicker();screen("scenarios")};
$("#guessForm").addEventListener("submit",e=>{e.preventDefault();submitGuess()});
$("#again").onclick=()=>{onlineMode=false;screen("difficulty")};
$("#toHome").onclick=()=>{if(socket)socket.disconnect();socket=null;onlineMode=false;screen("home")};
$("#refresh").onclick=loadRecords;
$("#settingsOpen").onclick=()=>{$("#settingsBackdrop").classList.remove("hidden");syncSettings()};
$("#settingsClose").onclick=()=>$("#settingsBackdrop").classList.add("hidden");
$("#darkModeToggle").onchange=e=>{document.body.classList.toggle("dark-mode",e.target.checked);try{localStorage.setItem("capy-dark-mode",e.target.checked?"1":"0")}catch(err){}};
try{document.body.classList.toggle("dark-mode",localStorage.getItem("capy-dark-mode")==="1")}catch(err){}
$("#settingsBackdrop").addEventListener("click",e=>{if(e.target.id==="settingsBackdrop")$("#settingsBackdrop").classList.add("hidden")});
$("#musicToggle").onchange=e=>{audio.music=e.target.checked;if(audio.music)startMusic();else stopMusic()};
$("#sfxToggle").onchange=e=>{audio.sfx=e.target.checked;if(audio.sfx)sound("guess")};
$("#volumeControl").oninput=e=>{audio.volume=Number(e.target.value)/100;$("#volumeValue").textContent=e.target.value+"%"};
function startLocal(){player="Jogador";game={level,remaining:chances[level],attempts:0,target:Math.floor(Math.random()*100)+1,used:[],done:false};resetGameUI(false);const scene=storyPhase?storyLevels.find(x=>x.chapter===storyPhase.chapter&&x.phase===storyPhase.phase)?.scene:soloScenarios.find(x=>x.id===selectedScenario)?.scene||"classic";$("#raceTrack").classList.remove("scene-classic","scene-forest","scene-road","scene-river","scene-mountain","scene-valley");$("#raceTrack").classList.add("scene-"+(scene||"classic"));if(!storyPhase)$("#storyIntro").classList.add("hidden");screen("game");$("#guessInput").focus()}
function resetGameUI(online){$("#modeLabel").textContent=online?"MODO ONLINE · SALA "+roomCode:"MODO SOLO";$("#difficultyLabel").textContent=names[game.level];$("#remaining").textContent=game.remaining;$("#attemptLabel").textContent="0 palpites";$("#message").textContent="A capivarinha precisa de você. Qual é seu palpite?";$("#hintBox").className="hint-box";$("#hintBox").textContent="💡 Digite um número entre 1 e 100 para começar.";$("#guessHistory").innerHTML="";$("#trackCar").style.left="5%";$("#trackCapy").src=equippedCapyImage();$("#trackCapy").alt="Capivarinha";$("#trackCapy").classList.remove("saved");$("#resultCharacter").src=equippedCapyImage();$("#resultCharacter").alt="Capivarinha";$("#raceTrack").classList.remove("danger","celebrate","approaching","near");$("#raceTrack").style.setProperty("--danger-level","0");$("#trackCar").classList.remove("car-lunge");$("#trackCapy").classList.remove("capy-alarm");$("#guessInput").disabled=false;$("#guessButton").disabled=false;$("#guessInput").value="";$("#onlineTurn").classList.toggle("hidden",!online);$("#encouragement").textContent="Cada palpite aproxima você do resgate."}
function submitGuess(){if(!game||game.done)return;const input=$("#guessInput");const n=Number(input.value);if(!Number.isInteger(n)||n<1||n>100){notify("Digite um número inteiro de 1 a 100.");input.focus();return}if(game.used.includes(n)){notify("Você já tentou esse número.");input.select();return}if(onlineMode){if(!socket||!socket.connected){notify("Conexão com a sala perdida.");return}socket.emit("room_guess",{code:roomCode,value:n});input.value="";return}applyGuess(n)}
function addHistory(n){const chip=document.createElement("span");chip.className="guess-chip";chip.textContent=n;$("#guessHistory").prepend(chip)}
function moveCar(){const progress=Math.min(1,game.attempts/Math.max(1,chances[game.level]));const track=$("#raceTrack"),car=$("#trackCar"),capy=$("#trackCapy");const nextLeft=Math.min(70,5+progress*65);car.style.left=nextLeft+"%";car.classList.remove("car-lunge");void car.offsetWidth;car.classList.add("car-lunge");track.classList.toggle("approaching",progress>=.25);track.classList.toggle("near",progress>=.55);track.style.setProperty("--danger-level",String(Math.max(0,Math.min(1,(progress-.15)/.85))));if(progress>=.55){capy.src=equippedDesperateImage();capy.alt="Capivarinha assustada com a aproximação do carro";capy.classList.add("capy-alarm")}if(game.remaining<=1){track.classList.add("danger","near");capy.src=equippedDesperateImage();capy.alt="Capivarinha desesperada";capy.classList.add("capy-alarm");$("#encouragement").textContent="⚠️ Última chance! O carro está muito perto!";sound("danger")}else $("#encouragement").textContent=progress>=.55?"⚠️ O carro está chegando muito perto! Pense bem!":"O carro está se aproximando. Pense bem no próximo palpite."}
function applyGuess(n){if(game.done||game.used.includes(n))return;game.used.push(n);game.attempts++;game.remaining--;sound("guess");addHistory(n);$("#remaining").textContent=game.remaining;$("#attemptLabel").textContent=game.attempts+" palpite(s)";$("#guessInput").value="";
if(n===game.target){$("#hintBox").className="hint-box hint-high";$("#hintBox").textContent="🎉 ACERTOU! Você encontrou o número secreto!";$("#message").textContent="Você conseguiu! A capivarinha está a salvo!";finish(true);return}
const hint=n>game.target?"high":"low";sound(hint);$("#hintBox").className="hint-box "+(hint==="high"?"hint-high":"hint-low");$("#hintBox").textContent=hint==="high"?"⬇️ O número secreto é MENOR. Tente um valor mais baixo!":"⬆️ O número secreto é MAIOR. Tente um valor mais alto!";$("#message").textContent=hint==="high"?"Ainda não chegou! Tente um valor menor.":"Está chegando perto! Tente um valor maior.";moveCar();if(game.remaining<=0){finish(false);return}$("#guessInput").focus()}
async function finish(won){if(game.done)return;game.done=true;$("#guessInput").disabled=true;$("#guessButton").disabled=true;if(won){sound("win");$("#resultCharacter").src=equippedCapyImage();$("#resultCharacter").alt="Capivarinha salva";$("#trackCapy").src=equippedCapyImage();$("#trackCapy").classList.add("saved");$("#raceTrack").classList.remove("danger");$("#raceTrack").classList.add("celebrate");$("#trackCar").style.left="5%"}else{sound("lose");$("#resultCharacter").src=equippedDeathImage();$("#resultCharacter").alt="Lápide da Capivarinha";$("#trackCapy").src=equippedDeathImage();$("#trackCar").style.left="84%";$("#raceTrack").classList.add("danger")}
$("#resultEyebrow").textContent=won?"MISSÃO CONCLUÍDA":"FIM DA MISSÃO";$("#resultTitle").textContent=won?"Você salvou a Capivarinha!":"O carro chegou primeiro!";$("#resultText").textContent=won?"Que coragem! Você descobriu o número "+game.target+" e salvou nossa amiga.":"Suas chances acabaram. O número secreto era "+game.target+". A capivarinha precisa de uma nova tentativa!";$("#resultAttempts").textContent=game.attempts;$("#resultDifficulty").textContent=names[game.level];$("#resultNumber").textContent=game.target;$("#resultConfetti").textContent=won?"🎉 ✨ 🎊 🌟 🎉":"💚 🌿 💚";
const nextButton=$("#nextStory");nextButton.classList.add("hidden");nextButton.textContent="AVANÇAR PARA A PRÓXIMA ETAPA →";$("#again").textContent=storyPhase?"TENTAR ESTA ETAPA NOVAMENTE":"JOGAR NOVAMENTE";
if(won&&!onlineMode){if(storyPhase){const done={...storyPhase};try{const marker=done.chapter+"-"+done.phase;if(!selectedSave.completed_phases.includes(marker)){selectedSave.completed_phases.push(marker);await persistStorySave();await stateAction({action:"reward",reward_id:"story-slot-"+selectedSave.slot+"-"+marker,coins:100,xp:50});await loadPlayerState();renderShop();renderProfile();}storyPhase=null;renderStory();const ni=storyLevels.findIndex(x=>!selectedSave.completed_phases.includes(x.chapter+"-"+x.phase));if(ni>=0){const nx=storyLevels[ni];nextButton.textContent="AVANÇAR PARA ETAPA "+(ni+1)+" →";nextButton.classList.remove("hidden");nextButton.onclick=()=>startStoryPhase(nx.chapter,nx.phase);$("#rewardNote").textContent="Etapa concluída! +100 Capicoins e +50 XP. A próxima etapa foi desbloqueada!";}else{$("#rewardNote").textContent="Jornada concluída! A Capivarinha encontrou seu novo lar!";nextButton.textContent="VER JORNADA CONCLUÍDA";nextButton.classList.remove("hidden");nextButton.onclick=()=>{renderStory();screen("story");};}}catch(err){$("#rewardNote").textContent="Não foi possível salvar esta etapa: "+err.message;nextButton.textContent="VOLTAR AO MAPA";nextButton.classList.remove("hidden");nextButton.onclick=async()=>{await loadPlayerState();renderStory();screen("story");};}}else{try{await stateAction({action:"reward",reward_id:"game-"+Date.now(),coins:game.attempts===1?50:30,xp:25});$("#rewardNote").textContent="Você ganhou "+(game.attempts===1?50:30)+" Capicoins e 25 XP!";}catch(err){$("#rewardNote").textContent="Vitória registrada, mas a recompensa não pôde ser salva: "+err.message;}}}else{$("#rewardNote").textContent="Toda tentativa faz parte da aventura.";if(storyPhase){const retry={...storyPhase};$("#again").onclick=()=>startStoryPhase(retry.chapter,retry.phase);}else{storyPhase=null;}}
if(!onlineMode){try{await fetch("/api/records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({player,difficulty:game.level,result:won?"vitória":"derrota",attempts:game.attempts})})}catch(e){}await loadRecords()}screen("result")}async function loadRecords(){try{const r=await fetch("/api/records");if(!r.ok)throw Error();const rows=await r.json();$("#recordsList").innerHTML=rows.length?rows.map(x=>"<div class='record-row'><b>"+safe(x.player)+"</b><span>"+(names[x.difficulty]||safe(x.difficulty))+"</span><span>"+x.attempts+" palpite(s)</span><strong>"+(x.result==="vitória"?"🏆 Vitória":"❌ Derrota")+"</strong></div>").join(""):"<p class='empty-records'>Sua primeira missão está esperando!</p>"}catch(e){$("#recordsList").textContent="Entre na sua conta para ver seu desempenho."}}
function renderRoomLobby(r){
 const box=$("#roomStatus");box.classList.remove("hidden");
 const players=r.players.map((p,i)=>"<li><b>"+safe(p.name)+"</b> <small>"+(p.is_me?"Você":(i===0?"Criador":"Convidado"))+"</small></li>").join("");
 box.innerHTML="<h2>Sala "+safe(r.code)+"</h2><p>"+(r.mode==="versus"?"⚔️ Versus":"🤝 Dupla")+" · "+safe(names[r.difficulty]||r.difficulty)+"</p><p>Código para compartilhar: <strong>"+safe(r.code)+"</strong></p><h3>Jogadores ("+r.players.length+"/2)</h3><ul>"+players+(r.players.length<2?"<li>Aguardando outro jogador entrar...</li>":"")+"</ul>"+(r.is_host?'<button type="button" class="primary full" id="startRoom" '+(r.players.length<2?"disabled":"")+'>INICIAR PARTIDA</button>':"<p>Aguardando o criador iniciar a partida…</p>");
 const start=$("#startRoom");if(start)start.onclick=()=>socket.emit("start_room",{code:roomCode});
}
$("#createRoom").onclick=()=>{connect();player=$("#hostName").value.trim()||"Jogador";if(!socket||!socket.connected){notify("Conectando ao servidor… clique novamente.");return}socket.emit("create_room",{name:player,difficulty:$("#onlineLevel").value,mode:$("#onlineMode").value})};
$("#joinRoom").onclick=()=>{connect();player=$("#guestName").value.trim()||"Jogador 2";const code=$("#roomCode").value.trim().toUpperCase();if(code.length!==5){notify("Digite o código de 5 caracteres.");return}if(!socket||!socket.connected){notify("Conectando ao servidor… clique novamente.");return}socket.emit("join_room",{name:player,code})};

function connect(){
 if(socket&&socket.connected)return;
 if(typeof io==="undefined"){notify("Biblioteca online indisponível. Verifique a conexão.");return}
 socket=io();
 socket.on("connect",()=>notify("Conectado ao servidor!"));
 socket.on("connect_error",()=>notify("Não foi possível conectar ao servidor."));
 socket.on("room_error",d=>notify(d.message));
 socket.on("room_created",r=>{
  roomCode=r.code;$("#roomStatus").classList.remove("hidden");
  $("#roomStatus").innerHTML="<b>SALA "+safe(r.code)+"</b><br>"+(r.mode==="versus"?"Modo Versus: cada jogador terá suas próprias chances.":"Modo Dupla: palpites e chances compartilhados.")+"<br>Compartilhe o código para começar.";
 });
 socket.on("room_joined",r=>{roomCode=r.code;game={level:r.difficulty,remaining:r.remaining,attempts:0,used:[],done:false,mode:r.mode};resetGameUI(true);screen("game")});
 socket.on("game_start",r=>{
  roomCode=r.code;onlineMode=true;game={level:r.difficulty,remaining:r.remaining,attempts:0,used:[],done:false,mode:r.mode};
  resetGameUI(true);screen("game");
  $("#message").textContent=r.mode==="versus"?"Versus iniciado! Cada jogador joga no próprio ritmo.":"Parceiro conectado! Salvem a Capivarinha juntos.";
  notify(r.mode==="versus"?"Valendo! Quem acertar primeiro vence.":"Parceiro conectado! Boa missão!");
 });
 socket.on("room_update",r=>{
  if(r.status==="waiting")renderRoomLobby(r)
  if(r.status==="playing"){$("#roomStatus").classList.add("hidden");if(game&&!game.done&&r.mode==="dupla"){$("#remaining").textContent=r.remaining;$("#attemptLabel").textContent=r.attempts+" palpite(s) compartilhados"}}
 });
 socket.on("room_guess_result",d=>{
  if(!game||game.done)return;
  if(d.mode==="versus"){
   if(d.player===player){game.remaining=d.remaining;game.attempts=d.attempts;game.used.push(d.value);$("#remaining").textContent=d.remaining;$("#attemptLabel").textContent=d.attempts+" de você"}
   $("#message").textContent=d.player+" tentou "+d.value+". "+(d.hint==="menor"?"O segredo é menor.":"O segredo é maior.");
  }else{
   game.remaining=d.remaining;game.attempts=d.attempts;game.used.push(d.value);
   $("#remaining").textContent=d.remaining;$("#attemptLabel").textContent=d.attempts+" palpite(s) compartilhados";
   $("#message").textContent=d.player+" tentou "+d.value+".";
  }
  addHistory(d.value);
  if(d.result==="vitória"||d.result==="derrota"){
   game.target=d.target;game.done=false;
   const won=d.result==="vitória"&&(d.mode!=="versus"||d.winner===player);
   $("#hintBox").textContent=d.mode==="versus"?(d.winner?"🏆 "+d.winner+" venceu o Versus!":"As chances dos dois acabaram."):(d.result==="vitória"?"🎉 Número encontrado!":"As chances acabaram.");
   $("#message").textContent=d.mode==="versus"?(d.winner===player?"Você venceu! A Capivarinha foi salva!":d.winner+" venceu a partida."):(d.result==="vitória"?"Vocês salvaram a Capivarinha!":"A missão terminou.");
   finish(won);return;
  }
  sound(d.hint);
  $("#hintBox").className="hint-box "+(d.hint==="menor"?"hint-high":"hint-low");
  $("#hintBox").textContent=(d.hint==="menor"?"⬇️ O número secreto é MENOR.":"⬆️ O número secreto é MAIOR.")+(d.mode==="versus"?" Palpite de "+d.player+".":" Palpite de "+d.player+".");
  moveCar();
 });
}

$("#roomCode").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5));
syncSettings();loadRecords();


let loggedUser=null;
let playerState={coins:0,xp:0,level:1,chapter:1,completed_phases:[],inventory:["default"],equipped:"default",achievements:[]};
let catalog={};
const chapterData=[
{id:1,title:"O Chamado da Floresta",desc:"A Capivarinha precisa encontrar uma nova toca. Siga as pistas, atravesse a mata e descubra a saída da floresta.",emoji:"🌳",scene:"forest",levels:[
["A toca perdida","A antiga toca ficou para trás. Encontre a primeira pista entre as árvores e comece a jornada.","🌱"],
["Pegadas na trilha","Pegadas misteriosas indicam o caminho. Observe as dicas e descubra para onde seguir.","🐾"],
["A ponte de madeira","Uma ponte liga a floresta à estrada. Resolva o último desafio desta região para atravessar.","🪵"]]},
{id:2,title:"A Estrada dos Viajantes",desc:"A Capivarinha chegou a uma estrada movimentada. Ela precisa encontrar um viajante, recuperar o mapa e atravessar com segurança.",emoji:"🛣️",scene:"road",levels:[
["A placa misteriosa","Uma placa antiga indica três caminhos diferentes. Descubra o número que revela a direção certa.","🪧"],
["O mapa do viajante","Um viajante perdeu parte do mapa no posto da estrada. Ajude a Capivarinha a recuperar a rota.","🗺️"],
["A travessia da estrada","O caminho está movimentado e esta é a última etapa da região. Pense com atenção para chegar ao outro lado.","🚦"]]},
{id:3,title:"O Segredo do Rio Azul",desc:"Depois da estrada, um rio bloqueia a passagem. A Capivarinha precisa encontrar a balsa e descobrir como atravessar.",emoji:"🌊",scene:"river",levels:[
["A margem escondida","Marcas na margem indicam onde começa a passagem secreta. Encontre a primeira pista.","🐚"],
["A balsa antiga","A balsa está parada e só seguirá viagem quando o código correto for descoberto.","⛵"],
["O caminho da correnteza","A correnteza está forte. Supere o desafio e alcance a outra margem.","💧"]]},
{id:4,title:"A Subida da Serra",desc:"Do outro lado do rio começa uma longa subida. A trilha fica mais estreita e exige cada vez mais atenção.",emoji:"⛰️",scene:"mountain",levels:[
["A trilha dos pinheiros","Encontre a direção certa entre as árvores e comece a subida.","🌲"],
["A passagem estreita","As pedras escondem a pista para atravessar a passagem. Escolha seus palpites com cuidado.","🪨"],
["O vento da montanha","No alto da serra, o vento dificulta a busca. Supere este desafio para chegar ao vale.","🌬️"]]},
{id:5,title:"O Vale do Novo Lar",desc:"A Capivarinha finalmente encontrou o vale. Restam três desafios para chegar à nova casa e reencontrar sua família.",emoji:"🏡",scene:"valley",levels:[
["A ponte final","A última ponte está fechada por um enigma. Descubra o número para atravessar.","🌉"],
["O desafio do guardião","O guardião do vale preparou um desafio difícil. Use tudo o que aprendeu durante a jornada.","🦉"],
["Um lar para a Capivarinha","A etapa final! Supere o último desafio e conclua a jornada da Capivarinha.","🏆"]]}
];
const storyLevels=chapterData.flatMap(ch=>ch.levels.map((v,i)=>({chapter:ch.id,phase:i+1,title:v[0],text:v[1],emoji:v[2],scene:ch.scene})));
const storyDifficulties=["muito-facil","muito-facil","facil","facil","facil","normal","normal","normal","normal","dificil","dificil","dificil","muito-dificil","muito-dificil","muito-dificil"];
const fallbackItems={
capy_classic:{name:"Clássica",category:"Capivarinhas",price:0,emoji:"🐾",image:"/static/icons/capivarinha.png",desperate_image:"/static/icons/desperada.png",death_image:"/static/icons/morte.png",type:"skin"},
capy_explorer:{name:"Exploradora",category:"Capivarinhas",price:180,emoji:"🧭",image:"/static/icons/exploradora/exploradora.png",desperate_image:"/static/icons/exploradora/exploradora_desesperada.png",death_image:"/static/icons/exploradora/morte_exploradora.png",type:"skin"},
capy_magic:{name:"Mágica",category:"Capivarinhas",price:300,emoji:"🎩",image:"/static/icons/magica/magica.png",desperate_image:"/static/icons/magica/magica_desperada.png",death_image:"/static/icons/magica/morte_magica.png",type:"skin"},
capy_clown:{name:"Palhaço",category:"Capivarinhas",price:280,emoji:"🤡",image:"/static/icons/palhaça/palhaça.png",desperate_image:"/static/icons/palhaça/palhaça_desperada.png",death_image:"/static/icons/palhaça/morte_palhaça.png",type:"skin"},
capy_green:{name:"Sapo",category:"Capivarinhas",price:350,emoji:"🐸",image:"/static/icons/sapo/sapo.png",desperate_image:"/static/icons/sapo/sapo_desperado.png",death_image:"/static/icons/sapo/morte_sapo.png",type:"skin"},
capy_forest:{name:"Floresta",category:"Capivarinhas",price:260,emoji:"🌿",image:"/static/icons/floresta/floresta.png",desperate_image:"/static/icons/floresta/floresta_desesperada.png",death_image:"/static/icons/floresta/morte_floresta.png",type:"skin"},
capy_gamer:{name:"Gamer",category:"Capivarinhas",price:400,emoji:"🎮",image:"/static/icons/Gamer/gamer.png",desperate_image:"/static/icons/Gamer/gamer_desperada.png",death_image:"/static/icons/Gamer/morte_gamer.png",type:"skin"},
capy_aquatic:{name:"Aquática",category:"Capivarinhas",price:450,emoji:"🌊",image:"/static/icons/aquatica/aquatica.png",desperate_image:"/static/icons/aquatica/aquatica_desesperada.png",death_image:"/static/icons/aquatica/morte_aquatica.png",type:"skin"},
capy_climber:{name:"Escaladora de Montanhas",category:"Capivarinhas",price:500,emoji:"⛰️",image:"/static/icons/exploradora_de_montanhas/montanha.png",desperate_image:"/static/icons/exploradora_de_montanhas/montanha_desesperada.png",death_image:"/static/icons/exploradora_de_montanhas/morte_montanha.png",type:"skin"},
capy_br:{name:"Brazuka",category:"Capivarinhas",price:700,emoji:"🇧🇷",image:"/static/icons/brazuka/brazuka.png",desperate_image:"/static/icons/brazuka/brazuka_desesperada.png",death_image:"/static/icons/brazuka/morte_brazuka.png",type:"skin"},
capy_golden:{name:"Dourada",category:"Capivarinhas",price:0,emoji:"✨",image:"/static/icons/dourada/dourada.png",desperate_image:"/static/icons/dourada/desperada_dourada.png",death_image:"/static/icons/dourada/morte_dourada.png",type:"skin",unlock:"story_complete"}
};
async function loadPlayerState(){
 if(!loggedUser){catalog=fallbackItems;return;}
 try{const r=await fetch("/api/state");const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível carregar o perfil.");playerState=d;catalog=d.items||fallbackItems;if(!playerState.inventory.includes("capy_classic"))playerState.inventory.push("capy_classic");if(!playerState.equipped||playerState.equipped==="default")playerState.equipped="capy_classic";applyEquippedCapy();}
 catch(e){notify(e.message);}
}
function equippedSkin(){return catalog[playerState.equipped]||catalog.capy_classic||fallbackItems.capy_classic;}
function equippedCapyImage(){const item=equippedSkin();return item.image||"/static/icons/capivarinha.png";}
function equippedDesperateImage(){const item=equippedSkin();return item.desperate_image||"/static/icons/desperada.png";}
function equippedDeathImage(){const item=equippedSkin();return item.death_image||"/static/icons/morte.png";}
function applyEquippedCapy(){const src=equippedCapyImage();["#trackCapy","#resultCharacter"].forEach(sel=>{const el=$(sel);if(el)el.src=src;});}
async function stateAction(payload){
 if(!loggedUser)throw Error("Entre na sua conta para salvar o progresso.");
 const r=await fetch("/api/state",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível salvar.");playerState=d;catalog=d.items||catalog;return d;
}
async function loadStorySaves(){const r=await fetch("/api/story-saves");if(!r.ok)throw Error("Falha ao carregar saves.");storySaves=await r.json();if(selectedSave)selectedSave=storySaves.find(s=>s.slot===selectedSave.slot)||null;renderStory();}
async function persistStorySave(){if(!selectedSave)throw Error("Selecione um save.");const r=await fetch("/api/story-saves",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(selectedSave)});const d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao salvar.");selectedSave=d;storySaves=storySaves.filter(s=>s.slot!==d.slot).concat(d).sort((x,y)=>x.slot-y.slot);renderStory();}
async function createStorySave(slot){selectedSave={slot,name:"Aventura "+slot,completed_phases:[]};await persistStorySave();playCutscene();}
async function deleteStorySave(slot){if(!confirm("Excluir o save "+slot+" permanentemente?"))return;const r=await fetch("/api/story-saves/"+slot,{method:"DELETE"});if(!r.ok)throw Error("Falha ao excluir.");storySaves=storySaves.filter(s=>s.slot!==slot);if(selectedSave?.slot===slot)selectedSave=null;renderStory();}
function renderStory(){
 const host=$("#storySaves");if(!host)return;
 host.innerHTML="<div class='save-heading'><b>💾 Seus saves · "+storySaves.length+"/3</b><small>Até três aventuras por conta</small></div><div class='save-grid'>"+[1,2,3].map(n=>{const s=storySaves.find(x=>x.slot===n);return "<article class='save-card "+(selectedSave?.slot===n?"selected":"")+"'><b>ESPAÇO "+n+"</b>"+(s?"<strong>"+safe(s.name)+"</strong><small>"+s.completed_phases.length+"/15 etapas</small><button data-load='"+n+"' class='primary'>CONTINUAR</button><button data-delete='"+n+"' class='secondary'>EXCLUIR</button>":"<strong>Espaço vazio</strong><small>Comece uma aventura</small><button data-new='"+n+"' class='primary'>NOVO JOGO</button>")+"</article>";}).join("")+"</div>";
 host.querySelectorAll("[data-new]").forEach(x=>x.onclick=()=>createStorySave(+x.dataset.new).catch(e=>notify(e.message)));
 host.querySelectorAll("[data-load]").forEach(x=>x.onclick=()=>{selectedSave=storySaves.find(s=>s.slot===+x.dataset.load);renderStory();screen("storyMap");});
 host.querySelectorAll("[data-delete]").forEach(x=>x.onclick=()=>deleteStorySave(+x.dataset.delete).catch(e=>notify(e.message)));
 const phases=selectedSave?.completed_phases||[],total=storyLevels.length,done=phases.length,next=storyLevels.findIndex(x=>!phases.includes(x.chapter+"-"+x.phase)),pct=Math.round(done/total*100);
 $("#storyProgress").innerHTML=selectedSave?"<b>"+safe(selectedSave.name)+" · "+done+" de "+total+" etapas · "+pct+"%</b>":"<p>Selecione um save para jogar.</p>";
 $("#chapterMap").innerHTML=selectedSave?"<div class='story-chapter-grid'>"+chapterData.map(ch=>{const count=ch.levels.filter((_,i)=>phases.includes(ch.id+"-"+(i+1))).length,open=ch.id<=Math.floor(done/3)+1;const items=ch.levels.map((v,i)=>{const n=storyLevels.findIndex(x=>x.chapter===ch.id&&x.phase===i+1),ok=phases.includes(ch.id+"-"+(i+1)),unlocked=ok||n===next;return "<button class='story-phase-item "+(ok?"is-complete":unlocked?"is-current":"is-locked")+"' "+(!unlocked?"disabled":"")+" data-chapter='"+ch.id+"' data-phase='"+(i+1)+"'><span class='story-phase-number'>"+(ok?"✓":i+1)+"</span><span class='story-phase-copy'><b>"+safe(v[0])+"</b><small>"+safe(names[storyDifficulties[n]])+"</small></span><span class='story-phase-action'>"+(ok?"Concluída":unlocked?"Jogar etapa":"Bloqueada")+"</span></button>";}).join("");return "<article class='story-chapter-card story-scene-"+ch.scene+"'><header class='story-chapter-header'><span class='story-chapter-art'>"+ch.emoji+"</span><div><h2>"+safe(ch.title)+"</h2><small>"+count+"/3 etapas</small></div></header><p>"+safe(ch.desc)+"</p><div class='story-phase-list'>"+items+"</div></article>";}).join("")+"</div>":"";
 document.querySelectorAll(".story-phase-item.is-current,.story-phase-item.is-complete").forEach(x=>x.onclick=()=>startStoryPhase(+x.dataset.chapter,+x.dataset.phase));
}
const cutsceneScenes=[["https://images.unsplash.com/vector-1776132950307-ad87fed25240?auto=format&fit=crop&fm=jpg&q=80&w=1400","A floresta está em perigo","Uma antiga estrada ameaça a tranquilidade do vale onde a Capivarinha vive."],["/static/images/cutscene-missao.svg","Uma missão inesperada","Ao encontrar pegadas misteriosas perto de sua toca, ela decide descobrir o que está acontecendo."],["https://cdn.displate.com/artwork/857x1200/2025-06-27/fc11c4be-673b-4ead-bbb1-fb5613c887e2.jpg","A jornada começa agora","Novos caminhos, desafios e amizades aguardam. Ajude a Capivarinha a encontrar um novo lar!"]];
let cutsceneIndex=0;function drawCutscene(){const s=cutsceneScenes[cutsceneIndex];$("#cutsceneArt").src=s[0];$("#cutsceneArt").alt=s[1];$("#cutsceneTitle").textContent=s[1];$("#cutsceneText").textContent=s[2];$("#cutsceneCount").textContent="CENA "+(cutsceneIndex+1)+" DE 3";$("#cutsceneNext").textContent=cutsceneIndex===2?"COMEÇAR →":"CONTINUAR →";}
function playCutscene(){cutsceneIndex=0;drawCutscene();$("#storyCutscene").classList.remove("hidden");}
function closeCutscene(){$("#storyCutscene").classList.add("hidden");}
$("#cutsceneSkip")?.addEventListener("click",closeCutscene);$("#cutsceneNext")?.addEventListener("click",()=>{if(cutsceneIndex<2){cutsceneIndex++;drawCutscene();}else{closeCutscene();screen("storyMap");}});$("#backToSaves")?.addEventListener("click",()=>screen("story"));
const soloScenarios=[
{id:"classic",title:"Campo Clássico",emoji:"🌿",desc:"O cenário original para começar sua aventura.",unlock:0,scene:"classic"},
{id:"forest",title:"Floresta Encantada",emoji:"🌳",desc:"Desbloqueado ao concluir o Capítulo 1.",unlock:1,scene:"forest"},
{id:"road",title:"Estrada dos Viajantes",emoji:"🛣️",desc:"Desbloqueado ao concluir o Capítulo 2.",unlock:2,scene:"road"},
{id:"river",title:"Rio Azul",emoji:"🌊",desc:"Desbloqueado ao concluir o Capítulo 3.",unlock:3,scene:"river"},
{id:"mountain",title:"Serra Ventosa",emoji:"⛰️",desc:"Desbloqueado ao concluir o Capítulo 4.",unlock:4,scene:"mountain"},
{id:"valley",title:"Vale do Novo Lar",emoji:"🏡",desc:"Desbloqueado ao concluir o Capítulo 5.",unlock:5}
];
function scenarioUnlocked(s){
 if(s.unlock===0)return true;
 return chapterData[s.unlock-1].levels.every((_,i)=>playerState.completed_phases.includes(s.unlock+"-"+(i+1)));
}
function renderScenarioPicker(){
 $("#scenarioProgress").textContent="Cenários conquistados: "+soloScenarios.filter(scenarioUnlocked).length+" de "+soloScenarios.length;
 $("#scenarioGrid").innerHTML=soloScenarios.map(s=>{
  const unlocked=scenarioUnlocked(s),selected=selectedScenario===s.id;
  return "<button class='scenario-card "+(unlocked?"unlocked":"locked")+(selected?" selected":"")+"' data-scenario='"+s.id+"' "+(!unlocked?"disabled":"")+"><span class='scenario-art'>"+s.emoji+"</span><b>"+s.title+"</b><small>"+(unlocked?(s.unlock===0?"Disponível desde o início":"Cenário desbloqueado"):"🔒 "+s.desc)+"</small></button>";
 }).join("");
 document.querySelectorAll("[data-scenario]").forEach(b=>b.onclick=()=>{selectedScenario=b.dataset.scenario;startMusic();startLocal();});
}
function startStoryPhase(chapter,phase){
 const entry=storyLevels.find(x=>x.chapter===chapter&&x.phase===phase);
 if(!entry||!selectedSave)return;
 const done=selectedSave.completed_phases||[],idx=storyLevels.findIndex(x=>x.chapter===chapter&&x.phase===phase),first=storyLevels.findIndex(x=>!done.includes(x.chapter+"-"+x.phase));if(!done.includes(chapter+"-"+phase)&&idx!==first){notify("Conclua as etapas anteriores primeiro.");return;}
 storyPhase={chapter,phase};level=storyDifficulties[storyLevels.indexOf(entry)];onlineMode=false;
 startLocal();
 $("#modeLabel").textContent="MODO HISTÓRIA · "+entry.title.toUpperCase();
 $("#storyIntro").classList.remove("hidden");
 $("#storyIntro").className="story-intro scene-"+entry.scene;
 $("#storyIntroChapter").textContent="CAPÍTULO "+chapter+" · NÍVEL "+phase+" DE 3";
 $("#storyIntroTitle").textContent=entry.title;
 $("#storyIntroText").textContent=entry.text;
 $("#message").textContent="Ajude a Capivarinha a avançar nesta jornada!";
}
function capyPreview(item){return item.image?"<img src='"+safe(item.image)+"' alt='"+safe(item.name)+"'>":"<span class='skin-placeholder' aria-hidden='true'>"+safe(item.emoji||"🐾")+"</span>";}
function renderShop(){
 const skins=Object.entries(catalog).filter(([id,item])=>item.type==="skin"&&!item.unlock&&id!=="capy_golden");
 const current=catalog[playerState.equipped]||catalog.capy_classic;
 $("#shopBalance").innerHTML="<b>🪙 "+playerState.coins+" Capicoins</b><span>⭐ Nível "+playerState.level+" · "+playerState.xp+" XP</span>";
 const card=([id,item])=>{
  const owned=playerState.inventory.includes(id),equipped=playerState.equipped===id;
  return "<article class='shop-card skin-card "+(owned?"owned":"")+(equipped?" equipped":"")+"'><div class='item-art'>"+capyPreview(item)+"</div><span class='eyebrow'>"+safe(item.category)+"</span><h3>"+safe(item.name)+"</h3><p class='skin-note'>"+(equipped?"✓ Visual equipado":owned?"Na sua coleção":item.price+" Capicoins")+"</p><button class='"+(owned?"secondary":"primary")+"' data-item='"+id+"' "+(!owned&&playerState.coins<item.price?"disabled":"")+">"+(equipped?"Em uso":owned?"Equipar":"Comprar · "+item.price+" 🪙")+"</button></article>";
 };
 $("#shopItems").innerHTML="<section class='wardrobe-current shop-featured'><div class='wardrobe-preview'>"+capyPreview(current)+"</div><div class='wardrobe-current-info'><span class='eyebrow'>SEU VISUAL ATUAL</span><h2>"+safe(current.name)+"</h2><p>Esta é a capivarinha que acompanha você nas partidas.</p><span class='wardrobe-equipped-tag'>✓ Equipada</span></div></section><div class='shop-section'><div class='shop-section-heading'><div><span class='eyebrow'>LOJA E COLEÇÃO</span><h2>Suas capivarinhas</h2><p>Compre novos visuais com Capicoins ou equipe uma skin que já desbloqueou.</p></div><span class='shop-count'>"+skins.length+" opções</span></div><div class='shop-grid'>"+skins.map(card).join("")+"</div></div>";
 document.querySelectorAll("[data-item]").forEach(b=>b.onclick=async()=>{const id=b.dataset.item;try{if(!playerState.inventory.includes(id)){await stateAction({action:"buy",item:id});notify("Nova capivarinha desbloqueada!");}else{await stateAction({action:"equip",item:id});notify("Capivarinha equipada!");}applyEquippedCapy();renderShop();}catch(e){notify(e.message);}});
}
function renderProfile(){
 $("#profileContent").innerHTML="<b>🪙 "+playerState.coins+" Capicoins</b><span>⭐ Nível "+playerState.level+"</span><span>✨ "+playerState.xp+" XP</span><span>📖 Capítulo "+playerState.chapter+"/5</span><span>🎒 "+Math.max(0,playerState.inventory.length-1)+" itens</span>";
 const badges=[["first_win","🏆 Primeira Vitória","Vença uma partida"],["story_complete","🌟 A Grande Jornada","Conclua os cinco capítulos"]];
 $("#achievementList").innerHTML=badges.map(([id,label,desc])=>{const unlocked=playerState.achievements.includes(id)||playerState.achievements.includes("reward:first-win");return "<article class='achievement-card "+(unlocked?"unlocked":"")+"'><b>"+label+"</b><small>"+desc+"</small><span>"+(unlocked?"Desbloqueada":"Bloqueada")+"</span></article>"}).join("");
}
async function refreshHub(){
 try{await loadStorySaves();}catch(e){console.warn(e);}
 await loadPlayerState();renderStory();renderShop();renderProfile();
}
async function authRequest(url,data){
 const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível concluir.");return d;
}
function setAuthTab(which){const login=which==="login";$("#loginForm").classList.toggle("hidden",!login);$("#registerForm").classList.toggle("hidden",login);$("#showLogin").classList.toggle("active",login);$("#showRegister").classList.toggle("active",!login);}
function updateAccountUI(){
 const b=$("#accountButton"),w=$("#accountWelcome"),headerUser=$("#headerUser");
 if(loggedUser){headerUser.textContent="Olá, "+loggedUser.name;b.textContent="Sair";headerUser.classList.remove("hidden");w.classList.remove("hidden");w.innerHTML="<b>Olá, "+safe(loggedUser.name)+"!</b><span>Conta de "+(loggedUser.role==="admin"?"administrador":"jogador")+"</span>"+(loggedUser.role==="admin"?"<button class='secondary' id='openAdmin'>Painel administrativo</button>":"");const a=$("#openAdmin");if(a)a.onclick=loadAdminPanel;}
 else{headerUser.textContent="";headerUser.classList.add("hidden");b.textContent="Entrar / Criar conta";w.classList.add("hidden");w.textContent="";}
}
async function initAccount(){
 $("#showLogin").onclick=()=>setAuthTab("login");$("#showRegister").onclick=()=>setAuthTab("register");
 document.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=()=>{const el=$("#"+b.dataset.toggle);el.type=el.type==="password"?"text":"password";});
 $("#accountButton").onclick=async()=>{if(loggedUser){try{await authRequest("/api/auth/logout",{});loggedUser=null;playerState={coins:0,xp:0,level:1,chapter:1,completed_phases:[],inventory:["default"],equipped:"default",achievements:[]};updateAccountUI();notify("Você saiu da conta.");}catch(e){notify(e.message);}}else{setAuthTab("login");screen("auth");}};
 $("#loginForm").onsubmit=async e=>{e.preventDefault();const f=$("#loginFeedback");f.textContent="Entrando...";try{const d=await authRequest("/api/auth/login",{email:$("#loginEmail").value,password:$("#loginPassword").value});loggedUser=d.user;await loadPlayerState();updateAccountUI();f.textContent="";screen("home");notify("Login realizado!");}catch(err){f.textContent=err.message;}};
 $("#registerForm").onsubmit=async e=>{e.preventDefault();const f=$("#registerFeedback");if($("#registerPassword").value!==$("#registerConfirm").value){f.textContent="As senhas não coincidem.";return;}f.textContent="Criando conta...";try{const d=await authRequest("/api/auth/register",{name:$("#registerName").value,email:$("#registerEmail").value,password:$("#registerPassword").value});loggedUser=d.user;await loadPlayerState();updateAccountUI();f.textContent="";screen("home");notify("Conta criada com sucesso!");}catch(err){f.textContent=err.message;}};
 try{const r=await fetch("/api/auth/me");const d=await r.json();loggedUser=d.user;if(loggedUser)await loadPlayerState();}catch(e){}
 updateAccountUI();
}
async function requireAccount(){if(loggedUser)return true;setAuthTab("login");screen("auth");notify("Entre ou crie uma conta para acessar esse modo.");return false;}
async function adminRequest(url,method="GET",body=null){
 const options={method,headers:{"Content-Type":"application/json"}};
 if(body!==null)options.body=JSON.stringify(body);
 const r=await fetch(url,options);const d=await r.json();
 if(!r.ok)throw Error(d.error||"Não foi possível concluir a operação.");
 return d;
}
function adminDialog({title,description="",fields=[],confirmText="Salvar",danger=false,info=null}){
 return new Promise(resolve=>{
  const overlay=document.createElement("div");overlay.className="admin-dialog-backdrop";
  const fieldHtml=fields.map(f=>{const value=safe(f.value??"");if(f.type==="select")return "<label>"+safe(f.label)+"<select name='"+safe(f.name)+"'>"+f.options.map(o=>"<option value='"+safe(o.value)+"' "+(String(o.value)===String(f.value)?"selected":"")+">"+safe(o.label)+"</option>").join("")+"</select></label>";return "<label>"+safe(f.label)+"<input name='"+safe(f.name)+"' type='"+(f.type||"text")+"' value='"+value+"' "+(f.min!==undefined?"min='"+f.min+"'":"")+" "+(f.max!==undefined?"max='"+f.max+"'":"")+" required></label>"}).join("");
  overlay.innerHTML="<section class='admin-dialog' role='dialog' aria-modal='true'><button class='admin-dialog-x' type='button' aria-label='Fechar'>×</button><span class='eyebrow'>PAINEL ADMINISTRATIVO</span><h2>"+safe(title)+"</h2><p>"+safe(description)+"</p>"+(info?"<div class='admin-dialog-info'>"+safe(info)+"</div>":"")+"<form class='admin-dialog-form'>"+fieldHtml+"<div class='admin-dialog-actions'><button type='button' class='secondary admin-cancel'>Cancelar</button><button type='submit' class='"+(danger?"admin-danger":"primary")+"'>"+safe(confirmText)+"</button></div></form></section>";
  document.body.appendChild(overlay);const close=value=>{overlay.remove();resolve(value)};
  overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest(".admin-dialog-x")||e.target.closest(".admin-cancel"))close(null)});
  overlay.querySelector("form").addEventListener("submit",e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget).entries());close(data)});
  const first=overlay.querySelector("input,select");if(first)first.focus();
 });
}
async function loadAdminPanel(){
 if(!loggedUser||loggedUser.role!=="admin")return;
 try{
  const [summary,players,games]=await Promise.all([adminRequest("/api/admin/summary"),adminRequest("/api/admin/players"),adminRequest("/api/admin/games")]);
  $("#adminSummary").innerHTML="<article><b>"+summary.total_users+"</b><span>Contas</span></article><article><b>"+summary.players+"</b><span>Jogadores</span></article><article><b>"+summary.admins+"</b><span>Administradores</span></article><article><b>"+summary.games+"</b><span>Partidas</span></article>";
  $("#adminPlayers").innerHTML=players.players.map(u=>"<article class='admin-player'><div class='admin-player-info'><b>"+safe(u.name)+"</b><span>"+safe(u.email)+"</span><small>"+(u.role==="admin"?"Administrador":"Jogador")+" · "+(u.is_active?"Ativa":"Bloqueada")+" · "+safe(u.created_at)+"</small></div><div class='admin-actions'><button class='admin-btn' data-admin-edit='"+u.id+"'>Editar dados</button><button class='admin-btn' data-admin-state='"+u.id+"'>Progresso / histórico</button><button class='admin-btn "+(u.is_active?"admin-btn-warn":"admin-btn-good")+"' data-admin-toggle='"+u.id+"'>"+(u.is_active?"Bloquear":"Desbloquear")+"</button><button class='admin-btn admin-btn-danger' data-admin-delete='"+u.id+"'>Excluir conta</button></div></article>").join("")||"<p class='admin-empty'>Nenhuma conta cadastrada.</p>";
  $("#adminGames").innerHTML=games.games.map(g=>"<article class='admin-game'><div><b>#"+g.id+" · "+safe(g.player)+"</b><span>"+safe(g.difficulty)+" · "+safe(g.result)+" · "+g.attempts+" palpites</span><small>"+safe(g.created_at)+"</small></div><button class='admin-btn admin-btn-danger' data-game-delete='"+g.id+"'>Excluir partida</button></article>").join("")||"<p class='admin-empty'>Nenhuma partida registrada.</p>";
  screen("admin");
 }catch(e){notify(e.message);}
}
$("#adminRefresh").onclick=loadAdminPanel;
$("#adminPlayers").addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b)return;
 const id=b.dataset.adminEdit||b.dataset.adminState||b.dataset.adminToggle||b.dataset.adminDelete;if(!id)return;
 try{
  if(b.dataset.adminEdit){
   const d=await adminRequest("/api/admin/players/"+id+"/state"),u=d.player;
   const values=await adminDialog({title:"Editar jogador",description:"Atualize os dados e as permissões desta conta.",fields:[
    {name:"name",label:"Nome",value:u.name},{name:"email",label:"E-mail",type:"email",value:u.email},
    {name:"role",label:"Tipo de conta",type:"select",value:u.role,options:[{value:"player",label:"Jogador"},{value:"admin",label:"Administrador"}]},
    {name:"is_active",label:"Status da conta",type:"select",value:String(u.is_active),options:[{value:"1",label:"Ativa"},{value:"0",label:"Bloqueada"}]}
   ]});
   if(!values)return;
   await adminRequest("/api/admin/players/"+id,"PATCH",{name:values.name,email:values.email,role:values.role,is_active:values.is_active==="1"});
   notify("Dados da conta atualizados.");
  }else if(b.dataset.adminToggle){
   const d=await adminRequest("/api/admin/players/"+id+"/state"),u=d.player,active=!u.is_active;
   const ok=await adminDialog({title:active?"Desbloquear conta?":"Bloquear conta?",description:active?"O jogador poderá entrar novamente no jogo.":"O jogador perderá o acesso até ser desbloqueado.",confirmText:active?"Desbloquear":"Bloquear",danger:!active,fields:[]});
   if(ok===null)return;
   await adminRequest("/api/admin/players/"+id,"PATCH",{name:u.name,email:u.email,role:u.role,is_active:active});
   notify(active?"Conta desbloqueada.":"Conta bloqueada.");
  }else if(b.dataset.adminDelete){
   const ok=await adminDialog({title:"Excluir conta permanentemente?",description:"Essa ação remove a conta e o progresso associado. Não poderá ser desfeita.",confirmText:"Excluir conta",danger:true,fields:[]});
   if(ok===null)return;
   await adminRequest("/api/admin/players/"+id,"DELETE");notify("Conta excluída.");
  }else if(b.dataset.adminState){
   const d=await adminRequest("/api/admin/players/"+id+"/state"),st=d.state;
   const values=await adminDialog({title:"Progresso do jogador",description:"Edite os dados de jogo. As fases devem usar o formato capítulo-etapa.",fields:[
    {name:"coins",label:"Capicoins",type:"number",min:0,max:10000000,value:st.coins},
    {name:"xp",label:"Experiência (XP)",type:"number",min:0,max:10000000,value:st.xp},
    {name:"chapter",label:"Capítulo atual (1 a 5)",type:"number",min:1,max:5,value:st.chapter},
    {name:"phases",label:"Fases concluídas",value:st.completed_phases.join(",")}
   ]});
   if(!values)return;
   const phases=values.phases.trim()?values.phases.split(",").map(x=>x.trim()).filter(Boolean):[];
   await adminRequest("/api/admin/players/"+id+"/state","PUT",{coins:Number(values.coins),xp:Number(values.xp),chapter:Number(values.chapter),completed_phases:phases});
   const history=d.history.map(g=>"#"+g.id+" · "+g.difficulty+" · "+g.result+" · "+g.attempts+" palpites · "+g.created_at).join("\\n");
   await adminDialog({title:"Histórico de "+d.player.name,description:"Partidas registradas nesta conta.",confirmText:"Fechar",fields:[],info:history||"Nenhuma partida vinculada."});
   notify("Progresso atualizado.");
  }
  await loadAdminPanel();
 }catch(err){notify(err.message);}
});
$("#adminGames").addEventListener("click",async e=>{
 const b=e.target.closest("[data-game-delete]");if(!b)return;
 const ok=await adminDialog({title:"Excluir partida?",description:"O registro desta partida será removido permanentemente.",confirmText:"Excluir partida",danger:true,fields:[]});
 if(ok===null)return;
 try{await adminRequest("/api/admin/games/"+b.dataset.gameDelete,"DELETE");notify("Partida excluída.");await loadAdminPanel();}catch(err){notify(err.message);}
});
$("#openStory").onclick=async()=>{if(!await requireAccount())return;await refreshHub();screen("story")};
$("#openShop").onclick=async()=>{if(!await requireAccount())return;await refreshHub();screen("shop")};
$("#openProfile").onclick=async()=>{if(!await requireAccount())return;await refreshHub();screen("profile")};
$("#openOnline").onclick=async()=>{if(!await requireAccount())return;screen("online")};
initAccount();  socket.on("room_created",r=>{roomCode=r.code;player=$("#hostName").value.trim()||"Jogador";renderRoomLobby(r);});
  socket.on("room_joined",r=>{roomCode=r.code;player=$("#guestName").value.trim()||"Jogador 2";renderRoomLobby(r);});
  socket.on("game_start",r=>{
  roomCode=r.code;onlineMode=true;game={level:r.difficulty,remaining:r.remaining,attempts:0,used:[],done:false,mode:r.mode};
  resetGameUI(true);screen("game");
  $("#message").textContent=r.mode==="versus"?"Versus iniciado! Cada jogador joga no próprio ritmo.":"Parceiro conectado! Salvem a Capivarinha juntos.";
  notify(r.mode==="versus"?"Valendo! Quem acertar primeiro vence.":"Parceiro conectado! Boa missão!");
 });
 socket.on("room_update",r=>{
  if(r.status==="waiting"){$("#roomStatus").classList.remove("hidden");$("#roomStatus").innerHTML="<b>SALA "+safe(r.code)+"</b><br>Aguardando outro jogador..."}
  if(r.status==="playing"){$("#roomStatus").classList.add("hidden");if(game&&!game.done&&r.mode==="dupla"){$("#remaining").textContent=r.remaining;$("#attemptLabel").textContent=r.attempts+" palpite(s) compartilhados"}}
 });
 socket.on("room_guess_result",d=>{
  if(!game||game.done)return;
  if(d.mode==="versus"){
   if(d.player===player){game.remaining=d.remaining;game.attempts=d.attempts;game.used.push(d.value);$("#remaining").textContent=d.remaining;$("#attemptLabel").textContent=d.attempts+" de você"}
   $("#message").textContent=d.player+" tentou "+d.value+". "+(d.hint==="menor"?"O segredo é menor.":"O segredo é maior.");
  }else{
   game.remaining=d.remaining;game.attempts=d.attempts;game.used.push(d.value);
   $("#remaining").textContent=d.remaining;$("#attemptLabel").textContent=d.attempts+" palpite(s) compartilhados";
   $("#message").textContent=d.player+" tentou "+d.value+".";
  }
  addHistory(d.value);
  if(d.result==="vitória"||d.result==="derrota"){
   game.target=d.target;game.done=false;
   const won=d.result==="vitória"&&(d.mode!=="versus"||d.winner===player);
   $("#hintBox").textContent=d.mode==="versus"?(d.winner?"🏆 "+d.winner+" venceu o Versus!":"As chances dos dois acabaram."):(d.result==="vitória"?"🎉 Número encontrado!":"As chances acabaram.");
   $("#message").textContent=d.mode==="versus"?(d.winner===player?"Você venceu! A Capivarinha foi salva!":d.winner+" venceu a partida."):(d.result==="vitória"?"Vocês salvaram a Capivarinha!":"A missão terminou.");
   finish(won);return;
  }
  sound(d.hint);
  $("#hintBox").className="hint-box "+(d.hint==="menor"?"hint-high":"hint-low");
  $("#hintBox").textContent=(d.hint==="menor"?"⬇️ O número secreto é MENOR.":"⬆️ O número secreto é MAIOR.")+(d.mode==="versus"?" Palpite de "+d.player+".":" Palpite de "+d.player+".");
  moveCar();
 });
}

$("#roomCode").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5));
syncSettings();loadRecords();


let loggedUser=null;
let playerState={coins:0,xp:0,level:1,chapter:1,completed_phases:[],inventory:["default"],equipped:"default",achievements:[]};
let catalog={};
const chapterData=[
{id:1,title:"O Chamado da Floresta",desc:"A Capivarinha precisa encontrar uma nova toca. Siga as pistas, atravesse a mata e descubra a saída da floresta.",emoji:"🌳",scene:"forest",levels:[
["A toca perdida","A antiga toca ficou para trás. Encontre a primeira pista entre as árvores e comece a jornada.","🌱"],
["Pegadas na trilha","Pegadas misteriosas indicam o caminho. Observe as dicas e descubra para onde seguir.","🐾"],
["A ponte de madeira","Uma ponte liga a floresta à estrada. Resolva o último desafio desta região para atravessar.","🪵"]]},
{id:2,title:"A Estrada dos Viajantes",desc:"A Capivarinha chegou a uma estrada movimentada. Ela precisa encontrar um viajante, recuperar o mapa e atravessar com segurança.",emoji:"🛣️",scene:"road",levels:[
["A placa misteriosa","Uma placa antiga indica três caminhos diferentes. Descubra o número que revela a direção certa.","🪧"],
["O mapa do viajante","Um viajante perdeu parte do mapa no posto da estrada. Ajude a Capivarinha a recuperar a rota.","🗺️"],
["A travessia da estrada","O caminho está movimentado e esta é a última etapa da região. Pense com atenção para chegar ao outro lado.","🚦"]]},
{id:3,title:"O Segredo do Rio Azul",desc:"Depois da estrada, um rio bloqueia a passagem. A Capivarinha precisa encontrar a balsa e descobrir como atravessar.",emoji:"🌊",scene:"river",levels:[
["A margem escondida","Marcas na margem indicam onde começa a passagem secreta. Encontre a primeira pista.","🐚"],
["A balsa antiga","A balsa está parada e só seguirá viagem quando o código correto for descoberto.","⛵"],
["O caminho da correnteza","A correnteza está forte. Supere o desafio e alcance a outra margem.","💧"]]},
{id:4,title:"A Subida da Serra",desc:"Do outro lado do rio começa uma longa subida. A trilha fica mais estreita e exige cada vez mais atenção.",emoji:"⛰️",scene:"mountain",levels:[
["A trilha dos pinheiros","Encontre a direção certa entre as árvores e comece a subida.","🌲"],
["A passagem estreita","As pedras escondem a pista para atravessar a passagem. Escolha seus palpites com cuidado.","🪨"],
["O vento da montanha","No alto da serra, o vento dificulta a busca. Supere este desafio para chegar ao vale.","🌬️"]]},
{id:5,title:"O Vale do Novo Lar",desc:"A Capivarinha finalmente encontrou o vale. Restam três desafios para chegar à nova casa e reencontrar sua família.",emoji:"🏡",scene:"valley",levels:[
["A ponte final","A última ponte está fechada por um enigma. Descubra o número para atravessar.","🌉"],
["O desafio do guardião","O guardião do vale preparou um desafio difícil. Use tudo o que aprendeu durante a jornada.","🦉"],
["Um lar para a Capivarinha","A etapa final! Supere o último desafio e conclua a jornada da Capivarinha.","🏆"]]}
];
const storyLevels=chapterData.flatMap(ch=>ch.levels.map((v,i)=>({chapter:ch.id,phase:i+1,title:v[0],text:v[1],emoji:v[2],scene:ch.scene})));
const storyDifficulties=["muito-facil","muito-facil","facil","facil","facil","normal","normal","normal","normal","dificil","dificil","dificil","muito-dificil","muito-dificil","muito-dificil"];
const fallbackItems={
capy_classic:{name:"Clássica",category:"Capivarinhas",price:0,emoji:"🐾",image:"/static/icons/capivarinha.png",desperate_image:"/static/icons/desperada.png",death_image:"/static/icons/morte.png",type:"skin"},
capy_explorer:{name:"Exploradora",category:"Capivarinhas",price:180,emoji:"🧭",image:"/static/icons/exploradora/exploradora.png",desperate_image:"/static/icons/exploradora/exploradora_desesperada.png",death_image:"/static/icons/exploradora/morte_exploradora.png",type:"skin"},
capy_magic:{name:"Mágica",category:"Capivarinhas",price:300,emoji:"🎩",image:"/static/icons/magica/magica.png",desperate_image:"/static/icons/magica/magica_desperada.png",death_image:"/static/icons/magica/morte_magica.png",type:"skin"},
capy_clown:{name:"Palhaço",category:"Capivarinhas",price:280,emoji:"🤡",image:"/static/icons/palhaça/palhaça.png",desperate_image:"/static/icons/palhaça/palhaça_desperada.png",death_image:"/static/icons/palhaça/morte_palhaça.png",type:"skin"},
capy_green:{name:"Sapo",category:"Capivarinhas",price:350,emoji:"🐸",image:"/static/icons/sapo/sapo.png",desperate_image:"/static/icons/sapo/sapo_desperado.png",death_image:"/static/icons/sapo/morte_sapo.png",type:"skin"},
capy_forest:{name:"Floresta",category:"Capivarinhas",price:260,emoji:"🌿",image:"/static/icons/floresta/floresta.png",desperate_image:"/static/icons/floresta/floresta_desesperada.png",death_image:"/static/icons/floresta/morte_floresta.png",type:"skin"},
capy_gamer:{name:"Gamer",category:"Capivarinhas",price:400,emoji:"🎮",image:"/static/icons/Gamer/gamer.png",desperate_image:"/static/icons/Gamer/gamer_desperada.png",death_image:"/static/icons/Gamer/morte_gamer.png",type:"skin"},
capy_aquatic:{name:"Aquática",category:"Capivarinhas",price:450,emoji:"🌊",image:"/static/icons/aquatica/aquatica.png",desperate_image:"/static/icons/aquatica/aquatica_desesperada.png",death_image:"/static/icons/aquatica/morte_aquatica.png",type:"skin"},
capy_climber:{name:"Escaladora de Montanhas",category:"Capivarinhas",price:500,emoji:"⛰️",image:"/static/icons/exploradora_de_montanhas/montanha.png",desperate_image:"/static/icons/exploradora_de_montanhas/montanha_desesperada.png",death_image:"/static/icons/exploradora_de_montanhas/morte_montanha.png",type:"skin"},
capy_br:{name:"Brazuka",category:"Capivarinhas",price:700,emoji:"🇧🇷",image:"/static/icons/brazuka/brazuka.png",desperate_image:"/static/icons/brazuka/brazuka_desesperada.png",death_image:"/static/icons/brazuka/morte_brazuka.png",type:"skin"},
capy_golden:{name:"Dourada",category:"Capivarinhas",price:0,emoji:"✨",image:"/static/icons/dourada/dourada.png",desperate_image:"/static/icons/dourada/desperada_dourada.png",death_image:"/static/icons/dourada/morte_dourada.png",type:"skin",unlock:"story_complete"}
};
async function loadPlayerState(){
 if(!loggedUser){catalog=fallbackItems;return;}
 try{const r=await fetch("/api/state");const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível carregar o perfil.");playerState=d;catalog=d.items||fallbackItems;if(!playerState.inventory.includes("capy_classic"))playerState.inventory.push("capy_classic");if(!playerState.equipped||playerState.equipped==="default")playerState.equipped="capy_classic";applyEquippedCapy();}
 catch(e){notify(e.message);}
}
function equippedSkin(){return catalog[playerState.equipped]||catalog.capy_classic||fallbackItems.capy_classic;}
function equippedCapyImage(){const item=equippedSkin();return item.image||"/static/icons/capivarinha.png";}
function equippedDesperateImage(){const item=equippedSkin();return item.desperate_image||"/static/icons/desperada.png";}
function equippedDeathImage(){const item=equippedSkin();return item.death_image||"/static/icons/morte.png";}
function applyEquippedCapy(){const src=equippedCapyImage();["#trackCapy","#resultCharacter"].forEach(sel=>{const el=$(sel);if(el)el.src=src;});}
async function stateAction(payload){
 if(!loggedUser)throw Error("Entre na sua conta para salvar o progresso.");
 const r=await fetch("/api/state",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível salvar.");playerState=d;catalog=d.items||catalog;return d;
}
async function loadStorySaves(){const r=await fetch("/api/story-saves");if(!r.ok)throw Error("Falha ao carregar saves.");storySaves=await r.json();if(selectedSave)selectedSave=storySaves.find(s=>s.slot===selectedSave.slot)||null;renderStory();}
async function persistStorySave(){if(!selectedSave)throw Error("Selecione um save.");const r=await fetch("/api/story-saves",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(selectedSave)});const d=await r.json();if(!r.ok)throw Error(d.error||"Falha ao salvar.");selectedSave=d;storySaves=storySaves.filter(s=>s.slot!==d.slot).concat(d).sort((x,y)=>x.slot-y.slot);renderStory();}
async function createStorySave(slot){selectedSave={slot,name:"Aventura "+slot,completed_phases:[]};await persistStorySave();playCutscene();}
async function deleteStorySave(slot){if(!confirm("Excluir o save "+slot+" permanentemente?"))return;const r=await fetch("/api/story-saves/"+slot,{method:"DELETE"});if(!r.ok)throw Error("Falha ao excluir.");storySaves=storySaves.filter(s=>s.slot!==slot);if(selectedSave?.slot===slot)selectedSave=null;renderStory();}
function renderStory(){
 const host=$("#storySaves");if(!host)return;
 host.innerHTML="<div class='save-heading'><b>💾 Seus saves · "+storySaves.length+"/3</b><small>Até três aventuras por conta</small></div><div class='save-grid'>"+[1,2,3].map(n=>{const s=storySaves.find(x=>x.slot===n);return "<article class='save-card "+(selectedSave?.slot===n?"selected":"")+"'><b>ESPAÇO "+n+"</b>"+(s?"<strong>"+safe(s.name)+"</strong><small>"+s.completed_phases.length+"/15 etapas</small><button data-load='"+n+"' class='primary'>CONTINUAR</button><button data-delete='"+n+"' class='secondary'>EXCLUIR</button>":"<strong>Espaço vazio</strong><small>Comece uma aventura</small><button data-new='"+n+"' class='primary'>NOVO JOGO</button>")+"</article>";}).join("")+"</div>";
 host.querySelectorAll("[data-new]").forEach(x=>x.onclick=()=>createStorySave(+x.dataset.new).catch(e=>notify(e.message)));
 host.querySelectorAll("[data-load]").forEach(x=>x.onclick=()=>{selectedSave=storySaves.find(s=>s.slot===+x.dataset.load);renderStory();screen("storyMap");});
 host.querySelectorAll("[data-delete]").forEach(x=>x.onclick=()=>deleteStorySave(+x.dataset.delete).catch(e=>notify(e.message)));
 const phases=selectedSave?.completed_phases||[],total=storyLevels.length,done=phases.length,next=storyLevels.findIndex(x=>!phases.includes(x.chapter+"-"+x.phase)),pct=Math.round(done/total*100);
 $("#storyProgress").innerHTML=selectedSave?"<b>"+safe(selectedSave.name)+" · "+done+" de "+total+" etapas · "+pct+"%</b>":"<p>Selecione um save para jogar.</p>";
 $("#chapterMap").innerHTML=selectedSave?"<div class='story-chapter-grid'>"+chapterData.map(ch=>{const count=ch.levels.filter((_,i)=>phases.includes(ch.id+"-"+(i+1))).length,open=ch.id<=Math.floor(done/3)+1;const items=ch.levels.map((v,i)=>{const n=storyLevels.findIndex(x=>x.chapter===ch.id&&x.phase===i+1),ok=phases.includes(ch.id+"-"+(i+1)),unlocked=ok||n===next;return "<button class='story-phase-item "+(ok?"is-complete":unlocked?"is-current":"is-locked")+"' "+(!unlocked?"disabled":"")+" data-chapter='"+ch.id+"' data-phase='"+(i+1)+"'><span class='story-phase-number'>"+(ok?"✓":i+1)+"</span><span class='story-phase-copy'><b>"+safe(v[0])+"</b><small>"+safe(names[storyDifficulties[n]])+"</small></span><span class='story-phase-action'>"+(ok?"Concluída":unlocked?"Jogar etapa":"Bloqueada")+"</span></button>";}).join("");return "<article class='story-chapter-card story-scene-"+ch.scene+"'><header class='story-chapter-header'><span class='story-chapter-art'>"+ch.emoji+"</span><div><h2>"+safe(ch.title)+"</h2><small>"+count+"/3 etapas</small></div></header><p>"+safe(ch.desc)+"</p><div class='story-phase-list'>"+items+"</div></article>";}).join("")+"</div>":"";
 document.querySelectorAll(".story-phase-item.is-current,.story-phase-item.is-complete").forEach(x=>x.onclick=()=>startStoryPhase(+x.dataset.chapter,+x.dataset.phase));
}
const cutsceneScenes=[["https://images.unsplash.com/vector-1776132950307-ad87fed25240?auto=format&fit=crop&fm=jpg&q=80&w=1400","A floresta está em perigo","Uma antiga estrada ameaça a tranquilidade do vale onde a Capivarinha vive."],["/static/images/cutscene-missao.svg","Uma missão inesperada","Ao encontrar pegadas misteriosas perto de sua toca, ela decide descobrir o que está acontecendo."],["https://cdn.displate.com/artwork/857x1200/2025-06-27/fc11c4be-673b-4ead-bbb1-fb5613c887e2.jpg","A jornada começa agora","Novos caminhos, desafios e amizades aguardam. Ajude a Capivarinha a encontrar um novo lar!"]];
let cutsceneIndex=0;function drawCutscene(){const s=cutsceneScenes[cutsceneIndex];$("#cutsceneArt").src=s[0];$("#cutsceneArt").alt=s[1];$("#cutsceneTitle").textContent=s[1];$("#cutsceneText").textContent=s[2];$("#cutsceneCount").textContent="CENA "+(cutsceneIndex+1)+" DE 3";$("#cutsceneNext").textContent=cutsceneIndex===2?"COMEÇAR →":"CONTINUAR →";}
function playCutscene(){cutsceneIndex=0;drawCutscene();$("#storyCutscene").classList.remove("hidden");}
function closeCutscene(){$("#storyCutscene").classList.add("hidden");}
$("#cutsceneSkip")?.addEventListener("click",closeCutscene);$("#cutsceneNext")?.addEventListener("click",()=>{if(cutsceneIndex<2){cutsceneIndex++;drawCutscene();}else{closeCutscene();screen("storyMap");}});$("#backToSaves")?.addEventListener("click",()=>screen("story"));
const soloScenarios=[
{id:"classic",title:"Campo Clássico",emoji:"🌿",desc:"O cenário original para começar sua aventura.",unlock:0,scene:"classic"},
{id:"forest",title:"Floresta Encantada",emoji:"🌳",desc:"Desbloqueado ao concluir o Capítulo 1.",unlock:1,scene:"forest"},
{id:"road",title:"Estrada dos Viajantes",emoji:"🛣️",desc:"Desbloqueado ao concluir o Capítulo 2.",unlock:2,scene:"road"},
{id:"river",title:"Rio Azul",emoji:"🌊",desc:"Desbloqueado ao concluir o Capítulo 3.",unlock:3,scene:"river"},
{id:"mountain",title:"Serra Ventosa",emoji:"⛰️",desc:"Desbloqueado ao concluir o Capítulo 4.",unlock:4,scene:"mountain"},
{id:"valley",title:"Vale do Novo Lar",emoji:"🏡",desc:"Desbloqueado ao concluir o Capítulo 5.",unlock:5}
];
function scenarioUnlocked(s){
 if(s.unlock===0)return true;
 return chapterData[s.unlock-1].levels.every((_,i)=>playerState.completed_phases.includes(s.unlock+"-"+(i+1)));
}
function renderScenarioPicker(){
 $("#scenarioProgress").textContent="Cenários conquistados: "+soloScenarios.filter(scenarioUnlocked).length+" de "+soloScenarios.length;
 $("#scenarioGrid").innerHTML=soloScenarios.map(s=>{
  const unlocked=scenarioUnlocked(s),selected=selectedScenario===s.id;
  return "<button class='scenario-card "+(unlocked?"unlocked":"locked")+(selected?" selected":"")+"' data-scenario='"+s.id+"' "+(!unlocked?"disabled":"")+"><span class='scenario-art'>"+s.emoji+"</span><b>"+s.title+"</b><small>"+(unlocked?(s.unlock===0?"Disponível desde o início":"Cenário desbloqueado"):"🔒 "+s.desc)+"</small></button>";
 }).join("");
 document.querySelectorAll("[data-scenario]").forEach(b=>b.onclick=()=>{selectedScenario=b.dataset.scenario;startMusic();startLocal();});
}
function startStoryPhase(chapter,phase){
 const entry=storyLevels.find(x=>x.chapter===chapter&&x.phase===phase);
 if(!entry||!selectedSave)return;
 const done=selectedSave.completed_phases||[],idx=storyLevels.findIndex(x=>x.chapter===chapter&&x.phase===phase),first=storyLevels.findIndex(x=>!done.includes(x.chapter+"-"+x.phase));if(!done.includes(chapter+"-"+phase)&&idx!==first){notify("Conclua as etapas anteriores primeiro.");return;}
 storyPhase={chapter,phase};level=storyDifficulties[storyLevels.indexOf(entry)];onlineMode=false;
 startLocal();
 $("#modeLabel").textContent="MODO HISTÓRIA · "+entry.title.toUpperCase();
 $("#storyIntro").classList.remove("hidden");
 $("#storyIntro").className="story-intro scene-"+entry.scene;
 $("#storyIntroChapter").textContent="CAPÍTULO "+chapter+" · NÍVEL "+phase+" DE 3";
 $("#storyIntroTitle").textContent=entry.title;
 $("#storyIntroText").textContent=entry.text;
 $("#message").textContent="Ajude a Capivarinha a avançar nesta jornada!";
}
function capyPreview(item){return item.image?"<img src='"+safe(item.image)+"' alt='"+safe(item.name)+"'>":"<span class='skin-placeholder' aria-hidden='true'>"+safe(item.emoji||"🐾")+"</span>";}
function renderShop(){
 const skins=Object.entries(catalog).filter(([id,item])=>item.type==="skin"&&!item.unlock&&id!=="capy_golden");
 const current=catalog[playerState.equipped]||catalog.capy_classic;
 $("#shopBalance").innerHTML="<b>🪙 "+playerState.coins+" Capicoins</b><span>⭐ Nível "+playerState.level+" · "+playerState.xp+" XP</span>";
 const card=([id,item])=>{
  const owned=playerState.inventory.includes(id),equipped=playerState.equipped===id;
  return "<article class='shop-card skin-card "+(owned?"owned":"")+(equipped?" equipped":"")+"'><div class='item-art'>"+capyPreview(item)+"</div><span class='eyebrow'>"+safe(item.category)+"</span><h3>"+safe(item.name)+"</h3><p class='skin-note'>"+(equipped?"✓ Visual equipado":owned?"Na sua coleção":item.price+" Capicoins")+"</p><button class='"+(owned?"secondary":"primary")+"' data-item='"+id+"' "+(!owned&&playerState.coins<item.price?"disabled":"")+">"+(equipped?"Em uso":owned?"Equipar":"Comprar · "+item.price+" 🪙")+"</button></article>";
 };
 $("#shopItems").innerHTML="<section class='wardrobe-current shop-featured'><div class='wardrobe-preview'>"+capyPreview(current)+"</div><div class='wardrobe-current-info'><span class='eyebrow'>SEU VISUAL ATUAL</span><h2>"+safe(current.name)+"</h2><p>Esta é a capivarinha que acompanha você nas partidas.</p><span class='wardrobe-equipped-tag'>✓ Equipada</span></div></section><div class='shop-section'><div class='shop-section-heading'><div><span class='eyebrow'>LOJA E COLEÇÃO</span><h2>Suas capivarinhas</h2><p>Compre novos visuais com Capicoins ou equipe uma skin que já desbloqueou.</p></div><span class='shop-count'>"+skins.length+" opções</span></div><div class='shop-grid'>"+skins.map(card).join("")+"</div></div>";
 document.querySelectorAll("[data-item]").forEach(b=>b.onclick=async()=>{const id=b.dataset.item;try{if(!playerState.inventory.includes(id)){await stateAction({action:"buy",item:id});notify("Nova capivarinha desbloqueada!");}else{await stateAction({action:"equip",item:id});notify("Capivarinha equipada!");}applyEquippedCapy();renderShop();}catch(e){notify(e.message);}});
}
function renderProfile(){
 $("#profileContent").innerHTML="<b>🪙 "+playerState.coins+" Capicoins</b><span>⭐ Nível "+playerState.level+"</span><span>✨ "+playerState.xp+" XP</span><span>📖 Capítulo "+playerState.chapter+"/5</span><span>🎒 "+Math.max(0,playerState.inventory.length-1)+" itens</span>";
 const badges=[["first_win","🏆 Primeira Vitória","Vença uma partida"],["story_complete","🌟 A Grande Jornada","Conclua os cinco capítulos"]];
 $("#achievementList").innerHTML=badges.map(([id,label,desc])=>{const unlocked=playerState.achievements.includes(id)||playerState.achievements.includes("reward:first-win");return "<article class='achievement-card "+(unlocked?"unlocked":"")+"'><b>"+label+"</b><small>"+desc+"</small><span>"+(unlocked?"Desbloqueada":"Bloqueada")+"</span></article>"}).join("");
}
async function refreshHub(){
 try{await loadStorySaves();}catch(e){console.warn(e);}
 await loadPlayerState();renderStory();renderShop();renderProfile();
}
async function authRequest(url,data){
 const r=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível concluir.");return d;
}
function setAuthTab(which){const login=which==="login";$("#loginForm").classList.toggle("hidden",!login);$("#registerForm").classList.toggle("hidden",login);$("#showLogin").classList.toggle("active",login);$("#showRegister").classList.toggle("active",!login);}
function updateAccountUI(){
 const b=$("#accountButton"),w=$("#accountWelcome"),headerUser=$("#headerUser");
 if(loggedUser){headerUser.textContent="Olá, "+loggedUser.name;b.textContent="Sair";headerUser.classList.remove("hidden");w.classList.remove("hidden");w.innerHTML="<b>Olá, "+safe(loggedUser.name)+"!</b><span>Conta de "+(loggedUser.role==="admin"?"administrador":"jogador")+"</span>"+(loggedUser.role==="admin"?"<button class='secondary' id='openAdmin'>Painel administrativo</button>":"");const a=$("#openAdmin");if(a)a.onclick=loadAdminPanel;}
 else{headerUser.textContent="";headerUser.classList.add("hidden");b.textContent="Entrar / Criar conta";w.classList.add("hidden");w.textContent="";}
}
async function initAccount(){
 $("#showLogin").onclick=()=>setAuthTab("login");$("#showRegister").onclick=()=>setAuthTab("register");
 document.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=()=>{const el=$("#"+b.dataset.toggle);el.type=el.type==="password"?"text":"password";});
 $("#accountButton").onclick=async()=>{if(loggedUser){try{await authRequest("/api/auth/logout",{});loggedUser=null;playerState={coins:0,xp:0,level:1,chapter:1,completed_phases:[],inventory:["default"],equipped:"default",achievements:[]};updateAccountUI();notify("Você saiu da conta.");}catch(e){notify(e.message);}}else{setAuthTab("login");screen("auth");}};
 $("#loginForm").onsubmit=async e=>{e.preventDefault();const f=$("#loginFeedback");f.textContent="Entrando...";try{const d=await authRequest("/api/auth/login",{email:$("#loginEmail").value,password:$("#loginPassword").value});loggedUser=d.user;await loadPlayerState();updateAccountUI();f.textContent="";screen("home");notify("Login realizado!");}catch(err){f.textContent=err.message;}};
 $("#registerForm").onsubmit=async e=>{e.preventDefault();const f=$("#registerFeedback");if($("#registerPassword").value!==$("#registerConfirm").value){f.textContent="As senhas não coincidem.";return;}f.textContent="Criando conta...";try{const d=await authRequest("/api/auth/register",{name:$("#registerName").value,email:$("#registerEmail").value,password:$("#registerPassword").value});loggedUser=d.user;await loadPlayerState();updateAccountUI();f.textContent="";screen("home");notify("Conta criada com sucesso!");}catch(err){f.textContent=err.message;}};
 try{const r=await fetch("/api/auth/me");const d=await r.json();loggedUser=d.user;if(loggedUser)await loadPlayerState();}catch(e){}
 updateAccountUI();
}
async function requireAccount(){if(loggedUser)return true;setAuthTab("login");screen("auth");notify("Entre ou crie uma conta para acessar esse modo.");return false;}
async function adminRequest(url,method="GET",body=null){
 const options={method,headers:{"Content-Type":"application/json"}};
 if(body!==null)options.body=JSON.stringify(body);
 const r=await fetch(url,options);const d=await r.json();
 if(!r.ok)throw Error(d.error||"Não foi possível concluir a operação.");
 return d;
}
function adminDialog({title,description="",fields=[],confirmText="Salvar",danger=false,info=null}){
 return new Promise(resolve=>{
  const overlay=document.createElement("div");overlay.className="admin-dialog-backdrop";
  const fieldHtml=fields.map(f=>{const value=safe(f.value??"");if(f.type==="select")return "<label>"+safe(f.label)+"<select name='"+safe(f.name)+"'>"+f.options.map(o=>"<option value='"+safe(o.value)+"' "+(String(o.value)===String(f.value)?"selected":"")+">"+safe(o.label)+"</option>").join("")+"</select></label>";return "<label>"+safe(f.label)+"<input name='"+safe(f.name)+"' type='"+(f.type||"text")+"' value='"+value+"' "+(f.min!==undefined?"min='"+f.min+"'":"")+" "+(f.max!==undefined?"max='"+f.max+"'":"")+" required></label>"}).join("");
  overlay.innerHTML="<section class='admin-dialog' role='dialog' aria-modal='true'><button class='admin-dialog-x' type='button' aria-label='Fechar'>×</button><span class='eyebrow'>PAINEL ADMINISTRATIVO</span><h2>"+safe(title)+"</h2><p>"+safe(description)+"</p>"+(info?"<div class='admin-dialog-info'>"+safe(info)+"</div>":"")+"<form class='admin-dialog-form'>"+fieldHtml+"<div class='admin-dialog-actions'><button type='button' class='secondary admin-cancel'>Cancelar</button><button type='submit' class='"+(danger?"admin-danger":"primary")+"'>"+safe(confirmText)+"</button></div></form></section>";
  document.body.appendChild(overlay);const close=value=>{overlay.remove();resolve(value)};
  overlay.addEventListener("click",e=>{if(e.target===overlay||e.target.closest(".admin-dialog-x")||e.target.closest(".admin-cancel"))close(null)});
  overlay.querySelector("form").addEventListener("submit",e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.currentTarget).entries());close(data)});
  const first=overlay.querySelector("input,select");if(first)first.focus();
 });
}
async function loadAdminPanel(){
 if(!loggedUser||loggedUser.role!=="admin")return;
 try{
  const [summary,players,games]=await Promise.all([adminRequest("/api/admin/summary"),adminRequest("/api/admin/players"),adminRequest("/api/admin/games")]);
  $("#adminSummary").innerHTML="<article><b>"+summary.total_users+"</b><span>Contas</span></article><article><b>"+summary.players+"</b><span>Jogadores</span></article><article><b>"+summary.admins+"</b><span>Administradores</span></article><article><b>"+summary.games+"</b><span>Partidas</span></article>";
  $("#adminPlayers").innerHTML=players.players.map(u=>"<article class='admin-player'><div class='admin-player-info'><b>"+safe(u.name)+"</b><span>"+safe(u.email)+"</span><small>"+(u.role==="admin"?"Administrador":"Jogador")+" · "+(u.is_active?"Ativa":"Bloqueada")+" · "+safe(u.created_at)+"</small></div><div class='admin-actions'><button class='admin-btn' data-admin-edit='"+u.id+"'>Editar dados</button><button class='admin-btn' data-admin-state='"+u.id+"'>Progresso / histórico</button><button class='admin-btn "+(u.is_active?"admin-btn-warn":"admin-btn-good")+"' data-admin-toggle='"+u.id+"'>"+(u.is_active?"Bloquear":"Desbloquear")+"</button><button class='admin-btn admin-btn-danger' data-admin-delete='"+u.id+"'>Excluir conta</button></div></article>").join("")||"<p class='admin-empty'>Nenhuma conta cadastrada.</p>";
  $("#adminGames").innerHTML=games.games.map(g=>"<article class='admin-game'><div><b>#"+g.id+" · "+safe(g.player)+"</b><span>"+safe(g.difficulty)+" · "+safe(g.result)+" · "+g.attempts+" palpites</span><small>"+safe(g.created_at)+"</small></div><button class='admin-btn admin-btn-danger' data-game-delete='"+g.id+"'>Excluir partida</button></article>").join("")||"<p class='admin-empty'>Nenhuma partida registrada.</p>";
  screen("admin");
 }catch(e){notify(e.message);}
}
$("#adminRefresh").onclick=loadAdminPanel;
$("#adminPlayers").addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b)return;
 const id=b.dataset.adminEdit||b.dataset.adminState||b.dataset.adminToggle||b.dataset.adminDelete;if(!id)return;
 try{
  if(b.dataset.adminEdit){
   const d=await adminRequest("/api/admin/players/"+id+"/state"),u=d.player;
   const values=await adminDialog({title:"Editar jogador",description:"Atualize os dados e as permissões desta conta.",fields:[
    {name:"name",label:"Nome",value:u.name},{name:"email",label:"E-mail",type:"email",value:u.email},
    {name:"role",label:"Tipo de conta",type:"select",value:u.role,options:[{value:"player",label:"Jogador"},{value:"admin",label:"Administrador"}]},
    {name:"is_active",label:"Status da conta",type:"select",value:String(u.is_active),options:[{value:"1",label:"Ativa"},{value:"0",label:"Bloqueada"}]}
   ]});
   if(!values)return;
   await adminRequest("/api/admin/players/"+id,"PATCH",{name:values.name,email:values.email,role:values.role,is_active:values.is_active==="1"});
   notify("Dados da conta atualizados.");
  }else if(b.dataset.adminToggle){
   const d=await adminRequest("/api/admin/players/"+id+"/state"),u=d.player,active=!u.is_active;
   const ok=await adminDialog({title:active?"Desbloquear conta?":"Bloquear conta?",description:active?"O jogador poderá entrar novamente no jogo.":"O jogador perderá o acesso até ser desbloqueado.",confirmText:active?"Desbloquear":"Bloquear",danger:!active,fields:[]});
   if(ok===null)return;
   await adminRequest("/api/admin/players/"+id,"PATCH",{name:u.name,email:u.email,role:u.role,is_active:active});
   notify(active?"Conta desbloqueada.":"Conta bloqueada.");
  }else if(b.dataset.adminDelete){
   const ok=await adminDialog({title:"Excluir conta permanentemente?",description:"Essa ação remove a conta e o progresso associado. Não poderá ser desfeita.",confirmText:"Excluir conta",danger:true,fields:[]});
   if(ok===null)return;
   await adminRequest("/api/admin/players/"+id,"DELETE");notify("Conta excluída.");
  }else if(b.dataset.adminState){
   const d=await adminRequest("/api/admin/players/"+id+"/state"),st=d.state;
   const values=await adminDialog({title:"Progresso do jogador",description:"Edite os dados de jogo. As fases devem usar o formato capítulo-etapa.",fields:[
    {name:"coins",label:"Capicoins",type:"number",min:0,max:10000000,value:st.coins},
    {name:"xp",label:"Experiência (XP)",type:"number",min:0,max:10000000,value:st.xp},
    {name:"chapter",label:"Capítulo atual (1 a 5)",type:"number",min:1,max:5,value:st.chapter},
    {name:"phases",label:"Fases concluídas",value:st.completed_phases.join(",")}
   ]});
   if(!values)return;
   const phases=values.phases.trim()?values.phases.split(",").map(x=>x.trim()).filter(Boolean):[];
   await adminRequest("/api/admin/players/"+id+"/state","PUT",{coins:Number(values.coins),xp:Number(values.xp),chapter:Number(values.chapter),completed_phases:phases});
   const history=d.history.map(g=>"#"+g.id+" · "+g.difficulty+" · "+g.result+" · "+g.attempts+" palpites · "+g.created_at).join("\\n");
   await adminDialog({title:"Histórico de "+d.player.name,description:"Partidas registradas nesta conta.",confirmText:"Fechar",fields:[],info:history||"Nenhuma partida vinculada."});
   notify("Progresso atualizado.");
  }
  await loadAdminPanel();
 }catch(err){notify(err.message);}
});
$("#adminGames").addEventListener("click",async e=>{
 const b=e.target.closest("[data-game-delete]");if(!b)return;
 const ok=await adminDialog({title:"Excluir partida?",description:"O registro desta partida será removido permanentemente.",confirmText:"Excluir partida",danger:true,fields:[]});
 if(ok===null)return;
 try{await adminRequest("/api/admin/games/"+b.dataset.gameDelete,"DELETE");notify("Partida excluída.");await loadAdminPanel();}catch(err){notify(err.message);}
});
$("#openStory").onclick=async()=>{if(!await requireAccount())return;await refreshHub();screen("story")};
$("#openShop").onclick=async()=>{if(!await requireAccount())return;await refreshHub();screen("shop")};
$("#openProfile").onclick=async()=>{if(!await requireAccount())return;await refreshHub();screen("profile")};
$("#openOnline").onclick=async()=>{if(!await requireAccount())return;screen("online")};
initAccount();
