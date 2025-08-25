\
  @echo off
  echo === Friday MCP Starter: Setup ===
  if not exist .env (
    echo Copying .env.example to .env
    copy .env.example .env >nul
  )
  echo Installing dependencies...
  npm install
  echo Done. Edit .env to set AUTH_TOKEN.
