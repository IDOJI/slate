// Explicit local export only. No account/settings/clipboard reads.
- (NSString *)activityText:(NSDictionary *)arguments {
    id text=arguments[@"text"];
    if(![text isKindOfClass:NSString.class]||[text lengthOfBytesUsingEncoding:NSUTF8StringEncoding]>8*1024*1024||![[text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet]length])@throw SlateFailure(@"활동 기록 텍스트가 올바르지 않습니다.");
    return text;
}
- (NSDictionary *)exportActivity:(NSDictionary *)arguments {
    NSString *text=[self activityText:arguments];
    NSURL *folder=[self.dataDirectory URLByAppendingPathComponent:@"exports" isDirectory:YES];
    if(![folder.URLByResolvingSymlinksInPath.path isEqual:[self.dataDirectory.URLByResolvingSymlinksInPath URLByAppendingPathComponent:@"exports"].path])@throw SlateFailure(@"내보내기 연결 폴더는 사용할 수 없습니다.");
    NSError *error=nil;
    if(![NSFileManager.defaultManager createDirectoryAtURL:folder withIntermediateDirectories:YES attributes:@{NSFilePosixPermissions:@0700} error:&error])@throw SlateFailure(@"활동 기록 저장 폴더를 만들 수 없습니다.");
    NSURL *file=[folder URLByAppendingPathComponent:[NSString stringWithFormat:@"Slate-activity-%@.txt",NSUUID.UUID.UUIDString]];
    NSMutableData *bytes=[NSMutableData dataWithBytes:"\357\273\277" length:3];[bytes appendData:[text dataUsingEncoding:NSUTF8StringEncoding]];
    if(![bytes writeToURL:file options:NSDataWritingWithoutOverwriting error:&error])@throw SlateFailure(@"활동 기록을 저장하지 못했습니다.");
    if(![NSFileManager.defaultManager setAttributes:@{NSFilePosixPermissions:@0600} ofItemAtPath:file.path error:&error])@throw SlateFailure(@"활동 기록의 파일 권한을 확인하지 못했습니다.");
    return @{@"path":file.path};
}
