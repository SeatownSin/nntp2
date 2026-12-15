# Sets up everything nntp2 needs on Windows, for someone who may never have
# used a terminal or GitHub: git, GitHub's command-line tool and mise, with
# winget, then Node, then the npm packages, then signing in to GitHub. It says
# what each thing is, and asks before it signs in. It changes no setting of
# Windows or of PowerShell: start.cmd needs none. Safe to run again.
#
# install.cmd runs it, because PowerShell runs no script file until a setting
# is changed. It has to run in Windows PowerShell 5.1, which comes with
# Windows, so it uses nothing newer. It exits with 3 when it stops, after it
# has said why.

# Not 'Stop': Windows PowerShell 5.1 would then stop at anything a program writes to its error output.
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent $PSScriptRoot
$todo = New-Object System.Collections.Generic.List[string]
# Whether a tool is on the PATH of a new window and not of this one.
$newWindow = $false

function Have($what) { Write-Host "  ok       $what" }
function Missing($what) { Write-Host "  missing  $what" }
function Later($what) { $todo.Add($what) }
function Stop-Install($why) {
  Write-Host ''
  Write-Host $why
  exit 3
}

# Asks a question that Enter answers with yes. With nobody to ask, the answer is no.
function Ask($question) {
  if (-not [Environment]::UserInteractive -or [Console]::IsInputRedirected) { return $false }
  $answer = Read-Host "$question [Y/n]"
  return ($answer -eq '' -or $answer -match '^(y|yes)$')
}

# Whether a program is there and runs.
function Works($tool) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { return $false }
  try {
    & $tool --version *> $null
    return ($LASTEXITCODE -eq 0)
  } catch {
    return $false
  }
}

# Runs `command`, a script block, and stops when it fails. A block, because
# PowerShell takes the `--` in `mise exec -- node` out of a function's arguments.
function Run($why, [scriptblock] $command) {
  & $command
  if ($LASTEXITCODE -ne 0) { Stop-Install "$why What it says above is the reason. Then run install\install.cmd again." }
}

# A program winget installs is not on the PATH of a window that was open
# before, this one included. The PATH this window has comes first.
function Read-Path {
  $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $user = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$env:Path;$machine;$user"
}

# What each tool is called, and what winget calls it.
$tools = [ordered]@{ git = 'Git.Git'; gh = 'GitHub.cli'; mise = 'jdx.mise' }

Write-Host 'Tools'
# An earlier run may have installed a tool that this window cannot find yet.
foreach ($tool in $tools.Keys) {
  if (-not $newWindow -and -not (Works $tool)) { Read-Path; $newWindow = $true }
}
$need = @()
foreach ($tool in $tools.Keys) {
  if (Works $tool) { Have $tool } else { Missing $tool; $need += $tool }
}
if ($need.Count -gt 0) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Stop-Install ("winget, which installs programs, is not on this computer. Install these yourself, then run install\install.cmd again:`n" +
      "  git   https://git-scm.com/download/win`n" +
      "  gh    https://cli.github.com`n" +
      "  mise  https://mise.jdx.dev/installing-mise.html")
  }
  foreach ($tool in $need) {
    Write-Host "  Installing $tool with winget. This can take a few minutes."
    $id = $tools[$tool]
    & winget install --id $id --exact --silent --accept-source-agreements --accept-package-agreements
    $failed = ($LASTEXITCODE -ne 0)
    Read-Path
    # winget fails for a program that is installed already, so it is the tool that counts.
    if ($failed -and -not (Works $tool)) {
      Stop-Install "$tool was not installed. What it says above is the reason. Then run install\install.cmd again."
    }
  }
  $newWindow = $true
  foreach ($tool in $need) {
    if (-not (Works $tool)) { Stop-Install "$tool was installed but does not run. Open a new window, then run install\install.cmd again." }
  }
}

Write-Host 'Node and packages'
Set-Location $root
Run 'mise could not trust mise.toml.' { mise trust --quiet mise.toml }
Run 'mise could not install Node.' { mise install }
$node = & mise exec -- node --version
Have "Node $node"
Run 'The npm packages were not installed.' { mise exec -- npm.cmd ci --silent }
Have 'npm packages'

Write-Host 'GitHub'
& gh auth token *> $null
if ($LASTEXITCODE -eq 0) {
  Have 'signed in to GitHub'
} else {
  Write-Host ''
  Write-Host 'GitHub is a website that will hold your posts, so that people can read them. It'
  Write-Host 'is free. If you have no account, make one first at https://github.com/signup and'
  Write-Host 'come back. Your name there can be anything: it is not the name on your posts.'
  Write-Host ''
  Write-Host 'Signing in shows a code here and opens GitHub in your browser. Type the code there.'
  $signedIn = $false
  if (Ask 'Sign in to GitHub now?') {
    & gh auth login --hostname github.com --git-protocol https --web
    $signedIn = ($LASTEXITCODE -eq 0)
  }
  if ($signedIn) {
    # So that git, which publishes your posts, is signed in as well.
    & gh auth setup-git --hostname github.com
    Have 'signed in to GitHub'
  } else {
    Later 'Sign in to GitHub: run  gh auth login --git-protocol https --web'
    Later '  and then              gh auth setup-git'
  }
}

Write-Host ''
if ($todo.Count -gt 0) {
  Write-Host 'Installed. Left for you to do:'
  foreach ($item in $todo) { Write-Host "  $item" }
} else {
  Write-Host 'Ready.'
}
Write-Host ''
$window = if ($newWindow) { 'open a new window and run' } else { 'run' }
Write-Host "To start the app, double-click start.cmd in $root, or $window`:"
Write-Host "  cmd /c `"$root\start.cmd`""
Write-Host 'Then open http://localhost:4000 in your browser.'
Write-Host ''
# Not nntp2.cmd: PowerShell runs that through the command prompt, which
# changes %NAME% and stops at & in the text you give, and the text is signed.
Write-Host 'To run the nntp2 command in PowerShell, from any folder:'
# In single quotes, where PowerShell reads any quote mark twice as one.
$quoted = $root -replace "(['$([char]0x2018)$([char]0x2019)$([char]0x201A)$([char]0x201B)])", '$1$1'
Write-Host "  & (mise -C '$quoted' which node) '$quoted\src\cli.ts' <thing> <action>"
Write-Host ''
if (Ask 'Start the app now?') {
  Write-Host 'Press Ctrl-C to stop it.'
  & mise exec -- node app/server.ts
}
