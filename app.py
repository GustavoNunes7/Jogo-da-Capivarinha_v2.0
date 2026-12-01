from flask import Flask, render_template, request, jsonify
from flask_socketio import SocketIO, join_room, emit
import sqlite3
import random
import string
from pathlib import Path

app = Flask(__name__)
app.config["SECRET_KEY"] = "capivarinha-game-local"
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")
DB_PATH = Path(__file__).with_name("capivarinha.db")

# O nível Normal preserva as três chances do jogo original.
DIFFICULTIES = {
    "muito-facil": {"label": "Muito Fácil", "chances": 10},
    "facil": {"label": "Fácil", "chances": 7},
    "normal": {"label": "Normal", "chances": 3},
    "dificil": {"label": "Difícil", "chances": 2},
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
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )""")

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/api/records")
def get_records():
    with connection() as con:
        rows = con.execute(
            "SELECT player,difficulty,result,attempts,created_at FROM records ORDER BY id DESC LIMIT 12"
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
    with connection() as con:
        con.execute(
            "INSERT INTO records(player,difficulty,result,attempts) VALUES(?,?,?,?)",
            (player, difficulty, result, attempts)
        )
    return jsonify(ok=True)

def new_code():
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=5))

def room_view(room):
    return {
        "code": room["code"],
        "difficulty": room["difficulty"],
        "players": list(room["players"].values()),
        "status": room["status"],
        "remaining": room["remaining"],
        "attempts": room["attempts"],
        "last_hint": room.get("last_hint", ""),
        "turn": room.get("turn", 0),
    }

@socketio.on("create_room")
def create_room(data):
    data = data or {}
    difficulty = data.get("difficulty", "normal")
    if difficulty not in DIFFICULTIES:
        emit("room_error", {"message": "Dificuldade inválida."})
        return
    code = new_code()
    while code in rooms:
        code = new_code()
    name = str(data.get("name") or "Jogador 1")[:20]
    room = {
        "code": code,
        "difficulty": difficulty,
        "players": {request.sid: name},
        "status": "waiting",
        "remaining": DIFFICULTIES[difficulty]["chances"],
        "target": random.randint(1, 100),
        "attempts": 0,
        "used": set(),
        "last_hint": "",
        "turn": 0,
        "recorded": False,
    }
    rooms[code] = room
    join_room(code)
    emit("room_created", room_view(room))

@socketio.on("join_room")
def enter_room(data):
    data = data or {}
    code = str(data.get("code") or "").upper().strip()
    room = rooms.get(code)
    if not room:
        emit("room_error", {"message": "Sala não encontrada. Confira o código."})
        return
    if len(room["players"]) >= 2:
        emit("room_error", {"message": "A sala já está cheia."})
        return
    if room["status"] != "waiting":
        emit("room_error", {"message": "A partida já começou ou terminou."})
        return
    room["players"][request.sid] = str(data.get("name") or "Jogador 2")[:20]
    room["status"] = "playing"
    join_room(code)
    emit("room_joined", room_view(room))
    emit("game_start", room_view(room), to=code)
    emit("room_update", room_view(room), to=code)

@socketio.on("room_guess")
def room_guess(data):
    data = data or {}
    code = str(data.get("code") or "").upper()
    room = rooms.get(code)
    if not room or room["status"] != "playing":
        emit("room_error", {"message": "A partida não está disponível."})
        return
    try:
        value = int(data.get("value"))
    except (TypeError, ValueError):
        emit("room_error", {"message": "Digite um número válido."})
        return
    if not 1 <= value <= 100:
        emit("room_error", {"message": "O número precisa estar entre 1 e 100."})
        return
    if value in room["used"]:
        emit("room_error", {"message": "Esse número já foi tentado."})
        return
    room["used"].add(value)
    room["attempts"] += 1
    room["remaining"] -= 1
    if value == room["target"]:
        room["status"], result, hint = "won", "vitória", "acertou"
    elif room["remaining"] <= 0:
        room["status"], result, hint = "lost", "derrota", "acabaram"
    else:
        hint = "menor" if value > room["target"] else "maior"
        room["last_hint"], result = hint, "continue"
    emit("room_guess_result", {
        "result": result,
        "value": value,
        "hint": hint,
        "remaining": room["remaining"],
        "attempts": room["attempts"],
        "target": room["target"] if room["status"] in ("won", "lost") else None,
        "player": room["players"].get(request.sid, "Jogador"),
    }, to=code)
    emit("room_update", room_view(room), to=code)

@socketio.on("disconnect")
def disconnect():
    for code, room in list(rooms.items()):
        if request.sid in room["players"]:
            room["players"].pop(request.sid, None)
            if not room["players"]:
                rooms.pop(code, None)
            else:
                if room["status"] == "waiting":
                    room["status"] = "waiting"
                emit("room_update", room_view(room), to=code)
            break

if __name__ == "__main__":
    init_db()
    socketio.run(app, host="0.0.0.0", port=5000, debug=True, use_reloader=False)
