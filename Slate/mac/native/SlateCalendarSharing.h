// The shared WebView client owns the wire protocol. The native bridge verifies
// ownership and commits the document, selection, colors, and feeds together.
static NSString *SlateCalendarFingerprint(NSArray *rows) {
 NSData *data = SlateCalendarJSONData(rows);
 unsigned char digest[CC_SHA256_DIGEST_LENGTH];
 CC_SHA256(data.bytes, (CC_LONG)data.length, digest);
 NSMutableString *result = [NSMutableString string];
 for (NSUInteger i = 0; i < sizeof(digest); i++) [result appendFormat:@"%02x", digest[i]];
 return result;
}

static BOOL SlateCalendarFieldValid(NSString *field, id value) {
 if ([@[@"present", @"visible"] containsObject:field]) return SlateCalendarBool(value);
 if ([field isEqual:@"source"]) return [@[@"ical", @"oauth"] containsObject:value];
 if ([field isEqual:@"url"]) return value == NSNull.null || SlateValidIcalURL(value);
 if ([field isEqual:@"color"]) return value == NSNull.null || SlateCalendarMatches(value, @"\\A#[a-f0-9]{6}\\z");
 return [field isEqual:@"name"] && [value isKindOfClass:NSString.class] && [value length] <= 500 &&
        !SlateCalendarMatches(value, @"\\x{0000}");
}

static NSArray *SlateSharedCalendarItems(NSDictionary *document) {
 if (![document isKindOfClass:NSDictionary.class] || ![document[@"version"] isEqual:@1] ||
     SlateCalendarBool(document[@"version"]) || ![document[@"entries"] isKindOfClass:NSDictionary.class] ||
     [document[@"entries"] count] > 300 || SlateCalendarJSONData(document).length > 512000)
  @throw SlateFailure(@"공유 캘린더 설정 형식이나 크기가 올바르지 않습니다.");

 NSDictionary *entries = document[@"entries"];
 NSMutableArray *items = [NSMutableArray array];
 for (NSString *identity in [entries.allKeys sortedArrayUsingSelector:@selector(compare:)]) {
  NSDictionary *entry = entries[identity];
  if (!SlateCalendarIDValid(identity) || ![entry isKindOfClass:NSDictionary.class])
   @throw SlateFailure(@"공유 캘린더 식별자가 올바르지 않습니다.");
  NSMutableDictionary *values = [NSMutableDictionary dictionary];
  for (NSString *field in entry) {
   NSDictionary *stamp = entry[field];
   if (![stamp isKindOfClass:NSDictionary.class]) @throw SlateFailure(@"공유 캘린더 변경 기록이 올바르지 않습니다.");
   id clock = stamp[@"clock"], value = stamp[@"value"];
   double number = [clock isKindOfClass:NSNumber.class] ? [clock doubleValue] : 0;
   if (SlateCalendarBool(clock) || number < 1 || number > 9007199254740991.0 || floor(number) != number ||
       !SlateCalendarMatches(stamp[@"writer"], @"\\A[a-f0-9]{32}\\z") || !value || !SlateCalendarFieldValid(field, value))
    @throw SlateFailure(@"공유 캘린더 변경 기록이 올바르지 않습니다.");
   values[field] = value;
  }
  if (![values[@"present"] isEqual:@YES]) continue;
  NSString *source = values[@"source"], *url = values[@"url"];
  if (!source || !values[@"name"] || !values[@"visible"] || !values[@"color"])
   @throw SlateFailure(@"공유 캘린더 정보가 일부 없습니다.");
  NSMutableDictionary *item = [@{@"id":identity, @"source":source, @"name":values[@"name"],
                                  @"visible":values[@"visible"], @"color":values[@"color"]} mutableCopy];
  if ([source isEqual:@"ical"]) {
   if (!SlateValidIcalURL(url) || ![SlateIcalIdentity(url) isEqual:identity])
    @throw SlateFailure(@"공유 캘린더 연결 주소가 올바르지 않습니다.");
   item[@"url"] = url;
  } else if ([identity hasPrefix:@"ical-"]) {
   @throw SlateFailure(@"공유 캘린더 종류가 올바르지 않습니다.");
  }
  [items addObject:item];
 }
 return items;
}

@interface SlateIcalService (Sharing)
- (id)sharing:(NSString *)method arguments:(NSDictionary *)args;
@end

@implementation SlateIcalService (Sharing)

- (NSDictionary *)checkBinding:(id)provided sharing:(NSDictionary *)sharing {
 NSDictionary *actual = GoogleObject(SlateCalendarJSON([self.repository call:@"settings.get" arguments:@{@"key":@"sync.binding"}]));
 NSDictionary *requested = GoogleObject(provided);
 NSString *url = GoogleString(requested[@"url"]), *user = GoogleString(requested[@"userId"]);
 if (!url.length || !user.length || ![url isEqual:actual[@"url"]] || ![user isEqual:actual[@"userId"]])
  @throw SlateFailure(@"같은 Slate 동기화 계정으로 로그인해 주세요.");
 NSDictionary *binding = @{@"url":url, @"userId":user};
 if (sharing.count && ![binding isEqual:sharing[@"binding"]])
  @throw SlateFailure(@"이 캘린더 공유는 다른 Slate 계정에 연결되어 있습니다.");
 return binding;
}

- (NSArray *)currentSharedCalendars:(NSDictionary *)state sharing:(NSDictionary *)sharing {
 NSDictionary *feeds = state[@"feeds"];
 id selected = [self preference:SlateCalendarVisibility from:state];
 if (selected != NSNull.null) {
  selected = SlateCalendarJSON(selected);
  if (![selected isKindOfClass:NSArray.class]) @throw SlateFailure(@"캘린더 표시 설정을 확인해 주세요.");
 } else {
  NSString *choice = GoogleString([self preference:SlateCalendarChoice from:state]);
  if (!choice.length || ([choice hasPrefix:@"ical-"] && !feeds[choice]))
   choice = [feeds.allKeys sortedArrayUsingSelector:@selector(compare:)].firstObject;
  selected = choice.length ? @[choice] : @[];
 }
 NSDictionary *colors = GoogleObject(SlateCalendarJSON([self preference:SlateCalendarColors from:state]));
 NSMutableDictionary *rows = [NSMutableDictionary dictionary];
 NSSet *visible = [NSSet setWithArray:selected];
 for (NSString *identity in feeds) {
  NSDictionary *feed = feeds[identity];
  rows[identity] = @{@"id":identity, @"source":@"ical", @"url":feed[@"url"], @"name":feed[@"name"] ?: @"Google Calendar",
                     @"visible":@([visible containsObject:identity]), @"color":colors[identity] ?: NSNull.null};
 }
 NSMutableDictionary *oauthNames = [NSMutableDictionary dictionary];
 for (id identity in selected) {
  if (!SlateCalendarIDValid(identity)) @throw SlateFailure(@"캘린더 식별자가 올바르지 않습니다.");
  if (![identity hasPrefix:@"ical-"]) oauthNames[identity] = identity;
 }
 for (NSDictionary *row in sharing[@"baseline"]) {
  if ([row[@"source"] isEqual:@"oauth"]) oauthNames[row[@"id"]] = row[@"name"];
 }
 for (NSString *identity in oauthNames) {
  rows[identity] = @{@"id":identity, @"source":@"oauth", @"name":oauthNames[identity],
                     @"visible":@([visible containsObject:identity]), @"color":NSNull.null};
 }
 return [rows objectsForKeys:[rows.allKeys sortedArrayUsingSelector:@selector(compare:)] notFoundMarker:NSNull.null];
}

- (void)applySharedCalendars:(NSArray *)items to:(NSMutableDictionary *)state {
 NSDictionary *feeds = state[@"feeds"];
 NSMutableDictionary *next = [NSMutableDictionary dictionary], *archived = [state[@"archived"] mutableCopy];
 NSMutableDictionary *preferences = [state[@"preferences"] mutableCopy], *colors = [NSMutableDictionary dictionary];
 NSMutableArray *ids = [NSMutableArray array], *visible = [NSMutableArray array];
 for (NSDictionary *item in items) {
  NSString *identity = item[@"id"];
  [ids addObject:identity];
  if ([item[@"visible"] boolValue]) [visible addObject:identity];
  if (![item[@"source"] isEqual:@"ical"]) continue;
  NSMutableDictionary *feed = [feeds[identity] mutableCopy] ?: [archived[identity] mutableCopy] ?: [NSMutableDictionary dictionary];
  feed[@"url"] = item[@"url"];
  feed[@"name"] = item[@"name"];
  next[identity] = feed;
  [archived removeObjectForKey:identity];
  if (item[@"color"] != NSNull.null) colors[identity] = item[@"color"];
 }
 if (next.count > 100) @throw SlateFailure(@"비공개 iCal 연결은 최대 100개까지 지원합니다.");
 for (NSString *identity in feeds) if (!next[identity]) archived[identity] = feeds[identity];
 NSString *chosen = GoogleString([self preference:SlateCalendarChoice from:state]);
 if (!chosen.length || ![ids containsObject:chosen]) preferences[SlateCalendarChoice] = visible.firstObject ?: ids.firstObject ?: @"";
 preferences[SlateCalendarVisibility] = SlateCalendarJSONText(visible);
 preferences[SlateCalendarColors] = SlateCalendarJSONText(colors);
 state[@"feeds"] = next;
 state[@"archived"] = archived;
 state[@"preferences"] = preferences;
}

- (id)sharing:(NSString *)method arguments:(NSDictionary *)args {
 NSMutableDictionary *state = [self load];
 NSMutableDictionary *sharing = [GoogleObject(state[@"sharing"]) mutableCopy];
 BOOL paired = sharing.count > 0, enabled = [sharing[@"enabled"] boolValue];
 if ([method isEqual:@"google.sharing.status"])
  return @{@"supported":@YES, @"paired":@(paired), @"enabled":@(enabled), @"lastSyncedAt":sharing[@"lastSyncedAt"] ?: @""};

 NSDictionary *binding = [self checkBinding:args[@"binding"] sharing:sharing];
 if ([method isEqual:@"google.sharing.code"]) {
  if (!paired) @throw SlateFailure(@"먼저 캘린더 공유를 켜 주세요.");
  return sharing[@"code"];
 }
 if ([method isEqual:@"google.sharing.enable"]) {
  NSString *code = args[@"code"];
  if (!SlateCalendarMatches(code, @"\\ASLATE1-[-_A-Za-z0-9]{42}[AEIMQUYcgkosw048]\\z"))
   @throw SlateFailure(@"캘린더 연결코드를 확인해 주세요.");
  if (paired && ![code isEqual:sharing[@"code"]]) @throw SlateFailure(@"기존 기기의 캘린더 연결코드를 사용해 주세요.");
  if (!paired) {
   NSString *device = [[NSUUID.UUID.UUIDString stringByReplacingOccurrencesOfString:@"-" withString:@""] lowercaseString];
   [sharing addEntriesFromDictionary:@{@"binding":binding, @"code":code, @"device":device,
      @"document":@{@"version":@1, @"entries":@{}}, @"baseline":@[], @"bootstrap":@YES}];
  }
  sharing[@"enabled"] = @YES;
 } else if ([method isEqual:@"google.sharing.pause"]) {
  if (!enabled) return @YES;
  sharing[@"enabled"] = @NO;
 } else if ([method isEqual:@"google.sharing.read"] || [method isEqual:@"google.sharing.apply"]) {
  BOOL apply = [method isEqual:@"google.sharing.apply"];
  if (!enabled) {
   if (apply) @throw SlateFailure(@"캘린더 공유가 중지되어 있습니다.");
   return NSNull.null;
  }
  NSArray *current = [self currentSharedCalendars:state sharing:sharing];
  NSString *fingerprint = SlateCalendarFingerprint(current);
  if (!apply) {
   return @{@"device":sharing[@"device"], @"code":sharing[@"code"], @"document":sharing[@"document"],
            @"baseline":sharing[@"baseline"], @"current":current, @"fingerprint":fingerprint, @"bootstrap":sharing[@"bootstrap"]};
  }
  if (![fingerprint isEqual:args[@"fingerprint"]])
   @throw SlateFailure(@"캘린더 설정이 변경되어 다음 동기화에서 다시 확인합니다.");
  NSDictionary *document = args[@"document"];
  NSArray *items = SlateSharedCalendarItems(document);
  BOOL changed = ![fingerprint isEqual:SlateCalendarFingerprint(items)];
  if (changed) [self applySharedCalendars:items to:state];
  if (changed || [sharing[@"bootstrap"] boolValue] || ![sharing[@"document"] isEqual:document]) {
   sharing[@"document"] = document;
   sharing[@"baseline"] = items;
   sharing[@"bootstrap"] = @NO;
   state[@"sharing"] = sharing;
   [self save:state];
  }
  return @{@"changed":@(changed)};
 } else if ([method isEqual:@"google.sharing.synced"]) {
  if (!enabled) return @YES;
  sharing[@"lastSyncedAt"] = Now();
 } else {
  @throw SlateFailure(@"지원하지 않는 캘린더 공유 요청입니다.");
 }
 state[@"sharing"] = sharing;
 [self save:state];
 return @YES;
}
@end
