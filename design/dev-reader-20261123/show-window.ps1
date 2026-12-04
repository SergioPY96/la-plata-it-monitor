$ErrorActionPreference='Stop'
Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class LabWindow{[DllImport("user32.dll")]public static extern bool ShowWindowAsync(IntPtr h,int n);}'
Get-CimInstance Win32_Process -Filter "Name='la-plata-it-monitor-desktop.exe'" | Where-Object {$_.ExecutablePath -like '*desktop-preview*target*'} | ForEach-Object {[LabWindow]::ShowWindowAsync((Get-Process -Id $_.ProcessId).MainWindowHandle,9) | Out-Null}
