param(
  [string]$LogoPath = "",
  [string]$PluginsDir = "",
  [string]$InstDir = "",
  [int]$NsisPid = 0,
  [long]$TotalKB = 0,
  [int]$IsUpdate = 0,
  [string]$Version = ""
)

$ErrorActionPreference = "SilentlyContinue"

if ($IsUpdate -eq 0) {
  try {
    # App atual (alloMail.exe) ou a instalacao antiga (Anectta MAIL.exe, ate a v1.0.348)
    $candidates = @(
      (Join-Path $env:LOCALAPPDATA "Programs\allomail\alloMail.exe"),
      (Join-Path $env:LOCALAPPDATA "Programs\anectta-mail\Anectta MAIL.exe")
    )
    if ($InstDir) { $candidates = @((Join-Path $InstDir "alloMail.exe")) + $candidates }
    foreach ($exe in $candidates) {
      if (Test-Path -LiteralPath $exe) {
        $IsUpdate = 1
        break
      }
    }
  } catch {}
}

$windowTitleText = if ($IsUpdate -eq 1) { "Atualizando alloM@il" } else { "Instalando alloM@il" }
$headingText = if ($IsUpdate -eq 1) { "Atualizando Gerenciador Cliente de E-mail Corporativo de Alta Performance" } else { "Instalando Gerenciador Cliente de E-mail Corporativo de Alta Performance" }
# Canto direito, como na abertura do app ("&#195;" = A com til, o arquivo fica so com ASCII)
$versionText = ""
if ($Version -match '^[0-9][0-9A-Za-z.\-]*$') {
  $versionText = if ($IsUpdate -eq 1) { "NOVA VERS&#195;O v$Version" } else { "VERS&#195;O v$Version" }
}

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class Win32Helper {
  public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
  [DllImport("user32.dll", CharSet = CharSet.Auto)] public static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

  public static bool HasProgressChild(IntPtr hWnd) {
    bool found = false;
    EnumChildWindows(hWnd, (child, lp) => {
      StringBuilder sb = new StringBuilder(128);
      GetClassName(child, sb, 128);
      if (sb.ToString() == "msctls_progress32") {
        found = true;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@

if ($NsisPid -le 0) {
  try {
    $NsisPid = (Get-CimInstance Win32_Process -Filter "ProcessId=$PID").ParentProcessId
  } catch {}
}

function Sync-NsisWindows {
  if ($NsisPid -le 0) { return $false }
  $script:hasVisibleDialog = $false
  [Win32Helper]::EnumWindows({
    param($hWnd, $lParam)
    [uint32]$procId = 0
    [void][Win32Helper]::GetWindowThreadProcessId($hWnd, [ref]$procId)
    if ($procId -eq [uint32]$NsisPid -and [Win32Helper]::IsWindowVisible($hWnd)) {
      $sb = New-Object System.Text.StringBuilder 256
      [void][Win32Helper]::GetClassName($hWnd, $sb, 256)
      $cls = $sb.ToString()
      if ([Win32Helper]::HasProgressChild($hWnd) -or $cls -like "*SpiderBanner*") {
        [void][Win32Helper]::ShowWindow($hWnd, 0)
      } elseif ($cls -eq "#32770") {
        # MessageBox do NSIS (ex: app em execução ou atalho na área de trabalho)
        $script:hasVisibleDialog = $true
      }
    }
    return $true
  }, [IntPtr.Zero]) | Out-Null
  return $script:hasVisibleDialog
}

function Get-DirBytes([string]$Path) {
  if (-not $Path -or -not (Test-Path -LiteralPath $Path)) { return [long]0 }
  try {
    $sum = (Get-ChildItem -LiteralPath $Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    if ($null -eq $sum) { return [long]0 }
    return [long]$sum
  } catch {
    return [long]0
  }
}

$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="$windowTitleText"
        Width="600" Height="420"
        WindowStartupLocation="CenterScreen"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        ResizeMode="NoResize"
        Topmost="True"
        ShowInTaskbar="True"
        UseLayoutRounding="True"
        SnapsToDevicePixels="True"
        TextOptions.TextFormattingMode="Display"
        TextOptions.TextRenderingMode="ClearType">
  <!-- Mesma tela da abertura do app (540 x 360), com uma margem para o brilho externo -->
  <Grid Margin="30">
    <Border CornerRadius="8" Background="#091322">
      <Border.Effect>
        <DropShadowEffect Color="#00A8FF" BlurRadius="30" ShadowDepth="0" Opacity="0.30"/>
      </Border.Effect>
    </Border>

    <Border CornerRadius="8" BorderBrush="#330EA5E9" BorderThickness="1" ClipToBounds="True">
      <Border.Background>
        <LinearGradientBrush StartPoint="0,0" EndPoint="1,1">
          <GradientStop Color="#091322" Offset="0"/>
          <GradientStop Color="#102036" Offset="0.5"/>
          <GradientStop Color="#08101D" Offset="1"/>
        </LinearGradientBrush>
      </Border.Background>

      <Grid>
        <!-- As linhas vem antes de qualquer elemento (no XAML o conteudo do Grid precisa ser continuo) -->
        <Grid.RowDefinitions>
          <RowDefinition Height="Auto"/>
          <RowDefinition Height="*"/>
          <RowDefinition Height="Auto"/>
        </Grid.RowDefinitions>

        <!-- Brilho ambiente no topo -->
        <Ellipse Grid.RowSpan="3" Width="320" Height="320" Margin="0,-210,0,0" VerticalAlignment="Top" HorizontalAlignment="Center" IsHitTestVisible="False" Opacity="0.25">
          <Ellipse.Fill>
            <RadialGradientBrush>
              <GradientStop Color="#00A8FF" Offset="0"/>
              <GradientStop Color="#0000A8FF" Offset="1"/>
            </RadialGradientBrush>
          </Ellipse.Fill>
        </Ellipse>

        <!-- Topo: linha do produto (esquerda) e versao (direita) -->
        <Grid Grid.Row="0" Margin="32,28,32,0" IsHitTestVisible="False">
          <StackPanel HorizontalAlignment="Left">
            <TextBlock Text="PERSONAL &amp; CORPORATE" FontFamily="Segoe UI" FontSize="10" Foreground="#CC94A3B8"/>
            <TextBlock Text="DESKTOP | MOBILE" FontFamily="Segoe UI" FontSize="10" Foreground="#CC94A3B8" Margin="0,2,0,0"/>
          </StackPanel>
          <StackPanel x:Name="VersionPanel" Orientation="Horizontal" HorizontalAlignment="Right" VerticalAlignment="Top">
            <Ellipse Width="6" Height="6" Fill="#38BDF8" VerticalAlignment="Center" Margin="0,0,6,0"/>
            <TextBlock Text="$versionText" FontFamily="Segoe UI" FontSize="10" Foreground="#38BDF8" VerticalAlignment="Center"/>
          </StackPanel>
        </Grid>

        <!-- Centro: icone girando, logo, "Agil - Seguro - Conectado" e a frase -->
        <StackPanel Grid.Row="1" VerticalAlignment="Center" HorizontalAlignment="Center">
          <Grid Width="80" Height="80" HorizontalAlignment="Center" Margin="0,0,0,12">
            <Ellipse Fill="#00A8FF" Opacity="0.45" IsHitTestVisible="False">
              <Ellipse.Effect>
                <BlurEffect Radius="22"/>
              </Ellipse.Effect>
            </Ellipse>
            <Image x:Name="LogoImage" Width="80" Height="80" RenderOptions.BitmapScalingMode="HighQuality" RenderTransformOrigin="0.5,0.5">
              <Image.RenderTransform>
                <ScaleTransform x:Name="LogoScale" ScaleX="1" ScaleY="1"/>
              </Image.RenderTransform>
              <Image.Effect>
                <DropShadowEffect Color="#00A8FF" BlurRadius="16" ShadowDepth="0" Opacity="0.55"/>
              </Image.Effect>
              <Image.Triggers>
                <EventTrigger RoutedEvent="Loaded">
                  <BeginStoryboard>
                    <Storyboard RepeatBehavior="Forever">
                      <DoubleAnimationUsingKeyFrames Storyboard.TargetName="LogoScale" Storyboard.TargetProperty="ScaleX" Duration="0:0:5.4">
                        <EasingDoubleKeyFrame KeyTime="0:0:0.0" Value="1"/>
                        <EasingDoubleKeyFrame KeyTime="0:0:1.35" Value="0">
                          <EasingDoubleKeyFrame.EasingFunction>
                            <SineEase EasingMode="EaseIn"/>
                          </EasingDoubleKeyFrame.EasingFunction>
                        </EasingDoubleKeyFrame>
                        <EasingDoubleKeyFrame KeyTime="0:0:2.7" Value="-1">
                          <EasingDoubleKeyFrame.EasingFunction>
                            <SineEase EasingMode="EaseOut"/>
                          </EasingDoubleKeyFrame.EasingFunction>
                        </EasingDoubleKeyFrame>
                        <EasingDoubleKeyFrame KeyTime="0:0:4.05" Value="0">
                          <EasingDoubleKeyFrame.EasingFunction>
                            <SineEase EasingMode="EaseIn"/>
                          </EasingDoubleKeyFrame.EasingFunction>
                        </EasingDoubleKeyFrame>
                        <EasingDoubleKeyFrame KeyTime="0:0:5.4" Value="1">
                          <EasingDoubleKeyFrame.EasingFunction>
                            <SineEase EasingMode="EaseOut"/>
                          </EasingDoubleKeyFrame.EasingFunction>
                        </EasingDoubleKeyFrame>
                      </DoubleAnimationUsingKeyFrames>
                    </Storyboard>
                  </BeginStoryboard>
                </EventTrigger>
              </Image.Triggers>
            </Image>
          </Grid>

          <!-- Logo alloM@il original (letras brancas), o mesmo da abertura do app -->
          <Image x:Name="WordmarkImage" Height="65" HorizontalAlignment="Center" RenderOptions.BitmapScalingMode="HighQuality"/>
          <!-- Reserva, se o arquivo do logo nao estiver disponivel -->
          <TextBlock x:Name="BrandText" Text="alloM@il" Visibility="Collapsed"
                     FontFamily="Segoe UI Light, Segoe UI" FontSize="34" FontWeight="Light"
                     Foreground="#FFFFFF" HorizontalAlignment="Center" TextAlignment="Center"/>

          <StackPanel Orientation="Horizontal" HorizontalAlignment="Center" Margin="0,8,0,0">
            <TextBlock Text="&#193;gil" FontFamily="Segoe UI" FontSize="12" Foreground="#E2E8F0" VerticalAlignment="Center"/>
            <Ellipse Width="6" Height="6" Fill="#00A8FF" Margin="10,1,10,0" VerticalAlignment="Center">
              <Ellipse.Effect>
                <DropShadowEffect Color="#00A8FF" BlurRadius="8" ShadowDepth="0" Opacity="0.95"/>
              </Ellipse.Effect>
            </Ellipse>
            <TextBlock Text="Seguro" FontFamily="Segoe UI" FontSize="12" Foreground="#E2E8F0" VerticalAlignment="Center"/>
            <Ellipse Width="6" Height="6" Fill="#00A8FF" Margin="10,1,10,0" VerticalAlignment="Center">
              <Ellipse.Effect>
                <DropShadowEffect Color="#00A8FF" BlurRadius="8" ShadowDepth="0" Opacity="0.95"/>
              </Ellipse.Effect>
            </Ellipse>
            <TextBlock Text="Conectado" FontFamily="Segoe UI" FontSize="12" Foreground="#E2E8F0" VerticalAlignment="Center"/>
          </StackPanel>

          <TextBlock x:Name="TitleText"
                     Text="$headingText"
                     FontFamily="Segoe UI"
                     FontSize="13"
                     FontWeight="Medium"
                     Foreground="#F2BAE6FD"
                     HorizontalAlignment="Center"
                     TextAlignment="Center"
                     TextWrapping="Wrap"
                     MaxWidth="440"
                     Margin="0,18,0,0"/>
        </StackPanel>

        <!-- Base: barra de progresso fina (como na abertura) e a porcentagem -->
        <Grid Grid.Row="2" Width="372" HorizontalAlignment="Center" Margin="26,0,0,30">
          <Grid.ColumnDefinitions>
            <ColumnDefinition Width="320"/>
            <ColumnDefinition Width="52"/>
          </Grid.ColumnDefinitions>
          <Border x:Name="ProgressTrack" Grid.Column="0" Height="4" CornerRadius="2" Background="#E61E293B" ClipToBounds="True">
            <Border x:Name="ProgressFill" Width="6" Height="4" CornerRadius="2" HorizontalAlignment="Left">
              <Border.Background>
                <LinearGradientBrush StartPoint="0,0.5" EndPoint="1,0.5">
                  <GradientStop Color="#0284C7" Offset="0"/>
                  <GradientStop Color="#00A8FF" Offset="0.5"/>
                  <GradientStop Color="#38BDF8" Offset="1"/>
                </LinearGradientBrush>
              </Border.Background>
            </Border>
          </Border>
          <TextBlock Grid.Column="1" x:Name="PercentText" Text="0%" FontFamily="Segoe UI" FontSize="10.5" Foreground="#94A3B8" HorizontalAlignment="Right" VerticalAlignment="Center"/>
        </Grid>

        <!-- Cancelar: so na instalacao nova (na atualizacao fica escondido), discreto no canto -->
        <Button x:Name="CancelButton" Grid.Row="2" Content="Cancelar" HorizontalAlignment="Right" VerticalAlignment="Bottom"
                Margin="0,0,14,10" FontFamily="Segoe UI" FontSize="11" Foreground="#94A3B8" Cursor="Hand">
          <Button.Template>
            <ControlTemplate TargetType="Button">
              <Border x:Name="BtnBorder" Background="Transparent" Padding="6,2" CornerRadius="4">
                <ContentPresenter HorizontalAlignment="Center" VerticalAlignment="Center"/>
              </Border>
              <ControlTemplate.Triggers>
                <Trigger Property="IsMouseOver" Value="True">
                  <Setter TargetName="BtnBorder" Property="Background" Value="#1AFFFFFF"/>
                </Trigger>
              </ControlTemplate.Triggers>
            </ControlTemplate>
          </Button.Template>
        </Button>
      </Grid>
    </Border>
  </Grid>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader ([xml]$xaml)
$window = [Windows.Markup.XamlReader]::Load($reader)

$logoImage = $window.FindName("LogoImage")
$progressTrack = $window.FindName("ProgressTrack")
$progressFill = $window.FindName("ProgressFill")
$percentText = $window.FindName("PercentText")
$cancelButton = $window.FindName("CancelButton")

if ($LogoPath -and (Test-Path -LiteralPath $LogoPath)) {
  $bmp = New-Object System.Windows.Media.Imaging.BitmapImage
  $bmp.BeginInit()
  $bmp.UriSource = New-Object System.Uri($LogoPath)
  $bmp.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
  $bmp.EndInit()
  $logoImage.Source = $bmp
}

# Logo alloM@il (o mesmo da abertura do app); sem o arquivo, mostra o nome em texto
$wordmarkImage = $window.FindName("WordmarkImage")
$brandText = $window.FindName("BrandText")
$wordmarkPath = if ($PluginsDir) { Join-Path $PluginsDir "installer-wordmark.png" } else { "" }
if ($wordmarkPath -and (Test-Path -LiteralPath $wordmarkPath)) {
  $wm = New-Object System.Windows.Media.Imaging.BitmapImage
  $wm.BeginInit()
  $wm.UriSource = New-Object System.Uri($wordmarkPath)
  $wm.CacheOption = [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad
  $wm.EndInit()
  $wordmarkImage.Source = $wm
} else {
  $wordmarkImage.Visibility = [System.Windows.Visibility]::Collapsed
  $brandText.Visibility = [System.Windows.Visibility]::Visible
}
if (-not $versionText) { $window.FindName("VersionPanel").Visibility = [System.Windows.Visibility]::Collapsed }

$window.Add_MouseLeftButtonDown({
  try { $window.DragMove() } catch {}
})

# Na atualização não há "Cancelar": interromper a cópia dos arquivos deixaria o app incompleto
if ($IsUpdate -eq 1) { $cancelButton.Visibility = [System.Windows.Visibility]::Collapsed }

$cancelButton.Add_Click({
  if ($NsisPid -gt 0) {
    try { Stop-Process -Id $NsisPid -Force -ErrorAction SilentlyContinue } catch {}
  }
  $window.Close()
})

$doneFlag = if ($PluginsDir) { Join-Path $PluginsDir "done.flag" } else { "" }
$uiClosedFlag = if ($PluginsDir) { Join-Path $PluginsDir "ui-closed.flag" } else { "" }
$extractDir = if ($PluginsDir) { Join-Path $PluginsDir "7z-out" } else { "" }

[double]$estimatedTotalBytes = 210 * 1024 * 1024
if ($TotalKB -gt 0) {
  $estimatedTotalBytes = [double]($TotalKB * 1024)
} elseif ($PluginsDir) {
  $pkg = Get-ChildItem -LiteralPath $PluginsDir -Filter "app-*.7z" -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($pkg -and $pkg.Length -gt 0) {
    $estimatedTotalBytes = [Math]::Max($pkg.Length * 2.8, 120 * 1024 * 1024)
  }
}

$script:currentPct = 2.0
$script:finishing = $false
$script:finishTicks = 0

$timer = New-Object System.Windows.Threading.DispatcherTimer
$timer.Interval = [TimeSpan]::FromMilliseconds(100)
$timer.Add_Tick({
  if ($NsisPid -gt 0) {
    $p = Get-Process -Id $NsisPid -ErrorAction SilentlyContinue
    if (-not $p) {
      $timer.Stop()
      $window.Close()
      return
    }
  }

  $hasDialog = Sync-NsisWindows
  if ($hasDialog) {
    if ($window.Topmost) { $window.Topmost = $false }
  }

  if ($doneFlag -and (Test-Path -LiteralPath $doneFlag)) {
    $script:finishing = $true
  }

  $trackWidth = $progressTrack.ActualWidth
  if ($trackWidth -le 0) { $trackWidth = 320 }

  if ($script:finishing) {
    if ($script:currentPct -lt 100.0) {
      $script:currentPct = [Math]::Min(100.0, $script:currentPct + 3.2)
    } else {
      $script:finishTicks++
    }
    $pctInt = [int][Math]::Round($script:currentPct)
    $progressFill.Width = [Math]::Max(6.0, $trackWidth * ($script:currentPct / 100.0))
    $percentText.Text = "$pctInt%"
    if ($script:finishTicks -ge 6) {
      $timer.Stop()
      if ($uiClosedFlag) {
        try { Set-Content -LiteralPath $uiClosedFlag -Value "closed" -ErrorAction SilentlyContinue } catch {}
      }
      $window.Close()
    }
    return
  }

  # Se há um MessageBox aberto (ex: app rodando), pausa o avanço
  if ($hasDialog) { return }

  $bytesExtract = Get-DirBytes $extractDir
  $bytesInst = Get-DirBytes $InstDir
  $measuredBytes = [Math]::Max($bytesExtract, $bytesInst)

  if ($measuredBytes -gt $estimatedTotalBytes * 0.94) {
    $estimatedTotalBytes = $measuredBytes * 1.08
  }

  if ($measuredBytes -gt 0) {
    $targetPct = [Math]::Min(96.0, [Math]::Max(8.0, ($measuredBytes / $estimatedTotalBytes) * 100.0))
    if ($targetPct -gt $script:currentPct) {
      # Avanço suave e controlado (~1.0% por tick = ~9-10s mínimos para sensação de instalação completa)
      $step = [Math]::Min(1.1, ($targetPct - $script:currentPct) * 0.14)
      if ($step -lt 0.25) { $step = 0.25 }
      $script:currentPct = [Math]::Min($targetPct, $script:currentPct + $step)
    }
  } else {
    if ($script:currentPct -lt 16.0) {
      $script:currentPct += 0.35
    }
  }

  $pctInt = [Math]::Min(96, [Math]::Max(1, [int][Math]::Round($script:currentPct)))
  $progressFill.Width = [Math]::Max(6.0, ($trackWidth * ($script:currentPct / 100.0)))
  $percentText.Text = "$pctInt%"
})

$window.Add_ContentRendered({
  [void](Sync-NsisWindows)
  $timer.Start()
})

[void]$window.ShowDialog()
