Add-Type -AssemblyName System.Drawing

$width = 128
$height = 128
$bitmap = New-Object System.Drawing.Bitmap $width, $height
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

$red = [System.Drawing.Color]::FromArgb(231, 76, 60)
$white = [System.Drawing.Color]::White

$redBrush = New-Object System.Drawing.SolidBrush $red
$whiteBrush = New-Object System.Drawing.SolidBrush $white

# Outer circle
$graphics.FillEllipse($redBrush, 4, 4, 120, 120)

# White border
$graphics.FillEllipse($whiteBrush, 8, 8, 112, 112)

# Inner red circle
$graphics.FillEllipse($redBrush, 12, 12, 104, 104)

# Clock hands (12 and 3 position)
$pen = New-Object System.Drawing.Pen $white, 4
$pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

$graphics.DrawLine($pen, 64, 64, 64, 32)
$graphics.DrawLine($pen, 64, 64, 88, 64)

# Center dot
$graphics.FillEllipse($whiteBrush, 61, 61, 6, 6)

$bitmap.Save("$PSScriptRoot\icon.png", [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$bitmap.Dispose()

Write-Host "Icon created successfully"
