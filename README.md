# Jogo da Capivarinha 2.0

Jogo web de adivinhação com Python, Flask, Flask-SocketIO, SQLite, HTML, CSS e JavaScript.

## Mecânica principal

Descubra o número secreto entre 1 e 100 antes que o carro alcance a Capivarinha. Palpites incorretos dão dicas de maior/menor e fazem o carro avançar.

## Dificuldades

| Nível | Tentativas |
|---|---:|
| Muito Fácil | 20 |
| Fácil | 12 |
| Normal | 7 |
| Difícil | 3 |
| Muito Difícil (Impossível) | 1 |

## Recursos

- Modo solo com cinco níveis de dificuldade.
- Modo cooperativo online para duas pessoas, com salas por código.
- Modo História com capítulos e fases.
- Loja interna com Capicoins e itens cosméticos.
- Perfil com nível, XP, moedas, capítulo atual e inventário.
- Histórico de partidas.
- Configurações de música e efeitos sonoros.
- Sprites próprios para Capivarinha, carro, expressão de perigo, derrota e logo.

## Requisitos

- Windows 10/11 ou Linux (incluindo Linux Mint).
- Python 3.10, 3.11, 3.12 ou 3.13.
- Internet na primeira execução para instalar as dependências.

O inicializador cria o ambiente virtual local em `.venv`. Essa pasta não deve ser enviada ao GitHub; as dependências ficam declaradas em `requirements.txt`.

## Iniciar no Windows

1. Baixe ou clone o repositório.
2. Dê dois cliques em `Iniciar-Jogo.bat`.
3. Na primeira execução, o inicializador verifica o Python, tenta instalar Python 3.12 pelo WinGet se necessário, cria `.venv` e instala as dependências.
4. O servidor abre em uma nova janela do CMD. O navegador abre quando o site estiver pronto.

Se a instalação automática não estiver disponível, instale Python 3.12 em https://www.python.org/downloads/ e marque **Add Python to PATH**.

## Iniciar no Linux / Linux Mint

No terminal, dentro da pasta do projeto:

```bash
chmod +x Iniciar-Jogo.sh
./Iniciar-Jogo.sh
```

O script procura Python 3.10 a 3.13, cria `.venv`, instala as dependências e abre o servidor em outro terminal. Se faltar o módulo de ambiente virtual, no Linux Mint/Ubuntu execute:

```bash
sudo apt update
sudo apt install python3 python3-venv python3-pip
```

## Acesso local

O jogo abre em http://127.0.0.1:5000. Para encerrar, feche a janela **Capivarinha - Servidor**.

## Dados e progresso

O SQLite cria `capivarinha.db` na pasta do projeto. Ele guarda o histórico e o progresso do perfil local do navegador. O identificador do perfil fica no armazenamento local do navegador; limpar os dados do site pode criar um perfil novo.

## Multiplayer e publicação

O modo cooperativo usa Socket.IO no processo Flask. Para pessoas em redes diferentes jogarem por um link público, o servidor precisa ser publicado em uma hospedagem que aceite WebSockets. As salas ficam em memória e são encerradas quando o servidor reinicia. Os scripts iniciam o jogo localmente; não publicam automaticamente na internet.

## Observações

- A primeira execução cria as tabelas SQLite.
- O áudio do navegador começa após a primeira interação do jogador.
- Os itens cosméticos são representados por ícones/emoji nesta etapa.
- Ranking global persistente e sincronização de multiplayer entre múltiplos servidores ainda não fazem parte desta entrega.
