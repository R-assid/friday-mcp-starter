\
  @echo off
  echo === Friday MCP Starter: Start ===
  if exist .env (
    for /f "usebackq tokens=1,2 delims==" %%a in (".env") do (
      if "%%a"=="PORT" set PORT=%%b
      if "%%a"=="AUTH_TOKEN" set AUTH_TOKEN=%%b
    )
  )
  node server.js
