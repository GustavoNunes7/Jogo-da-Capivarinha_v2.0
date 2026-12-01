from flask import Flask, render_template, request, jsonify
from flask_socketio import SocketIO, join_room, emit
import sqlite3
import random
import string
from pathlib import Path

app = Flask(__name__)
app.config["SECRET_KEY"] = "capivarinha-local-dev"
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")
DB_PATH = Path(__file__).with_name("capivarinha.db")

DIFFICULTIES = {
    "muito-facil": {"label": "Muito Fácil", "chances": 30},
    "facil": {"label": "Fácil", "chances": 12},
    "normal": {"label": "Normal", "chances": 5},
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
    difficulty = data.get("difficulty")
    result = data.get("result")
    if difficulty not in DIFFICULTIES or result not in ("vitória", "derrota"):
        return jsonify(error="Dados inválidos."), 400
    player = str(data.get("player") or "Capivara")[:20]
    try:
        attempts = max(0, min(30, int(data.get("attempts", 0))))
    except (TypeError, ValueError):
        return jsonify(error="Tentativas inválidas."), 400
    with connection() as con:
        con.execute(
            "INSERT INTO records(player,difficulty,result,attempts) VALUES(?,?,?,?)",
            (player, difficulty, result, attempts)
        )
    return jsonify(ok=True)

def room_view(room):
    return {
        "code": room["code"],
        "difficulty": room["difficulty"],
        "players": list(room["players"].values()),
        "status": room["status"],
        "remaining": room["remaining"],
    }

def new_code():
    return "".join(random.choices(string.ascii_uppercase + string.digits, k=5))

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
    name = str(data.get("name") or "Capivara")[:20]
    room = {
        "code": code, "difficulty": difficulty,
        "players": {request.sid: name}, "status": "waiting",
        "remaining": DIFFICULTIES[difficulty]["chances"],
        "target": random.randrange(25), "attempts": 0, "used": set()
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
        emit("room_error", {"message": "Sala não encontrada."})
        return
    if len(room["players"]) >= 2:
        emit("room_error", {"message": "A sala já está cheia."})
        return
    if room["status"] != "waiting":
        emit("room_error", {"message": "A partida já começou ou terminou."})
        return
    room["players"][request.sid] = str(data.get("name") or "Visitante")[:20]
    room["status"] = "playing"
    join_room(code)
    emit("room_joined", room_view(room))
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
        cell = int(data.get("cell"))
    except (TypeError, ValueError):
        return
    if not 0 <= cell < 25 or cell in room["used"]:
        return
    room["used"].add(cell)
    room["attempts"] += 1
    room["remaining"] -= 1
    if cell == room["target"]:
        room["status"] = "won"
        result = "vitória"
    elif room["remaining"] <= 0:
        room["status"] = "lost"
        result = "derrota"
    else:
        result = "continue"
    emit("room_guess_result", {
        "result": result, "cell": cell, "remaining": room["remaining"],
        "attempts": room["attempts"],
        "target": room["target"] if room["status"] in ("won", "lost") else None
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
                emit("room_update", room_view(room), to=code)
            break

if __name__ == "__main__":
    init_db()
    socketio.run(app, host="0.0.0.0", port=5000, debug=True, use_reloader=False)
