from flask import Flask, render_template, request, jsonify, session
from flask_socketio import SocketIO, join_room, emit
import sqlite3
import random
import string
from pathlib import Path
import os
from auth import auth_bp, init_auth_db, current_user

app = Flask(__name__)
app.config.update(SECRET_KEY=os.environ.get("CAPIVARINHA_SECRET_KEY", "troque-esta-chave-antes-de-publicar"), SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "0") == "1", PERMANENT_SESSION_LIFETIME=60*60*24*30)
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")
DB_PATH = Path(__file__).with_name("capivarinha.db")
app.register_blueprint(auth_bp)

# O nível Normal preserva as três chances do jogo original.
DIFFICULTIES = {
    "muito-facil": {"label": "Muito Fácil", "chances": 20},
    "facil": {"label": "Fácil", "chances": 12},
    "normal": {"label": "Normal", "chances": 7},
    "dificil": {"label": "Difícil", "chances": 3},
    "muito-dificil": {"label": "Muito Difícil", "chances": 1},
}
rooms = {}

def connection():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con

def init_db():
    with connection() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS records (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player TEXT NOT NULL,
            difficulty TEXT NOT NULL,
            result TEXT NOT NULL,
            attempts INTEGER NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            user_id INTEGER
        )""")
        record_columns = {row["name"] for row in con.execute("PRAGMA table_info(records)")}
        if "user_id" not in record_columns:
            con.execute("ALTER TABLE records ADD COLUMN user_id INTEGER")
        con.execute("""CREATE TABLE IF NOT EXISTS story_saves (
            id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
            slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 3),
            name TEXT NOT NULL DEFAULT 'Minha aventura',
            completed_phases TEXT NOT NULL DEFAULT '[]',
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id,slot)
        )""")
        con.execute("""CREATE TABLE IF NOT EXISTS player_state (
            player_key TEXT PRIMARY KEY,
            coins INTEGER NOT NULL DEFAULT 0,
            xp INTEGER NOT NULL DEFAULT 0,
            level INTEGER NOT NULL DEFAULT 1,
            chapter INTEGER NOT NULL DEFAULT 1,
            completed_phases TEXT NOT NULL DEFAULT '[]',
            inventory TEXT NOT NULL DEFAULT '["default"]',
            equipped TEXT NOT NULL DEFAULT 'default',
            achievements TEXT NOT NULL DEFAULT '[]',
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP
        )""")

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/api/records")
def get_records():
    user = current_user()
    if not user:
        return jsonify([])
    with connection() as con:
        rows = con.execute(
            "SELECT player,difficulty,result,attempts,created_at FROM records WHERE user_id=? ORDER BY id DESC LIMIT 12",
            (user["id"],)
        ).fetchall()
    return jsonify([dict(row) for row in rows])

@app.post("/api/records")
def add_record():
    data = request.get_json(silent=True) or {}
    difficulty, result = data.get("difficulty"), data.get("result")
    if difficulty not in DIFFICULTIES or result not in ("vitória", "derrota"):
        return jsonify(error="Dados inválidos."), 400
    player = str(data.get("player") or "Capivara")[:20]
    try:
        attempts = max(0, min(10, int(data.get("attempts", 0))))
    except (TypeError, ValueError):
        return jsonify(error="Tentativas inválidas."), 400
    user = current_user()
    if not user:
        return jsonify(error="Entre na sua conta para registrar a partida."), 401
    player = user["name"]
    with connection() as con:
        con.execute(
            "INSERT INTO records(player,difficulty,result,attempts,user_id) VALUES(?,?,?,?,?)",
            (player, difficulty, result, attempts, user["id"])
        )
    return jsonify(ok=True)

def new_code():
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=5))

def room_view(room, viewer_sid=None):
    viewer_sid = viewer_sid or request.sid
    players = []
    for sid, name in room["players"].items():
        stats = room.get("player_stats", {}).get(sid, {})
        players.append({
            "name": name,
            "remaining": stats.get("remaining", room["remaining"]),
            "attempts": stats.get("attempts", 0),
            "is_me": sid == viewer_sid,
        })
    return {
        "code": room["code"], "difficulty": room["difficulty"], "scenario": room.get("scenario", "forest"),
        "players": players, "status": room["status"], "is_host": room.get("host_sid") == viewer_sid,
        "remaining": room["remaining"], "attempts": room["attempts"],
        "last_hint": room.get("last_hint", ""), "mode": room.get("mode", "dupla"),
        "winner": room.get("winner"), "current_turn": room.get("players", {}).get(room.get("current_turn")), "is_my_turn": room.get("current_turn") == viewer_sid, "player_stats": {
            room["players"][sid]: {
                "remaining": stats.get("remaining", 0),
                "attempts": stats.get("attempts", 0)
            } for sid, stats in room.get("player_stats", {}).items()
            if sid in room["players"]
        }
    }

def broadcast_room_update(room):
    for sid in list(room["players"]):
        socketio.emit("room_update", room_view(room, sid), to=sid)

@socketio.on("create_room")
def create_room(data):
    data = data or {}
    difficulty, mode = data.get("difficulty", "normal"), data.get("mode", "dupla")
    scenario = data.get("scenario", "forest")
    if scenario not in ("classic", "forest", "road", "river", "mountain", "valley"):
        emit("room_error", {"message": "Pista inválida."}); return
    if mode not in ("dupla", "versus"):
        emit("room_error", {"message": "Modo de jogo inválido."}); return
    if difficulty not in DIFFICULTIES:
        emit("room_error", {"message": "Dificuldade inválida."}); return
    code = new_code()
    while code in rooms: code = new_code()
    name = str(data.get("name") or "Jogador 1").strip()[:20] or "Jogador 1"
    limit = DIFFICULTIES[difficulty]["chances"]
    rooms[code] = {
        "code": code, "mode": mode, "difficulty": difficulty, "scenario": scenario,
        "players": {request.sid: name}, "host_sid": request.sid, "status": "waiting",
        "remaining": limit, "target": random.randint(1, 100), "attempts": 0,
        "used": set(), "last_hint": "", "winner": None, "recorded": False, "current_turn": request.sid,
        "player_stats": {request.sid: {"remaining": limit, "attempts": 0, "used": set()}}
    }
    join_room(code)
    emit("room_created", room_view(rooms[code]))

@socketio.on("join_room")
def enter_room(data):
    data = data or {}
    code = str(data.get("code") or "").upper().strip()
    room = rooms.get(code)
    if not room:
        emit("room_error", {"message": "Sala não encontrada. Confira o código."}); return
    if len(room["players"]) >= 2 or room["status"] != "waiting":
        emit("room_error", {"message": "A sala está cheia ou a partida já começou."}); return
    name = str(data.get("name") or "Jogador 2").strip()[:20] or "Jogador 2"
    room["players"][request.sid] = name
    limit = DIFFICULTIES[room["difficulty"]]["chances"]
    room["player_stats"][request.sid] = {"remaining": limit, "attempts": 0, "used": set()}
    join_room(code)
    emit("room_joined", room_view(room))
    broadcast_room_update(room)

@socketio.on("start_room")
def start_room(data):
    data = data or {}
    code = str(data.get("code") or "").upper().strip()
    room = rooms.get(code)
    if not room or request.sid != room.get("host_sid"):
        emit("room_error", {"message": "Somente quem criou a sala pode iniciar."}); return
    if len(room["players"]) < 2:
        emit("room_error", {"message": "Aguardando outro jogador entrar."}); return
    if room["status"] != "waiting":
        emit("room_error", {"message": "Esta sala já foi iniciada."}); return
    room["status"] = "playing"
    emit("game_start", room_view(room), to=code)
    emit("room_update", room_view(room), to=code)

@socketio.on("room_guess")
def room_guess(data):
    data = data or {}
    code = str(data.get("code") or "").upper()
    room = rooms.get(code)
    if not room or room["status"] != "playing" or request.sid not in room["players"]:
        emit("room_error", {"message": "A partida não está disponível."}); return
    try: value = int(data.get("value"))
    except (TypeError, ValueError):
        emit("room_error", {"message": "Digite um número válido."}); return
    if not 1 <= value <= 100:
        emit("room_error", {"message": "O número precisa estar entre 1 e 100."}); return
    mode = room.get("mode", "dupla")
    stats = room["player_stats"][request.sid]
    if mode == "versus" and stats["remaining"] <= 0:
        emit("room_error", {"message": "Você já usou todas as suas chances. Aguarde o resultado da partida."}); return
    used = stats["used"] if mode == "versus" else room["used"]
    if mode == "dupla" and request.sid != room.get("current_turn"):
        emit("room_error", {"message": "Ainda não é sua vez. Aguarde o outro jogador."}); return
    if value in used:
        emit("room_error", {"message": "Esse número já foi tentado."}); return
    used.add(value)
    stats["attempts"] += 1
    stats["remaining"] = max(0, stats["remaining"] - 1)
    room["attempts"] += 1
    if mode == "dupla":
        room["remaining"] -= 1
        remaining = room["remaining"]
    else:
        remaining = stats["remaining"]
    name = room["players"][request.sid]
    if value == room["target"]:
        room["status"] = "won"
        room["winner"] = name
        result, hint = "vitória", "acertou"
    elif mode == "dupla" and room["remaining"] <= 0:
        room["status"] = "lost"
        result, hint = "derrota", "acabaram"
    elif mode == "versus" and all(p["remaining"] <= 0 for p in room["player_stats"].values()):
        room["status"] = "lost"
        result, hint = "derrota", "acabaram"
    else:
        result = "continue"
        hint = "menor" if value > room["target"] else "maior"
        room["last_hint"] = hint
        if mode == "dupla":
            room["current_turn"] = next(sid for sid in room["players"] if sid != request.sid)
    result_payload = {
        "result": result, "value": value, "hint": hint,
        "remaining": remaining if mode == "versus" else room["remaining"],
        "attempts": stats["attempts"] if mode == "versus" else room["attempts"],
        "total_attempts": room["attempts"],
        "target": room["target"] if room["status"] in ("won", "lost") else None,
        "player": name, "winner": room.get("winner"), "mode": mode, "current_turn": room.get("players", {}).get(room.get("current_turn")),
        "player_stats": room_view(room)["player_stats"],
        "player_remaining": stats["remaining"],
        "player_out": mode == "versus" and stats["remaining"] <= 0,
        "status": room["status"]
    }
    for sid in list(room["players"]):
        payload = dict(result_payload)
        payload["is_my_turn"] = room.get("current_turn") == sid
        payload["is_my_guess"] = request.sid == sid
        socketio.emit("room_guess_result", payload, to=sid)
    broadcast_room_update(room)

@socketio.on("rematch_confirm")
def rematch_confirm(data):
    data = data or {}
    code = str(data.get("code") or "").upper().strip()
    room = rooms.get(code)
    if not room or room.get("status") not in ("won", "lost") or request.sid not in room["players"]:
        emit("room_error", {"message": "Esta sala não está aguardando uma revanche."}); return
    if request.sid == room.get("host_sid"):
        mode = data.get("mode", room.get("mode", "dupla"))
        if mode not in ("dupla", "versus"):
            emit("room_error", {"message": "Modo inválido."}); return
        room["rematch_mode"] = mode
    room.setdefault("rematch_confirmations", set()).add(request.sid)
    for sid in list(room["players"]):
        socketio.emit("rematch_update", {
            "confirmed": [room["players"][x] for x in room["rematch_confirmations"] if x in room["players"]],
            "total": len(room["players"]),
            "mode": room.get("rematch_mode", room.get("mode", "dupla")),
            "is_host": sid == room.get("host_sid")
        }, to=sid)
    if len(room["rematch_confirmations"]) == 2:
        mode = room.get("rematch_mode", room.get("mode", "dupla"))
        room["mode"] = mode
        room["status"] = "playing"
        room["target"] = random.randint(1, 100)
        room["remaining"] = DIFFICULTIES[room["difficulty"]]["chances"]
        room["attempts"] = 0
        room["used"] = set()
        room["last_hint"] = ""
        room["winner"] = None
        room["recorded"] = False
        room["current_turn"] = room.get("host_sid")
        room["player_stats"] = {
            sid: {"remaining": room["remaining"], "attempts": 0, "used": set()}
            for sid in room["players"]
        }
        room["rematch_confirmations"] = set()
        room.pop("rematch_mode", None)
        for sid in list(room["players"]):
            socketio.emit("rematch_started", room_view(room, sid), to=sid)

@socketio.on("disconnect")
def disconnect():
    for code, room in list(rooms.items()):
        if request.sid in room["players"]:
            room["players"].pop(request.sid, None)
            room.get("player_stats", {}).pop(request.sid, None)
            if not room["players"]:
                rooms.pop(code, None)
            else:
                room["status"] = "waiting"
                socketio.emit("room_partner_left", {"message": "O outro jogador saiu da sala."}, to=next(iter(room["players"])))
                emit("room_update", room_view(room), to=code)
            break

ITEMS = {
    # Cada skin possui arte normal, desesperada e de lápide.
    "capy_classic": {"name": "Clássica", "category": "Capivarinhas", "price": 0, "emoji": "🐾", "image": "/static/icons/capivarinha.png", "desperate_image": "/static/icons/desperada.png", "death_image": "/static/icons/morte.png", "type": "skin"},
    "capy_explorer": {"name": "Exploradora", "category": "Capivarinhas", "price": 180, "emoji": "🧭", "image": "/static/icons/exploradora/exploradora.png", "desperate_image": "/static/icons/exploradora/exploradora_desesperada.png", "death_image": "/static/icons/exploradora/morte_exploradora.png", "type": "skin"},
    "capy_magic": {"name": "Mágica", "category": "Capivarinhas", "price": 300, "emoji": "🎩", "image": "/static/icons/magica/magica.png", "desperate_image": "/static/icons/magica/magica_desperada.png", "death_image": "/static/icons/magica/morte_magica.png", "type": "skin"},
    "capy_clown": {"name": "Palhaço", "category": "Capivarinhas", "price": 280, "emoji": "🤡", "image": "/static/icons/palhaça/palhaça.png", "desperate_image": "/static/icons/palhaça/palhaça_desperada.png", "death_image": "/static/icons/palhaça/morte_palhaça.png", "type": "skin"},
    "capy_green": {"name": "Sapo", "category": "Capivarinhas", "price": 350, "emoji": "🐸", "image": "/static/icons/sapo/sapo.png", "desperate_image": "/static/icons/sapo/sapo_desperado.png", "death_image": "/static/icons/sapo/morte_sapo.png", "type": "skin"},
    "capy_forest": {"name": "Floresta", "category": "Capivarinhas", "price": 260, "emoji": "🌿", "image": "/static/icons/floresta/floresta.png", "desperate_image": "/static/icons/floresta/floresta_desesperada.png", "death_image": "/static/icons/floresta/morte_floresta.png", "type": "skin"},
    "capy_gamer": {"name": "Gamer", "category": "Capivarinhas", "price": 400, "emoji": "🎮", "image": "/static/icons/Gamer/gamer.png", "desperate_image": "/static/icons/Gamer/gamer_desperada.png", "death_image": "/static/icons/Gamer/morte_gamer.png", "type": "skin"},
    "capy_aquatic": {"name": "Aquática", "category": "Capivarinhas", "price": 450, "emoji": "🌊", "image": "/static/icons/aquatica/aquatica.png", "desperate_image": "/static/icons/aquatica/aquatica_desesperada.png", "death_image": "/static/icons/aquatica/morte_aquatica.png", "type": "skin"},
    "capy_climber": {"name": "Escaladora de Montanhas", "category": "Capivarinhas", "price": 500, "emoji": "⛰️", "image": "/static/icons/exploradora_de_montanhas/montanha.png", "desperate_image": "/static/icons/exploradora_de_montanhas/montanha_desesperada.png", "death_image": "/static/icons/exploradora_de_montanhas/morte_montanha.png", "type": "skin"},
    "capy_br": {"name": "Brazuka", "category": "Capivarinhas", "price": 700, "emoji": "🇧🇷", "image": "/static/icons/brazuka/brazuka.png", "desperate_image": "/static/icons/brazuka/brazuka_desesperada.png", "death_image": "/static/icons/brazuka/morte_brazuka.png", "type": "skin"},
    "capy_golden": {"name": "Dourada", "category": "Capivarinhas", "price": 0, "emoji": "✨", "image": "/static/icons/dourada/dourada.png", "desperate_image": "/static/icons/dourada/desperada_dourada.png", "death_image": "/static/icons/dourada/morte_dourada.png", "type": "skin", "unlock": "story_complete"},
    "explorer_hat": {"name": "Chapéu de Explorador", "category": "Chapéus", "price": 120, "emoji": "🤠"},
    "round_glasses": {"name": "Óculos Redondos", "category": "Acessórios", "price": 90, "emoji": "🤓"},
    "green_scarf": {"name": "Cachecol Verde", "category": "Acessórios", "price": 150, "emoji": "🧣"},
    "adventure_pack": {"name": "Mochila Aventureira", "category": "Acessórios", "price": 220, "emoji": "🎒"},
    "golden_crown": {"name": "Coroa Dourada", "category": "Visuais", "price": 500, "emoji": "👑"},
    "leaf_friend": {"name": "Companheiro Folhinha", "category": "Companheiros", "price": 350, "emoji": "🐦"}
}
STORY_CHAPTERS = [
    {"id": 1, "title": "O Chamado da Floresta", "description": "Conheça a Capivarinha e encontre uma nova toca.", "phases": 3},
    {"id": 2, "title": "A Estrada dos Viajantes", "description": "Atravesse a estrada e recupere o mapa.", "phases": 3},
    {"id": 3, "title": "O Segredo do Rio Azul", "description": "Descubra como atravessar o rio.", "phases": 3},
    {"id": 4, "title": "A Subida da Serra", "description": "Supere os desafios da trilha na montanha.", "phases": 2},
    {"id": 5, "title": "O Vale do Novo Lar", "description": "Conclua a jornada e encontre um novo lar.", "phases": 1}
]
STORY_REQUIRED_PHASES = [
    f"{chapter['id']}-{phase}"
    for chapter in STORY_CHAPTERS
    for phase in range(1, chapter["phases"] + 1)
]

def valid_player_key(value):
    value = str(value or "")
    return value if 8 <= len(value) <= 80 and value.replace("-", "").replace("_", "").isalnum() else None

def read_player_state(con, key):
    import json
    row = con.execute("SELECT * FROM player_state WHERE player_key=?", (key,)).fetchone()
    if not row:
        con.execute("INSERT INTO player_state(player_key) VALUES(?)", (key,))
        row = con.execute("SELECT * FROM player_state WHERE player_key=?", (key,)).fetchone()
    phases = json.loads(row["completed_phases"])
    inventory = json.loads(row["inventory"])
    achievements = json.loads(row["achievements"])
    # Sincroniza o progresso do perfil com todos os saves da campanha.
    if key.startswith("user:"):
        user_id = key.split(":", 1)[1]
        save_rows = con.execute(
            "SELECT completed_phases FROM story_saves WHERE user_id=?", (user_id,)
        ).fetchall()
        saved_phases = {
            marker
            for save_row in save_rows
            for marker in json.loads(save_row["completed_phases"])
        }
        phases = list(dict.fromkeys(phases + [m for m in STORY_REQUIRED_PHASES if m in saved_phases]))
        if any(m in saved_phases for m in STORY_REQUIRED_PHASES) and "first_win" not in achievements:
            achievements.append("first_win")
        if all(marker in saved_phases for marker in STORY_REQUIRED_PHASES):
            if "story_complete" not in achievements:
                achievements.append("story_complete")
            if "capy_golden" not in inventory:
                inventory.append("capy_golden")
        # Persiste a sincronização para o perfil, loja e outros dispositivos.
        con.execute(
            "UPDATE player_state SET completed_phases=?,inventory=?,achievements=?,updated_at=CURRENT_TIMESTAMP WHERE player_key=?",
            (json.dumps(phases), json.dumps(inventory), json.dumps(achievements), key)
        )
        row = con.execute("SELECT * FROM player_state WHERE player_key=?", (key,)).fetchone()
    # Recalcula o capítulo com base no progresso sincronizado dos saves.
    completed_chapters = 0
    for chapter_data in STORY_CHAPTERS:
        if all("{}-{}".format(chapter_data["id"], phase) in phases
               for phase in range(1, chapter_data["phases"] + 1)):
            completed_chapters += 1
        else:
            break
    unlocked_chapter = min(completed_chapters + 1, len(STORY_CHAPTERS))
    if completed_chapters == len(STORY_CHAPTERS):
        unlocked_chapter = len(STORY_CHAPTERS)
    if row["chapter"] != unlocked_chapter:
        con.execute("UPDATE player_state SET chapter=? WHERE player_key=?", (unlocked_chapter, key))
    return {
        "coins": row["coins"], "xp": row["xp"], "level": max(1, 1 + row["xp"] // 200),
        "chapter": unlocked_chapter, "completed_phases": phases,
        "inventory": inventory, "equipped": row["equipped"],
        "achievements": achievements
    }

@app.get("/api/story-saves")
def get_story_saves():
    import json
    user=current_user()
    if not user: return jsonify(error="Entre na sua conta."),401
    with connection() as con:
        rows=con.execute("SELECT slot,name,completed_phases,updated_at FROM story_saves WHERE user_id=? ORDER BY slot",(user["id"],)).fetchall()
    return jsonify([{"slot":r["slot"],"name":r["name"],"completed_phases":json.loads(r["completed_phases"]),"updated_at":r["updated_at"]} for r in rows])

@app.post("/api/story-saves")
def put_story_save():
    import json
    user=current_user()
    if not user: return jsonify(error="Entre na sua conta."),401
    d=request.get_json(silent=True) or {}
    try: slot=int(d.get("slot"))
    except (TypeError,ValueError): return jsonify(error="Save inválido."),400
    phases=d.get("completed_phases",[])
    valid=set(STORY_REQUIRED_PHASES)
    if slot not in (1,2,3) or not isinstance(phases,list) or len(phases)>len(valid) or any(x not in valid for x in phases): return jsonify(error="Dados do save inválidos."),400
    name=str(d.get("name") or "Minha aventura").strip()[:32] or "Minha aventura"
    with connection() as con:
        con.execute("""INSERT INTO story_saves(user_id,slot,name,completed_phases,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(user_id,slot) DO UPDATE SET name=excluded.name,completed_phases=excluded.completed_phases,updated_at=CURRENT_TIMESTAMP""",(user["id"],slot,name,json.dumps(list(dict.fromkeys(phases)))))
        r=con.execute("SELECT slot,name,completed_phases,updated_at FROM story_saves WHERE user_id=? AND slot=?",(user["id"],slot)).fetchone()
    return jsonify({"slot":r["slot"],"name":r["name"],"completed_phases":json.loads(r["completed_phases"]),"updated_at":r["updated_at"]})

@app.delete("/api/story-saves/<int:slot>")
def delete_story_save(slot):
    user=current_user()
    if not user: return jsonify(error="Entre na sua conta."),401
    if slot not in (1,2,3): return jsonify(error="Save inválido."),400
    with connection() as con: con.execute("DELETE FROM story_saves WHERE user_id=? AND slot=?",(user["id"],slot))
    return jsonify(ok=True)

@app.get("/api/state")
def get_player_state():
    user = current_user()
    if not user:
        return jsonify(error="Entre na sua conta para acessar o progresso."), 401
    key = "user:" + str(user["id"])
    with connection() as con:
        state = read_player_state(con, key)
    if "capy_classic" not in state["inventory"]:
        state["inventory"].append("capy_classic")
    if state["equipped"] == "default":
        state["equipped"] = "capy_classic"
    return jsonify({**state, "items": ITEMS, "chapters": STORY_CHAPTERS})

@app.post("/api/state")
def update_player_state():
    import json
    data = request.get_json(silent=True) or {}
    user = current_user()
    if not user:
        return jsonify(error="Entre na sua conta para salvar o progresso."), 401
    key = "user:" + str(user["id"])
    action = data.get("action")
    with connection() as con:
        con.execute("BEGIN IMMEDIATE")
        state = read_player_state(con, key)
        coins, xp, chapter = state["coins"], state["xp"], state["chapter"]
        inventory, equipped = state["inventory"], state["equipped"]
        if "capy_classic" not in inventory:
            inventory.append("capy_classic")
        if equipped == "default":
            equipped = "capy_classic"
        phases, achievements = state["completed_phases"], state["achievements"]
        if action == "reward":
            reward_id = str(data.get("reward_id") or "")[:80]
            amount, points = data.get("coins", 0), data.get("xp", 0)
            if not reward_id or not isinstance(amount, int) or not isinstance(points, int) or not 0 <= amount <= 500 or not 0 <= points <= 500:
                return jsonify(error="Recompensa inválida."), 400
            marker = "reward:" + reward_id
            if marker not in achievements:
                coins += amount
                xp += points
                achievements.append(marker)
                if "first_win" not in achievements:
                    achievements.append("first_win")
        elif action == "buy":
            item_id = data.get("item")
            item = ITEMS.get(item_id)
            if not item or item.get("type") != "skin" or item.get("unlock"):
                return jsonify(error="Esta capivarinha não está disponível para compra."), 403
            if item_id in inventory:
                return jsonify(error="Você já possui este item."), 409
            if coins < item["price"]:
                return jsonify(error="Moedas insuficientes."), 400
            coins -= item["price"]
            inventory.append(item_id)
        elif action == "equip":
            item_id = data.get("item")
            if item_id not in inventory or item_id not in ITEMS or ITEMS[item_id].get("type") != "skin":
                return jsonify(error="Você ainda não possui esta capivarinha."), 403
            equipped = item_id
        elif action == "complete_story":
            # A campanha atual possui 12 etapas distribuídas em cinco capítulos.
            required = STORY_REQUIRED_PHASES
            rows = con.execute("SELECT completed_phases FROM story_saves WHERE user_id=?", (user["id"],)).fetchall()
            completed = {marker for row in rows for marker in json.loads(row["completed_phases"])}
            if not all(marker in completed for marker in required):
                return jsonify(error="Conclua todas as 12 etapas da história para desbloquear a Capivarinha Dourada."), 403
            if "story_complete" not in achievements:
                achievements.append("story_complete")
                coins += 250
                xp += 150
            if "capy_golden" not in inventory:
                inventory.append("capy_golden")
        elif action == "phase":
            try:
                chapter_id, phase_id = int(data.get("chapter")), int(data.get("phase"))
            except (TypeError, ValueError):
                return jsonify(error="Fase inválida."), 400
            if not 1 <= chapter_id <= len(STORY_CHAPTERS) or not 1 <= phase_id <= STORY_CHAPTERS[chapter_id-1]["phases"]:
                return jsonify(error="Fase inexistente."), 400
            if chapter_id > chapter:
                return jsonify(error="Conclua os capítulos anteriores primeiro."), 403
            # Só libera a próxima etapa depois da anterior, em ordem cronológica.
            ordered_markers = STORY_REQUIRED_PHASES
            marker_index = ordered_markers.index("{}-{}".format(chapter_id, phase_id))
            if marker_index > 0 and ordered_markers[marker_index - 1] not in phases:
                return jsonify(error="Conclua a etapa anterior para desbloquear esta."), 403
            marker = "{}-{}".format(chapter_id, phase_id)
            if marker not in phases:
                phases.append(marker)
                coins += 100
                xp += 50
            if all("{}-{}".format(chapter_id, p) in phases for p in range(1, STORY_CHAPTERS[chapter_id-1]["phases"]+1)):
                if chapter_id == chapter and chapter_id < len(STORY_CHAPTERS):
                    chapter += 1
                if chapter_id == len(STORY_CHAPTERS) and "story_complete" not in achievements:
                    achievements.append("story_complete")
                    coins += 250
                    xp += 150
                    if "capy_golden" not in inventory:
                        inventory.append("capy_golden")
        else:
            return jsonify(error="Ação desconhecida."), 400
        level = 1 + xp // 200
        con.execute("""UPDATE player_state SET coins=?,xp=?,level=?,chapter=?,completed_phases=?,inventory=?,equipped=?,achievements=?,updated_at=CURRENT_TIMESTAMP WHERE player_key=?""",
                    (coins, xp, level, chapter, json.dumps(phases), json.dumps(inventory), equipped, json.dumps(achievements), key))
        state = read_player_state(con, key)
    return jsonify({**state, "items": ITEMS, "chapters": STORY_CHAPTERS})


init_db()
init_auth_db()

if __name__ == "__main__":
    # Desenvolvimento local: recarrega o servidor quando o git pull altera arquivos Python.
    # Para produção, use um servidor WSGI/Socket.IO próprio e mantenha o debug desativado.
    socketio.run(app, host="0.0.0.0", port=5000, debug=True, use_reloader=True)
