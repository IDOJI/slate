// Read-only change feed for the Mac Google connection.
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
