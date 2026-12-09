static NSDictionary *CalendarFixtureEntry(NSString *url, NSString *name, BOOL visible, id color) {
 NSMutableDictionary *row = [NSMutableDictionary dictionary];
 NSDictionary *values = @{@"source":url ? @"ical" : @"oauth", @"url":url ?: NSNull.null,
                          @"name":name, @"present":@YES, @"visible":@(visible), @"color":color};
 NSInteger clock = 1;
 for (NSString *field in @[@"source", @"url", @"name", @"present", @"visible", @"color"])
  row[field] = @{@"clock":@(clock++), @"writer":@"10000000000000000000000000000001", @"value":values[field]};
 return row;
}

static void CalendarSharingSelfTest(void) {
 NSUInteger checks = 0;
 SlateGoogleTestRepository *repo = [SlateGoogleTestRepository new];
 SlateGoogleConnection *connection = [[SlateGoogleConnection alloc] initWithRepository:repo];
 NSString *first = @"https://calendar.google.com/calendar/ical/fixture1/private-Ab123/basic.ics";
 NSString *second = @"https://calendar.google.com/calendar/ical/fixture2/private-Ab456/basic.ics";
 NSString *one = SlateIcalIdentity(first), *two = SlateIcalIdentity(second);
 NSString *ics = @"BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n";
 NSDictionary *binding = @{@"url":@"https://fixture.supabase.co", @"userId":@"fixture-owner"};
 NSString *code = [@"SLATE1-" stringByPaddingToLength:50 withString:@"A" startingAtIndex:0];
 NSString *legacy = SlateCalendarJSONText(@{@"url":first, @"ics":ics, @"name":@"Legacy", @"fetchedAt":Now()});
 repo.values = [@{SlateIcalKey:legacy, @"sync.binding":SlateCalendarJSONText(binding), SlateCalendarChoice:one,
                  @"sync.session":@"synthetic-slate-session"} mutableCopy];
 connection.ical.fetchFeed = ^NSString *(NSString *url) { return ics; };

 NSDictionary *state = [connection handle:@"google.status" arguments:@{}];
 GoogleCheck([state[@"connected"] boolValue] && [state[@"readOnly"] boolValue], @"Read legacy feed", &checks);
 GoogleCheck([repo.values[SlateIcalKey] isEqual:legacy] &&
             [[connection handle:@"google.events" arguments:@{@"calendarId":one}][@"ics"] isEqual:ics], @"Read retains legacy bytes and ID", &checks);
 GoogleCheck(![GoogleJSON(state) containsString:@"private-"] &&
             SlateCalendarPrivateSetting(SlateIcalKey) && SlateCalendarPrivateSetting(@"google.sharing.private"), @"Status and generic settings guard protect private values", &checks);
 GoogleCheck([[connection handle:@"google.connect" arguments:@{@"url":second, @"name":@"Second", @"add":@YES}][@"added"] boolValue], @"Add second private feed", &checks);
 GoogleCheck(![[connection handle:@"google.connect" arguments:@{@"url":first, @"name":@"Overwrite", @"add":@YES}][@"added"] boolValue] &&
             [[[connection.ical load][@"feeds"] objectForKey:one][@"name"] isEqual:@"Legacy"], @"Duplicate preserves cache and label", &checks);
 SlateGoogleOAuth *oauth = [[SlateGoogleTestOAuth alloc] initWithRepository:repo];
 GoogleSeed(oauth, @"2099-01-01T00:00:00Z");
 oauth.transport = ^NSDictionary *(NSURLRequest *request) {
  return GoogleTestReply(200, @{@"items":@[@{@"id":@"fixture-oauth", @"summary":@"Account calendar", @"accessRole":@"owner"}]});
 };
 connection.oauth = oauth;
 repo.values[@"google.connectionMode"] = @"oauth";
 GoogleCheck([[connection handle:@"google.status" arguments:@{}][@"mode"] isEqual:@"mixed"] &&
             [[connection handle:@"google.calendars" arguments:@{}][@"items"] count] == 3 &&
             [[connection handle:@"google.events" arguments:@{@"calendarId":two, @"force":@YES}][@"ics"] isEqual:ics],
             @"OAuth and iCal route independently", &checks);
 NSDictionary *noBinding = @{@"url":binding[@"url"], @"userId":@"other"};
 GoogleCheck(GoogleFails(^{[connection handle:@"google.sharing.enable" arguments:@{@"binding":noBinding, @"code":code}];}, @"로그인"), @"Reject wrong binding", &checks);
 GoogleCheck(GoogleFails(^{[connection handle:@"google.sharing.enable" arguments:@{@"binding":binding, @"code":@"invalid"}];}, @"연결코드"), @"Reject invalid code", &checks);
 [connection handle:@"google.sharing.enable" arguments:@{@"binding":binding, @"code":code}];
 GoogleCheck([[connection handle:@"google.sharing.code" arguments:@{@"binding":binding}] isEqual:code], @"Store code in the existing secure envelope", &checks);
 NSDictionary *read = [connection handle:@"google.sharing.read" arguments:@{@"binding":binding}];
 GoogleCheck([read[@"bootstrap"] boolValue] && [read[@"current"] count] == 2 && ![GoogleJSON(read[@"current"]) containsString:@"VCALENDAR"], @"Snapshot excludes event caches and tokens", &checks);
 NSDictionary *document = @{@"version":@1, @"entries":@{
   one:CalendarFixtureEntry(first, @"Shared name", NO, @"#123456"),
   @"fixture-oauth":CalendarFixtureEntry(nil, @"fixture-oauth", YES, NSNull.null)
 }};
 NSMutableDictionary *apply = [@{@"binding":binding, @"fingerprint":read[@"fingerprint"], @"document":document} mutableCopy];
 [connection handle:@"settings.set" arguments:@{@"key":SlateCalendarVisibility, @"value":SlateCalendarJSONText(@[one,two])}];
 GoogleCheck(GoogleFails(^{[connection handle:@"google.sharing.apply" arguments:apply];}, @"변경되어"), @"Concurrent selection change rejects stale apply", &checks);
 read = [connection handle:@"google.sharing.read" arguments:@{@"binding":binding}];
 apply[@"fingerprint"] = read[@"fingerprint"];
 apply[@"document"] = @{@"version":@1, @"entries":@{two:CalendarFixtureEntry(first, @"Bad ID", YES, NSNull.null)}};
 GoogleCheck(GoogleFails(^{[connection handle:@"google.sharing.apply" arguments:apply];}, @"연결 주소"), @"Verify URL and identity natively", &checks);
 apply[@"document"] = document;
 NSString *saved = repo.values[SlateIcalKey], *grant = repo.values[SlateGoogleVaultKey];
 repo.failSave = YES;
 GoogleCheck(GoogleFails(^{[connection handle:@"google.sharing.apply" arguments:apply];}, @"persistence") &&
             [repo.values[SlateIcalKey] isEqual:saved], @"Failed settings apply is atomic", &checks);
 repo.failSave = NO;
 GoogleCheck([[connection handle:@"google.sharing.apply" arguments:apply][@"changed"] boolValue], @"Apply shared source, color and selection", &checks);
 NSDictionary *stored = [connection.ical load];
 GoogleCheck([stored[@"feeds"][one][@"ics"] isEqual:ics] && [stored[@"archived"][two][@"ics"] isEqual:ics] &&
             [repo.values[SlateGoogleVaultKey] isEqual:grant] && [repo.values[@"sync.session"] isEqual:@"synthetic-slate-session"], @"Keep caches and credentials during sharing", &checks);
 SlateGoogleConnection *restarted = [[SlateGoogleConnection alloc] initWithRepository:repo];
 GoogleCheck([SlateCalendarJSON([restarted handle:@"settings.get" arguments:@{@"key":SlateCalendarVisibility}]) isEqual:@[@"fixture-oauth"]] &&
             [SlateCalendarJSON([restarted handle:@"settings.get" arguments:@{@"key":SlateCalendarColors}]) isEqual:@{one:@"#123456"}], @"Shared preferences persist after reopening", &checks);
 [restarted handle:@"google.sharing.pause" arguments:@{@"binding":binding}];
 GoogleCheck([restarted handle:@"google.sharing.read" arguments:@{@"binding":binding}] == NSNull.null &&
             [[restarted.ical load][@"feeds"] count] == 1, @"Pause retains existing connections", &checks);
 [restarted handle:@"google.sharing.enable" arguments:@{@"binding":binding, @"code":code}];
 [restarted handle:@"google.sharing.synced" arguments:@{@"binding":binding}];
 GoogleCheck([[restarted handle:@"google.sharing.status" arguments:@{}][@"lastSyncedAt"] length] > 0, @"Resume same pairing and save receipt time", &checks);
 printf("Slate Mac calendar connection/sharing offline checks passed: %lu\n", (unsigned long)checks);
}
