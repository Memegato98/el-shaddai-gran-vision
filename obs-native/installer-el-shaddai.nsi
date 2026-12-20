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
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\El Shaddai Gran Visión.lnk"
  RMDir /r "$SMPROGRAMS\El Shaddai Gran Visión"
  RMDir /r "$INSTDIR"
SectionEnd
