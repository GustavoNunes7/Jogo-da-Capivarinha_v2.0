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
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )""")

def current_user():
    uid = session.get("user_id")
    if not uid:
        return None
    with db() as con:
        row = con.execute("SELECT id,name,email,role,created_at FROM users WHERE id=?", (uid,)).fetchone()
    if not row:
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
        row = con.execute("SELECT id,password_hash FROM users WHERE email=?", (email,)).fetchone()
    if not row or not check_password_hash(row["password_hash"], password):
        return jsonify(error="E-mail ou senha incorretos."), 401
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
        rows = con.execute("SELECT id,name,email,role,created_at FROM users ORDER BY created_at DESC").fetchall()
    return jsonify(players=[dict(r) for r in rows])

@auth_bp.get("/api/admin/summary")
@admin_required
def admin_summary():
    with db() as con:
        total = con.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        players = con.execute("SELECT COUNT(*) FROM users WHERE role='player'").fetchone()[0]
        admins = con.execute("SELECT COUNT(*) FROM users WHERE role='admin'").fetchone()[0]
        games = con.execute("SELECT COUNT(*) FROM records").fetchone()[0]
    return jsonify(total_users=total, players=players, admins=admins, games=games)
