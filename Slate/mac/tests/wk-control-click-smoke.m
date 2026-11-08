// Nonpersistent, offscreen WKWebView. No user profile, account or task writes.
#define main SlatePdfFixtureEntry
#import "wk-pdf-smoke.m"
#undef main
@interface ControlClickSmoke : Smoke
@end
@implementation ControlClickSmoke
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id,NSString *))reply {
 if([message.body[@"method"]isEqual:@"mutation"]){[self finish:@{@"ok":@NO,@"error":@"Control-click unexpectedly mutated a task"}];reply(nil,@"Unexpected write");return;}
 if([message.body[@"method"]isEqual:@"test.delay"]){dispatch_after(dispatch_time(DISPATCH_TIME_NOW,100*NSEC_PER_MSEC),dispatch_get_main_queue(),^{reply(@{@"id":message.body[@"id"],@"result":@YES},nil);});return;}
 [super userContentController:controller didReceiveScriptMessage:message replyHandler:reply];
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
 printf("WK Control-click navigation finished\n");fflush(stdout);
 NSString *script=@"(async()=>{"
 "const pause=()=>window.webkit.messageHandlers.slate.postMessage({id:99989,method:'test.delay',args:{}});const progress=stage=>window.webkit.messageHandlers.slate.postMessage({id:99990,method:'test.progress',args:{stage}});await progress('started');const wait=async fn=>{for(const deadline=Date.now()+5000;Date.now()<deadline;){if(fn())return;await pause();}throw Error('WK Control-click condition timed out');};"
 "const row=()=>document.querySelector('[data-task-id=control-fixture]'),detail=()=>document.querySelector('[aria-label=\"할 일 제목 수정\"]');"
 "const event=(node,type)=>node.dispatchEvent(new MouseEvent(type,{button:0,ctrlKey:true,bubbles:true,cancelable:true}));"
 "const stable=async()=>{await wait(()=>detail());await pause();if(detail()?.value!=='Synthetic Control Fixture')throw Error('Details closed or changed after Control-click');};"
 "const close=async()=>{document.querySelector('[aria-label=\"상세 패널 닫기\"]').click();await wait(()=>!detail());};"
 "await wait(()=>document.querySelector('[data-global-action=inbox]'));document.querySelector('[data-global-action=inbox]').click();await wait(()=>row());"
 "for(const selector of [null,'.task-text>span','.check-circle','.task-important-star','.dday-pin']){"
 "await progress(selector||'row');const target=()=>selector?row().querySelector(selector):row();if(!target())throw Error('Missing fixture target '+selector);"
 "event(target(),'contextmenu');await stable();event(target(),'click');await stable();await close();"
 "event(target(),'click');await stable();event(target(),'contextmenu');await stable();await close();}"
 "await progress('double-click');event(row(),'click');event(row(),'dblclick');await stable();if(document.querySelector('[data-edit-task-id]'))throw Error('Control double-click opened inline editor');await close();"
 "await progress('right-click');row().dispatchEvent(new MouseEvent('contextmenu',{button:2,bubbles:true,cancelable:true}));await stable();await close();"
 "await progress('keyboard');row().dispatchEvent(new KeyboardEvent('keydown',{key:'F10',shiftKey:true,bubbles:true,cancelable:true}));await stable();await close();"
 "await window.webkit.messageHandlers.slate.postMessage({id:99991,method:'test.report',args:{ok:true,engine:'macOS WKWebView file URL',checks:['contextmenu then Control-click remains open','Control-click then contextmenu remains open','completion/star/D-Day controls do not write','Control double-click does not inline edit','right-click and keyboard context still open details'],userData:false}});"
 "})().catch(error=>window.webkit.messageHandlers.slate.postMessage({id:99992,method:'test.report',args:{ok:false,error:String(error)}}));void 0;";
 [web evaluateJavaScript:script completionHandler:^(id result,NSError *error){if(error)[self finish:@{@"ok":@NO,@"error":error.localizedDescription}];}];
}
@end
int main(int argc,const char *argv[]){@autoreleasepool{
 if(argc!=2)return 2;NSApplication *app=NSApplication.sharedApplication;[app setActivationPolicy:NSApplicationActivationPolicyProhibited];
 ControlClickSmoke *smoke=[ControlClickSmoke new];smoke.settings=[NSMutableDictionary new];NSString *stamp=@"2026-11-08T00:00:00Z";
 smoke.snapshot=@{@"categories":@[@{@"id":@"inbox",@"name":@"수집함",@"sortKey":@"a",@"createdAt":stamp,@"updatedAt":stamp,@"deletedAt":NSNull.null}],@"sections":@[],@"tasks":@[@{@"id":@"control-fixture",@"title":@"Synthetic Control Fixture",@"categoryId":@"inbox",@"sectionId":NSNull.null,@"sortKey":@"a",@"notes":@"Synthetic memo",@"scheduledDate":NSNull.null,@"scheduledStartMinute":NSNull.null,@"scheduledEndMinute":NSNull.null,@"deadlineDate":@"2026-11-09",@"ddayEnabled":@YES,@"completedAt":NSNull.null,@"createdAt":stamp,@"updatedAt":stamp,@"deletedAt":NSNull.null}]};
 WKWebViewConfiguration *configuration=[WKWebViewConfiguration new];configuration.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
 [configuration.userContentController addScriptMessageHandlerWithReply:smoke contentWorld:WKContentWorld.pageWorld name:@"slate"];
 [configuration.userContentController addUserScript:[[WKUserScript alloc]initWithSource:@"window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),16);window.cancelAnimationFrame=clearTimeout;" injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
 smoke.window=[[NSWindow alloc]initWithContentRect:NSMakeRect(-12000,-12000,1342,850) styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
 smoke.web=[[WKWebView alloc]initWithFrame:NSMakeRect(0,0,1342,850) configuration:configuration];smoke.window.contentView=smoke.web;smoke.web.navigationDelegate=smoke;[smoke.window orderBack:nil];
 NSURL *root=[NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]] isDirectory:YES];[smoke.web loadFileURL:[root URLByAppendingPathComponent:@"index.html"] allowingReadAccessToURL:root];
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,90*NSEC_PER_SEC),dispatch_get_main_queue(),^{[smoke finish:@{@"ok":@NO,@"error":@"WK Control-click smoke timeout"}];});[app run];return exitStatus;
}}
