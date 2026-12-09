// Nonpersistent, offscreen WKWebView fixture. No user database, Keychain or account.
#define main SlatePdfFixtureEntry
#import "wk-pdf-smoke.m"
#undef main
@interface PanelSmoke : Smoke
@end
@implementation PanelSmoke
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id,NSString *))reply {
 if([message.body[@"method"]isEqual:@"mutation"]){[self finish:@{@"ok":@NO,@"error":@"Panel shortcut unexpectedly mutated task data"}];reply(nil,@"Unexpected write");return;}
 [super userContentController:controller didReceiveScriptMessage:message replyHandler:reply];
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
 NSString *script=@"(async()=>{"
 "const wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,50));}throw Error('WK panel condition timed out');};"
 "const toggle=()=>document.querySelector('.timetable-toggle-list');const open=()=>toggle()?.getAttribute('aria-expanded')==='true';"
 "const chord=(patch={})=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'“',code:'BracketLeft',metaKey:true,bubbles:true,cancelable:true,...patch}));"
 "await wait(()=>document.querySelector('[data-global-action=timetable]'));document.querySelector('[data-global-action=timetable]').click();await wait(()=>toggle());"
 "await new Promise(r=>setTimeout(r,700));const date=document.querySelector('[aria-label=\"시간표 날짜\"]').value,scroll=document.querySelector('.timetable-scroll');scroll.scrollTop=420;const top=scroll.scrollTop;"
 "if(open())toggle().click();await wait(()=>!open());chord();await wait(()=>open());chord();await wait(()=>!open());chord();await wait(()=>open());if(scroll.scrollTop!==top||document.querySelector('[aria-label=\"시간표 날짜\"]').value!==date)throw Error('Reveal changed panel/date/scroll');"
 "toggle().click();await wait(()=>!open());const input=document.querySelector('[aria-label=\"시간표 날짜\"]');input.focus();input.dispatchEvent(new KeyboardEvent('keydown',{key:'“',code:'BracketLeft',metaKey:true,bubbles:true,cancelable:true}));await new Promise(r=>setTimeout(r,60));if(open())throw Error('Editable guard failed');input.blur();"
 "for(const patch of [{isComposing:true},{keyCode:229},{repeat:true},{ctrlKey:true},{altKey:true},{shiftKey:true}])chord(patch);await new Promise(r=>setTimeout(r,60));if(open())throw Error('Composition/modifier/repeat guard failed');"
 "document.querySelector('.sidebar-settings').click();await wait(()=>document.querySelector('.settings-dialog'));chord();await new Promise(r=>setTimeout(r,60));if(open())throw Error('Dialog guard failed');document.querySelector('.settings-dialog .dialog-heading button').click();await wait(()=>!document.querySelector('.settings-dialog'));chord();await wait(()=>open());await wait(()=>localStorage.getItem('slate.timetable.listCollapsed')==='false');"
 "await window.webkit.messageHandlers.slate.postMessage({id:99991,method:'test.report',args:{ok:true,engine:'macOS WKWebView file URL',checks:['physical Command+[ toggles the panel','date and scroll preserved','editable input protected','IME/modifier/held-repeat protected','modal dialog protected','device-local open preference persisted; no task writes'],userData:false}});"
 "})().catch(error=>window.webkit.messageHandlers.slate.postMessage({id:99992,method:'test.report',args:{ok:false,error:String(error)}}));void 0;";
 [web evaluateJavaScript:script completionHandler:^(id result,NSError *error){if(error)[self finish:@{@"ok":@NO,@"error":error.localizedDescription}];}];
}
@end
int main(int argc,const char *argv[]){@autoreleasepool{
 if(argc!=2)return 2;NSApplication *app=NSApplication.sharedApplication;[app setActivationPolicy:NSApplicationActivationPolicyProhibited];
 PanelSmoke *smoke=[PanelSmoke new];smoke.settings=[NSMutableDictionary new];NSString *stamp=@"2026-10-25T00:00:00Z";
 smoke.snapshot=@{@"categories":@[@{@"id":@"inbox",@"name":@"수집함",@"sortKey":@"~project-color-v1:slate|1",@"createdAt":stamp,@"updatedAt":stamp,@"deletedAt":NSNull.null}],@"sections":@[],@"tasks":@[]};
 WKWebViewConfiguration *configuration=[WKWebViewConfiguration new];configuration.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
 [configuration.userContentController addScriptMessageHandlerWithReply:smoke contentWorld:WKContentWorld.pageWorld name:@"slate"];
 [configuration.userContentController addUserScript:[[WKUserScript alloc]initWithSource:@"window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),16);window.cancelAnimationFrame=clearTimeout;" injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
 smoke.window=[[NSWindow alloc]initWithContentRect:NSMakeRect(-12000,-12000,1342,850) styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
 smoke.web=[[WKWebView alloc]initWithFrame:NSMakeRect(0,0,1342,850) configuration:configuration];smoke.window.contentView=smoke.web;smoke.web.navigationDelegate=smoke;[smoke.window orderBack:nil];
 NSURL *root=[NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]] isDirectory:YES];[smoke.web loadFileURL:[root URLByAppendingPathComponent:@"index.html"] allowingReadAccessToURL:root];
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,30*NSEC_PER_SEC),dispatch_get_main_queue(),^{[smoke finish:@{@"ok":@NO,@"error":@"WK panel smoke timeout"}];});[app run];return exitStatus;
}}
