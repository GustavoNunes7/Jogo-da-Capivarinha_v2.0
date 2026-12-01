import os
import random
import secrets
import sqlite3
import string
from pathlib import Path

from flask import Flask, jsonify, render_template, request
from flask_socketio import SocketIO, emit, join_room

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY") or secrets.token_hex(32)
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")
DB_PATH = Path(__file__).with_name("capivarinha.db")

# A quantidade de erros permitidos mantém a tensão do jogo original.
DIFFICULTIES = {
    "muito-facil": {"label": "Muito Fácil", "chances": 10},
    "facil": {"label": "Fácil", "chances": 6},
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


init_db()


def save_record(player, difficulty, result, attempts):
    if difficulty not in DIFFICULTIES or result not in ("vitória", "derrota"):
        return
    with connection() as con:
        con.execute(
            "INSERT INTO records(player,difficulty,result,attempts) VALUES(?,?,?,?)",
            (str(player or "Jogador")[:20], difficulty, result, max(0, min(30, int(attempts)))),
        )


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
    try:
        attempts = int(data.get("attempts", 0))
    except (TypeError, ValueError):
        return jsonify(error="Tentativas inválidas."), 400
    save_record(data.get("player"), difficulty, result, attempts)
    return jsonify(ok=True)


def room_view(room):
    return {
        "code": room["code"],
        "difficulty": room["difficulty"],
        "players": list(room["players"].values()),
        "status": room["status"],
        "remaining": room["remaining"],
        "attempts": room["attempts"],
        "turn": room["players"].get(room["turn_sid"], "Aguardando jogador"),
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
    name = str(data.get("name") or "Capivara").strip()[:20] or "Capivara"
    room = {
        "code": code,
        "difficulty": difficulty,
        "players": {request.sid: name},
        "status": "waiting",
        "remaining": DIFFICULTIES[difficulty]["chances"],
        "target": random.randint(1, 100),
        "attempts": 0,
        "turn_sid": None,
        "used": set(),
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
    name = str(data.get("name") or "Visitante").strip()[:20] or "Visitante"
    room["players"][request.sid] = name
    room["status"] = "playing"
    room["turn_sid"] = list(room["players"].keys())[0]
    join_room(code)
    emit("room_joined", room_view(room), to=code)
    emit("room_update", room_view(room), to=code)


@socketio.on("room_guess")
def room_guess(data):
    data = data or {}
    code = str(data.get("code") or "").upper().strip()
    room = rooms.get(code)
    if not room or room["status"] != "playing":
        emit("room_error", {"message": "A partida não está disponível."})
        return
    if request.sid != room["turn_sid"]:
        emit("room_error", {"message": "Aguarde sua vez. Os jogadores alternam os palpites."})
        return
    try:
        guess = int(data.get("guess"))
    except (TypeError, ValueError):
        emit("room_error", {"message": "Digite um número válido entre 1 e 100."})
        return
    if not 1 <= guess <= 100:
        emit("room_error", {"message": "O número precisa estar entre 1 e 100."})
        return
    if guess in room["used"]:
        emit("room_error", {"message": "Esse número já foi tentado."})
        return

    room["used"].add(guess)
    room["attempts"] += 1
    name = room["players"].get(request.sid, "Jogador")
    if guess == room["target"]:
        room["status"] = "won"
        result = "vitória"
        hint = "ACERTOU"
    else:
        room["remaining"] -= 1
        hint = "alto" if guess > room["target"] else "baixo"
        result = "derrota" if room["remaining"] <= 0 else "continue"
        if result == "derrota":
            room["status"] = "lost"

    player_ids = list(room["players"].keys())
    if room["status"] == "playing":
        current_index = player_ids.index(request.sid)
        room["turn_sid"] = player_ids[(current_index + 1) % len(player_ids)]

    if room["status"] in ("won", "lost"):
        save_record(" / ".join(room["players"].values()), room["difficulty"], result, room["attempts"])

    emit("room_guess_result", {
        "result": result,
        "guess": guess,
        "hint": hint,
        "by": name,
        "remaining": room["remaining"],
        "attempts": room["attempts"],
        "target": room["target"] if room["status"] in ("won", "lost") else None,
        "turn": room["players"].get(room["turn_sid"], ""),
    }, to=code)
    emit("room_update", room_view(room), to=code)


@socketio.on("disconnect")
def disconnect():
    for code, room in list(rooms.items()):
        if request.sid in room["players"]:
            was_turn = room["turn_sid"] == request.sid
            room["players"].pop(request.sid, None)
            if not room["players"]:
                rooms.pop(code, None)
            else:
                if was_turn and room["status"] == "playing":
                    room["turn_sid"] = next(iter(room["players"]))
                emit("room_update", room_view(room), to=code)
            break


if __name__ == "__main__":
    socketio.run(
        app,
        host="0.0.0.0",
        port=int(os.environ.get("PORT", "5000")),
        debug=os.environ.get("FLASK_DEBUG") == "1",
        use_reloader=False,
    )
