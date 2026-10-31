// macOS WKWebView/file-URL smoke test, with a nonpersistent store and synthetic bridge.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
static int exitStatus=1;
@interface Smoke : NSObject<WKScriptMessageHandlerWithReply,WKNavigationDelegate>
@property NSWindow *window;
@property WKWebView *web;
@property NSDictionary *snapshot;
@property NSMutableDictionary *settings;
@property NSString *seed;
@property BOOL finished;
@end
@implementation Smoke
- (void)finish:(NSDictionary *)result {
 if(self.finished)return;self.finished=YES;exitStatus=[result[@"ok"]boolValue]?0:1;
 NSData *json=[NSJSONSerialization dataWithJSONObject:result options:NSJSONWritingSortedKeys error:nil];
 printf("%s\n",[[[NSString alloc]initWithData:json encoding:NSUTF8StringEncoding]UTF8String]);
 [NSApp stop:nil];NSEvent *event=[NSEvent otherEventWithType:NSEventTypeApplicationDefined location:NSZeroPoint modifierFlags:0 timestamp:0 windowNumber:0 context:nil subtype:0 data1:0 data2:0];[NSApp postEvent:event atStart:NO];
}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id,NSString *))reply {
 NSDictionary *request=message.body,*args=request[@"args"]?:@{};NSString *method=request[@"method"];id value=NSNull.null;
 if([method isEqual:@"test.report"]){[self finish:args];reply(@{@"id":request[@"id"],@"result":@YES},nil);return;}
 if([method isEqual:@"test.progress"]){printf("WK progress: %s\n",[args.description UTF8String]);fflush(stdout);reply(@{@"id":request[@"id"],@"result":@YES},nil);return;}
 if([method isEqual:@"snapshot"]||[method isEqual:@"sync.merge"])value=self.snapshot;
 else if([method isEqual:@"settings.get"])value=self.settings[args[@"key"]]?:NSNull.null;
 else if([method isEqual:@"settings.set"]){self.settings[args[@"key"]]=args[@"value"]?:NSNull.null;value=@YES;}
 else if([method isEqual:@"sync.pending"])value=@[];
 else if([method isEqual:@"metadata"])value=@{@"version":@"0.9.23",@"pendingCount":@0,@"dataDirectory":@"Synthetic WK fixture"};
 else if([method isEqual:@"google.status"])value=@{@"mode":@"ical",@"configured":@NO,@"connected":@NO,@"connecting":@NO,@"lastError":@"",@"oauth":@{@"configured":@NO,@"connected":@NO,@"connecting":@NO,@"lastError":@""}};
 else if([method isEqual:@"google.calendars"]||[method isEqual:@"google.events"])value=@{@"items":@[]};
 else if([method isEqual:@"ui.zoom.get"])value=@1;
 else {reply(@{@"id":request[@"id"],@"error":[@"Unexpected synthetic request: " stringByAppendingString:method?:@"unknown"]},nil);return;}
 reply(@{@"id":request[@"id"],@"result":value},nil);
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)navigation {
 printf("WK navigation finished\n");fflush(stdout);
 NSString *script=
 @"(async()=>{const progress=stage=>window.webkit.messageHandlers.slate.postMessage({id:99990,method:'test.progress',args:{stage}});await progress('script started');const wait=async(fn)=>{for(let i=0;i<400;i++){const v=fn();if(v)return v;await new Promise(r=>setTimeout(r,50));}throw Error('WK condition timed out');};"
 "const button=name=>[...document.querySelectorAll('button')].find(e=>e.getAttribute('aria-label')===name);"
 "(await wait(()=>[...document.querySelectorAll('.sidebar nav button')].find(e=>e.textContent.includes('수집함')))).click();"
 "(await wait(()=>button('WK PDF Fixture 자세히'))).click();"
 "(await wait(()=>button('two-pages.pdf 미리보기'))).click();"
 "await wait(()=>document.querySelector('.pdf-preview-stage'));"
 "await progress({stage:'PDF preview opened',bounds:document.querySelector('.pdf-preview-stage').getBoundingClientRect().toJSON(),toolbar:document.querySelector('.pdf-preview-toolbar').textContent,workerErrors:window.wkWorkerErrors});"
 "await wait(()=>{const error=document.querySelector('.pdf-preview-stage [role=alert]');if(error)throw Error(error.textContent+' '+JSON.stringify(window.wkWorkerErrors));return document.querySelector('.pdf-preview-paper[data-page=\"1\"] canvas');});"
 "const text=document.querySelector('.textLayer').textContent;if(!text.includes('PAGE ONE')||!text.includes('한글 PDF 미리보기'))throw Error('WK PDF text mismatch');"
 "const canvas=document.querySelector('.pdf-preview-paper canvas'),pixel=[...canvas.getContext('2d').getImageData(Math.floor(canvas.width*150/612),Math.floor(canvas.height*(792-190)/792),1,1).data];if(!(pixel[0]>150&&pixel[1]<80&&pixel[2]<80))throw Error('WK PDF pixel mismatch '+pixel);"
 "button('다음 페이지').click();await wait(()=>document.querySelector('.pdf-preview-paper[data-page=\"2\"] canvas'));if(!document.querySelector('.textLayer').textContent.includes('PAGE TWO'))throw Error('WK next page mismatch');"
 "button('PDF 미리보기 닫기').click();await wait(()=>!document.querySelector('.attachment-preview'));(await wait(()=>button('jpx.pdf 미리보기'))).click();await wait(()=>document.querySelector('.pdf-preview-paper[data-page=\"1\"] canvas'));"
 "const jpx=document.querySelector('.pdf-preview-paper canvas'),blue=[...jpx.getContext('2d').getImageData(Math.floor(jpx.width/2),Math.floor(jpx.height/2),1,1).data];if(!(blue[2]>150&&blue[0]<80))throw Error('WK local WASM codec mismatch '+blue);"
 "await window.webkit.messageHandlers.slate.postMessage({id:99991,method:'test.report',args:{ok:true,engine:'macOS WKWebView file URL',checks:['Korean/English PDF text','canvas pixels','page navigation','inline worker','local JPEG2000 codec fallback under packaged CSP'],externalAccounts:false}});"
 "})().catch(error=>window.webkit.messageHandlers.slate.postMessage({id:99992,method:'test.report',args:{ok:false,error:String(error)}}));";
 [web evaluateJavaScript:[script stringByAppendingString:@";void 0;"] completionHandler:^(id value,NSError *error){if(error)[self finish:@{@"ok":@NO,@"error":error.localizedDescription}];}];
}
@end
int main(int argc,const char *argv[]){@autoreleasepool{
 if(argc!=4){fprintf(stderr,"usage: wk-pdf-smoke web-root two-pages.pdf jpx.pdf\n");return 2;}
 NSApplication *app=NSApplication.sharedApplication;[app setActivationPolicy:NSApplicationActivationPolicyProhibited];
 Smoke *smoke=[Smoke new];smoke.settings=[NSMutableDictionary new];
 NSString *stamp=@"2026-10-17T00:00:00Z";
 NSDictionary *category=@{@"id":@"inbox",@"name":@"수집함",@"sortKey":@"a",@"createdAt":stamp,@"updatedAt":stamp,@"deletedAt":NSNull.null};
 NSDictionary *task=@{@"id":@"wk-pdf-task",@"title":@"WK PDF Fixture",@"categoryId":@"inbox",@"sectionId":NSNull.null,@"notes":@"Synthetic PDF smoke fixture",@"sortKey":@"a",@"scheduledDate":NSNull.null,@"scheduledStartMinute":NSNull.null,@"scheduledEndMinute":NSNull.null,@"deadlineDate":NSNull.null,@"ddayEnabled":@NO,@"completedAt":NSNull.null,@"deletedAt":NSNull.null,@"createdAt":stamp,@"updatedAt":stamp};
 smoke.snapshot=@{@"categories":@[category],@"sections":@[],@"tasks":@[task]};
 NSMutableArray *attachments=[NSMutableArray new];
 for(int i=2;i<=3;i++){NSData *data=[NSData dataWithContentsOfFile:[NSString stringWithUTF8String:argv[i]]];if(!data)return 2;NSString *name=i==2?@"two-pages.pdf":@"jpx.pdf";[attachments addObject:@{@"id":name,@"taskId":@"wk-pdf-task",@"name":name,@"mime":@"application/pdf",@"size":@(data.length),@"createdAt":stamp,@"data":[@"data:application/pdf;base64," stringByAppendingString:[data base64EncodedStringWithOptions:0]]}];}
 NSData *json=[NSJSONSerialization dataWithJSONObject:attachments options:0 error:nil];NSString *encoded=[json base64EncodedStringWithOptions:0];
 NSString *seed=[NSString stringWithFormat:@"localStorage.setItem('slate.attachments.v1',new TextDecoder().decode(Uint8Array.from(atob('%@'),c=>c.charCodeAt(0))));",encoded];
 seed=[seed stringByAppendingString:@"window.wkWorkerErrors=[];const OriginalWorker=window.Worker;function FixtureWorker(...args){try{const worker=new OriginalWorker(...args);worker.addEventListener('error',e=>window.wkWorkerErrors.push(e.message));return worker;}catch(error){window.wkWorkerErrors.push(String(error));throw error;}}FixtureWorker.prototype=OriginalWorker.prototype;window.Worker=FixtureWorker;"];
 // An offscreen window suppresses display frames/initial observer delivery. Supply
 // deterministic scheduling only in this fixture, not in the production app.
 seed=[seed stringByAppendingString:@"window.requestAnimationFrame=callback=>setTimeout(()=>callback(performance.now()),16);window.cancelAnimationFrame=clearTimeout;const OriginalResizeObserver=window.ResizeObserver;window.ResizeObserver=class extends OriginalResizeObserver{constructor(callback){super(callback);this.fixtureCallback=callback;}observe(target,options){super.observe(target,options);this.fixtureCallback([{target,contentRect:target.getBoundingClientRect()}],this);}};"];
 WKWebViewConfiguration *configuration=[WKWebViewConfiguration new];configuration.websiteDataStore=WKWebsiteDataStore.nonPersistentDataStore;
 [configuration.userContentController addScriptMessageHandlerWithReply:smoke contentWorld:WKContentWorld.pageWorld name:@"slate"];
 [configuration.userContentController addUserScript:[[WKUserScript alloc]initWithSource:seed injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
 smoke.window=[[NSWindow alloc]initWithContentRect:NSMakeRect(-12000,-12000,1342,850) styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];
 smoke.web=[[WKWebView alloc]initWithFrame:NSMakeRect(0,0,1342,850) configuration:configuration];smoke.window.contentView=smoke.web;smoke.web.navigationDelegate=smoke;[smoke.window orderBack:nil];
 NSURL *root=[NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]] isDirectory:YES];[smoke.web loadFileURL:[root URLByAppendingPathComponent:@"index.html"] allowingReadAccessToURL:root];
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,45*NSEC_PER_SEC),dispatch_get_main_queue(),^{[smoke finish:@{@"ok":@NO,@"error":@"WK smoke timeout"}];});
 [app run];return exitStatus;
}}
