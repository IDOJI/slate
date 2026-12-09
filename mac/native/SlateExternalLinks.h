// Trusted-document bridge only. Never open file/data/script URLs from task text.
static NSURL *SlateExternalWebURL(id value) {
    if (![value isKindOfClass:NSString.class] || ![value length] || [value length]>4096 ||
        [value rangeOfString:@"\\"].location!=NSNotFound ||
        [value rangeOfCharacterFromSet:NSCharacterSet.controlCharacterSet].location!=NSNotFound ||
        ![value isEqual:[value stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet]])
        @throw SlateFailure(@"HTTP 또는 HTTPS 웹 주소만 열 수 있습니다.");
    NSURLComponents *parts=[NSURLComponents componentsWithString:value];
    NSString *scheme=parts.scheme.lowercaseString;
    NSURL *url=parts.URL;
    if (!url || ![@[@"http",@"https"]containsObject:scheme] || !parts.host.length || parts.user || parts.password)
        @throw SlateFailure(@"HTTP 또는 HTTPS 웹 주소만 열 수 있습니다.");
    return url;
}
static void ExternalLinksSelfTest(void) {
    NSArray *valid=@[@"https://example.com/a?b=1#c",@"http://localhost:8080/a",@"HTTPS://example.com/"];
    for(NSString *value in valid)if(!SlateExternalWebURL(value))@throw SlateFailure(@"External link accepted URL failed");
    NSArray *invalid=@[@"",@"javascript:alert(1)",@"data:text/html,hello",@"file:///etc/passwd",@"mailto:a@example.com",@"https://user:secret@example.com/",@"https://example.com\\evil",@"https:///missing",@"https://example.com\n",@" https://example.com",[NSString stringWithFormat:@"https://example.com/%@",[@"" stringByPaddingToLength:4096 withString:@"x" startingAtIndex:0]],@1,NSNull.null];
    for(id value in invalid){BOOL rejected=NO;@try{SlateExternalWebURL(value);}@catch(NSException *error){rejected=YES;}if(!rejected)@throw SlateFailure(@"Unsafe external link was accepted");}
    printf("Slate HTTP-only external link gate tests passed (16 checks; no browser launched)\n");
}
