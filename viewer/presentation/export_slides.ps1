# Exporta audit-llm.pptx a PNG + notas del orador para la pestaña «Presentación» del visor.
#   cd viewer && npm.cmd run deck:slides
# Salida: presentation/slides/slide-NN.png y presentation/slides/slides.json
# Requiere PowerPoint (Windows). Se abre una COPIA temporal, así funciona aunque el deck esté abierto.
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$pptx = Join-Path $here "audit-llm.pptx"
$out = Join-Path $here "slides"
if (-not (Test-Path $pptx)) { throw "No existe $pptx. Ejecuta antes: npm run deck" }

$tmp = Join-Path $env:TEMP ("auditllm_deck_" + [guid]::NewGuid().ToString("N") + ".pptx")
Copy-Item $pptx $tmp
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force $out | Out-Null

$app = New-Object -ComObject PowerPoint.Application
$pres = $null
try {
  # Open(FileName, ReadOnly, Untitled, WithWindow)
  $pres = $app.Presentations.Open($tmp, -1, 0, 0)
  $slides = @()
  foreach ($s in $pres.Slides) {
    $n = $s.SlideIndex
    $file = "slide-{0:D2}.png" -f $n
    $s.Export((Join-Path $out $file), "PNG", 1600, 900)
    $title = ""
    foreach ($sh in $s.Shapes) {
      if ($sh.HasTextFrame -and $sh.TextFrame.HasText) { $title = $sh.TextFrame.TextRange.Text; break }
    }
    $notes = ""
    try {
      foreach ($sh in $s.NotesPage.Shapes) {
        if ($sh.PlaceholderFormat.Type -eq 2) { $notes = $sh.TextFrame.TextRange.Text }
      }
    } catch {}
    $slides += [ordered]@{
      n     = $n
      file  = $file
      title = ($title -replace "[\r\n\v]+", " ").Trim()
      notes = ($notes -replace "\r\n?|\v", "`n").Trim()
    }
  }
  $json = ConvertTo-Json -InputObject @($slides) -Depth 4
  [IO.File]::WriteAllText((Join-Path $out "slides.json"), $json, (New-Object Text.UTF8Encoding($false)))
  Write-Output ("OK -> {0} diapositivas en {1}" -f $slides.Count, $out)
}
finally {
  if ($pres) { $pres.Close() }
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app)
  Remove-Item $tmp -ErrorAction SilentlyContinue
}
