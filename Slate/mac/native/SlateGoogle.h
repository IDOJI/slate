// Native Google Calendar OAuth. Included after SlateRepository/SlateIcal.
// Credentials stay in one Keychain item; only calendar data/status cross WKBridge.
#import <sys/socket.h>
#import <netinet/in.h>
#import <arpa/inet.h>
#import <poll.h>
#import <unistd.h>
#import <errno.h>

static NSString * const SlateGoogleScopes=@"openid email https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events";
static NSString * const SlateGoogleVaultKey=@"google.oauth.v1";
static NSDictionary *GoogleObject(id value){return [value isKindOfClass:NSDictionary.class]?value:@{};}
static NSString *GoogleString(id value){return [value isKindOfClass:NSString.class]?value:@"";}
static NSString *GoogleJSON(id value){NSData *data=[NSJSONSerialization dataWithJSONObject:value options:0 error:nil];if(!data)@throw SlateFailure(@"Google 연결 데이터를 처리하지 못했습니다.");return [[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding];}
static NSString *GoogleEncode(NSString *value){return [value stringByAddingPercentEncodingWithAllowedCharacters:[NSCharacterSet characterSetWithCharactersInString:@"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"]];}
static NSString *GoogleForm(NSDictionary *fields){NSMutableArray *parts=[NSMutableArray array];for(NSString *key in [[fields allKeys]sortedArrayUsingSelector:@selector(compare:)])[parts addObject:[NSString stringWithFormat:@"%@=%@",GoogleEncode(key),GoogleEncode(fields[key])]];return [parts componentsJoinedByString:@"&"];}
static NSString *GoogleBase64(NSData *data){return [[[data base64EncodedStringWithOptions:0]stringByReplacingOccurrencesOfString:@"+" withString:@"-"]stringByReplacingOccurrencesOfString:@"/" withString:@"_"];}
static NSString *GoogleChallenge(NSString *verifier){NSData *data=[verifier dataUsingEncoding:NSUTF8StringEncoding];unsigned char hash[CC_SHA256_DIGEST_LENGTH];CC_SHA256(data.bytes,(CC_LONG)data.length,hash);return [[GoogleBase64([NSData dataWithBytes:hash length:sizeof(hash)])stringByReplacingOccurrencesOfString:@"=" withString:@""]copy];}
static NSString *GoogleRandom(void){unsigned char bytes[32];if(SecRandomCopyBytes(kSecRandomDefault,sizeof(bytes),bytes)!=errSecSuccess)@throw SlateFailure(@"안전한 Google 인증을 시작하지 못했습니다.");return [GoogleBase64([NSData dataWithBytes:bytes length:sizeof(bytes)])stringByReplacingOccurrencesOfString:@"=" withString:@""];}
static NSString *GoogleEventIdentity(NSString *taskID){NSData *data=[taskID dataUsingEncoding:NSUTF8StringEncoding];unsigned char hash[CC_SHA256_DIGEST_LENGTH];CC_SHA256(data.bytes,(CC_LONG)data.length,hash);NSMutableString *identity=[NSMutableString stringWithString:@"slate"];for(int i=0;i<32;i++)[identity appendFormat:@"%02x",hash[i]];return identity;}
static NSDate *GoogleDate(id value){NSString *text=GoogleString(value);if(text.length>64||[text rangeOfString:@"^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(Z|[+-]\\d{2}:\\d{2})$" options:NSRegularExpressionSearch].location==NSNotFound)return nil;NSISO8601DateFormatter *f=[NSISO8601DateFormatter new];NSDate *date=[f dateFromString:text];f.formatOptions=NSISO8601DateFormatWithInternetDateTime|NSISO8601DateFormatWithFractionalSeconds;return date?:[f dateFromString:text];}
static void GoogleRange(id start,id end){NSDate *a=GoogleDate(start),*b=GoogleDate(end);if(!a||!b||[b timeIntervalSinceDate:a]<=0||[b timeIntervalSinceDate:a]>48*3600)@throw SlateFailure(@"시작·종료 시간이 올바르지 않습니다. 최대 48시간 범위로 지정하세요.");}
static NSString *GoogleID(id value,BOOL event){NSString *text=GoogleString(value);if(!text.length||text.length>1024||[text rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound||(event&&[text rangeOfString:@"^[A-Za-z0-9_-]+$" options:NSRegularExpressionSearch].location==NSNotFound))@throw SlateFailure(@"Google 캘린더 또는 일정 ID가 올바르지 않습니다.");return text;}
static NSDictionary *GoogleDesktopConfig(id root){NSDictionary *installed=GoogleObject(GoogleObject(root)[@"installed"]);NSString *client=GoogleString(installed[@"client_id"]),*secret=GoogleString(installed[@"client_secret"]);if(client.length>300||[client rangeOfString:@"^[A-Za-z0-9._-]+\\.apps\\.googleusercontent\\.com$" options:NSRegularExpressionSearch].location==NSNotFound||!secret.length||secret.length>500||[secret rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound)@throw SlateFailure(@"Google의 데스크톱 앱 유형 OAuth JSON을 선택하세요. 웹 앱 JSON은 사용할 수 없습니다.");return @{@"clientId":client,@"clientSecret":secret};}
static NSString *GoogleCallbackCode(NSString *request,NSString *expectedState){
    NSArray *line=[[[request componentsSeparatedByString:@"\r\n"]firstObject]componentsSeparatedByString:@" "];
    if(line.count!=3||![line[0]isEqual:@"GET"]||![line[2]isEqual:@"HTTP/1.1"]||![line[1]hasPrefix:@"/?"])@throw SlateFailure(@"Google 인증 응답이 올바르지 않습니다.");
    NSURLComponents *parts=[NSURLComponents componentsWithString:[@"http://127.0.0.1" stringByAppendingString:line[1]]];NSMutableDictionary *values=[NSMutableDictionary dictionary];for(NSURLQueryItem *item in parts.queryItems){if(values[item.name])@throw SlateFailure(@"중복된 Google 인증 응답입니다.");values[item.name]=item.value?:@"";}
    NSData *a=[GoogleString(values[@"state"])dataUsingEncoding:NSUTF8StringEncoding],*b=[expectedState dataUsingEncoding:NSUTF8StringEncoding];BOOL equal=a.length==b.length;unsigned char difference=0;for(NSUInteger i=0;i<MIN(a.length,b.length);i++)difference|=((const unsigned char *)a.bytes)[i]^((const unsigned char *)b.bytes)[i];if(!equal||difference)@throw SlateFailure(@"Google 인증 상태가 일치하지 않습니다. 다시 연결하세요.");
    if(values[@"error"])@throw SlateFailure(@"Google 계정 승인이 취소되었습니다.");NSString *code=GoogleString(values[@"code"]);if(!code.length||code.length>4096||[code rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound)@throw SlateFailure(@"Google 인증 코드가 올바르지 않습니다.");return code;
}

@interface SlateGoogleHTTP : NSObject <NSURLSessionDataDelegate>
@property(nonatomic,strong) NSMutableData *data;
@property(nonatomic,strong) dispatch_semaphore_t finished;
@property(nonatomic,assign) NSInteger status;
@property(nonatomic,copy) NSString *issue;
- (NSDictionary *)fetch:(NSURLRequest *)request;
@end
@implementation SlateGoogleHTTP
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completion{self.issue=@"Google 연결의 예상하지 못한 리디렉션을 차단했습니다.";completion(nil);}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completion{if(![response isKindOfClass:NSHTTPURLResponse.class]||response.expectedContentLength>8*1024*1024){self.issue=@"Google 응답 형식 또는 크기가 올바르지 않습니다.";completion(NSURLSessionResponseCancel);return;}self.status=((NSHTTPURLResponse *)response).statusCode;completion(NSURLSessionResponseAllow);}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)data{if(self.data.length+data.length>8*1024*1024){self.issue=@"Google 응답은 최대 8 MiB까지 지원합니다.";[task cancel];return;}[self.data appendData:data];}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error{if(error&&!self.issue)self.issue=@"Google에 연결하지 못했습니다. 인터넷 연결을 확인하세요.";dispatch_semaphore_signal(self.finished);}
- (NSDictionary *)fetch:(NSURLRequest *)request{
    self.data=[NSMutableData data];self.finished=dispatch_semaphore_create(0);NSURLSessionConfiguration *config=NSURLSessionConfiguration.ephemeralSessionConfiguration;config.timeoutIntervalForRequest=20;config.timeoutIntervalForResource=20;config.HTTPShouldSetCookies=NO;config.URLCache=nil;NSOperationQueue *queue=[NSOperationQueue new];queue.maxConcurrentOperationCount=1;NSURLSession *session=[NSURLSession sessionWithConfiguration:config delegate:self delegateQueue:queue];[[session dataTaskWithRequest:request]resume];
    if(dispatch_semaphore_wait(self.finished,dispatch_time(DISPATCH_TIME_NOW,25*NSEC_PER_SEC))){[session invalidateAndCancel];@throw SlateFailure(@"Google 연결 시간이 초과되었습니다.");}[session finishTasksAndInvalidate];if(self.issue)@throw SlateFailure(self.issue);id body=self.data.length?[NSJSONSerialization JSONObjectWithData:self.data options:0 error:nil]:@{};if(![body isKindOfClass:NSDictionary.class])@throw SlateFailure(@"Google 응답을 읽지 못했습니다.");return @{@"status":@(self.status),@"body":body};
}
@end

// The worker owns its socket. Cancellation never closes/reuses another thread's fd.
@interface SlateGoogleAuth : NSObject
@property(nonatomic,assign) int socketFD;
@property(nonatomic,assign) uint16_t port;
@property(nonatomic,assign) BOOL cancelled;
@property(nonatomic,copy) NSString *state;
- (void)cancel;
- (NSString *)waitForCode;
@end
@implementation SlateGoogleAuth
- (instancetype)init{if((self=[super init])){_socketFD=socket(AF_INET,SOCK_STREAM,0);if(_socketFD<0)@throw SlateFailure(@"Google 로컬 승인 연결을 시작하지 못했습니다.");int noSig=1;setsockopt(_socketFD,SOL_SOCKET,SO_NOSIGPIPE,&noSig,sizeof(noSig));struct sockaddr_in address={0};address.sin_len=sizeof(address);address.sin_family=AF_INET;address.sin_addr.s_addr=htonl(INADDR_LOOPBACK);address.sin_port=0;socklen_t length=sizeof(address);if(bind(_socketFD,(struct sockaddr *)&address,length)||listen(_socketFD,8)||getsockname(_socketFD,(struct sockaddr *)&address,&length)){close(_socketFD);_socketFD=-1;@throw SlateFailure(@"Google 로컬 승인 연결을 시작하지 못했습니다.");}_port=ntohs(address.sin_port);_state=GoogleRandom();}return self;}
- (void)dealloc{if(_socketFD>=0)close(_socketFD);}
- (void)cancel{@synchronized(self){self.cancelled=YES;}}
- (BOOL)isCancelled{@synchronized(self){return self.cancelled;}}
- (NSString *)waitForCode{
    NSDate *deadline=[NSDate dateWithTimeIntervalSinceNow:180];while([deadline timeIntervalSinceNow]>0&&!self.isCancelled){struct pollfd fd={self.socketFD,POLLIN,0};int ready=poll(&fd,1,200);if(ready<0&&errno==EINTR)continue;if(ready<=0)continue;int peer=accept(self.socketFD,NULL,NULL);if(peer<0)continue;int noSig=1;setsockopt(peer,SOL_SOCKET,SO_NOSIGPIPE,&noSig,sizeof(noSig));NSString *code=nil;
        @try{NSMutableData *data=[NSMutableData data];NSDate *readDeadline=[NSDate dateWithTimeIntervalSinceNow:5];while(data.length<16384&&[readDeadline timeIntervalSinceNow]>0&&!self.isCancelled){struct pollfd incoming={peer,POLLIN,0};if(poll(&incoming,1,100)<=0)continue;char bytes[2048];ssize_t count=recv(peer,bytes,MIN(sizeof(bytes),16384-data.length),0);if(count<=0)break;[data appendBytes:bytes length:(NSUInteger)count];NSString *text=[[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding];if([text containsString:@"\r\n\r\n"]){code=GoogleCallbackCode(text,self.state);break;}}
            if(code&&!self.isCancelled){const char *reply="HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nContent-Security-Policy: default-src 'none'\r\nConnection: close\r\n\r\nGoogle approval received. Return to Slate to check connection status.";send(peer,reply,strlen(reply),0);return code;}
        }@catch(NSException *invalid){const char *reply="HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";send(peer,reply,strlen(reply),0);}@finally{close(peer);}
    }@throw SlateFailure(self.isCancelled?@"Google 연결이 취소되었습니다.":@"Google 승인 대기 시간이 끝났습니다. 다시 연결하세요.");
}
@end

typedef NSDictionary *(^SlateGoogleTransport)(NSURLRequest *);
@interface SlateGoogleOAuth : NSObject
@property(nonatomic,strong) SlateRepository *repository;
@property(nonatomic,strong) dispatch_queue_t queue;
@property(nonatomic,strong) NSMutableDictionary *vault;
@property(atomic,strong) SlateGoogleAuth *auth;
@property(nonatomic,assign) NSUInteger epoch;
@property(nonatomic,assign) BOOL connecting;
@property(nonatomic,assign) BOOL needsReconnect;
@property(nonatomic,copy) NSString *lastError;
@property(nonatomic,copy) NSString *lastSyncedAt;
@property(nonatomic,copy) SlateGoogleTransport transport;
@property(nonatomic,copy) BOOL (^openBrowser)(NSURL *);
- (instancetype)initWithRepository:(SlateRepository *)repository;
- (NSDictionary *)status;
- (id)handle:(NSString *)method arguments:(NSDictionary *)args;
@end
@implementation SlateGoogleOAuth
- (instancetype)initWithRepository:(SlateRepository *)repository{if((self=[super init])){_repository=repository;_queue=dispatch_queue_create("com.idoji.slate.google",DISPATCH_QUEUE_SERIAL);_lastError=@"";_transport=^NSDictionary *(NSURLRequest *r){return [[SlateGoogleHTTP new]fetch:r];};_openBrowser=^BOOL(NSURL *url){__block BOOL opened=NO;dispatch_sync(dispatch_get_main_queue(),^{opened=[NSWorkspace.sharedWorkspace openURL:url];});return opened;};}return self;}
- (NSMutableDictionary *)loadVault{if(!self.vault){id raw=[self.repository call:@"settings.get" arguments:@{@"key":SlateGoogleVaultKey}];id value=[raw isKindOfClass:NSString.class]?[NSJSONSerialization JSONObjectWithData:[raw dataUsingEncoding:NSUTF8StringEncoding] options:NSJSONReadingMutableContainers error:nil]:@{};if(![value isKindOfClass:NSDictionary.class])@throw SlateFailure(@"Google 연결 정보가 손상되었습니다. 기존 키체인 항목은 유지합니다.");self.vault=[value mutableCopy];}return self.vault;}
- (void)saveVault:(NSDictionary *)candidate{[self.repository call:@"settings.set" arguments:@{@"key":SlateGoogleVaultKey,@"value":GoogleJSON(candidate)}];self.vault=[candidate mutableCopy];}
- (NSDictionary *)status{NSDictionary *vault=[self loadVault],*tokens=GoogleObject(vault[@"tokens"]);BOOL credentials=GoogleString(tokens[@"access_token"]).length||GoogleString(tokens[@"refresh_token"]).length;BOOL granted=[tokens[@"permissionsVersion"]isEqual:@"events-write-v1"]&&!self.needsReconnect;return @{@"configured":@([self configuration].count>0),@"connected":@(credentials&&granted),@"connecting":@(self.connecting),@"mode":@"oauth",@"canCreate":@YES,@"canDelete":@YES,@"developerSettings":@([@(getenv("SLATE_DEVELOPER_SETTINGS")?:"") isEqual:@"1"]),@"incrementalSync":@YES,@"lastError":self.lastError?:@"",@"accountEmail":GoogleString(vault[@"accountEmail"]),@"needsReconnect":@(self.needsReconnect||(credentials&&!granted)),@"lastSyncedAt":self.lastSyncedAt?:NSNull.null};}
- (NSDictionary *)request:(NSString *)url method:(NSString *)method fields:(NSDictionary *)fields bearer:(NSString *)bearer etag:(NSString *)etag{
    NSURLComponents *c=[NSURLComponents componentsWithString:url];BOOL token=[c.host isEqual:@"oauth2.googleapis.com"]&&[c.path isEqual:@"/token"]&&[method isEqual:@"POST"],profile=[c.host isEqual:@"openidconnect.googleapis.com"]&&[c.path isEqual:@"/v1/userinfo"]&&[method isEqual:@"GET"],calendar=[c.host isEqual:@"www.googleapis.com"]&&[c.path hasPrefix:@"/calendar/v3/"]&&[@[@"GET",@"PATCH",@"POST",@"DELETE"]containsObject:method];if(![c.scheme isEqual:@"https"]||c.port||c.user||c.password||c.fragment||!(token||profile||calendar))@throw SlateFailure(@"안전하지 않은 Google 요청을 차단했습니다.");
    NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:c.URL cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:20];request.HTTPMethod=method;[request setValue:[@"Slate-Mac/" stringByAppendingString:SlateVersion]forHTTPHeaderField:@"User-Agent"];if(bearer.length){if([bearer rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound)@throw SlateFailure(@"Google 인증 정보가 올바르지 않습니다.");[request setValue:[@"Bearer " stringByAppendingString:bearer]forHTTPHeaderField:@"Authorization"];}if(etag.length)[request setValue:etag forHTTPHeaderField:@"If-Match"];
    if(fields){NSString *body=token?GoogleForm(fields):GoogleJSON(fields);request.HTTPBody=[body dataUsingEncoding:NSUTF8StringEncoding];[request setValue:token?@"application/x-www-form-urlencoded":@"application/json; charset=utf-8" forHTTPHeaderField:@"Content-Type"];}return self.transport(request);
}
- (NSDictionary *)checked:(NSDictionary *)response{NSInteger status=[response[@"status"]integerValue];if(status>=200&&status<300)return GoogleObject(response[@"body"]);if(status==412)@throw SlateFailure(@"다른 곳에서 이 일정이 변경되었습니다. 새로고침 후 다시 수정해 주세요.");if(status==401){self.needsReconnect=YES;@throw SlateFailure(@"Google 연결이 만료되었습니다. Google 계정을 다시 연결하세요.");}if(status==403)@throw SlateFailure(@"Google 캘린더 권한을 확인하세요. Calendar API 사용 설정과 일정 수정 승인이 필요합니다.");if(status==404||status==410)@throw SlateFailure(@"Google 일정이 이동되거나 삭제되었습니다. 새로고침하세요.");if(status==429||status>=500)@throw SlateFailure(@"Google 서버가 일시적으로 응답하지 않습니다. 잠시 뒤 다시 시도하세요.");@throw SlateFailure(@"Google 요청에 실패했습니다. 연결 설정을 확인하세요.");}
- (NSDictionary *)tokensFromResponse:(NSDictionary *)body previous:(NSDictionary *)previous requireGrant:(BOOL)requireGrant{
    NSString *access=GoogleString(body[@"access_token"]),*refresh=GoogleString(body[@"refresh_token"]);if(!access.length||access.length>16384||[body[@"expires_in"]doubleValue]<120||[body[@"expires_in"]doubleValue]>86400)@throw SlateFailure(@"Google 인증 응답이 올바르지 않습니다.");NSString *scope=GoogleString(body[@"scope"]);if(requireGrant&&(!scope.length||![[scope componentsSeparatedByString:@" "]containsObject:@"https://www.googleapis.com/auth/calendar.events"]||![[scope componentsSeparatedByString:@" "]containsObject:@"https://www.googleapis.com/auth/calendar.calendarlist.readonly"]))@throw SlateFailure(@"Google 캘린더의 조회와 수정 권한을 모두 승인하세요.");
    if(!refresh.length&&!requireGrant)refresh=GoogleString(previous[@"refresh_token"]);if(requireGrant&&!refresh.length)@throw SlateFailure(@"Google의 오프라인 접근 승인이 필요합니다. 다시 연결하세요.");NSISO8601DateFormatter *f=[NSISO8601DateFormatter new];return @{@"access_token":access,@"refresh_token":refresh,@"expiresAt":[f stringFromDate:[NSDate dateWithTimeIntervalSinceNow:[body[@"expires_in"]doubleValue]-60]],@"permissionsVersion":@"events-write-v1"};
}
- (NSString *)accessToken{
    NSMutableDictionary *vault=[self loadVault];NSDictionary *tokens=GoogleObject(vault[@"tokens"]);if(![tokens[@"permissionsVersion"]isEqual:@"events-write-v1"]||self.needsReconnect)@throw SlateFailure(@"Google 계정의 일정 수정 권한으로 다시 연결하세요.");NSDate *expiry=GoogleDate(tokens[@"expiresAt"]);if(GoogleString(tokens[@"access_token"]).length&&[expiry timeIntervalSinceNow]>0)return tokens[@"access_token"];
    NSDictionary *config=[self configuration];if(!GoogleString(tokens[@"refresh_token"]).length)@throw SlateFailure(@"Google 계정을 다시 연결하세요.");NSDictionary *response=[self request:@"https://oauth2.googleapis.com/token" method:@"POST" fields:@{@"client_id":GoogleString(config[@"clientId"]),@"client_secret":GoogleString(config[@"clientSecret"]),@"refresh_token":tokens[@"refresh_token"],@"grant_type":@"refresh_token"} bearer:nil etag:nil];if([response[@"status"]integerValue]==400){self.needsReconnect=YES;@throw SlateFailure(@"Google 연결이 만료되었습니다. Google 계정을 다시 연결하세요.");}NSMutableDictionary *candidate=[vault mutableCopy];candidate[@"tokens"]=[self tokensFromResponse:[self checked:response] previous:tokens requireGrant:NO];[self saveVault:candidate];return candidate[@"tokens"][@"access_token"];
}
- (NSDictionary *)api:(NSString *)path method:(NSString *)method fields:(NSDictionary *)fields etag:(NSString *)etag{return [self checked:[self request:[@"https://www.googleapis.com/calendar/v3/" stringByAppendingString:path]method:method fields:fields bearer:[self accessToken] etag:etag]];}
- (NSDictionary *)pages:(NSString *)path query:(NSDictionary *)query{NSMutableArray *items=[NSMutableArray array];NSMutableSet *seen=[NSMutableSet set];NSString *next=@"";for(int page=0;page<10;page++){NSMutableDictionary *parameters=[query mutableCopy];if(next.length)parameters[@"pageToken"]=next;NSDictionary *body=[self api:[path stringByAppendingFormat:@"?%@",GoogleForm(parameters)]method:@"GET" fields:nil etag:nil];id raw=body[@"items"]?:@[];if(![raw isKindOfClass:NSArray.class])@throw SlateFailure(@"Google 일정 목록 형식이 올바르지 않습니다.");[items addObjectsFromArray:raw];if(items.count>10000)@throw SlateFailure(@"Google 일정 목록이 너무 큽니다.");next=GoogleString(body[@"nextPageToken"]);if(!next.length)return @{@"items":items};if(next.length>4096||[seen containsObject:next])@throw SlateFailure(@"Google 일정 페이지를 모두 읽지 못했습니다.");[seen addObject:next];}@throw SlateFailure(@"Google 일정 페이지가 너무 많습니다. 표시 범위를 줄이세요.");}
- (void)requireWriter:(NSString *)calendar{NSDictionary *entry=[self api:[@"users/me/calendarList/" stringByAppendingString:GoogleEncode(calendar)]method:@"GET" fields:nil etag:nil];if(![@[@"owner",@"writer"]containsObject:entry[@"accessRole"]?:@""])@throw SlateFailure(@"읽기 전용 캘린더에는 일정을 저장할 수 없습니다.");}
- (NSDictionary *)update:(NSDictionary *)args{
    NSString *calendar=GoogleID(args[@"calendarId"],NO),*event=GoogleID(args[@"eventId"],YES),*etag=GoogleString(args[@"etag"]);NSDictionary *changes=GoogleObject(args[@"changes"]);if(!etag.length||etag.length>1024||[etag rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound||!changes.count)@throw SlateFailure(@"새로고침한 Google 일정을 선택하세요.");for(NSString *key in changes)if(![@[@"title",@"notes",@"start",@"end"]containsObject:key])@throw SlateFailure(@"허용되지 않은 Google 일정 수정입니다.");
    NSMutableDictionary *patch=[NSMutableDictionary dictionary];if(changes[@"title"]){NSString *title=[GoogleString(changes[@"title"])stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];if(!title.length||title.length>500)@throw SlateFailure(@"Google 일정 제목을 확인하세요.");patch[@"summary"]=title;}if(changes[@"notes"]){if(![changes[@"notes"]isKindOfClass:NSString.class]||[changes[@"notes"]length]>50000)@throw SlateFailure(@"Google 일정 내용이 너무 깁니다.");patch[@"description"]=changes[@"notes"];}
    BOOL time=changes[@"start"]||changes[@"end"];if(time)GoogleRange(changes[@"start"],changes[@"end"]);[self requireWriter:calendar];NSString *path=[NSString stringWithFormat:@"calendars/%@/events/%@",GoogleEncode(calendar),GoogleEncode(event)];NSDictionary *original=[self api:path method:@"GET" fields:nil etag:nil];if(![original[@"etag"]isEqual:etag])@throw SlateFailure(@"다른 곳에서 이 일정이 변경되었습니다. 새로고침 후 다시 수정해 주세요.");
    if(original[@"recurrence"]||original[@"recurringEventId"])@throw SlateFailure(@"반복 일정은 Google Calendar에서 변경해 주세요.");
    if(time){if(!GoogleObject(original[@"start"])[@"dateTime"]||!GoogleObject(original[@"end"])[@"dateTime"])@throw SlateFailure(@"종일 일정은 시간표에서 시간을 바꿀 수 없습니다.");for(NSString *key in @[@"start",@"end"]){NSMutableDictionary *point=[@{@"dateTime":changes[key]}mutableCopy];NSString *zone=GoogleString(GoogleObject(original[key])[@"timeZone"]);if(zone.length)point[@"timeZone"]=zone;patch[key]=point;}}
    NSDictionary *saved=[self api:[path stringByAppendingString:@"?sendUpdates=none&conferenceDataVersion=1"]method:@"PATCH" fields:patch etag:etag];self.lastSyncedAt=Now();return saved;
}
- (NSDictionary *)push:(NSDictionary *)args{
    NSString *calendar=GoogleID(args[@"calendarId"],NO),*task=GoogleID(args[@"taskId"],YES),*title=[GoogleString(args[@"title"])stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet],*notes=GoogleString(args[@"notes"]);if(!title.length||title.length>500||notes.length>50000)@throw SlateFailure(@"Google로 보낼 제목과 내용을 확인하세요.");GoogleRange(args[@"start"],args[@"end"]);[self requireWriter:calendar];NSString *eventID=GoogleEventIdentity(task),*path=[NSString stringWithFormat:@"calendars/%@/events",GoogleEncode(calendar)];NSDictionary *body=@{@"id":eventID,@"summary":title,@"description":notes,@"start":@{@"dateTime":args[@"start"]},@"end":@{@"dateTime":args[@"end"]},@"extendedProperties":@{@"private":@{@"slateTaskId":task}}};NSDictionary *response=[self request:[@"https://www.googleapis.com/calendar/v3/" stringByAppendingFormat:@"%@?sendUpdates=none",path]method:@"POST" fields:body bearer:[self accessToken] etag:nil];
    NSDictionary *saved;if([response[@"status"]integerValue]==409){saved=[self api:[path stringByAppendingFormat:@"/%@",eventID]method:@"GET" fields:nil etag:nil];if(![GoogleObject(GoogleObject(saved[@"extendedProperties"])[@"private"])[@"slateTaskId"]isEqual:task])@throw SlateFailure(@"같은 ID의 다른 Google 일정이 있습니다. 기존 일정은 변경하지 않았습니다.");if([saved[@"status"]isEqual:@"cancelled"])@throw SlateFailure(@"이미 삭제한 Google 일정입니다. 기존 일정은 복원하지 않았습니다.");}else saved=[self checked:response];self.lastSyncedAt=Now();return saved;
}
#import "SlateGoogleCalendarMethods.h"
- (void)cancel{self.epoch++;[self.auth cancel];self.auth=nil;self.connecting=NO;}
- (NSDictionary *)beginConnect{
    if(self.connecting)@throw SlateFailure(@"Google 승인이 이미 진행 중입니다.");NSDictionary *config=[self configuration];if(!config.count)@throw SlateFailure(@"앱의 Google 로그인 구성이 없습니다. 앱 업데이트가 필요합니다.");SlateGoogleAuth *auth=[SlateGoogleAuth new];self.auth=auth;self.connecting=YES;self.lastError=@"";NSUInteger epoch=++self.epoch;NSString *verifier=GoogleRandom(),*redirect=[NSString stringWithFormat:@"http://127.0.0.1:%u/",auth.port];NSString *url=[@"https://accounts.google.com/o/oauth2/v2/auth?" stringByAppendingString:GoogleForm(@{@"client_id":config[@"clientId"],@"redirect_uri":redirect,@"response_type":@"code",@"scope":SlateGoogleScopes,@"access_type":@"offline",@"prompt":@"consent",@"state":auth.state,@"code_challenge":GoogleChallenge(verifier),@"code_challenge_method":@"S256"})];
    if(!self.openBrowser([NSURL URLWithString:url])){[self cancel];@throw SlateFailure(@"Google 승인을 위한 브라우저를 열지 못했습니다.");}
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{@autoreleasepool{NSString *code=nil,*issue=nil;@try{code=[auth waitForCode];}@catch(NSException *error){issue=error.reason;}dispatch_async(self.queue,^{if(epoch!=self.epoch)return;@try{if(issue)@throw SlateFailure(issue);if(auth.isCancelled)@throw SlateFailure(@"Google 연결이 취소되었습니다.");NSDictionary *fields=@{@"client_id":config[@"clientId"],@"client_secret":config[@"clientSecret"],@"code":code,@"code_verifier":verifier,@"redirect_uri":redirect,@"grant_type":@"authorization_code"};NSDictionary *body=[self checked:[self request:@"https://oauth2.googleapis.com/token" method:@"POST" fields:fields bearer:nil etag:nil]];NSDictionary *tokens=[self tokensFromResponse:body previous:GoogleObject([self loadVault][@"tokens"])requireGrant:YES];NSDictionary *profile=[self checked:[self request:@"https://openidconnect.googleapis.com/v1/userinfo" method:@"GET" fields:nil bearer:tokens[@"access_token"] etag:nil]];if(auth.isCancelled)@throw SlateFailure(@"Google 연결이 취소되었습니다.");NSMutableDictionary *candidate=[[self loadVault]mutableCopy];candidate[@"config"]=config;candidate[@"tokens"]=tokens;candidate[@"accountEmail"]=GoogleString(profile[@"email"]);[self saveVault:candidate];self.needsReconnect=NO;self.lastError=@"";}@catch(NSException *error){self.lastError=error.reason?:@"Google 연결에 실패했습니다.";}@finally{self.auth=nil;self.connecting=NO;}});}});return self.status;
}
- (id)handle:(NSString *)method arguments:(NSDictionary *)args{
    if([method isEqual:@"google.status"])return self.status;
    if([method isEqual:@"google.configure"]){if(self.connecting)@throw SlateFailure(@"연결 승인을 취소한 뒤 설정을 바꾸세요.");NSDictionary *config=GoogleDesktopConfig(args[@"json"]);NSMutableDictionary *candidate=[[self loadVault]mutableCopy];if(![config isEqual:candidate[@"config"]]){[candidate removeObjectForKey:@"tokens"];[candidate removeObjectForKey:@"accountEmail"];}candidate[@"config"]=config;[self saveVault:candidate];self.needsReconnect=NO;self.lastError=@"";return self.status;}
    if([method isEqual:@"google.connect"])return [self beginConnect];
    if([method isEqual:@"google.cancel"]){[self cancel];self.lastError=@"";return self.status;}
    if([method isEqual:@"google.disconnect"]){[self cancel];NSMutableDictionary *candidate=[[self loadVault]mutableCopy];[candidate removeObjectForKey:@"tokens"];[candidate removeObjectForKey:@"accountEmail"];[self saveVault:candidate];self.needsReconnect=NO;self.lastError=@"";return self.status;}
    if(self.connecting)@throw SlateFailure(@"Google 계정 승인이 끝난 뒤 다시 시도하세요.");
    if([method isEqual:@"google.calendars"])return [self pages:@"users/me/calendarList" query:@{@"maxResults":@"250",@"fields":@"items(id,summary,primary,accessRole,timeZone),nextPageToken"}];
    if([method isEqual:@"google.events"]){NSString *calendar=GoogleID(args[@"calendarId"],NO);GoogleRange(args[@"timeMin"],args[@"timeMax"]);NSDictionary *result=[self pages:[NSString stringWithFormat:@"calendars/%@/events",GoogleEncode(calendar)]query:@{@"timeMin":args[@"timeMin"],@"timeMax":args[@"timeMax"],@"singleEvents":@"true",@"orderBy":@"startTime",@"showDeleted":@"false",@"maxResults":@"2500",@"fields":@"items(id,etag,summary,description,htmlLink,start,end,status,recurringEventId,originalStartTime,extendedProperties),nextPageToken"}];self.lastSyncedAt=Now();return @{@"items":result[@"items"],@"lastSyncedAt":self.lastSyncedAt};}
    if([method isEqual:@"google.changes"])return [self changes:args];
    if([method isEqual:@"google.create"])return [self createEvent:args];
    if([method isEqual:@"google.delete"])return [self deleteEvent:args];
    if([method isEqual:@"google.update"])return [self update:args];if([method isEqual:@"google.push"])return [self push:args];@throw SlateFailure(@"지원하지 않는 Google Calendar 요청입니다.");
}
@end

@interface SlateGoogleConnection : NSObject
@property(nonatomic,strong) SlateGoogleOAuth *oauth;
@property(nonatomic,strong) SlateIcalService *ical;
@property(nonatomic,strong) SlateRepository *repository;
- (instancetype)initWithRepository:(SlateRepository *)repository;
- (void)call:(NSString *)method arguments:(NSDictionary *)args completion:(void (^)(id,NSString *))completion;
@end
@implementation SlateGoogleConnection
- (instancetype)initWithRepository:(SlateRepository *)repository{if((self=[super init])){_repository=repository;_oauth=[[SlateGoogleOAuth alloc]initWithRepository:repository];_ical=[[SlateIcalService alloc]initWithRepository:repository];}return self;}
- (BOOL)accountMode{return [[self.repository call:@"settings.get" arguments:@{@"key":@"google.connectionMode"}]isEqual:@"oauth"];}
- (void)mode:(NSString *)mode{[self.repository call:@"settings.set" arguments:@{@"key":@"google.connectionMode",@"value":mode}];}
- (NSDictionary *)status{NSMutableDictionary *account=nil;@try{account=[self.oauth.status mutableCopy];}@catch(NSException *locked){account=[@{@"configured":@NO,@"connected":@NO,@"connecting":@NO,@"mode":@"oauth",@"lastError":locked.reason?:@"Google 연결 정보를 읽지 못했습니다."}mutableCopy];}NSMutableDictionary *active;if(self.accountMode)active=[account mutableCopy];else{@try{active=[[self.ical handle:@"google.status" arguments:@{}]mutableCopy];}@catch(NSException *locked){active=[@{@"configured":@NO,@"connected":@NO,@"connecting":@NO,@"mode":@"ical",@"lastError":locked.reason?:@"캘린더 연결 정보를 읽지 못했습니다."}mutableCopy];}}active[@"oauth"]=account;return active;}
- (void)call:(NSString *)method arguments:(NSDictionary *)args completion:(void (^)(id,NSString *))completion{
    // File chooser appears only for the user's explicit import action.
    if([method isEqual:@"google.oauth.configure"]){NSOpenPanel *panel=[NSOpenPanel openPanel];panel.title=@"Google Desktop OAuth JSON 선택";panel.canChooseDirectories=NO;panel.allowsMultipleSelection=NO;panel.allowedFileTypes=@[@"json"];[panel beginWithCompletionHandler:^(NSModalResponse result){if(result!=NSModalResponseOK){dispatch_async(self.oauth.queue,^{NSDictionary *state=self.status;dispatch_async(dispatch_get_main_queue(),^{completion(state,nil);});});return;}NSURL *url=panel.URL;dispatch_async(self.oauth.queue,^{@try{NSNumber *size=nil,*symlink=nil;[url getResourceValue:&size forKey:NSURLFileSizeKey error:nil];[url getResourceValue:&symlink forKey:NSURLIsSymbolicLinkKey error:nil];if(!url.isFileURL||symlink.boolValue||!size||size.unsignedLongLongValue>65536)@throw SlateFailure(@"64 KiB 이하의 일반 Desktop OAuth JSON 파일을 선택하세요.");NSData *data=[NSData dataWithContentsOfURL:url options:0 error:nil];if(!data||data.length>65536)@throw SlateFailure(@"Google 설정 파일을 읽지 못했습니다.");id json=[NSJSONSerialization JSONObjectWithData:data options:0 error:nil];[self.oauth handle:@"google.configure" arguments:@{@"json":json?:NSNull.null}];NSDictionary *status=self.status;dispatch_async(dispatch_get_main_queue(),^{completion(status,nil);});}@catch(NSException *e){dispatch_async(dispatch_get_main_queue(),^{completion(nil,e.reason);});}});}];return;}
    if([@[@"google.oauth.cancel",@"google.useIcal",@"google.disconnect"]containsObject:method])[self.oauth.auth cancel];
    dispatch_async(self.oauth.queue,^{@try{id value;
        if([method isEqual:@"google.status"])value=self.status;
        else if([method isEqual:@"google.oauth.connect"]){[self.oauth handle:@"google.connect" arguments:@{}];[self mode:@"oauth"];value=self.status;}
        else if([method isEqual:@"google.oauth.cancel"]){[self.oauth handle:@"google.cancel" arguments:@{}];value=self.status;}
        else if([method isEqual:@"google.useIcal"]){[self.oauth handle:@"google.cancel" arguments:@{}];[self mode:@"ical"];value=self.status;}
        else if([method isEqual:@"google.connect"]){[self.ical handle:method arguments:args];[self.oauth handle:@"google.cancel" arguments:@{}];[self mode:@"ical"];value=self.status;}
        else value=self.accountMode?[self.oauth handle:method arguments:args]:[self.ical handle:method arguments:args];
        if([@[@"google.calendars",@"google.events",@"google.update",@"google.push",@"google.create",@"google.delete",@"google.changes"]containsObject:method])self.oauth.lastError=@"";dispatch_async(dispatch_get_main_queue(),^{completion(value,nil);});
    }@catch(NSException *error){NSString *issue=error.reason?:@"Google 요청에 실패했습니다.";if(self.accountMode)self.oauth.lastError=issue;else self.ical.lastError=issue;dispatch_async(dispatch_get_main_queue(),^{completion(nil,issue);});}});
}
@end

#import "SlateGoogleTests.h"
