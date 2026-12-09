// Shared Windows 0.6.155 lifecycle contract; never rewrite remote records here.
- (BOOL)isLegacyProject:(NSDictionary *)row {
    NSString *key=row[@"sortKey"];
    if(![key isKindOfClass:NSString.class])return NO;
    NSRegularExpression *pattern=[NSRegularExpression regularExpressionWithPattern:@"^~project-legacy-v1:(\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d\\.\\d{3}Z)\\|(.+)$" options:0 error:NULL];
    NSTextCheckingResult *match=[pattern firstMatchInString:key options:0 range:NSMakeRange(0,key.length)];
    if(!match)return NO;
    NSString *stamp=[key substringWithRange:[match rangeAtIndex:1]];
    NSISO8601DateFormatter *format=[NSISO8601DateFormatter new];format.formatOptions=NSISO8601DateFormatWithInternetDateTime|NSISO8601DateFormatWithFractionalSeconds;
    NSDate *date=[format dateFromString:stamp];return date&&[[format stringFromDate:date]isEqual:stamp];
}
- (void)validateProjectLifecycle:(NSArray *)changes archived:(NSSet *)archived {
    for(NSDictionary *change in changes){
        NSString *entity=change[@"entity"];NSDictionary *row=change[@"value"];
        if([entity isEqual:@"categories"]&&[self isLegacyProject:row]){
            NSString *identity=row[@"id"];
            if([identity isEqual:@"inbox"]||[identity hasPrefix:@"slate_"])@throw SlateFailure(@"수집함은 레거시로 전환할 수 없습니다.");
        }
        if(![entity isEqual:@"categories"]&&[archived containsObject:row[@"categoryId"]])@throw SlateFailure(@"레거시 프로젝트는 복원한 뒤 수정할 수 있습니다.");
    }
}
