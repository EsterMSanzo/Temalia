@echo off
chcp 65001 >nul
title Temalia
cd /d "%~dp0"

echo.
echo   =============================================
echo     Temalia - analisis cualitativo de entrevistas
echo   =============================================
echo.

rem 1. Node.js tiene que estar instalado (version 24 o superior)
where node >nul 2>nul
if errorlevel 1 (
  echo   Falta Node.js, el programa que hace funcionar Temalia.
  echo   Se abrira su pagina de descarga: instala la version "LTS"
  echo   y despues vuelve a hacer doble clic en este archivo.
  echo.
  start "" https://nodejs.org/es/download
  pause
  exit /b 1
)
for /f "tokens=1 delims=v." %%v in ('node -v') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 24 (
  echo   Tu Node.js es demasiado antiguo. Temalia necesita la version 24 o superior.
  echo   Se abrira su pagina de descarga: instala la version "LTS".
  echo.
  start "" https://nodejs.org/es/download
  pause
  exit /b 1
)

rem 2. Si Temalia ya esta abierta, solo abrimos el navegador
netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul
if not errorlevel 1 (
  echo   Temalia ya esta en marcha. Abriendo el navegador...
  start "" http://localhost:3000
  timeout /t 3 >nul
  exit /b 0
)

rem 3. Instalar lo necesario la primera vez, o cuando la app se haya actualizado
node -e "const f=require('fs');process.exit(f.statSync('package-lock.json').mtimeMs>f.statSync('node_modules/.package-lock.json').mtimeMs?1:0)" 2>nul
if errorlevel 1 (
  echo   Preparando Temalia. La primera vez tarda unos minutos...
  echo.
  call npm.cmd install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo   No se pudo instalar. Revisa tu conexion a internet y vuelve a intentarlo.
    pause
    exit /b 1
  )
)

rem 4. Arrancar. El navegador se abre solo cuando la app esta lista.
echo.
echo   Temalia se esta abriendo en tu navegador: http://localhost:3000
echo   Para cerrar Temalia, cierra esta ventana.
echo.
set TEMALIA_OPEN_BROWSER=1
call npm.cmd run dev
pause
