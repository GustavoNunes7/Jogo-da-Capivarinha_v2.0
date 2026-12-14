import getpass
import sqlite3
from pathlib import Path
from werkzeug.security import generate_password_hash

DB_PATH = Path(__file__).with_name("capivarinha.db")
name = input("Nome do administrador: ").strip()
email = input("E-mail do administrador: ").strip().lower()
password = getpass.getpass("Senha (mínimo 8 caracteres): ")
if len(name) < 2 or len(password) < 8 or "@" not in email:
    raise SystemExit("Dados inválidos. Confira nome, e-mail e senha.")
with sqlite3.connect(DB_PATH) as con:
    con.execute("""CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE, password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'player' CHECK(role IN ('player','admin')),
        created_at TEXT DEFAULT CURRENT_TIMESTAMP)""")
    con.execute("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'admin')",
                (name,email,generate_password_hash(password)))
print("Conta de administrador criada. Faça login pelo jogo.")
