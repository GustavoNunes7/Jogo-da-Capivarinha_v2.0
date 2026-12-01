# Jogo da Capivarinha 2.0

Jogo web com Python, Flask, HTML, CSS e JavaScript.

## Dificuldades
- Muito Fácil: 30 chances
- Fácil: 12 chances
- Normal: 5 chances
- Difícil: 3 chances
- Muito Difícil: 1 chance

## Executar
Python 3.10 ou superior:

Windows:
    python -m venv .venv
    .venv\Scripts\activate
    pip install -r requirements.txt
    python app.py

Linux/macOS:
    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    python app.py

Abra http://127.0.0.1:5000.

## Sobre esta versão
A mecânica demonstrativa consiste em encontrar a capivara escondida em um tabuleiro 5x5. Ela será substituída ou adaptada quando o código do jogo original for integrado.

O modo online usa salas Socket.IO hospedadas pelo processo Flask. Para jogar pela internet entre redes diferentes, será necessário publicar o servidor em uma hospedagem com suporte a WebSockets. As salas desta primeira versão ficam em memória e são apagadas quando o servidor reinicia.
