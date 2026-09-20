$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$bitmap = New-Object System.Drawing.Bitmap(128,128)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::Transparent)
$shape = New-Object System.Drawing.Drawing2D.GraphicsPath
$shape.AddArc(4,4,44,44,180,90)
$shape.AddArc(80,4,44,44,270,90)
$shape.AddArc(80,80,44,44,0,90)
$shape.AddArc(4,80,44,44,90,90)
$shape.CloseFigure()
$background = New-Object System.Drawing.Drawing2D.LinearGradientBrush ([System.Drawing.Point]::new(0,0)),([System.Drawing.Point]::new(128,128)),([System.Drawing.Color]::FromArgb(103,111,228)),([System.Drawing.Color]::FromArgb(69,78,177))
$graphics.FillPath($background,$shape)
$white = [System.Drawing.Brushes]::White
$top = [System.Drawing.Point[]]@([System.Drawing.Point]::new(37,34),[System.Drawing.Point]::new(96,34),[System.Drawing.Point]::new(83,55),[System.Drawing.Point]::new(24,55))
$bottom = [System.Drawing.Point[]]@([System.Drawing.Point]::new(45,72),[System.Drawing.Point]::new(104,72),[System.Drawing.Point]::new(91,93),[System.Drawing.Point]::new(32,93))
$graphics.FillPolygon($white,$top)
$graphics.FillPolygon($white,$bottom)
$png = New-Object System.IO.MemoryStream
$bitmap.Save($png,[System.Drawing.Imaging.ImageFormat]::Png)
$iconPath = Join-Path $PSScriptRoot 'slate.ico'
$stream = [System.IO.File]::Create($iconPath)
$writer = New-Object System.IO.BinaryWriter($stream)
$writer.Write([UInt16]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]1)
$writer.Write([Byte]128)
$writer.Write([Byte]128)
$writer.Write([Byte]0)
$writer.Write([Byte]0)
$writer.Write([UInt16]1)
$writer.Write([UInt16]32)
$writer.Write([UInt32]$png.Length)
$writer.Write([UInt32]22)
$writer.Write($png.ToArray())
$writer.Dispose()
$stream.Dispose()
$png.Dispose()
$background.Dispose()
$shape.Dispose()
$graphics.Dispose()
$bitmap.Dispose()
Write-Output $iconPath
