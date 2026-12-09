using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Slate {
    internal static class Program {
        [DllImport("Shcore.dll")] private static extern int SetProcessDpiAwareness(int awareness);
        [STAThread] private static int Main(string[] args) {
            try {
                Repository.CheckPath(AppDomain.CurrentDomain.BaseDirectory);
                if(args.Length>0 && args[0]=="--self-test") {
                    string target=args.Length>1?args[1]:Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"self-tests","run-"+DateTime.UtcNow.ToString("yyyyMMdd-HHmmss")+"-"+Guid.NewGuid().ToString("N").Substring(0,8));
                    return SelfTest.Run(target);
                }
                try { SetProcessDpiAwareness(2); } catch(EntryPointNotFoundException) {} catch(DllNotFoundException) {}
                Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
                string dataDirectory=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"Slate-data");
                string smokeDirectory=null;
                bool uiTest=args.Length>0 && args[0]=="--ui-test";
                if(args.Length>0 && (args[0]=="--smoke-test" || uiTest)) {
                    string testDirectory=args.Length>1?args[1]:Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"ui-tests","run-"+Guid.NewGuid().ToString("N"));
                    Repository.CheckPath(testDirectory); Directory.CreateDirectory(testDirectory); dataDirectory=Path.Combine(testDirectory,"data");
                    if(!uiTest) smokeDirectory=testDirectory;
                }
                using(var repo=new Repository(dataDirectory)) {
                    var window=new MainWindow(repo,smokeDirectory,uiTest); Application.Run(window);
                    if(smokeDirectory!=null && !window.SmokePassed) return 1;
                }
                return 0;
            } catch(Exception ex) {
                if(args.Length>1 && args[0]=="--ui-test") {
                    try { Repository.CheckPath(args[1]); File.WriteAllText(Path.Combine(args[1],"startup-error-"+Guid.NewGuid().ToString("N")+".txt"),ex.ToString()); } catch {}
                    return 1;
                }
                MessageBox.Show("Slate를 시작할 수 없습니다.\n\n"+ex.Message+"\n\n압축을 C: 또는 D: 드라이브의 쓰기 가능한 일반 폴더에 풀고 다시 실행하세요.","Slate",MessageBoxButtons.OK,MessageBoxIcon.Error);
                return 1;
            }
        }
    }

    internal sealed class MainWindow : Form {
        private const string AppOrigin="https://slate.local";
        private readonly Repository repo;
        private readonly GoogleConnection google;
        private readonly WebView2 browser;
        private readonly Label loading;
        private readonly string smokeDirectory;
        private readonly bool uiTest;
        private Timer smokeTimer;
        private Timer closeTimer;
        internal bool SmokePassed;
        private bool closing;
        private bool ready;
        private bool closePending;
        private bool closeApproved;
        internal MainWindow(Repository repository,string smokeOutput,bool uiTesting) {
            repo=repository; google=new GoogleConnection(repo); smokeDirectory=smokeOutput; uiTest=uiTesting; Text="Slate · 생각을 가볍게, 하루를 선명하게"; Width=1360; Height=900;
            MinimumSize=new Size(900,620); StartPosition=FormStartPosition.CenterScreen; BackColor=Color.FromArgb(246,247,251);
            using(Stream icon=Assembly.GetExecutingAssembly().GetManifestResourceStream("Slate.Icon")) { if(icon!=null) Icon=new Icon(icon); }
            loading=new Label { Text="Slate를 여는 중…",Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleCenter,Font=new Font("Malgun Gothic",13) };
            browser=new WebView2 {Dock=DockStyle.Fill,DefaultBackgroundColor=BackColor}; Controls.Add(loading); Controls.Add(browser); loading.BringToFront();
            Shown+=async delegate { await Initialize(); };
            FormClosing+=OnClosing;
            if(smokeDirectory!=null) { ShowInTaskbar=false; WindowState=FormWindowState.Minimized; smokeTimer=new Timer {Interval=25000}; smokeTimer.Tick+=delegate { FinishSmoke(false,new {error="WebView smoke test timed out"}); }; smokeTimer.Start(); }
            if(uiTest) { ShowInTaskbar=false; WindowState=FormWindowState.Normal; StartPosition=FormStartPosition.Manual; Location=new Point(-16000,-16000); }
        }
        private async Task Initialize() {
            try {
                string profile=Path.Combine(repo.DataDirectory,"webview"); Repository.CheckPath(profile);
                var options=new CoreWebView2EnvironmentOptions();
                if(uiTest) options.AdditionalBrowserArguments="--remote-debugging-port=19371 --remote-debugging-address=127.0.0.1";
                var environment=await CoreWebView2Environment.CreateAsync(null,profile,options);
                if(closing) return;
                await browser.EnsureCoreWebView2Async(environment);
                CoreWebView2 core=browser.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.AreDevToolsEnabled=uiTest;
                core.Settings.AreBrowserAcceleratorKeysEnabled=false;
                core.Settings.IsStatusBarEnabled=false;
                core.Settings.IsPasswordAutosaveEnabled=false;
                core.Settings.IsGeneralAutofillEnabled=false;
                core.Settings.IsWebMessageEnabled=true;
                core.Settings.IsZoomControlEnabled=false;
                double savedZoom;
                var zoomRaw=repo.Call("settings.get",new Dictionary<string,object>{{"key","ui.zoom"}}) as string;
                if(Double.TryParse(zoomRaw,System.Globalization.NumberStyles.Float,System.Globalization.CultureInfo.InvariantCulture,out savedZoom)&&savedZoom>=0.5&&savedZoom<=2.0)browser.ZoomFactor=savedZoom;
                core.NavigationStarting+=delegate(object sender,CoreWebView2NavigationStartingEventArgs e) { if(!IsAppUrl(e.Uri)) e.Cancel=true; };
                core.NewWindowRequested+=delegate(object sender,CoreWebView2NewWindowRequestedEventArgs e) { e.Handled=true; };
                core.DownloadStarting+=delegate(object sender,CoreWebView2DownloadStartingEventArgs e) { e.Cancel=true; };
                core.PermissionRequested+=delegate(object sender,CoreWebView2PermissionRequestedEventArgs e) { e.State=CoreWebView2PermissionState.Deny; e.Handled=true; };
                core.AddWebResourceRequestedFilter(AppOrigin+"/*",CoreWebView2WebResourceContext.All);
                core.WebResourceRequested+=delegate(object sender,CoreWebView2WebResourceRequestedEventArgs e) { Serve(environment,e); };
                core.WebMessageReceived+=OnMessage;
                core.NavigationCompleted+=async delegate(object sender,CoreWebView2NavigationCompletedEventArgs e) {
                    ready=e.IsSuccess;
                    if(e.IsSuccess) { loading.Visible=false; browser.Focus(); }
                    else { loading.Text="화면을 열 수 없습니다: "+e.WebErrorStatus; loading.Visible=true; }
                    if(smokeDirectory!=null && e.IsSuccess) {
                        await Task.Delay(1200);
                        if(closing) return;
                        await core.ExecuteScriptAsync(@"(() => {
                          const id = 'native-smoke-snapshot';
                          window.chrome.webview.addEventListener('message', event => {
                            if (event.data.id !== id) return;
                            const result = event.data.result;
                            const root = document.getElementById('root');
                            const passed = !event.data.error && !!result && result.categories.some(c => c.id === 'inbox') && !!root && root.childElementCount > 0 && document.body.innerText.length > 30;
                            window.chrome.webview.postMessage({id:'native-smoke-result',method:'__smoke.result',args:{passed,details:{title:document.title,body:document.body.innerText.slice(0,2000),categoryCount:result ? result.categories.length : 0,rootChildren:root ? root.childElementCount : 0,error:event.data.error || null}}});
                          });
                          window.chrome.webview.postMessage({id,method:'snapshot',args:{}});
                        })();");
                    }
                };
                core.ProcessFailed+=delegate { ready=false; loading.Text="화면 프로세스가 중지되었습니다. Slate를 다시 실행하세요. 저장된 데이터는 유지됩니다."; loading.Visible=true; loading.BringToFront(); };
                core.Navigate(AppOrigin+"/index.html");
            } catch(Exception ex) {
                loading.Text="Slate 실행을 준비하지 못했습니다.\nMicrosoft Edge WebView2 Runtime 설치 여부를 확인하세요.\n\n"+ex.Message;
                loading.Visible=true; loading.BringToFront();
                if(uiTest) { File.WriteAllText(Path.Combine(repo.DataDirectory,"webview-startup-error-"+Guid.NewGuid().ToString("N")+".txt"),ex.ToString()); Close(); }
                if(smokeDirectory!=null) FinishSmoke(false,new {error=ex.ToString()});
            }
        }
        private static bool IsAppUrl(string url) { Uri uri; return Uri.TryCreate(url,UriKind.Absolute,out uri) && uri.Scheme=="https" && uri.Host=="slate.local" && uri.IsDefaultPort; }
        private static void Serve(CoreWebView2Environment environment,CoreWebView2WebResourceRequestedEventArgs e) {
            if(!IsAppUrl(e.Request.Uri)) return;
            string path=new Uri(e.Request.Uri).AbsolutePath;
            if(path=="/") path="/index.html";
            string name=path=="/index.html"?"Slate.Web.index.html":path=="/app.js"?"Slate.Web.app.js":path=="/style.css"?"Slate.Web.style.css":null;
            Stream stream=name==null?null:Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
            string contentType=path.EndsWith(".js")?"application/javascript; charset=utf-8":path.EndsWith(".css")?"text/css; charset=utf-8":"text/html; charset=utf-8";
            string headers="Content-Type: "+contentType+"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n";
            if(path=="/index.html") headers+="Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src https: wss:; font-src 'self' blob: data:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'\r\n";
            e.Response=environment.CreateWebResourceResponse(stream??new MemoryStream(Encoding.UTF8.GetBytes("Not found")),stream==null?404:200,stream==null?"Not Found":"OK",headers);
        }
        private async void OnMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
            if(closing || !IsAppUrl(e.Source)) return;
            object id=null;
            try {
                if(e.WebMessageAsJson.Length>16*1024*1024) throw new ArgumentException("요청이 너무 큽니다.");
                var message=Repository.Obj(repo.Json.DeserializeObject(e.WebMessageAsJson));
                if(!message.TryGetValue("id",out id) || (id is string && ((string)id).Length>200) || (!(id is string) && !(id is int) && !(id is long))) throw new ArgumentException("유효한 요청 ID가 필요합니다.");
                object raw; string method=message.TryGetValue("method",out raw)?raw as string:null;
                if(String.IsNullOrEmpty(method) || method.Length>100) throw new ArgumentException("메서드가 필요합니다.");
                var args=message.TryGetValue("args",out raw) && raw!=null?Repository.Obj(raw):new Dictionary<string,object>();
                object settingKey;
                if((method=="settings.get"||method=="settings.set")&&args.TryGetValue("key",out settingKey)&&((settingKey as string)=="google.tokens"||(settingKey as string)=="google.config"||(settingKey as string)=="google.ical"||(((settingKey as string)??"").StartsWith("google.ical.",StringComparison.Ordinal)||((settingKey as string)??"").StartsWith("google.sharing.",StringComparison.Ordinal))))throw new InvalidOperationException("Google 연결 보안 정보는 전용 연결 기능으로만 사용할 수 있습니다.");
                if(smokeDirectory!=null && method=="__smoke.result") { FinishSmoke(args.ContainsKey("passed") && args["passed"] is bool && (bool)args["passed"],args); return; }
                if(method=="app.closeReady") {
                    if(args.ContainsKey("saved") && args["saved"] is bool && !(bool)args["saved"]) {
                        browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,result=false}));
                        if(closePending) {
                            if(closeTimer!=null) closeTimer.Stop();
                            closePending=false;
                            MessageBox.Show(this,"변경사항을 저장하지 못해 창을 닫지 않았습니다.\n오류를 확인한 뒤 다시 시도하세요.","Slate · 저장 실패",MessageBoxButtons.OK,MessageBoxIcon.Warning);
                        }
                        return;
                    }
                    browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,result=true}));
                    if(closePending) { closeApproved=true; if(closeTimer!=null) closeTimer.Stop(); BeginInvoke(new Action(Close)); }
                    return;
                }
                if(uiTest && method=="test.close") {
                    browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,result=true}));
                    BeginInvoke(new Action(Close)); return;
                }
                if(method=="shell.openUrl") {
                    object urlValue; Uri url;
                    if(!args.TryGetValue("url",out urlValue)||!(urlValue is string)||((string)urlValue).Length>4096||!Uri.TryCreate((string)urlValue,UriKind.Absolute,out url)||(url.Scheme!="https"&&url.Scheme!="http")||String.IsNullOrEmpty(url.Host)||!String.IsNullOrEmpty(url.UserInfo)||((string)urlValue).IndexOf('\\')>=0)throw new ArgumentException("HTTP 또는 HTTPS 웹 주소만 열 수 있습니다.");
                    // Synthetic UI tests validate the same URL gate without launching another app.
                    if(!uiTest)System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(url.AbsoluteUri){UseShellExecute=true});
                    browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,result=new {openedUrl=url.AbsoluteUri}}));return;
                }
                if(method=="activity.copy") {
                    object value;if(!args.TryGetValue("text",out value)||!(value is string)||((string)value).Length>8*1024*1024||String.IsNullOrEmpty((string)value))throw new ArgumentException("Invalid activity text.");
                    if(!uiTest)Clipboard.SetText((string)value);
                    browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,result=true}));return;
                }
                if(method=="ui.zoom.get"||method=="ui.zoom.step") {
                    if(method=="ui.zoom.step") {
                        object stepValue;
                        if(!args.TryGetValue("step",out stepValue)||!(stepValue is int)||((int)stepValue < -1)||((int)stepValue > 1))throw new ArgumentException("Invalid zoom step");
                        int step=(int)stepValue;
                        double factor=step==0?1.0:Math.Max(0.5,Math.Min(2.0,Math.Round(browser.ZoomFactor+step*0.1,1)));
                        repo.Call("settings.set",new Dictionary<string,object>{{"key","ui.zoom"},{"value",factor.ToString(System.Globalization.CultureInfo.InvariantCulture)}});
                        browser.ZoomFactor=factor;
                    }
                    browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,result=browser.ZoomFactor}));return;
                }
                object result=method.StartsWith("google.",StringComparison.Ordinal)?await google.Handle(method,args):repo.Call(method,args);
                if(closing||IsDisposed||browser.IsDisposed||browser.CoreWebView2==null)return;
                browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,result=result}));
            } catch(Exception ex) {
                if(closing||IsDisposed||browser.IsDisposed||browser.CoreWebView2==null)return;
                browser.CoreWebView2.PostWebMessageAsJson(repo.Json.Serialize(new {id=id,error=ex.Message}));
            }
        }
        private void OnClosing(object sender,FormClosingEventArgs e) {
            if(closeApproved || !ready || smokeDirectory!=null || browser.CoreWebView2==null) { closing=true; return; }
            e.Cancel=true;
            if(closePending) return;
            closePending=true;
            browser.CoreWebView2.PostWebMessageAsJson("{\"event\":\"app.closing\"}");
            if(closeTimer==null) {
                closeTimer=new Timer {Interval=15000};
                closeTimer.Tick+=delegate {
                    closeTimer.Stop();
                    if(closing || closeApproved) return;
                    var choice=MessageBox.Show(this,"저장 완료 응답을 기다리고 있습니다. 계속 기다릴까요?\n\n아니요를 선택하면 창으로 돌아갑니다.","Slate · 저장 확인",MessageBoxButtons.YesNo,MessageBoxIcon.Information);
                    if(choice==DialogResult.Yes) closeTimer.Start(); else closePending=false;
                };
            }
            closeTimer.Start();
        }
        private void FinishSmoke(bool passed,object details) {
            if(closing) return;
            if(smokeTimer!=null) smokeTimer.Stop();
            SmokePassed=passed;
            File.WriteAllText(Path.Combine(smokeDirectory,"webview-smoke-test.json"),repo.Json.Serialize(new {passed=passed,details=details,completedAt=Repository.Now()}),new UTF8Encoding(false));
            BeginInvoke(new Action(Close));
        }
        protected override void Dispose(bool disposing) { if(disposing) { google.Dispose(); browser.Dispose(); if(smokeTimer!=null) smokeTimer.Dispose(); if(closeTimer!=null) closeTimer.Dispose(); } base.Dispose(disposing); }
    }
}
