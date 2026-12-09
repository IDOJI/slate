static void SyncStoreSelfTest(void) {
    NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-sync-test-" stringByAppendingString:NSUUID.UUID.UUIDString]];
    // Isolated temporary SQLite only. No account, credential or network access.
    SlateRepository *repo=[[SlateRepository alloc]initWithDataDirectory:root];
    NSString *now=Now();NSMutableDictionary *row=[@{@"id":@"sync-test",@"categoryId":@"inbox",@"sectionId":NSNull.null,@"title":@"original",@"notes":@"memo",@"sortKey":@"m0",@"scheduledDate":NSNull.null,@"scheduledStartMinute":NSNull.null,@"scheduledEndMinute":NSNull.null,@"deadlineDate":NSNull.null,@"ddayEnabled":@NO,@"completedAt":NSNull.null,@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null}mutableCopy];
    [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":row}]}];
    NSDictionary *first=[[repo call:@"sync.pending" arguments:@{}]firstObject];
    if(![first[@"baseKnown"]boolValue]||first[@"base"]!=NSNull.null)@throw SlateFailure(@"New-row baseline was not captured atomically");
    [repo call:@"sync.ack" arguments:@{@"ids":@[first[@"id"]]}];
    row[@"title"]=@"local";[repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":row}]}];
    NSDictionary *pending=[[repo call:@"sync.pending" arguments:@{}]firstObject];
    if(![pending[@"base"][@"title"]isEqual:@"original"])@throw SlateFailure(@"Edit baseline lost");
    NSMutableDictionary *remote=[row mutableCopy];remote[@"title"]=@"remote";remote[@"notes"]=@"remote memo";
    NSMutableDictionary *candidate=[remote mutableCopy];candidate[@"title"]=@"local";
    NSDictionary *choice=@{@"entity":@"tasks",@"entityId":@"sync-test",@"ids":@[pending[@"id"]],@"remote":remote,@"candidate":candidate,@"choice":@"local"};
    [repo call:@"sync.resolve" arguments:choice];
    NSDictionary *rebased=[[repo call:@"sync.pending" arguments:@{}]firstObject];
    if([rebased[@"id"]isEqual:pending[@"id"]]||![rebased[@"base"][@"title"]isEqual:@"remote"]||![rebased[@"payload"][@"notes"]isEqual:@"remote memo"])@throw SlateFailure(@"Conflict choice did not preserve the remote fields and new receipt identity");
    BOOL rejected=NO;@try{[repo call:@"sync.resolve" arguments:choice];}@catch(NSException *e){rejected=YES;}if(!rejected)@throw SlateFailure(@"Stale choice accepted");
    [repo call:@"sync.cache.set" arguments:@{@"key":@"cursor",@"value":@"9007199254740993"}];repo=nil;
    repo=[[SlateRepository alloc]initWithDataDirectory:root];
    if(![[repo call:@"sync.cache.get" arguments:@{@"key":@"cursor"}]isEqual:@"9007199254740993"])@throw SlateFailure(@"Sync cursor did not survive restart");
    NSMutableDictionary *useRemote=[choice mutableCopy];useRemote[@"ids"]=@[rebased[@"id"]];useRemote[@"choice"]=@"remote";[repo call:@"sync.resolve" arguments:useRemote];
    if([[repo call:@"sync.pending" arguments:@{}]count]!=0||![[repo syncRow:@"tasks" identity:@"sync-test"][@"title"]isEqual:@"remote"])@throw SlateFailure(@"Remote choice did not commit atomically");
    if(![[repo call:@"sync.cache.get" arguments:@{@"key":@"cursor"}]isEqual:@"0"])@throw SlateFailure(@"Conflict resolution did not replay skipped server rows");
    printf("Slate sync baseline, resolution, stale-preview and restart tests passed\n");
}
