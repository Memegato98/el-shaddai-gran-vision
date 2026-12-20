Unicode True
Name "El Shaddai Gran Visión 2.0.0"
OutFile "..\release\ElShaddaiGranVision-2.0.0-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\El Shaddai Gran Vision"
RequestExecutionLevel user
Icon "..\release\.icon-ico\icon.ico"
UninstallIcon "..\release\.icon-ico\icon.ico"
SetCompressor zlib

Page directory
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Section "El Shaddai Gran Visión (Nativo OBS)" SecMain
  SetOutPath "$INSTDIR"
  File "/oname=el-shaddai.ico" "..\release\.icon-ico\icon.ico"
  File /r /x *.pdb /x *.exp /x *.lib "build_x64\rundir\RelWithDebInfo\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  SetOutPath "$INSTDIR\bin\64bit"
  CreateDirectory "$SMPROGRAMS\El Shaddai Gran Visión"
  CreateShortCut "$SMPROGRAMS\El Shaddai Gran Visión\El Shaddai Gran Visión.lnk" "$INSTDIR\bin\64bit\obs64.exe" "" "$INSTDIR\el-shaddai.ico" 0
  CreateShortCut "$SMPROGRAMS\El Shaddai Gran Visión\Desinstalar.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\El Shaddai Gran Visión.lnk" "$INSTDIR\bin\64bit\obs64.exe" "" "$INSTDIR\el-shaddai.ico" 0

  ; Verificar Microsoft Visual C++ 2015-2022 Redistributable (x64) y descargar si falta
  SetRegView 64
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64" "Installed"
  StrCmp $0 1 vc_ok
    DetailPrint "Descargando e instalando Microsoft Visual C++ Runtime (x64)..."
    nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "try { Invoke-WebRequest -Uri ''https://aka.ms/vs/17/release/vc_redist.x64.exe'' -OutFile ''$TEMP\vc_redist.x64.exe'' -UseBasicParsing -TimeoutSec 45; if (Test-Path ''$TEMP\vc_redist.x64.exe'') { Start-Process ''$TEMP\vc_redist.x64.exe'' -ArgumentList ''/install'',''/passive'',''/norestart'' -Wait } } catch {}"'
  vc_ok:
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\El Shaddai Gran Visión.lnk"
  RMDir /r "$SMPROGRAMS\El Shaddai Gran Visión"
  RMDir /r "$INSTDIR"
SectionEnd