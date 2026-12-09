// Private Google iCal transport and Keychain-backed calendar settings.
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

static NSString * const SlateIcalKey = @"google.ical";
static NSString * const SlateCalendarChoice = @"google.calendarId";
static NSString * const SlateCalendarVisibility = @"google.calendarIds";
static NSString * const SlateCalendarColors = @"google.calendarColors";

static BOOL SlateCalendarPreference(id key) {
 return [@[SlateCalendarChoice, SlateCalendarVisibility, SlateCalendarColors] containsObject:key ?: NSNull.null];
}

static BOOL SlateCalendarPrivateSetting(id key) {
 if (![key isKindOfClass:NSString.class]) return NO;
 return [key hasPrefix:SlateIcalKey] || [key hasPrefix:@"google.sharing"] ||
        [@[@"google.oauth.v1", @"google.config", @"google.tokens", @"google.account"] containsObject:key];
}

static id SlateCalendarJSON(id text) {
 if (![text isKindOfClass:NSString.class]) return nil;
 return [NSJSONSerialization JSONObjectWithData:[text dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
}

static NSData *SlateCalendarJSONData(id value) {
 if (![NSJSONSerialization isValidJSONObject:value]) @throw SlateFailure(@"캘린더 설정 형식이 올바르지 않습니다.");
 NSData *data = [NSJSONSerialization dataWithJSONObject:value options:NSJSONWritingSortedKeys | NSJSONWritingWithoutEscapingSlashes error:nil];
 if (!data) @throw SlateFailure(@"캘린더 설정을 저장하지 못했습니다.");
 return data;
}

static NSString *SlateCalendarJSONText(id value) {
 return [[NSString alloc] initWithData:SlateCalendarJSONData(value) encoding:NSUTF8StringEncoding];
}

static BOOL SlateCalendarMatches(id text, NSString *pattern) {
 return [text isKindOfClass:NSString.class] &&
        [text rangeOfString:pattern options:NSRegularExpressionSearch].location != NSNotFound;
}

static BOOL SlateCalendarIDValid(id value) {
 if (![value isKindOfClass:NSString.class]) return NO;
 return [value length] > 0 && [value length] <= 1024 &&
        [value rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location == NSNotFound &&
        ![@[@"__proto__", @"constructor", @"prototype"] containsObject:value];
}

static BOOL SlateCalendarBool(id value) {
 return [value isKindOfClass:NSNumber.class] && CFGetTypeID((__bridge CFTypeRef)value) == CFBooleanGetTypeID();
}

@interface SlateIcalService : NSObject
@property(nonatomic,strong) SlateRepository *repository;
@property(nonatomic,copy) NSString *(^fetchFeed)(NSString *);
- (instancetype)initWithRepository:(SlateRepository *)repository;
- (NSMutableDictionary *)load;
- (void)save:(NSDictionary *)state;
- (id)preference:(NSString *)key from:(NSDictionary *)state;
- (id)handle:(NSString *)method arguments:(NSDictionary *)args;
@end

@implementation SlateIcalService

- (instancetype)initWithRepository:(SlateRepository *)repository {
 if ((self = [super init])) {
  _repository = repository;
  _fetchFeed = ^NSString *(NSString *url) { return [[SlateIcalDownload new] fetch:url]; };
 }
 return self;
}

- (NSMutableDictionary *)load {
 id raw = [self.repository call:@"settings.get" arguments:@{@"key":SlateIcalKey}];
 if (raw == NSNull.null || !raw) return [@{@"version":@2, @"feeds":@{}, @"archived":@{}, @"preferences":@{}} mutableCopy];
 id value = SlateCalendarJSON(raw);
 if ([value isKindOfClass:NSDictionary.class]) {
  if ([value[@"version"] isEqual:@2] && [value[@"feeds"] isKindOfClass:NSDictionary.class] &&
      [value[@"archived"] isKindOfClass:NSDictionary.class] && [value[@"preferences"] isKindOfClass:NSDictionary.class]) {
   return [value mutableCopy];
  }
  if (!value[@"version"] && SlateValidIcalURL(value[@"url"]) && [value[@"ics"] isKindOfClass:NSString.class]) {
   return [@{@"version":@2, @"feeds":@{SlateIcalIdentity(value[@"url"]):value}, @"archived":@{}, @"preferences":@{}} mutableCopy];
  }
 }
 @throw SlateFailure(@"저장된 캘린더 연결 형식을 읽지 못했습니다. 기존 연결은 보관됩니다.");
}

- (void)save:(NSDictionary *)state {
 NSString *value = SlateCalendarJSONText(state);
 [self.repository call:@"settings.set" arguments:@{@"key":SlateIcalKey, @"value":value}];
}

- (id)preference:(NSString *)key from:(NSDictionary *)state {
 id value = state[@"preferences"][key];
 if (value) return value;
 if ([key isEqual:SlateCalendarColors]) return NSNull.null;
 return [self.repository call:@"settings.get" arguments:@{@"key":key}] ?: NSNull.null;
}

- (id)updatePreference:(NSString *)key value:(id)value inState:(NSMutableDictionary *)state {
 if (value != NSNull.null && ![value isKindOfClass:NSString.class]) @throw SlateFailure(@"잘못된 캘린더 설정입니다.");
 if (value != NSNull.null) {
  if ([key isEqual:SlateCalendarChoice] && [value length] && !SlateCalendarIDValid(value))
   @throw SlateFailure(@"캘린더 식별자가 올바르지 않습니다.");
  if ([key isEqual:SlateCalendarVisibility]) {
   id ids = SlateCalendarJSON(value);
   if (![ids isKindOfClass:NSArray.class] || [ids count] > 300) @throw SlateFailure(@"캘린더 표시 설정이 올바르지 않습니다.");
   for (id identity in ids) if (!SlateCalendarIDValid(identity)) @throw SlateFailure(@"캘린더 식별자가 올바르지 않습니다.");
  }
  if ([key isEqual:SlateCalendarColors]) {
   id colors = SlateCalendarJSON(value);
   if (![colors isKindOfClass:NSDictionary.class] || [colors count] > 300) @throw SlateFailure(@"캘린더 표시 색상이 올바르지 않습니다.");
   for (id identity in colors) {
    if (!SlateCalendarIDValid(identity) || !SlateCalendarMatches(colors[identity], @"\\A#[a-f0-9]{6}\\z"))
     @throw SlateFailure(@"캘린더 표시 색상이 올바르지 않습니다.");
   }
  }
 }
 NSMutableDictionary *preferences = [state[@"preferences"] mutableCopy];
 preferences[key] = value;
 state[@"preferences"] = preferences;
 [self save:state];
 return @YES;
}

- (NSDictionary *)download:(NSDictionary *)feed {
 NSString *ics = SlateValidateIcal(self.fetchFeed(feed[@"url"]));
 NSMutableDictionary *refreshed = [feed mutableCopy];
 refreshed[@"ics"] = ics;
 refreshed[@"fetchedAt"] = Now();
 return refreshed;
}

- (id)connect:(NSDictionary *)args state:(NSMutableDictionary *)state feeds:(NSMutableDictionary *)feeds {
 NSString *url = [args[@"url"] isKindOfClass:NSString.class] ? [args[@"url"] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet] : @"";
 if (!SlateValidIcalURL(url)) @throw SlateFailure(@"Google Calendar의 iCal 형식 비공개 주소를 입력하세요.");
 NSString *identity = SlateIcalIdentity(url);
 if (feeds[identity]) return @{@"calendarId":identity, @"added":@NO};
 if (feeds.count >= 100) @throw SlateFailure(@"비공개 iCal 연결은 최대 100개까지 지원합니다.");
 NSString *name = [args[@"name"] isKindOfClass:NSString.class] ? [args[@"name"] stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet] : @"";
 if (name.length > 120 || [name rangeOfString:@"\\x{0000}" options:NSRegularExpressionSearch].location != NSNotFound)
  @throw SlateFailure(@"캘린더 이름을 확인해 주세요.");
 feeds[identity] = [self download:@{@"url":url, @"name":name.length ? name : @"Google Calendar"}];
 NSMutableDictionary *archived = [state[@"archived"] mutableCopy];
 [archived removeObjectForKey:identity];
 state[@"archived"] = archived;
 [self save:state];
 return @{@"calendarId":identity, @"added":@YES};
}

- (id)handle:(NSString *)method arguments:(NSDictionary *)args {
 NSMutableDictionary *state = [self load];
 NSMutableDictionary *feeds = [state[@"feeds"] mutableCopy];
 state[@"feeds"] = feeds;
 if ([method isEqual:@"settings.get"]) return [self preference:args[@"key"] from:state];
 if ([method isEqual:@"settings.set"]) return [self updatePreference:args[@"key"] value:args[@"value"] ?: NSNull.null inState:state];
 if ([method isEqual:@"google.status"]) return @{@"connected":@(feeds.count > 0)};
 if ([method isEqual:@"google.connect"]) return [self connect:args state:state feeds:feeds];

 NSArray *identities = [feeds.allKeys sortedArrayUsingSelector:@selector(compare:)];
 if ([method isEqual:@"google.calendars"]) {
  NSMutableArray *items = [NSMutableArray arrayWithCapacity:identities.count];
  for (NSString *identity in identities) {
   [items addObject:@{@"id":identity, @"summary":feeds[identity][@"name"] ?: @"Google Calendar",
     @"primary":@([identity isEqual:identities.firstObject]), @"accessRole":@"reader", @"source":@"ical"}];
  }
  return @{@"items":items};
 }
 NSString *identity = [args[@"calendarId"] isKindOfClass:NSString.class] ? args[@"calendarId"] : identities.firstObject;
 NSDictionary *feed = identity ? feeds[identity] : nil;
 if ([method isEqual:@"google.disconnect"]) {
  if (feed) {
   NSMutableDictionary *archived = [state[@"archived"] mutableCopy];
   archived[identity] = feed;
   state[@"archived"] = archived;
   [feeds removeObjectForKey:identity];
   [self save:state];
  }
  return @YES;
 }
 if ([method isEqual:@"google.events"]) {
  if (!feed) @throw SlateFailure(@"설정에서 비공개 iCal 주소를 먼저 연결하세요.");
  NSISO8601DateFormatter *formatter = [NSISO8601DateFormatter new];
  NSString *date = [feed[@"fetchedAt"] isKindOfClass:NSString.class] ? feed[@"fetchedAt"] : @"";
  NSDate *fetched = [formatter dateFromString:date];
  formatter.formatOptions = NSISO8601DateFormatWithInternetDateTime | NSISO8601DateFormatWithFractionalSeconds;
  fetched = fetched ?: [formatter dateFromString:date];
  if ([args[@"force"] boolValue] || !fetched || -fetched.timeIntervalSinceNow >= 300) {
   feed = [self download:feed];
   feeds[identity] = feed;
   [self save:state];
  }
  return @{@"ics":feed[@"ics"], @"calendarId":identity, @"lastSyncedAt":feed[@"fetchedAt"]};
 }
 @throw SlateFailure(@"지원하지 않는 Google Calendar 요청입니다.");
}
@end
