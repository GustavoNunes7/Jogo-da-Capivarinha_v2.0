import os
import re
import sqlite3
from pathlib import Path
from functools import wraps
from flask import Blueprint, request, jsonify, session
from werkzeug.security import generate_password_hash, check_password_hash

auth_bp = Blueprint("auth", __name__)
DB_PATH = Path(__file__).with_name("capivarinha.db")

def db():
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con

def init_auth_db():
    with db() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL COLLATE NOCASE UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player','admin')),
            is_active INTEGER NOT NULL DEFAULT 1,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )""")
        columns = {row["name"] for row in con.execute("PRAGMA table_info(users)")}
        if "is_active" not in columns:
            con.execute("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1")

def current_user():
    uid = session.get("user_id")
    if not uid:
        return None
    with db() as con:
        row = con.execute("SELECT id,name,email,role,is_active,created_at FROM users WHERE id=?", (uid,)).fetchone()
    if not row or not row['is_active']:
        session.clear()
        return None
    return dict(row)

def login_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        if not current_user():
            return jsonify(error="Entre na sua conta para continuar."), 401
        return fn(*args, **kwargs)
    return wrapped

def admin_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        user = current_user()
        if not user:
            return jsonify(error="Entre na sua conta."), 401
        if user["role"] != "admin":
            return jsonify(error="Acesso exclusivo do administrador."), 403
        return fn(*args, **kwargs)
    return wrapped

@auth_bp.get("/api/auth/me")
def me():
    return jsonify(user=current_user())

@auth_bp.post("/api/auth/register")
def register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    if len(name) < 2 or len(name) > 40:
        return jsonify(error="O nome deve ter entre 2 e 40 caracteres."), 400
    if len(email) > 120 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
        return jsonify(error="Informe um e-mail válido."), 400
    if len(password) < 8 or len(password) > 128:
        return jsonify(error="A senha deve ter entre 8 e 128 caracteres."), 400
    try:
        with db() as con:
            cur = con.execute("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'player')",
                (name, email, generate_password_hash(password)))
            uid = cur.lastrowid
    except sqlite3.IntegrityError:
        return jsonify(error="Este e-mail já está cadastrado."), 409
    session.clear()
    session["user_id"] = uid
    session.permanent = True
    return jsonify(ok=True, user=current_user()), 201

@auth_bp.post("/api/auth/login")
def login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    with db() as con:
        row = con.execute("SELECT id,password_hash,is_active FROM users WHERE email=?", (email,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify(error="E-mail ou senha incorretos."), 401
    if not row["is_active"]:
        return jsonify(error="Esta conta está bloqueada. Entre em contato com a administração."), 403
    session.clear()
    session["user_id"] = row["id"]
    session.permanent = True
    return jsonify(ok=True, user=current_user())

@auth_bp.post("/api/auth/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@auth_bp.get("/api/admin/players")
@admin_required
def admin_players():
    with db() as con:
        rows = con.execute("SELECT id,name,email,role,is_active,created_at FROM users ORDER BY created_at DESC").fetchall()
    return jsonify(players=[dict(r) for r in rows])

@auth_bp.patch("/api/admin/players/<int:user_id>")
@admin_required
def admin_update_player(user_id):
    data=request.get_json(silent=True) or {}; actor=current_user()
    name=str(data.get("name","")).strip(); email=str(data.get("email","")).strip().lower()
    role=data.get("role"); active=data.get("is_active")
    if not 2<=len(name)<=40 or len(email)>120 or not re.fullmatch(r"[^\\s@]+@[^\\s@]+\\.[^\\s@]+",email):
        return jsonify(error="Informe nome e e-mail válidos."),400
    if role not in ("player","admin") or not isinstance(active,bool):
        return jsonify(error="Tipo de conta ou status inválido."),400
    if actor["id"]==user_id and (role!="admin" or not active):
        return jsonify(error="Você não pode remover seu próprio acesso administrativo ou bloquear sua conta."),400
    with db() as con:
        try: cur=con.execute("UPDATE users SET name=?,email=?,role=?,is_active=? WHERE id=?",(name,email,role,int(active),user_id))
        except sqlite3.IntegrityError: return jsonify(error="Este e-mail já está em uso."),409
        if not cur.rowcount: return jsonify(error="Conta não encontrada."),404
        row=con.execute("SELECT id,name,email,role,is_active,created_at FROM users WHERE id=?",(user_id,)).fetchone()
    return jsonify(player=dict(row))

@auth_bp.delete("/api/admin/players/<int:user_id>")
@admin_required
def admin_delete_player(user_id):
    if current_user()["id"]==user_id: return jsonify(error="Você não pode excluir sua própria conta administrativa."),400
    with db() as con:
        if not con.execute("SELECT 1 FROM users WHERE id=?",(user_id,)).fetchone(): return jsonify(error="Conta não encontrada."),404
        con.execute("DELETE FROM player_state WHERE player_key=?",("user:"+str(user_id),))
        con.execute("DELETE FROM records WHERE user_id=?",(user_id,))
        con.execute("DELETE FROM users WHERE id=?",(user_id,))
    return jsonify(ok=True)

@auth_bp.get("/api/admin/players/<int:user_id>/state")
@admin_required
def admin_player_state(user_id):
    import json
    with db() as con:
        user=con.execute("SELECT id,name,email,role,is_active,created_at FROM users WHERE id=?",(user_id,)).fetchone()
        if not user: return jsonify(error="Conta não encontrada."),404
        row=con.execute("SELECT * FROM player_state WHERE player_key=?",("user:"+str(user_id),)).fetchone()
        games=con.execute("SELECT id,difficulty,result,attempts,created_at FROM records WHERE user_id=? ORDER BY id DESC LIMIT 100",(user_id,)).fetchall()
    state={"coins":0,"xp":0,"level":1,"chapter":1,"completed_phases":[],"inventory":["default"],"equipped":"default","achievements":[]}
    if row: state.update(coins=row["coins"],xp=row["xp"],level=row["level"],chapter=row["chapter"],completed_phases=json.loads(row["completed_phases"]),inventory=json.loads(row["inventory"]),equipped=row["equipped"],achievements=json.loads(row["achievements"]))
    return jsonify(player=dict(user),state=state,history=[dict(x) for x in games])

@auth_bp.put("/api/admin/players/<int:user_id>/state")
@admin_required
def admin_update_player_state(user_id):
    import json
    data=request.get_json(silent=True) or {}; keys=("coins","xp","chapter")
    if any(not isinstance(data.get(k),int) or isinstance(data.get(k),bool) for k in keys): return jsonify(error="Moedas, XP e capítulo devem ser números inteiros."),400
    coins,xp,chapter=(data[k] for k in keys); phases=data.get("completed_phases",[])
    if not 0<=coins<=10000000 or not 0<=xp<=10000000 or not 1<=chapter<=5: return jsonify(error="Valores fora do limite permitido."),400
    if not isinstance(phases,list) or len(phases)>15 or any(not isinstance(x,str) or not re.fullmatch(r"[1-5]-[1-3]",x) for x in phases): return jsonify(error="Lista de fases inválida."),400
    key="user:"+str(user_id)
    with db() as con:
        if not con.execute("SELECT 1 FROM users WHERE id=?",(user_id,)).fetchone(): return jsonify(error="Conta não encontrada."),404
        con.execute("INSERT OR IGNORE INTO player_state(player_key) VALUES(?)",(key,))
        con.execute("UPDATE player_state SET coins=?,xp=?,level=?,chapter=?,completed_phases=?,updated_at=CURRENT_TIMESTAMP WHERE player_key=?",(coins,xp,1+xp//200,chapter,json.dumps(sorted(set(phases))),key))
    return jsonify(ok=True)

@auth_bp.get("/api/admin/games")
@admin_required
def admin_games():
    with db() as con: rows=con.execute("SELECT id,player,difficulty,result,attempts,created_at,user_id FROM records ORDER BY id DESC LIMIT 300").fetchall()
    return jsonify(games=[dict(x) for x in rows])

@auth_bp.delete("/api/admin/games/<int:game_id>")
@admin_required
def admin_delete_game(game_id):
    with db() as con:
        cur=con.execute("DELETE FROM records WHERE id=?",(game_id,))
        if not cur.rowcount: return jsonify(error="Partida não encontrada."),404
    return jsonify(ok=True)

@auth_bp.get("/api/admin/summary")
@admin_required
def admin_summary():
    with db() as con:
        total = con.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        players = con.execute("SELECT COUNT(*) FROM users WHERE role='player'").fetchone()[0]
        admins = con.execute("SELECT COUNT(*) FROM users WHERE role='admin'").fetchone()[0]
        games = con.execute("SELECT COUNT(*) FROM records").fetchone()[0]
    return jsonify(total_users=total, players=players, admins=admins, games=games)
