# Windows WebView2 SDK

The build uses the official Microsoft.Web.WebView2 NuGet package **1.0.2903.40**.

Download https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.2903.40/microsoft.web.webview2.1.0.2903.40.nupkg and extract it into `tools/WebView2-1.0.2903.40`.

Only `lib/net462/Microsoft.Web.WebView2.Core.dll`, `lib/net462/Microsoft.Web.WebView2.WinForms.dll`, and `build/native/x64/WebView2Loader.dll` are copied to the release. The license is in the extracted package. The user's computer also needs the Microsoft Edge WebView2 Evergreen Runtime and .NET Framework 4.7.2 or later.

SQLite uses Windows' built-in `C:\Windows\System32\winsqlite3.dll`; no SQLite NuGet package is required.
