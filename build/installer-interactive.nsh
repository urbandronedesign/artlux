; ArtLux Interactive: what a fresh Windows machine needs, done by its installer. The two steps are those of ArtLux Show
; (build/installer.nsh, which says why), and nothing else of that file: its firewall rules, its preflight report and its
; watchdog task carry the names of Show, and installing or removing this app must never touch them.
;
; NDI(R) is a registered trademark of Vizrt NDI AB. Redistributing the NDI Runtime is permitted under the NDI SDK licence
; provided the attribution is kept -- see THIRD-PARTY.txt.

!macro customInstall

  ; Load-bearing: the engine and both addons link the dynamic C runtime.
  SetRegView 64
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64" "Installed"
  SetRegView lastused
  IntCmp $0 1 ix_vc_done
  IfFileExists "$INSTDIR\resources\vc_redist.x64.exe" 0 ix_vc_done
  DetailPrint "Installing Microsoft Visual C++ 2015-2022 x64 runtime..."
  ExecWait '"$INSTDIR\resources\vc_redist.x64.exe" /install /quiet /norestart' $0
  DetailPrint "VC++ redistributable installer exited with $0"
  ix_vc_done:

  ; Without it the engine and the previews have no NDI; the app says so and goes on.
  ReadEnvStr $0 "NDI_RUNTIME_DIR_V6"
  StrCmp $0 "" 0 ix_ndi_done
  ReadRegStr $0 HKLM "SOFTWARE\NDI\NDI Runtime" "Version"
  StrCmp $0 "" 0 ix_ndi_done
  IfFileExists "$INSTDIR\resources\NDI-Runtime.exe" 0 ix_ndi_done
  DetailPrint "Installing NDI Runtime..."
  ExecWait '"$INSTDIR\resources\NDI-Runtime.exe" /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /S' $0
  DetailPrint "NDI Runtime installer exited with $0"
  ix_ndi_done:

!macroend
