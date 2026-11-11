// Offscreen, nonpersistent WebKit fixture. Never opens the user's database or credentials.
#define main SlatePdfFixtureEntry
#import "wk-pdf-smoke.m"
#undef main
@interface TaskDateSmoke : Smoke
@property NSInteger writes;
@end
@implementation TaskDateSmoke
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id,NSString *))reply {
 if([message.body[@"method"]isEqual:@"mutation"]){
  NSMutableDictionary *next=[self.snapshot mutableCopy];
  for(NSDictionary *change in message.body[@"args"][@"changes"]){NSString *entity=change[@"entity"];NSMutableArray *rows=[next[entity]mutableCopy];NSDictionary *value=change[@"value"];NSUInteger index=[rows indexOfObjectPassingTest:^BOOL(NSDictionary *row,NSUInteger i,BOOL *stop){return [row[@"id"]isEqual:value[@"id"]];}];if(index==NSNotFound)[rows addObject:value];else rows[index]=value;next[entity]=rows;}
  self.snapshot=next;self.writes++;reply(@{@"id":message.body[@"id"],@"result":next},nil);return;
 }
 [super userContentController:controller didReceiveScriptMessage:message replyHandler:reply];
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
 printf("WK date navigation finished\n");fflush(stdout);
 NSString *script=@"(async()=>{"
 "const progress=stage=>window.webkit.messageHandlers.slate.postMessage({id:99990,method:'test.progress',args:{stage}});await progress('loaded');"
 "const wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,30));}throw Error('WK date picker condition timed out');};"
 "const row=()=>document.querySelector('[data-task-id=\"wk-date-task\"]');const dialog=()=>document.querySelector('.task-date-picker');const chosen=()=>dialog()?.querySelector('[data-picker-day][tabindex=\"0\"]');"
 "const key=(name,patch={})=>(document.activeElement||window).dispatchEvent(new KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...patch}));"
 "const chord=(patch={})=>row().dispatchEvent(new KeyboardEvent('keydown',{key:'ㅊ',code:'KeyC',metaKey:true,shiftKey:true,bubbles:true,cancelable:true,...patch}));"
 "await wait(()=>document.querySelector('[data-global-action=inbox]'));document.querySelector('[data-global-action=inbox]').click();await wait(()=>row());row().click();await progress('selected row');chord();await wait(()=>chosen());await progress('opened picker');"
 "if(chosen().dataset.pickerDay!=='2026-12-31'||document.activeElement!==chosen())throw Error('Initial date/focus');key('ArrowRight');await wait(()=>chosen()?.dataset.pickerDay==='2027-01-01');key('ArrowDown');await wait(()=>chosen()?.dataset.pickerDay==='2027-01-08');key('Escape');await wait(()=>!dialog());if(document.activeElement!==row())throw Error('Focus restoration');"
 "for(const patch of [{repeat:true},{isComposing:true},{keyCode:229},{ctrlKey:true},{altKey:true}])chord(patch);await new Promise(r=>setTimeout(r,80));if(dialog())throw Error('Shortcut guard');"
 "chord();await wait(()=>chosen());key('ArrowRight');await wait(()=>chosen()?.dataset.pickerDay==='2027-01-01');key('Enter');await wait(()=>!dialog());"
 "const saved=(await window.webkit.messageHandlers.slate.postMessage({id:90001,method:'snapshot',args:{}})).result.tasks.find(t=>t.id==='wk-date-task');if(saved.scheduledDate!=='2027-01-01'||saved.deadlineDate!=='2027-02-03'||saved.notes!=='Synthetic memo'||saved.scheduledStartMinute!==600||saved.scheduledEndMinute!==630)throw Error('Saved fields');"
 "await window.webkit.messageHandlers.slate.postMessage({id:99991,method:'test.report',args:{ok:true,engine:'macOS WKWebView file URL',checks:['focused scheduled-date calendar','year and week keyboard movement','Escape restores task focus','IME/modifier/repeat guards','Enter saves scheduled date and preserves other fields'],userData:false}});"
 "})().catch(error=>window.webkit.messageHandlers.slate.postMessage({id:99992,method:'test.report',args:{ok:false,error:String(error)}}));void 0;";
 [web evaluateJavaScript:script completionHandler:^(id result,NSError *error){if(error)[self finish:@{@"ok":@NO,@"error":error.localizedDescription}];}];
}
@end
int main(int argc,const char *argv[]){@autoreleasepool{
 if(argc!=2)return 2;NSApplication *app=NSApplication.sharedApplication;[app setActivationPolicy:NSApplicationActivationPolicyProhibited];
 TaskDateSmoke *smoke=[TaskDateSmoke new];smoke.settings=[NSMutableDictionary new];NSString *stamp=@"2026-11-11T00:00:00Z";
 smoke.snapshot=@{@"categories":@[@{@"id":@"inbox",@"name":@"수집함",@"sortKey":@"~project-color-v1:slate|1",@"createdAt":stamp,@"updatedAt":stamp,@"deletedAt":NSNull.null}],@"sections":@[],@"tasks":@[@{@"id":@"wk-date-task",@"categoryId":@"inbox",@"sectionId":NSNull.null,@"title":@"Synthetic WK date task",@"notes":@"Synthetic memo",@"scheduledDate":@"2026-12-31",@"scheduledStartMinute":@600,@"scheduledEndMinute":@630,@"deadlineDate":@"2027-02-03",@"ddayEnabled":@YES,@"completedAt":NSNull.null,@"sortKey":@"a",@"createdAt":stamp,@"updatedAt":stamp,@"deletedAt":NSNull.null}]};
 WKWebViewConfiguration *configuration=[WKWebViewConfiguration new];configuration.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
 [configuration.userContentController addScriptMessageHandlerWithReply:smoke contentWorld:WKContentWorld.pageWorld name:@"slate"];
 [configuration.userContentController addUserScript:[[WKUserScript alloc]initWithSource:@"window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),16);window.cancelAnimationFrame=clearTimeout;" injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
 smoke.window=[[NSWindow alloc]initWithContentRect:NSMakeRect(-12000,-12000,1342,850) styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
 smoke.web=[[WKWebView alloc]initWithFrame:NSMakeRect(0,0,1342,850) configuration:configuration];smoke.window.contentView=smoke.web;smoke.web.navigationDelegate=smoke;[smoke.window orderBack:nil];
 NSURL *root=[NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]] isDirectory:YES];[smoke.web loadFileURL:[root URLByAppendingPathComponent:@"index.html"] allowingReadAccessToURL:root];
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,30*NSEC_PER_SEC),dispatch_get_main_queue(),^{[smoke finish:@{@"ok":@NO,@"error":@"WK date picker timeout"}];});[app run];return exitStatus;
}}
