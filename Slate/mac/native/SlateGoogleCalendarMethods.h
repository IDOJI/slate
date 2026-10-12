// Included inside SlateGoogleOAuth. No credential UI or independent token store.
- (NSDictionary *)configuration {
    NSDictionary *saved=GoogleObject([self loadVault][@"config"]);if(saved.count)return saved;
    NSURL *url=[NSBundle.mainBundle URLForResource:@"GoogleOAuth" withExtension:@"json"];
    if(!url)return @{};NSData *data=[NSData dataWithContentsOfURL:url];
    if(!data||data.length>65536)@throw SlateFailure(@"앱의 Google 로그인 설정을 읽지 못했습니다.");
    return GoogleDesktopConfig([NSJSONSerialization JSONObjectWithData:data options:0 error:nil]);
}
- (NSDictionary *)changes:(NSDictionary *)args {
    NSString *calendar=GoogleID(args[@"calendarId"],NO);
    NSMutableDictionary *query=[@{@"singleEvents":@"false",@"showDeleted":@"true",@"maxResults":@"2500",@"fields":@"items(id,etag,status),nextPageToken,nextSyncToken"}mutableCopy];
    for(NSString *key in @[@"syncToken",@"pageToken"]){NSString *value=GoogleString(args[key]);if(value.length>8192||[value rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound)@throw SlateFailure(@"Google 동기화 토큰이 올바르지 않습니다.");if(value.length)query[key]=value;}
    NSString *url=[NSString stringWithFormat:@"https://www.googleapis.com/calendar/v3/calendars/%@/events?%@",GoogleEncode(calendar),GoogleForm(query)];
    NSDictionary *response=[self request:url method:@"GET" fields:nil bearer:[self accessToken] etag:nil];
    if([response[@"status"]integerValue]==410&&query[@"syncToken"])return @{@"reset":@YES};
    NSMutableDictionary *result=[[self checked:response]mutableCopy];if(!result[@"items"])result[@"items"]=@[];return result;
}
- (NSDictionary *)createEvent:(NSDictionary *)args {
    NSString *calendar=GoogleID(args[@"calendarId"],NO),*requestID=GoogleID(args[@"requestId"],YES),*title=[GoogleString(args[@"title"])stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet],*notes=GoogleString(args[@"notes"]);
    if(!title.length||title.length>500||notes.length>50000)@throw SlateFailure(@"Google 일정 제목과 내용을 확인하세요.");
    NSDictionary *start,*end;
    if(args[@"startDate"]||args[@"endDate"]){NSString *a=GoogleString(args[@"startDate"]),*b=GoogleString(args[@"endDate"]);NSDateFormatter *f=[NSDateFormatter new];f.locale=[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];f.timeZone=[NSTimeZone timeZoneForSecondsFromGMT:0];f.dateFormat=@"yyyy-MM-dd";f.lenient=NO;NSDate *x=[f dateFromString:a],*y=[f dateFromString:b];if(!x||!y||![[f stringFromDate:x]isEqual:a]||![[f stringFromDate:y]isEqual:b]||[y timeIntervalSinceDate:x]!=86400)@throw SlateFailure(@"종일 일정의 날짜를 확인하세요.");start=@{@"date":a};end=@{@"date":b};}
    else {GoogleRange(args[@"start"],args[@"end"]);start=@{@"dateTime":args[@"start"]};end=@{@"dateTime":args[@"end"]};}
    [self requireWriter:calendar];NSString *eventID=GoogleEventIdentity([@"request:" stringByAppendingString:requestID]),*path=[NSString stringWithFormat:@"calendars/%@/events",GoogleEncode(calendar)];
    NSDictionary *body=@{@"id":eventID,@"summary":title,@"description":notes,@"start":start,@"end":end,@"extendedProperties":@{@"private":@{@"slateRequestId":requestID}}};
    NSDictionary *response=[self request:[@"https://www.googleapis.com/calendar/v3/" stringByAppendingFormat:@"%@?sendUpdates=none",path]method:@"POST" fields:body bearer:[self accessToken] etag:nil];
    NSDictionary *saved;if([response[@"status"]integerValue]==409){saved=[self api:[path stringByAppendingFormat:@"/%@",eventID]method:@"GET" fields:nil etag:nil];if(![GoogleObject(GoogleObject(saved[@"extendedProperties"])[@"private"])[@"slateRequestId"]isEqual:requestID]||[saved[@"status"]isEqual:@"cancelled"])@throw SlateFailure(@"중복되거나 삭제된 일정입니다. 기존 일정은 변경하지 않았습니다.");}else saved=[self checked:response];self.lastSyncedAt=Now();return saved;
}
- (NSDictionary *)deleteEvent:(NSDictionary *)args {
    NSString *calendar=GoogleID(args[@"calendarId"],NO),*event=GoogleID(args[@"eventId"],YES),*etag=GoogleString(args[@"etag"]);
    if(!etag.length||etag.length>1024||[etag rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound)@throw SlateFailure(@"최신 Google 일정을 불러온 뒤 삭제하세요.");
    [self requireWriter:calendar];NSString *path=[NSString stringWithFormat:@"calendars/%@/events/%@",GoogleEncode(calendar),GoogleEncode(event)];NSDictionary *original=[self api:path method:@"GET" fields:nil etag:nil];
    if(original[@"recurrence"]||original[@"recurringEventId"])@throw SlateFailure(@"반복 일정은 Google Calendar에서 변경해 주세요.");
    if(![original[@"etag"]isEqual:etag])@throw SlateFailure(@"다른 곳에서 이 일정이 변경되었습니다. 새로고침 후 다시 삭제해 주세요.");
    [self api:[path stringByAppendingString:@"?sendUpdates=none"]method:@"DELETE" fields:nil etag:etag];self.lastSyncedAt=Now();return @{@"deleted":@YES};
}
