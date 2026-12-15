# Jogo da Capivarinha 2.0 🎮

Um jogo de adivinhação que evoluiu de uma atividade feita no primeiro semestre do curso de Desenvolvimento de Sistemas do SENAI. A versão 2.0 transforma a ideia original em uma experiência web: a Capivarinha esconde um número e o jogador precisa descobri-lo antes que o carro chegue.

O projeto combina **Python no servidor** com **HTML, CSS e JavaScript no navegador**, além de comunicação em tempo real para as partidas online.

## Funcionalidades

- **Modo Solo:** partidas com cinco níveis de dificuldade.
- **Dificuldades:** Muito Fácil (20 tentativas), Fácil (12), Normal (7), Difícil (3) e Impossível (1).
- **Modo Online:** salas multiplayer com atualização da partida em tempo real.
- **Modo História:** etapas e cenários para avançar na aventura.
- **Loja e Perfil:** personalização e progresso do jogador.
- **Contas de jogador:** cadastro, login e progresso individual.
- **Painel administrativo:** área de administração protegida por função.
- **Interface responsiva:** pode ser acessada pelo navegador em computadores e celulares.
- **Áudio temporariamente desativado:** música e efeitos sonoros foram removidos por enquanto; animações visuais continuam funcionando.

## Tecnologias

- Python 3.10 a 3.13
- Flask
- Flask-SocketIO e Simple-WebSocket
- SQLite
- HTML5, CSS3 e JavaScript

## Como executar

### 1. Pré-requisitos

Instale o **Python 3.10, 3.11, 3.12 ou 3.13**. O Git é recomendado para clonar o repositório.

### 2. Baixe o projeto

```bash
git clone https://github.com/GustavoNunes7/Jogo-da-Capivarinha_v2.0.git
cd Jogo-da-Capivarinha_v2.0
```

Se você já tem uma cópia local, entre na pasta do projeto e atualize os arquivos:

```bash
git pull origin main
```

### 3. Instale as dependências

```bash
python -m pip install -r requirements.txt
```

No Linux, se o comando python não existir, use python3:

```bash
python3 -m pip install -r requirements.txt
```

### 4. Inicie o servidor

```bash
python app.py
```

No Linux, se necessário:

```bash
python3 app.py
```

### 5. Abra o jogo

No mesmo computador, acesse **http://127.0.0.1:5000**.

Para abrir em outro dispositivo conectado à mesma rede local, descubra o endereço IPv4 do computador que está executando o servidor e acesse http://IP-DO-COMPUTADOR:5000. O acesso depende de os dispositivos conseguirem se comunicar e de a porta 5000 não estar bloqueada pelo firewall ou pela rede.

## Criar uma conta de administrador

O cadastro pela interface cria contas comuns de jogador. Para criar uma conta administrativa, pare o servidor e execute:

```bash
python criar_admin.py
```

No Linux, também pode ser necessário usar python3 criar_admin.py. Informe nome, e-mail e senha no terminal. A senha deve ter pelo menos 8 caracteres. Não existe senha padrão de administrador.

## Banco de dados

O SQLite cria o arquivo **capivarinha.db** na primeira execução. Esse arquivo armazena contas e dados do jogo. Faça cópias de segurança regulares e não compartilhe o banco de dados publicamente.

## Publicação em hospedagem

Para disponibilizar o jogo pela internet, use uma hospedagem compatível com aplicações Python/Flask e **WebSockets**, necessários para o modo online. Configure uma chave secreta própria por variável de ambiente (CAPIVARINHA_SECRET_KEY), habilite cookies seguros em HTTPS (COOKIE_SECURE=1) e desative o modo de depuração em produção.

---

Projeto desenvolvido por **Gustavo Nunes**.
