// Private Google iCal transport for the shared Windows 0.6.59 UI.
// This file is included after SlateRepository, and does not expose feed URLs.
#import <CommonCrypto/CommonDigest.h>

static BOOL SlateValidIcalURL(NSString *text) {
 if(![text isKindOfClass:NSString.class]||text.length>4096)return NO;
 NSURLComponents *c=[NSURLComponents componentsWithString:text];
 if(![c.scheme isEqual:@"https"]||![c.host isEqual:@"calendar.google.com"]||c.port||c.user||c.password||c.query||c.fragment)return NO;
 NSRegularExpression *r=[NSRegularExpression regularExpressionWithPattern:@"^/calendar/ical/[^/]+/private-[A-Za-z0-9]+/basic\\.ics$" options:0 error:nil];
 return [r numberOfMatchesInString:c.percentEncodedPath?:@"" options:0 range:NSMakeRange(0,c.percentEncodedPath.length)]==1;
}
static NSString *SlateIcalIdentity(NSString *url) {
 NSData *data=[url dataUsingEncoding:NSUTF8StringEncoding];unsigned char digest[CC_SHA256_DIGEST_LENGTH];CC_SHA256(data.bytes,(CC_LONG)data.length,digest);
 NSMutableString *identity=[NSMutableString stringWithString:@"ical-"];for(int i=0;i<12;i++)[identity appendFormat:@"%02x",digest[i]];return identity;
}
static NSString *SlateValidateIcal(NSString *ics) {
 if([ics hasPrefix:@"\uFEFF"])ics=[ics substringFromIndex:1];
 if(![ics hasPrefix:@"BEGIN:VCALENDAR"]||![ics containsString:@"END:VCALENDAR"])@throw SlateFailure(@"올바른 Google Calendar iCal 데이터가 아닙니다.");return ics;
}

@interface SlateIcalDownload : NSObject <NSURLSessionDataDelegate>
@property(nonatomic,strong) NSMutableData *data;
@property(nonatomic,strong) dispatch_semaphore_t finished;
@property(nonatomic,copy) NSString *issue;
- (NSString *)fetch:(NSString *)url;
@end
@implementation SlateIcalDownload
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request completionHandler:(void (^)(NSURLRequest *))completion {
 self.issue=@"Google Calendar 주소가 리디렉션되었습니다. 비공개 iCal 주소를 다시 확인하세요.";completion(nil);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveResponse:(NSURLResponse *)response completionHandler:(void (^)(NSURLSessionResponseDisposition))completion {
 if(![response isKindOfClass:NSHTTPURLResponse.class]||((NSHTTPURLResponse *)response).statusCode!=200){self.issue=@"Google Calendar를 가져오지 못했습니다. 비공개 주소와 연결 상태를 확인하세요.";completion(NSURLSessionResponseCancel);return;}
 if(response.expectedContentLength>8*1024*1024){self.issue=@"Google Calendar 데이터는 최대 8 MiB까지 지원합니다.";completion(NSURLSessionResponseCancel);return;}
 completion(NSURLSessionResponseAllow);
}
- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task didReceiveData:(NSData *)data {
 if(self.data.length+data.length>8*1024*1024){self.issue=@"Google Calendar 데이터는 최대 8 MiB까지 지원합니다.";[task cancel];return;}[self.data appendData:data];
}
- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task didCompleteWithError:(NSError *)error {
 if(error&&!self.issue)self.issue=@"Google Calendar 연결에 실패했습니다. 인터넷 연결과 비공개 주소를 확인하세요.";dispatch_semaphore_signal(self.finished);
}
- (NSString *)fetch:(NSString *)url {
 if(!SlateValidIcalURL(url))@throw SlateFailure(@"Google Calendar의 iCal 형식 비공개 주소를 입력하세요.");
 self.data=[NSMutableData data];self.finished=dispatch_semaphore_create(0);
 NSURLSessionConfiguration *config=NSURLSessionConfiguration.ephemeralSessionConfiguration;config.timeoutIntervalForRequest=20;config.timeoutIntervalForResource=20;config.HTTPShouldSetCookies=NO;
 NSOperationQueue *delegateQueue=[NSOperationQueue new];delegateQueue.maxConcurrentOperationCount=1;
 NSURLSession *session=[NSURLSession sessionWithConfiguration:config delegate:self delegateQueue:delegateQueue];
 NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:[NSURL URLWithString:url]];[request setValue:[@"Slate-Mac/" stringByAppendingString:SlateVersion] forHTTPHeaderField:@"User-Agent"];
 [[session dataTaskWithRequest:request]resume];
 if(dispatch_semaphore_wait(self.finished,dispatch_time(DISPATCH_TIME_NOW,25*NSEC_PER_SEC))!=0){[session invalidateAndCancel];@throw SlateFailure(@"Google Calendar 연결 시간이 초과되었습니다.");}
 [session finishTasksAndInvalidate];if(self.issue)@throw SlateFailure(self.issue);
 return SlateValidateIcal([[NSString alloc]initWithData:self.data encoding:NSUTF8StringEncoding]);
}
@end

@interface SlateIcalService : NSObject
@property(nonatomic,strong) SlateRepository *repository;
@property(nonatomic,strong) dispatch_queue_t queue;
@property(nonatomic,copy) NSString *lastError;
- (instancetype)initWithRepository:(SlateRepository *)repository;
- (void)call:(NSString *)method arguments:(NSDictionary *)args completion:(void (^)(id,NSString *))completion;
@end
@implementation SlateIcalService
- (instancetype)initWithRepository:(SlateRepository *)repository {if((self=[super init])){_repository=repository;_queue=dispatch_queue_create("com.idoji.slate.ical",DISPATCH_QUEUE_SERIAL);_lastError=@"";}return self;}
- (NSDictionary *)cache {
 id raw=[self.repository call:@"settings.get" arguments:@{@"key":@"google.ical"}];if(![raw isKindOfClass:NSString.class])return @{};
 id value=[NSJSONSerialization JSONObjectWithData:[raw dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
 if(![value isKindOfClass:NSDictionary.class]||!SlateValidIcalURL(value[@"url"])||![value[@"ics"]isKindOfClass:NSString.class])return @{};return value;
}
- (NSDictionary *)status:(NSDictionary *)cache {
 return @{@"configured":@(cache.count>0),@"connected":@(cache.count>0),@"connecting":@NO,@"mode":@"ical",@"calendarName":cache[@"name"]?:@"Google Calendar",@"lastSyncedAt":cache[@"fetchedAt"]?:NSNull.null,@"lastError":self.lastError?:@""};
}
- (NSDictionary *)download:(NSString *)url {
 NSString *ics=[[SlateIcalDownload new]fetch:url];NSDictionary *cache=@{@"url":url,@"ics":ics,@"name":@"Google Calendar",@"fetchedAt":Now()};
 NSData *json=[NSJSONSerialization dataWithJSONObject:cache options:0 error:nil];if(!json)@throw SlateFailure(@"캘린더 설정을 저장하지 못했습니다.");
 [self.repository call:@"settings.set" arguments:@{@"key":@"google.ical",@"value":[[NSString alloc]initWithData:json encoding:NSUTF8StringEncoding]}];self.lastError=@"";return cache;
}
- (id)handle:(NSString *)method arguments:(NSDictionary *)args {
 if([method isEqual:@"google.disconnect"]){[self.repository call:@"settings.set" arguments:@{@"key":@"google.ical",@"value":NSNull.null}];self.lastError=@"";return @YES;}
 if([method isEqual:@"google.connect"]){id raw=args[@"url"];if(![raw isKindOfClass:NSString.class])@throw SlateFailure(@"비공개 iCal 주소가 필요합니다.");return [self status:[self download:[raw stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet]]];}
 NSDictionary *cache=[self cache];
 if([method isEqual:@"google.status"]||[method isEqual:@"google.useIcal"])return [self status:cache];
 if([method isEqual:@"google.calendars"])return @{@"items":cache.count?@[@{@"id":SlateIcalIdentity(cache[@"url"]),@"summary":cache[@"name"],@"primary":@YES,@"accessRole":@"reader"}]:@[]};
 if([method isEqual:@"google.events"]){
  if(!cache.count)@throw SlateFailure(@"설정에서 비공개 iCal 주소를 먼저 연결하세요.");
  NSDate *fetched=[[NSISO8601DateFormatter new]dateFromString:cache[@"fetchedAt"]];NSISO8601DateFormatter *f=[NSISO8601DateFormatter new];f.formatOptions=NSISO8601DateFormatWithInternetDateTime|NSISO8601DateFormatWithFractionalSeconds;fetched=[f dateFromString:cache[@"fetchedAt"]]?:fetched;
  if([args[@"force"]boolValue]||!fetched||-[fetched timeIntervalSinceNow]>=300)cache=[self download:cache[@"url"]];
  return @{@"ics":cache[@"ics"],@"calendarId":SlateIcalIdentity(cache[@"url"]),@"lastSyncedAt":cache[@"fetchedAt"]};
 }
 if([method hasPrefix:@"google.oauth."]||[method isEqual:@"google.push"]||[method isEqual:@"google.update"])@throw SlateFailure(@"Mac판은 비공개 iCal 읽기 전용 연결을 지원합니다. Google 계정 양방향 수정은 Windows 전용입니다.");
 @throw SlateFailure(@"지원하지 않는 Google Calendar 요청입니다.");
}
- (void)call:(NSString *)method arguments:(NSDictionary *)args completion:(void (^)(id,NSString *))completion {
 dispatch_async(self.queue,^{@try{id value=[self handle:method arguments:args];dispatch_async(dispatch_get_main_queue(),^{completion(value,nil);});}@catch(NSException *error){self.lastError=error.reason?:@"캘린더 요청에 실패했습니다.";NSString *issue=self.lastError;dispatch_async(dispatch_get_main_queue(),^{completion(nil,issue);});}});
}
@end
