# Jogo da Capivarinha 2.0

Jogo web de adivinhação com Python, Flask, Flask-SocketIO, SQLite, HTML, CSS e JavaScript.

## Mecânica principal

Descubra o número secreto entre 1 e 100 antes que o carro alcance a Capivarinha. Palpites incorretos dão dicas de maior/menor e fazem o carro avançar. O modo **Normal mantém exatamente 3 tentativas**.

## Modos e recursos

- Modo solo com cinco níveis de dificuldade.
- Modo cooperativo online para duas pessoas, com salas por código.
- Modo História com cinco capítulos e três fases por capítulo.
- Loja interna com Capicoins, itens cosméticos e acessórios.
- Perfil com nível, XP, moedas, capítulo atual e inventário.
- Histórico de partidas.
- Configurações de música e efeitos sonoros.

A loja usa apenas moedas virtuais conquistadas no jogo. Não há compras com dinheiro real.

## Requisitos

- Python 3.10 ou superior
- pip

## Executar no Linux Mint / Linux

```bash
git clone https://github.com/GustavoNunes7/Jogo-da-Capivarinha_v2.0.git
cd Jogo-da-Capivarinha_v2.0
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Abra http://127.0.0.1:5000.

## Executar no Windows

```powershell
git clone https://github.com/GustavoNunes7/Jogo-da-Capivarinha_v2.0.git
cd Jogo-da-Capivarinha_v2.0
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Abra http://127.0.0.1:5000.

## Dados e progresso

O SQLite cria o arquivo `capivarinha.db` na pasta do projeto. Ele guarda o histórico e o progresso do perfil local do navegador. O identificador do perfil fica salvo no armazenamento local do navegador; limpar os dados do site pode criar um perfil novo.

## Multiplayer

O modo cooperativo usa Socket.IO no processo Flask. Para jogar entre redes diferentes, publique o servidor em uma hospedagem que aceite WebSockets. As salas ficam em memória e são encerradas quando o servidor reinicia.

## Observações

- A primeira execução cria as tabelas SQLite.
- O áudio do navegador começa após a primeira interação do jogador.
- Os itens cosméticos são representados por ícones/emoji nesta etapa; a estrutura permite substituir por artes dedicadas.
- Ranking global persistente, animações narrativas cinematográficas e sincronização de multiplayer entre servidores ainda não fazem parte desta entrega.
