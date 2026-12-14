@echo off
setlocal EnableExtensions
title Jogo da Capivarinha 2.0 - Inicializador
cd /d "%~dp0"
cls
set "PORT=5000"
set "URL=http://127.0.0.1:%PORT%/"
echo [*] Verificando atualizacoes do jogo no GitHub...
where git >nul 2>&1
if errorlevel 1 (
  echo [AVISO] Git nao encontrado. Iniciando com os arquivos locais.
) else (
  if exist ".git" (
    git pull --ff-only origin main
    if errorlevel 1 (
      echo.
      echo [ERRO] Nao foi possivel atualizar o jogo.
      echo Verifique sua conexao ou resolva alteracoes locais antes de continuar.
      pause
      exit /b 1
    )
  ) else (
    echo [AVISO] Esta pasta nao e um repositorio Git. Pulando atualizacao.
  )
)
echo =====================================================
echo             JOGO DA CAPIVARINHA 2.0
echo =====================================================
echo.
rem Procura qualquer Python compativel antes de tentar instalar.
for %%V in (3.13 3.12 3.11 3.10) do (
  if not defined PYTHON (
    py -%%V --version >nul 2>&1
    if not errorlevel 1 set "PYTHON=py -%%V"
  )
)
if not defined PYTHON (
  python -c "import sys; raise SystemExit(0 if (3,10) <= sys.version_info[:2] < (3,14) else 1)" >nul 2>&1
  if not errorlevel 1 set "PYTHON=python"
)
if not defined PYTHON (
  echo [AVISO] Python 3.10 a 3.13 nao encontrado.
  where winget >nul 2>&1
  if errorlevel 1 (
    echo [ERRO] Instale Python 3.12 em https://www.python.org/downloads/
    echo Marque Add Python to PATH durante a instalacao.
    pause
    exit /b 1
  )
  echo [*] Tentando instalar Python 3.12 pelo WinGet...
  winget install --id Python.Python.3.12 -e --accept-package-agreements --accept-source-agreements
  if errorlevel 1 (
    echo [ERRO] Instalacao automatica indisponivel. Instale Python 3.12 e tente novamente.
    pause
    exit /b 1
  )
  py -3.12 --version >nul 2>&1
  if not errorlevel 1 set "PYTHON=py -3.12"
  if not defined PYTHON set "PYTHON=python"
)
%PYTHON% -c "import sys; print('Python',sys.version.split()[0]); raise SystemExit(0 if (3,10) <= sys.version_info[:2] < (3,14) else 1)"
if errorlevel 1 (
  echo [ERRO] Use Python 3.10, 3.11, 3.12 ou 3.13.
  pause
  exit /b 1
)
if not exist "requirements.txt" (echo [ERRO] requirements.txt nao encontrado.& pause& exit /b 1)
if not exist ".venv\Scripts\python.exe" (
  echo [*] Criando ambiente virtual...
  %PYTHON% -m venv .venv
  if errorlevel 1 (echo [ERRO] Falha ao criar .venv.& pause& exit /b 1)
)
echo [*] Instalando dependencias...
".venv\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 (echo [ERRO] Falha no pip.& pause& exit /b 1)
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 (echo [ERRO] Falha nas dependencias. Verifique a internet.& pause& exit /b 1)
powershell -NoProfile -Command "$r=try{(Invoke-WebRequest -Uri '%URL%' -UseBasicParsing -TimeoutSec 2).StatusCode}catch{0};if($r -ge 200 -and $r -lt 500){exit 0}else{exit 1}" >nul 2>&1
if not errorlevel 1 (echo [INFO] Jogo ja esta ativo.& start "" "%URL%"& exit /b 0)
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul 2>&1
if not errorlevel 1 (echo [ERRO] Porta %PORT% ocupada por outro programa.& pause& exit /b 1)
echo [*] Iniciando servidor em outra janela do CMD...
start "Capivarinha - Servidor" cmd /k ""%CD%\.venv\Scripts\python.exe" "%CD%\app.py""
echo [*] Aguardando servidor...
powershell -NoProfile -Command "$u='%URL%';for($i=0;$i -lt 40;$i++){try{$r=(Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 1).StatusCode;if($r -ge 200 -and $r -lt 500){Start-Process $u;exit 0}}catch{};Start-Sleep -Seconds 1};exit 1"
if errorlevel 1 (echo [ERRO] Servidor nao respondeu. Consulte a janela do servidor.& pause& exit /b 1)
echo [OK] Jogo iniciado em %URL%.
timeout /t 2 >nul
exit /b 0
