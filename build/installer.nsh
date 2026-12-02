!include "FileFunc.nsh"
!include "WordFunc.nsh"

; Instalação antiga, de antes da troca de identificador (com.anectta.mail, até a v1.0.348).
; O GUID é o que o electron-builder gera a partir de "com.anectta.mail".
!define LEGACY_GUID "20b00abd-8458-5549-a443-558a83909082"
!define LEGACY_EXE "Anectta MAIL.exe"
!define LEGACY_UNINSTALLER "Uninstall Anectta MAIL.exe"

!macro customInit
  !ifndef BUILD_UNINSTALLER
    SetSilent silent
    InitPluginsDir
    File /oname=$PLUGINSDIR\installer-logo.png "${BUILD_RESOURCES_DIR}\icon.png"
    File /oname=$PLUGINSDIR\installer-wordmark.png "${BUILD_RESOURCES_DIR}\installer-wordmark.png"
    File /oname=$PLUGINSDIR\installer-ui.ps1 "${BUILD_RESOURCES_DIR}\installer-ui.ps1"
    File /oname=$PLUGINSDIR\launch-ui.vbs "${BUILD_RESOURCES_DIR}\launch-ui.vbs"

    ; Detecta se é uma atualização (--updated na linha de comando ou versão anterior já instalada)
    StrCpy $R3 "0"
    ${GetParameters} $R1
    ${WordFind} "$R1" "--updated" "E+1" $R2
    ${IfNot} ${Errors}
      StrCpy $R3 "1"
    ${EndIf}
    ${If} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      StrCpy $R3 "1"
    ${EndIf}
    ReadRegStr $R4 HKCU "${INSTALL_REGISTRY_KEY}" "InstallLocation"
    ${If} $R4 != ""
      ${If} ${FileExists} "$R4\${APP_EXECUTABLE_FILENAME}"
        StrCpy $R3 "1"
      ${EndIf}
    ${EndIf}
    ; Instalação antiga (Anectta MAIL) também conta como atualização
    ReadRegStr $R4 HKCU "Software\${LEGACY_GUID}" "InstallLocation"
    ${If} $R4 != ""
      ${If} ${FileExists} "$R4\${LEGACY_EXE}"
        StrCpy $R3 "1"
      ${EndIf}
    ${EndIf}

    System::Call 'kernel32::GetCurrentProcessId() i .R0'
    Exec '"$SYSDIR\wscript.exe" //B //Nologo "$PLUGINSDIR\launch-ui.vbs" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -STA -File "$PLUGINSDIR\installer-ui.ps1" -LogoPath "$PLUGINSDIR\installer-logo.png" -PluginsDir "$PLUGINSDIR" -InstDir "$INSTDIR" -NsisPid $R0 -TotalKB ${ESTIMATED_SIZE} -IsUpdate $R3 -Version "${VERSION}"'
  !endif
!macroend

; Encerra o app (pelo nome do executável) antes de instalar.
; ATENÇÃO: NUNCA use "taskkill /T" aqui. Na atualização automática, o instalador é iniciado
; pelo próprio app; com /T o taskkill encerra a árvore de processos do app, incluindo o
; próprio instalador (bug que fez a atualização 1.0.224 -> 1.0.225 falhar).
; Sem /T, "/IM" já encerra todos os processos com esse nome (principal, renderer, GPU).
!macro closeAppNamed EXE
  ; 1) Aguarda até ~4s o app fechar sozinho (fluxo normal da atualização automática)
  StrCpy $R7 0
  ${Do}
    nsExec::Exec `"$SYSDIR\cmd.exe" /c tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${EXE}" /FO csv | "$SYSDIR\find.exe" /I "${EXE}"`
    Pop $R6
    ${If} $R6 != 0
      ${ExitDo}
    ${EndIf}
    IntOp $R7 $R7 + 1
    ${If} $R7 >= 13
      ${ExitDo}
    ${EndIf}
    Sleep 300
  ${Loop}

  ; 2) Se ainda estiver aberto, encerra à força (sem /T) e confirma, por até ~10s
  StrCpy $R7 0
  ${Do}
    nsExec::Exec `"$SYSDIR\cmd.exe" /c tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${EXE}" /FO csv | "$SYSDIR\find.exe" /I "${EXE}"`
    Pop $R6
    ${If} $R6 != 0
      ${ExitDo}
    ${EndIf}
    nsExec::Exec `"$SYSDIR\cmd.exe" /c taskkill /F /IM "${EXE}" /FI "USERNAME eq %USERNAME%"`
    Pop $R6
    IntOp $R7 $R7 + 1
    ${If} $R7 >= 20
      ${ExitDo}
    ${EndIf}
    Sleep 500
  ${Loop}
!macroend

; Remove a instalação antiga (Anectta MAIL) sem tocar nos dados do usuário: o desinstalador dela
; roda com /KEEP_APP_DATA e --updated (os dados nunca são apagados) e tira os atalhos antigos.
; Roda ANTES de o instalador novo criar os atalhos: o atalho antigo pode ter o mesmo nome ("alloM@il").
!macro removeLegacyInstall
  ReadRegStr $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${LEGACY_GUID}" "UninstallString"
  ReadRegStr $R3 HKCU "Software\${LEGACY_GUID}" "InstallLocation"
  ${If} $R3 == ""
    StrCpy $R3 "$LOCALAPPDATA\Programs\anectta-mail"
  ${EndIf}
  StrCpy $R2 "$R3\${LEGACY_UNINSTALLER}"
  ${If} $R1 != ""
  ${AndIf} ${FileExists} "$R2"
    CopyFiles /SILENT "$R2" "$PLUGINSDIR\legacy-uninstaller.exe"
    StrCpy $R7 0
    ${Do}
      IntOp $R7 $R7 + 1
      ClearErrors
      ExecWait '"$PLUGINSDIR\legacy-uninstaller.exe" /S /KEEP_APP_DATA /currentuser --updated _?=$R3' $R8
      ${If} $R8 == 0
        ${ExitDo}
      ${EndIf}
      ${If} $R7 >= 3
        ${ExitDo}
      ${EndIf}
      Sleep 1000
    ${Loop}
  ${EndIf}
!macroend

!macro customCheckAppRunning
  !insertmacro closeAppNamed "${APP_EXECUTABLE_FILENAME}"
  !ifndef BUILD_UNINSTALLER
    ; Atualização a partir do app antigo (Anectta MAIL): fecha e remove a instalação antiga
    !insertmacro closeAppNamed "${LEGACY_EXE}"
    !insertmacro removeLegacyInstall
  !endif

  ; Garante que os arquivos do app foram liberados pelo Windows
  Sleep 500
!macroend

!macro customInstall
  FileOpen $R9 "$PLUGINSDIR\done.flag" w
  FileWrite $R9 "done"
  FileClose $R9

  ; Aguarda a barra completar suavemente até 100% e fechar (máx ~4.5s)
  StrCpy $R8 0
  wait_ui_close:
    ${If} ${FileExists} "$PLUGINSDIR\ui-closed.flag"
      Goto ui_closed_done
    ${EndIf}
    IntOp $R8 $R8 + 1
    ${If} $R8 >= 30
      Goto ui_closed_done
    ${EndIf}
    Sleep 150
    Goto wait_ui_close
  ui_closed_done:

  ; Em atualizações automáticas (--updated ou /S), preserva o atalho atual sem exibir caixa de diálogo
  ${GetParameters} $R0
  ${WordFind} "$R0" "--updated" "E+1" $R1
  ${IfNot} ${Errors}
    Goto done_desktop_shortcut
  ${EndIf}
  ${WordFind} "$R0" "/S" "E+1" $R1
  ${IfNot} ${Errors}
    Goto done_desktop_shortcut
  ${EndIf}

  MessageBox MB_YESNO|MB_ICONQUESTION|MB_TOPMOST|MB_SETFOREGROUND "Deseja criar um ícone do alloM@il na Área de Trabalho?" /SD IDYES IDYES create_desktop_shortcut IDNO remove_desktop_shortcut

  create_desktop_shortcut:
    Delete "$newDesktopLink"
    CreateShortCut "$newDesktopLink" "$appExe" "" "$INSTDIR\resources\icon.ico" 0 "" "" "${APP_DESCRIPTION}"
    ClearErrors
    WinShell::SetLnkAUMI "$newDesktopLink" "${APP_ID}"
    System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
    Goto done_desktop_shortcut

  remove_desktop_shortcut:
    WinShell::UninstShortcut "$newDesktopLink"
    Delete "$newDesktopLink"
    Delete "$oldDesktopLink"
    System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'

  done_desktop_shortcut:

  !ifndef BUILD_UNINSTALLER
    ; customInit ativa "SetSilent silent" para ocultar a UI padrão do NSIS (usando installer-ui.ps1).
    ; Por isso, o RUN_AFTER_FINISH do electron-builder (${ifNot} ${Silent} ${orIf} ${isForceRun})
    ; só abre o app quando --force-run é passado (atualização automática via updater.ts).
    ; Quando --force-run não foi passado (instalação manual ou fallback), abrimos o app aqui
    ; para garantir abertura automática sem duplicar a janela durante auto-updates.
    ${IfNot} ${isForceRun}
      HideWindow
      ${If} $launchLink != ""
        StrCpy $R1 "$launchLink"
      ${Else}
        StrCpy $R1 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      ${EndIf}
      ${If} ${isUpdated}
        StrCpy $R2 "--updated"
      ${Else}
        StrCpy $R2 ""
      ${EndIf}
      ${StdUtils.ExecShellAsUser} $0 "$R1" "open" "$R2"
      ${If} $0 != "ok"
      ${AndIf} $0 != "fallback"
        ${If} $R2 != ""
          Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" $R2'
        ${Else}
          Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
        ${EndIf}
      ${EndIf}
    ${EndIf}
  !endif
!macroend
