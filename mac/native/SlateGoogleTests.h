// Offline tests: synthetic credentials, in-memory settings, mock HTTPS and loopback.
// No actual Keychain entries, user database, browser, or Google events are used.
@interface SlateGoogleTestRepository : SlateRepository
@property(nonatomic,strong) NSMutableDictionary *values;
@property(nonatomic,assign) BOOL failSave;
@property(nonatomic,strong) dispatch_semaphore_t granted;
@end
@implementation SlateGoogleTestRepository
- (id)call:(NSString *)method arguments:(NSDictionary *)args{if(!self.values)self.values=[NSMutableDictionary dictionary];if([method isEqual:@"settings.get"])return self.values[args[@"key"]]?:NSNull.null;if([method isEqual:@"settings.set"]){if(self.failSave)@throw SlateFailure(@"Synthetic persistence failure");self.values[args[@"key"]]=args[@"value"];if(self.granted&&[GoogleString(args[@"value"])containsString:@"permissionsVersion"])dispatch_semaphore_signal(self.granted);return @YES;}@throw SlateFailure(@"Unexpected test repository call");}
@end
@interface SlateGoogleTestOAuth : SlateGoogleOAuth
@end
@implementation SlateGoogleTestOAuth
- (NSDictionary *)configuration{return GoogleObject([self loadVault][@"config"]);}
@end
static void GoogleCheck(BOOL ok,NSString *label,NSUInteger *count){if(!ok)@throw SlateFailure([@"Google offline check failed: " stringByAppendingString:label]);(*count)++;}
static BOOL GoogleFails(void (^work)(void),NSString *part){@try{work();return NO;}@catch(NSException *error){return !part.length||[error.reason containsString:part];}}
static NSDictionary *GoogleTestReply(NSInteger status,NSDictionary *body){return @{@"status":@(status),@"body":body};}
static void GoogleSeed(SlateGoogleOAuth *service,NSString *expiry){NSDictionary *config=@{@"clientId":@"fixture.apps.googleusercontent.com",@"clientSecret":@"SYNTHETIC_CLIENT_SECRET"};NSDictionary *tokens=@{@"access_token":@"SYNTHETIC_ACCESS",@"refresh_token":@"SYNTHETIC_REFRESH",@"expiresAt":expiry,@"permissionsVersion":@"events-write-v1"};[service saveVault:@{@"config":config,@"tokens":tokens}];service.needsReconnect=NO;}
static void GoogleSelfTest(void){
    __block NSUInteger checks=0;if([[SlateKeychain new]disableInteraction]!=errSecSuccess)@throw SlateFailure(@"Offline Keychain prompt policy could not be established");
    GoogleCheck([GoogleChallenge(@"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")isEqual:@"E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"],@"RFC7636 PKCE S256",&checks);
    NSString *random=GoogleRandom();GoogleCheck(random.length==43&&![random isEqual:GoogleRandom()],@"Cryptographic state/verifier",&checks);
    GoogleCheck([GoogleCallbackCode(@"GET /?state=expected&code=fixture-code HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n",@"expected")isEqual:@"fixture-code"],@"Loopback callback state and code",&checks);
    for(NSString *bad in @[@"GET /?state=wrong&code=fixture HTTP/1.1\r\n\r\n",@"GET /?state=expected&state=expected&code=fixture HTTP/1.1\r\n\r\n",@"POST /?state=expected&code=fixture HTTP/1.1\r\n\r\n",@"GET /other?state=expected&code=fixture HTTP/1.1\r\n\r\n",@"GET /?state=expected&error=access_denied HTTP/1.1\r\n\r\n"])
        GoogleCheck(GoogleFails(^{GoogleCallbackCode(bad,@"expected");},@""),@"Reject unsafe/denied callback",&checks);
    GoogleCheck(GoogleFails(^{GoogleDesktopConfig(@{@"web":@{@"client_id":@"fixture.apps.googleusercontent.com"}});},@"데스크톱"),@"Reject web OAuth JSON",&checks);
    GoogleCheck(GoogleFails(^{GoogleRange(@"2026-10-08T11:00:00+09:00",@"2026-10-08T10:00:00+09:00");},@"시간"),@"Reject reversed times",&checks);
    GoogleCheck(GoogleFails(^{GoogleRange(@"2026-10-08",@"2026-10-09");},@"시간"),@"Require time-zone-qualified dates",&checks);
    GoogleCheck(GoogleFails(^{GoogleRange(@"2026-10-08T00:00:00Z",@"2026-10-11T00:00:00Z");},@"시간"),@"Bound query/write window",&checks);
    SlateGoogleTestRepository *repo=[SlateGoogleTestRepository new];SlateGoogleOAuth *service=[[SlateGoogleTestOAuth alloc]initWithRepository:repo];
    __block NSString *mode=@"normal";
    __block int requests=0;
    service.transport=^NSDictionary *(NSURLRequest *request){
        requests++;
        NSString *url=request.URL.absoluteString;
        if([mode isEqual:@"forbidden"])return GoogleTestReply(403,@{@"error":@"SYNTHETIC_ACCESS SYNTHETIC_CLIENT_SECRET"});
        if([url isEqual:@"https://oauth2.googleapis.com/token"]){
            if([mode isEqual:@"invalid-grant"])return GoogleTestReply(400,@{@"error":@"invalid_grant"});
            return GoogleTestReply(200,@{@"access_token":@"SYNTHETIC_NEW_ACCESS",@"refresh_token":@"SYNTHETIC_NEW_REFRESH",@"expires_in":@3600,@"scope":SlateGoogleScopes});
        }
        GoogleCheck([request.HTTPMethod isEqual:@"GET"],@"Google transport reads only",&checks);
        if([url isEqual:@"https://openidconnect.googleapis.com/v1/userinfo"])return GoogleTestReply(200,@{@"email":@"fixture@example.test"});
        if([url hasSuffix:@"/colors"])return GoogleTestReply(200,@{@"event":@{@"1":@{@"background":@"#123456"}}});
        if([url containsString:@"users/me/calendarList?"]){
            GoogleCheck([url containsString:@"summaryOverride"] && [url containsString:@"backgroundColor"],@"Calendar name and color fields",&checks);
            NSMutableDictionary *body=[@{@"items":@[@{@"id":@"fixture-calendar",@"accessRole":@"owner",@"summaryOverride":@"Fixture name",@"backgroundColor":@"#123456"}]}mutableCopy];
            if([mode isEqual:@"pages"]&&![url containsString:@"pageToken="])body[@"nextPageToken"]=@"next";
            if([mode isEqual:@"page-loop"])body[@"nextPageToken"]=@"same";
            return GoogleTestReply(200,body);
        }
        if([url containsString:@"singleEvents=false"]){
            GoogleCheck(![url containsString:@"timeMin"]&&![url containsString:@"orderBy"],@"Delta query has no forbidden window",&checks);
            if([mode isEqual:@"sync-expired"])return GoogleTestReply(410,@{});
            return GoogleTestReply(200,@{@"items":@[@{@"id":@"deleted",@"status":@"cancelled"}],@"nextSyncToken":@"checkpoint"});
        }
        GoogleCheck([url containsString:@"colorId"],@"Event color field",&checks);
        return GoogleTestReply(200,@{@"items":@[@{@"id":@"fixture-event",@"colorId":@"1"}]});
    };
    GoogleCheck(![service.status[@"configured"]boolValue]&&![service.status[@"connected"]boolValue],@"Initial status",&checks);
    GoogleCheck(GoogleFails(^{[service handle:@"google.configure" arguments:@{@"json":@{@"installed":@{@"client_id":@"evil.example",@"client_secret":@"fixture"}}}];},@"JSON"),@"Reject invalid client before storage",&checks);
    [service handle:@"google.configure" arguments:@{@"json":@{@"installed":@{@"client_id":@"fixture.apps.googleusercontent.com",@"client_secret":@"SYNTHETIC_CLIENT_SECRET"}}}];
    GoogleSeed(service,@"2099-01-01T00:00:00Z");NSString *publicStatus=GoogleJSON(service.status);GoogleCheck([service.status[@"connected"]boolValue]&&![publicStatus containsString:@"SYNTHETIC"]&&![publicStatus containsString:@"clientId"],@"No credential leakage through status",&checks);
    int before=requests;GoogleCheck(GoogleFails(^{[service request:@"https://evil.example/calendar/v3/test" method:@"GET" fields:nil bearer:nil etag:nil];},@"차단")&&requests==before,@"Restrict transport host",&checks);
    GoogleCheck(GoogleFails(^{[service handle:@"google.events" arguments:@{@"calendarId":@"fixture-calendar",@"timeMin":@"bad",@"timeMax":@"bad"}];},@"시간")&&requests==before,@"Invalid day cannot contact provider",&checks);
    SlateGoogleConnection *connection=[[SlateGoogleConnection alloc] initWithRepository:repo];
    connection.oauth=service;
    for(NSString *method in @[@"google.update",@"google.push",@"google.create",@"google.delete"]){
        GoogleCheck(GoogleFails(^{[service handle:method arguments:@{}];},@"읽기 전용")&&requests==before,@"Legacy owner grant cannot write",&checks);
        GoogleCheck(GoogleFails(^{[connection handle:method arguments:@{}];},@"읽기 전용")&&requests==before,@"Connection bridge rejects writes",&checks);
    }
    for(NSString *verb in @[@"PATCH",@"POST",@"DELETE"])
        GoogleCheck(GoogleFails(^{[service request:@"https://www.googleapis.com/calendar/v3/calendars/fixture/events" method:verb fields:nil bearer:nil etag:nil];},@"차단")&&requests==before,@"Transport blocks calendar writes",&checks);
    NSDictionary *events=[service handle:@"google.events" arguments:@{@"calendarId":@"fixture-calendar",@"timeMin":@"2026-11-19T00:00:00Z",@"timeMax":@"2026-11-20T00:00:00Z"}];
    GoogleCheck([events[@"items"][0][@"colorId"] isEqual:@"1"],@"Provider event color survives projection",&checks);
    GoogleCheck([[service handle:@"google.colors" arguments:@{}][@"event"][@"1"][@"background"] isEqual:@"#123456"],@"Official palette read",&checks);
    NSDictionary *delta=[service handle:@"google.changes" arguments:@{@"calendarId":@"fixture-calendar",@"syncToken":@"old",@"pageToken":@"next"}];GoogleCheck([delta[@"nextSyncToken"]isEqual:@"checkpoint"],@"Delta returns final checkpoint and deleted records",&checks);
    mode=@"sync-expired";GoogleCheck([[service handle:@"google.changes" arguments:@{@"calendarId":@"fixture-calendar",@"syncToken":@"old"}][@"reset"]boolValue],@"HTTP410 requests full resync",&checks);
    mode=@"pages";GoogleCheck([[service handle:@"google.calendars" arguments:@{}][@"items"]count]==2,@"Pagination",&checks);mode=@"page-loop";GoogleCheck(GoogleFails(^{[service handle:@"google.calendars" arguments:@{}];},@"페이지"),@"Repeated pages bounded",&checks);
    mode=@"forbidden";NSString *issue=@"";@try{[service handle:@"google.calendars" arguments:@{}];}@catch(NSException *error){issue=error.reason;}GoogleCheck([issue containsString:@"권한"]&&![issue containsString:@"SYNTHETIC"],@"Redact provider failure details",&checks);
    mode=@"normal";GoogleSeed(service,@"2000-01-01T00:00:00Z");[service handle:@"google.calendars" arguments:@{}];GoogleCheck([service.vault[@"tokens"][@"access_token"]isEqual:@"SYNTHETIC_NEW_ACCESS"],@"Refresh expired access token",&checks);
    GoogleSeed(service,@"2000-01-01T00:00:00Z");mode=@"invalid-grant";GoogleCheck(GoogleFails(^{[service handle:@"google.calendars" arguments:@{}];},@"만료")&&[service.status[@"needsReconnect"]boolValue]&&![service.status[@"connected"]boolValue],@"Expired grant requires explicit reconnection",&checks);
    mode=@"normal";GoogleSeed(service,@"2099-01-01T00:00:00Z");NSString *saved=repo.values[SlateGoogleVaultKey];repo.failSave=YES;GoogleCheck(GoogleFails(^{[service handle:@"google.configure" arguments:@{@"json":@{@"installed":@{@"client_id":@"other.apps.googleusercontent.com",@"client_secret":@"fixture"}}}];},@"persistence")&&[repo.values[SlateGoogleVaultKey]isEqual:saved]&&[service.status[@"connected"]boolValue],@"Failed credential persistence preserves connection",&checks);repo.failSave=NO;
    // Exercise the full OAuth callback/exchange/persistence path with loopback only.
    repo.granted=dispatch_semaphore_create(0);__block NSURL *authorization=nil;service.openBrowser=^BOOL(NSURL *url){authorization=url;return YES;};[service handle:@"google.connect" arguments:@{}];GoogleCheck(service.connecting&&[authorization.host isEqual:@"accounts.google.com"],@"Consent starts only on explicit connect",&checks);
    NSDictionary *query=nil;NSMutableDictionary *params=[NSMutableDictionary dictionary];for(NSURLQueryItem *item in [NSURLComponents componentsWithURL:authorization resolvingAgainstBaseURL:NO].queryItems)params[item.name]=item.value;query=params;GoogleCheck([query[@"code_challenge_method"]isEqual:@"S256"]&&[[query[@"scope"] componentsSeparatedByString:@" "] containsObject:@"https://www.googleapis.com/auth/calendar.events.readonly"]&&![[query[@"scope"] componentsSeparatedByString:@" "] containsObject:@"https://www.googleapis.com/auth/calendar.events"]&&[query[@"redirect_uri"]hasPrefix:@"http://127.0.0.1:"],@"Desktop OAuth uses loopback+PKCE+read-only scope",&checks);
    int peer=socket(AF_INET,SOCK_STREAM,0);struct sockaddr_in local={0};local.sin_len=sizeof(local);local.sin_family=AF_INET;local.sin_addr.s_addr=htonl(INADDR_LOOPBACK);local.sin_port=htons(service.auth.port);if(connect(peer,(struct sockaddr *)&local,sizeof(local)))@throw SlateFailure(@"Offline loopback client failed");NSString *request=[NSString stringWithFormat:@"GET /?state=%@&code=fixture-code HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n",query[@"state"]];send(peer,request.UTF8String,strlen(request.UTF8String),0);close(peer);
    GoogleCheck(dispatch_semaphore_wait(repo.granted,dispatch_time(DISPATCH_TIME_NOW,5*NSEC_PER_SEC))==0,@"OAuth callback saves one encrypted-vault payload",&checks);dispatch_sync(service.queue,^{});GoogleCheck(!service.connecting&&[service.status[@"accountEmail"]isEqual:@"fixture@example.test"],@"Account approval completion state",&checks);
    [service handle:@"google.connect" arguments:@{}];[service handle:@"google.cancel" arguments:@{}];GoogleCheck(!service.connecting&&!service.auth&&[service.status[@"connected"]boolValue],@"Cancel preserves existing connection",&checks);
    [service handle:@"google.disconnect" arguments:@{}];GoogleCheck(![service.status[@"connected"]boolValue]&&[service.status[@"configured"]boolValue],@"Disconnect clears local grant, retains client",&checks);
    // Authentication UI is globally disabled for legacy login Keychain too.
    Boolean interaction=true;SecKeychainGetUserInteractionAllowed(&interaction);GoogleCheck(!interaction,@"Automatic Keychain prompts disabled",&checks);
    NSDictionary *identity=[[SlateKeychain new]identity:@"fixture"];GoogleCheck([identity[(__bridge id)kSecUseAuthenticationUI]isEqual:(__bridge id)kSecUseAuthenticationUIFail],@"Keychain queries cannot show authentication UI",&checks);
    SlateGoogleHTTP *download=[SlateGoogleHTTP new];download.data=[NSMutableData dataWithLength:8*1024*1024];download.finished=dispatch_semaphore_create(0);NSURLSession *session=[NSURLSession sessionWithConfiguration:NSURLSessionConfiguration.ephemeralSessionConfiguration];NSURLSessionDataTask *task=[session dataTaskWithURL:[NSURL URLWithString:@"https://www.googleapis.com/calendar/v3/fixture"]];[download URLSession:session dataTask:task didReceiveData:[@"x" dataUsingEncoding:NSUTF8StringEncoding]];GoogleCheck(download.data.length==8*1024*1024&&download.issue.length,@"Bound streaming response size",&checks);__block NSURLRequest *redirect=[NSURLRequest requestWithURL:[NSURL URLWithString:@"https://evil.example"]];[download URLSession:session task:task willPerformHTTPRedirection:nil newRequest:redirect completionHandler:^(NSURLRequest *value){redirect=value;}];GoogleCheck(!redirect,@"Do not follow token-bearing redirects",&checks);[session invalidateAndCancel];
    printf("Slate Mac Google OAuth/API offline checks passed: %lu (no live Google account tested)\n",(unsigned long)checks);
}

#import "SlateCalendarSharingTests.h"
