const $=s=>document.querySelector(s);
const screens=["home","difficulty","game","result","online","story","shop","profile"];
const chances={"muito-facil":20,"facil":12,"normal":7,"dificil":3,"muito-dificil":1};
const names={"muito-facil":"Muito Fácil","facil":"Fácil","normal":"Normal","dificil":"Difícil","muito-dificil":"Impossível"};
let level="normal",game=null,socket=null,roomCode=null,player="Jogador",onlineMode=false,storyPhase=null;
const audio={music:true,sfx:true,volume:.35};let audioContext=null,musicTimer=null,musicStep=0;
const melody=[392,440,523.25,587.33,523.25,440,392,329.63,349.23,392,440,523.25,440,392,349.23,329.63];
function audioReady(){if(!audioContext){const C=window.AudioContext||window.webkitAudioContext;if(C)audioContext=new C()}if(audioContext&&audioContext.state==="suspended")audioContext.resume()}
function tone(freq,duration=.16,type="sine",volume=.12,delay=0){if(!audioContext)return;const t=audioContext.currentTime+delay,o=audioContext.createOscillator(),g=audioContext.createGain();o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume*audio.volume),t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(audioContext.destination);o.start(t);o.stop(t+duration+.03)}
function startMusic(){audioReady();if(!audioContext||!audio.music||musicTimer)return;function play(){if(!audio.music)return;const n=melody[musicStep++%melody.length];tone(n,.34,"triangle",.075);if(musicStep%4===0)tone(n/2,.5,"sine",.035);musicTimer=setTimeout(()=>{musicTimer=null;play()},410)}play()}
function stopMusic(){if(musicTimer)clearTimeout(musicTimer);musicTimer=null}
function sound(k){if(!audio.sfx)return;audioReady();if(k==="guess")tone(660,.09,"sine",.1);if(k==="high"){tone(520,.12,"triangle",.12);tone(410,.18,"triangle",.1,.12)}if(k==="low"){tone(390,.12,"triangle",.12);tone(330,.18,"triangle",.1,.12)}if(k==="danger"){tone(180,.25,"sawtooth",.12);tone(150,.28,"sawtooth",.1,.28)}if(k==="win")[523,659,784,1046].forEach((n,i)=>tone(n,.35,"triangle",.14,i*.13));if(k==="lose")[330,262,196].forEach((n,i)=>tone(n,.42,"sine",.12,i*.2))}
function syncSettings(){$("#musicToggle").checked=audio.music;$("#sfxToggle").checked=audio.sfx;$("#volumeControl").value=Math.round(audio.volume*100);$("#volumeValue").textContent=Math.round(audio.volume*100)+"%"}
function screen(id){screens.forEach(s=>$("#"+s).classList.toggle("active",s===id));window.scrollTo({top:0,behavior:"smooth"})}
function notify(msg){const t=$("#toast");t.textContent=msg;t.classList.add("show");clearTimeout(notify.timer);notify.timer=setTimeout(()=>t.classList.remove("show"),2600)}
function safe(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
document.querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>{if(b.dataset.back==="home"&&onlineMode&&socket)socket.disconnect();screen(b.dataset.back)});
$("#brandHome").onclick=e=>{e.preventDefault();screen("home")};
$("#playLocal").onclick=()=>{startMusic();onlineMode=false;screen("difficulty")};
$("#openOnline").onclick=()=>{startMusic();onlineMode=true;screen("online");connect()};
document.querySelectorAll(".level").forEach(b=>b.onclick=()=>{level=b.dataset.level;document.querySelectorAll(".level").forEach(x=>x.classList.toggle("selected",x===b))});
$("#startGame").onclick=()=>{startMusic();startLocal()};
$("#guessForm").addEventListener("submit",e=>{e.preventDefault();submitGuess()});
$("#again").onclick=()=>{onlineMode=false;screen("difficulty")};
$("#toHome").onclick=()=>{if(socket)socket.disconnect();socket=null;onlineMode=false;screen("home")};
$("#refresh").onclick=loadRecords;
$("#settingsOpen").onclick=()=>{$("#settingsBackdrop").classList.remove("hidden");syncSettings()};
$("#settingsClose").onclick=()=>$("#settingsBackdrop").classList.add("hidden");
$("#settingsBackdrop").addEventListener("click",e=>{if(e.target.id==="settingsBackdrop")$("#settingsBackdrop").classList.add("hidden")});
$("#musicToggle").onchange=e=>{audio.music=e.target.checked;if(audio.music)startMusic();else stopMusic()};
$("#sfxToggle").onchange=e=>{audio.sfx=e.target.checked;if(audio.sfx)sound("guess")};
$("#volumeControl").oninput=e=>{audio.volume=Number(e.target.value)/100;$("#volumeValue").textContent=e.target.value+"%"};
function startLocal(){player="Jogador";game={level,remaining:chances[level],attempts:0,target:Math.floor(Math.random()*100)+1,used:[],done:false};resetGameUI(false);screen("game");$("#guessInput").focus()}
function resetGameUI(online){$("#modeLabel").textContent=online?"MODO ONLINE · SALA "+roomCode:"MODO SOLO";$("#difficultyLabel").textContent=names[game.level];$("#remaining").textContent=game.remaining;$("#attemptLabel").textContent="0 palpites";$("#message").textContent="A capivarinha precisa de você. Qual é seu palpite?";$("#hintBox").className="hint-box";$("#hintBox").textContent="💡 Digite um número entre 1 e 100 para começar.";$("#guessHistory").innerHTML="";$("#trackCar").style.left="5%";$("#trackCapy").src="/static/icons/capivarinha.png";$("#trackCapy").alt="Capivarinha";$("#trackCapy").classList.remove("saved");$("#resultCharacter").src="/static/icons/capivarinha.png";$("#resultCharacter").alt="Capivarinha";$("#raceTrack").classList.remove("danger","celebrate");$("#guessInput").disabled=false;$("#guessButton").disabled=false;$("#guessInput").value="";$("#onlineTurn").classList.toggle("hidden",!online);$("#encouragement").textContent="Cada palpite aproxima você do resgate."}
function submitGuess(){if(!game||game.done)return;const input=$("#guessInput");const n=Number(input.value);if(!Number.isInteger(n)||n<1||n>100){notify("Digite um número inteiro de 1 a 100.");input.focus();return}if(game.used.includes(n)){notify("Você já tentou esse número.");input.select();return}if(onlineMode){if(!socket||!socket.connected){notify("Conexão com a sala perdida.");return}socket.emit("room_guess",{code:roomCode,value:n});input.value="";return}applyGuess(n)}
function addHistory(n){const chip=document.createElement("span");chip.className="guess-chip";chip.textContent=n;$("#guessHistory").prepend(chip)}
function moveCar(){const progress=game.attempts/Math.max(1,chances[game.level]);$("#trackCar").style.left=Math.min(78,5+progress*72)+"%";if(game.remaining<=1){$("#raceTrack").classList.add("danger");$("#trackCapy").src="/static/icons/desperada.png";$("#trackCapy").alt="Capivarinha desesperada";$("#encouragement").textContent="⚠️ Última chance! A capivarinha precisa de você!";sound("danger")}else $("#encouragement").textContent="O carro está se aproximando. Pense bem no próximo palpite."}
function applyGuess(n){if(game.done||game.used.includes(n))return;game.used.push(n);game.attempts++;game.remaining--;sound("guess");addHistory(n);$("#remaining").textContent=game.remaining;$("#attemptLabel").textContent=game.attempts+" palpite(s)";$("#guessInput").value="";
if(n===game.target){$("#hintBox").className="hint-box hint-high";$("#hintBox").textContent="🎉 ACERTOU! Você encontrou o número secreto!";$("#message").textContent="Você conseguiu! A capivarinha está a salvo!";finish(true);return}
const hint=n>game.target?"high":"low";sound(hint);$("#hintBox").className="hint-box "+(hint==="high"?"hint-high":"hint-low");$("#hintBox").textContent=hint==="high"?"⬇️ O número secreto é MENOR. Tente um valor mais baixo!":"⬆️ O número secreto é MAIOR. Tente um valor mais alto!";$("#message").textContent=hint==="high"?"Ainda não chegou! Tente um valor menor.":"Está chegando perto! Tente um valor maior.";moveCar();if(game.remaining<=0){finish(false);return}$("#guessInput").focus()}
async function finish(won){if(game.done)return;game.done=true;$("#guessInput").disabled=true;$("#guessButton").disabled=true;if(won){sound("win");$("#resultCharacter").src="/static/icons/capivarinha.png";$("#resultCharacter").alt="Capivarinha salva";$("#trackCapy").src="/static/icons/capivarinha.png";$("#trackCapy").classList.add("saved");$("#raceTrack").classList.remove("danger");$("#raceTrack").classList.add("celebrate");$("#trackCar").style.left="5%"}else{sound("lose");$("#resultCharacter").src="/static/icons/morreu.png";$("#resultCharacter").alt="Capivarinha anjinho sobre a lápide";$("#trackCapy").src="/static/icons/desperada.png";$("#trackCar").style.left="84%";$("#raceTrack").classList.add("danger")}
$("#resultEyebrow").textContent=won?"MISSÃO CONCLUÍDA":"FIM DA MISSÃO";$("#resultTitle").textContent=won?"Você salvou a Capivarinha!":"O carro chegou primeiro!";$("#resultText").textContent=won?"Que coragem! Você descobriu o número "+game.target+" e salvou nossa amiga.":"Suas chances acabaram. O número secreto era "+game.target+". A capivarinha precisa de uma nova tentativa!";$("#resultAttempts").textContent=game.attempts;$("#resultDifficulty").textContent=names[game.level];$("#resultNumber").textContent=game.target;$("#resultConfetti").textContent=won?"🎉 ✨ 🎊 🌟 🎉":"💚 🌿 💚";if(won&&!onlineMode){try{const wasStory=!!storyPhase;await stateAction({action:"reward",reward_id:"game-"+Date.now(),coins:wasStory?0:(game.attempts===1?50:30),xp:25});if(storyPhase){await stateAction({action:"phase",chapter:storyPhase.chapter,phase:storyPhase.phase});storyPhase=null;}$("#rewardNote").textContent=wasStory?"Fase concluída! Você recebeu 100 Capicoins e XP.":"Você ganhou "+(game.attempts===1?50:30)+" Capicoins e 25 XP!";}catch(err){$("#rewardNote").textContent="Vitória registrada. O progresso será sincronizado quando o servidor estiver disponível.";}}else {storyPhase=null;$("#rewardNote").textContent="Toda tentativa faz parte da aventura.";}if(!onlineMode){try{await fetch("/api/records",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({player,difficulty:game.level,result:won?"vitória":"derrota",attempts:game.attempts})})}catch(e){}await loadRecords()}screen("result")}
async function loadRecords(){try{const r=await fetch("/api/records");if(!r.ok)throw Error();const rows=await r.json();$("#recordsList").innerHTML=rows.length?rows.map(x=>"<div class='record-row'><b>"+safe(x.player)+"</b><span>"+(names[x.difficulty]||safe(x.difficulty))+"</span><span>"+x.attempts+" palpite(s)</span><strong>"+(x.result==="vitória"?"🏆 Vitória":"↻ Tentativa")+"</strong></div>").join(""):"<p class='empty-records'>Sua primeira missão está esperando!</p>"}catch(e){$("#recordsList").textContent="Não foi possível carregar o histórico."}}
function connect(){if(socket&&socket.connected)return;if(typeof io==="undefined"){notify("Biblioteca online indisponível. Verifique a conexão.");return}socket=io();socket.on("connect",()=>notify("Conectado ao servidor!"));socket.on("connect_error",()=>notify("Não foi possível conectar ao servidor."));socket.on("room_error",d=>notify(d.message));socket.on("room_created",r=>{roomCode=r.code;$("#roomStatus").classList.remove("hidden");$("#roomStatus").innerHTML="<b>SALA "+safe(r.code)+"</b><br>Compartilhe este código com seu parceiro. A missão começa quando ele entrar."});socket.on("room_joined",r=>{roomCode=r.code;game={level:r.difficulty,remaining:r.remaining,attempts:r.attempts||0,used:[],done:false};resetGameUI(true);screen("game")});socket.on("game_start",r=>{roomCode=r.code;onlineMode=true;game={level:r.difficulty,remaining:r.remaining,attempts:r.attempts||0,used:[],done:false};resetGameUI(true);screen("game");notify("Parceiro conectado! Salvem a capivarinha juntos.")});socket.on("room_update",r=>{if(r.status==="waiting"){$("#roomStatus").classList.remove("hidden");$("#roomStatus").innerHTML="<b>SALA "+safe(r.code)+"</b><br>Aguardando outro jogador..."}if(r.status==="playing"){$("#roomStatus").classList.add("hidden");if(game&&!game.done){$("#remaining").textContent=r.remaining;$("#attemptLabel").textContent=r.attempts+" palpite(s) compartilhados"}}});socket.on("room_guess_result",d=>{if(!game||game.done)return;game.remaining=d.remaining;game.attempts=d.attempts;game.used.push(d.value);addHistory(d.value);$("#remaining").textContent=d.remaining;$("#attemptLabel").textContent=d.attempts+" palpite(s) compartilhados";if(d.result==="vitória"||d.result==="derrota"){game.target=d.target;game.done=false;$("#hintBox").textContent=d.result==="vitória"?"🎉 Número encontrado!":"As chances acabaram.";$("#message").textContent=d.result==="vitória"?"Vocês salvaram a capivarinha!":"A missão terminou.";finish(d.result==="vitória");return}sound(d.hint);$("#hintBox").className="hint-box "+(d.hint==="menor"?"hint-high":"hint-low");$("#hintBox").textContent=(d.hint==="menor"?"⬇️ O número secreto é MENOR.":"⬆️ O número secreto é MAIOR.")+" Palpite de "+d.player+".";$("#message").textContent=d.hint==="menor"?"Ainda não chegou! Busquem um número menor.":"Está chegando perto! Busquem um número maior.";moveCar()})}
$("#createRoom").onclick=()=>{startMusic();onlineMode=true;connect();const send=()=>socket.emit("create_room",{name:$("#hostName").value.trim()||"Jogador 1",difficulty:$("#onlineLevel").value});if(socket.connected)send();else socket.once("connect",send)};
$("#joinRoom").onclick=()=>{startMusic();onlineMode=true;connect();const code=$("#roomCode").value.trim().toUpperCase();if(code.length!==5){notify("Digite um código de 5 caracteres.");return}const send=()=>socket.emit("join_room",{name:$("#guestName").value.trim()||"Jogador 2",code});if(socket.connected)send();else socket.once("connect",send)};
$("#roomCode").addEventListener("input",e=>e.target.value=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,5));
syncSettings();loadRecords();


const PLAYER_KEY_KEY="capivarinha-player-key";
let playerKey=localStorage.getItem(PLAYER_KEY_KEY);
if(!playerKey){playerKey=(crypto.randomUUID?crypto.randomUUID():("capy"+Date.now()+Math.random().toString(36).slice(2)));localStorage.setItem(PLAYER_KEY_KEY,playerKey);}
let playerState={coins:0,xp:0,level:1,chapter:1,completed_phases:[],inventory:["default"],equipped:"default",achievements:[]};
let catalog={};
const chapterData=[
{id:1,title:"A Floresta Tranquila",desc:"Conheça a Capivarinha e aprenda a salvar o dia.",emoji:"🌳"},
{id:2,title:"A Estrada Perigosa",desc:"A estrada está movimentada. Pense rápido!",emoji:"🚙"},
{id:3,title:"O Rio Misterioso",desc:"Novos caminhos e desafios perto do rio.",emoji:"🌊"},
{id:4,title:"A Montanha",desc:"Suba a montanha e enfrente desafios maiores.",emoji:"⛰️"},
{id:5,title:"O Novo Lar",desc:"O grande desafio para encontrar um lugar seguro.",emoji:"🏡"}
];
const fallbackItems={
explorer_hat:{name:"Chapéu de Explorador",category:"Chapéus",price:120,emoji:"🤠"},
round_glasses:{name:"Óculos Redondos",category:"Acessórios",price:90,emoji:"🤓"},
green_scarf:{name:"Cachecol Verde",category:"Acessórios",price:150,emoji:"🧣"},
adventure_pack:{name:"Mochila Aventureira",category:"Acessórios",price:220,emoji:"🎒"},
golden_crown:{name:"Coroa Dourada",category:"Visuais",price:500,emoji:"👑"},
leaf_friend:{name:"Companheiro Folhinha",category:"Companheiros",price:350,emoji:"🐦"}
};
async function loadPlayerState(){
 try{const r=await fetch("/api/state?player="+encodeURIComponent(playerKey));if(!r.ok)throw Error("Não foi possível carregar o perfil.");const d=await r.json();playerState=d;catalog=d.items||fallbackItems;}
 catch(e){catalog=fallbackItems;notify("Não foi possível sincronizar o progresso com o servidor.");}
}
async function stateAction(payload){
 const r=await fetch("/api/state",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...payload,player:playerKey})});
 const d=await r.json();if(!r.ok)throw Error(d.error||"Não foi possível salvar.");playerState=d;catalog=d.items||catalog;return d;
}
function renderStory(){
 $("#storyProgress").innerHTML="<b>🌟 Capítulo atual: "+playerState.chapter+" de 5</b><span>"+playerState.completed_phases.length+" fases concluídas</span>";
 $("#chapterMap").innerHTML=chapterData.map(ch=>{
  const unlocked=ch.id<=playerState.chapter,done=[1,2,3].every(p=>playerState.completed_phases.includes(ch.id+"-"+p));
  return "<article class='chapter-card "+(unlocked?"":"locked")+"'><div class='chapter-art'>"+ch.emoji+"</div><span class='eyebrow'>CAPÍTULO "+ch.id+"</span><h2>"+ch.title+"</h2><p>"+ch.desc+"</p><div class='phase-row'>"+[1,2,3].map(p=>{const complete=playerState.completed_phases.includes(ch.id+"-"+p);return "<button class='phase-button "+(complete?"complete":"")+"' "+(!unlocked?"disabled":"")+" data-chapter='"+ch.id+"' data-phase='"+p+"'>"+(complete?"✓":"Fase "+p)+"</button>"}).join("")+"</div><small>"+(done?"Capítulo concluído":unlocked?"Disponível":"🔒 Conclua o capítulo anterior")+"</small></article>";
 }).join("");
 document.querySelectorAll(".phase-button:not(:disabled)").forEach(b=>b.onclick=()=>startStoryPhase(Number(b.dataset.chapter),Number(b.dataset.phase)));
}
function startStoryPhase(chapter,phase){
 storyPhase={chapter,phase};level=chapter<=1?"muito-facil":chapter<=3?"normal":"dificil";onlineMode=false;
 startLocal();$("#modeLabel").textContent="MODO HISTÓRIA · CAPÍTULO "+chapter+" · FASE "+phase;
}
function renderShop(){
 $("#shopBalance").innerHTML="<b>🪙 "+playerState.coins+" Capicoins</b><span>Nível "+playerState.level+" · "+playerState.xp+" XP</span>";
 $("#shopItems").innerHTML=Object.entries(catalog).map(([id,item])=>{
 const owned=playerState.inventory.includes(id),equipped=playerState.equipped===id;
 return "<article class='shop-card'><div class='item-art'>"+item.emoji+"</div><span class='eyebrow'>"+item.category+"</span><h3>"+item.name+"</h3><p>"+(owned?"Item desbloqueado":item.price+" Capicoins")+"</p><button class='"+(owned?"secondary":"primary")+"' data-item='"+id+"' "+(!owned&&playerState.coins<item.price?"disabled":"")+">"+(equipped?"Equipado":owned?"Equipar": "Comprar")+"</button></article>";
 }).join("");
 document.querySelectorAll("[data-item]").forEach(b=>b.onclick=async()=>{const id=b.dataset.item;try{await stateAction({action:playerState.inventory.includes(id)?"equip":"buy",item:id});renderShop();notify(playerState.equipped===id?"Visual equipado!":"Item comprado!");}catch(e){notify(e.message);}});
}
function renderProfile(){
 $("#profileContent").innerHTML="<b>🪙 "+playerState.coins+" Capicoins</b><span>⭐ Nível "+playerState.level+"</span><span>✨ "+playerState.xp+" XP</span><span>📖 Capítulo "+playerState.chapter+"/5</span><span>🎒 "+Math.max(0,playerState.inventory.length-1)+" itens</span>";
 const badges=[["first_win","🏆 Primeira Vitória","Vença uma partida"],["story_complete","🌟 A Grande Jornada","Conclua os cinco capítulos"]];
 $("#achievementList").innerHTML=badges.map(([id,label,desc])=>{const unlocked=playerState.achievements.includes(id)||playerState.achievements.includes("reward:first-win");return "<article class='achievement-card "+(unlocked?"unlocked":"")+"'><b>"+label+"</b><small>"+desc+"</small><span>"+(unlocked?"Desbloqueada":"Bloqueada")+"</span></article>"}).join("");
}
async function refreshHub(){
 await loadPlayerState();renderStory();renderShop();renderProfile();
}
$("#openStory").onclick=async()=>{await refreshHub();screen("story")};
$("#openShop").onclick=async()=>{await refreshHub();screen("shop")};
$("#openProfile").onclick=async()=>{await refreshHub();screen("profile")};
loadPlayerState();
