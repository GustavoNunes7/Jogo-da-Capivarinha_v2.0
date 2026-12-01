# Salve a Capivarinha — Jogo 2.0

Uma nova versão web do jogo original, preservando sua mecânica: **adivinhar um número secreto de 1 a 100 para salvar a capivarinha antes que o carro chegue até ela**.

## Como funciona
1. O jogo sorteia um número secreto entre 1 e 100.
2. O jogador digita um palpite.
3. Se errar, recebe uma dica: o número secreto é maior ou menor.
4. Cada erro consome uma chance e faz o carro avançar pela estrada.
5. Acerte antes do fim das chances para salvar a capivarinha!

## Níveis
| Nível | Chances |
|---|---:|
| Muito Fácil | 10 |
| Fácil | 6 |
| Normal | 3 |
| Difícil | 2 |
| Impossível | 1 |

O nível Normal mantém as 3 chances do jogo original.

## Recursos
- Modo solo com número aleatório de 1 a 100.
- Dicas de maior/menor, histórico dos palpites e animação de aproximação do carro.
- Modo online cooperativo para duas pessoas, com sala por código e turnos alternados.
- Chances compartilhadas no modo online.
- Placar de partidas recentes salvo em SQLite.
- Interface responsiva para computador e celular.

## Executar
Requer Python 3.10 ou superior.

**Windows**
```bash
python -m venv .venv
.venv\\Scripts\\activate
pip install -r requirements.txt
python app.py
```

**Linux/macOS**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Abra http://127.0.0.1:5000.

## Modo online
Para testar na mesma rede, os dois jogadores devem abrir o endereço IP do computador que está executando o servidor, na porta 5000. Para jogar entre redes diferentes, publique o servidor em uma hospedagem que aceite WebSockets. As salas ficam em memória e são encerradas quando o servidor reinicia.

## Estrutura
- `app.py`: servidor Flask, API do placar e eventos Socket.IO.
- `templates/index.html`: telas do jogo.
- `static/css/style.css`: identidade visual e responsividade.
- `static/js/app.js`: mecânica, dicas, movimento do carro e interação online.
