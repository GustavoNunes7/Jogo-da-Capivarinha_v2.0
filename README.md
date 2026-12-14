# Salve a Capivarinha

Jogo web de adivinhação com Python, Flask, Flask-SocketIO, SQLite, HTML, CSS e JavaScript.

## Recursos
- Modo Solo com cinco dificuldades: 20, 12, 7, 3 ou 1 tentativa.
- Cadastro de jogador com nome, e-mail e senha.
- Login/logout com sessão do servidor e senhas armazenadas com hash.
- Progresso individual vinculado à conta.
- Modo História, Loja e Perfil para jogadores autenticados.
- Painel administrativo protegido por função.
- Modo cooperativo online por salas Socket.IO.
- Configurações de música e efeitos sonoros.

## Requisitos e execução
Python 3.10 a 3.13:
```bash
python -m pip install -r requirements.txt
python app.py
```
Acesse http://127.0.0.1:5000.

## Criar administrador
O cadastro público cria apenas jogadores. Para criar uma conta administrativa, pare o servidor e execute:
```bash
python criar_admin.py
```
Informe nome, e-mail e senha no terminal. Não há senha padrão nem seleção de administrador no cadastro público.

## Configuração para publicação
Defina `CAPIVARINHA_SECRET_KEY` com um valor aleatório longo e exclusivo. Em hospedagem HTTPS, configure `COOKIE_SECURE=1`. Use hospedagem compatível com WebSockets para o modo online. Não publique com o modo debug ativado.

## Banco de dados
O SQLite cria `capivarinha.db` no primeiro início. Faça backups regulares desse arquivo.
