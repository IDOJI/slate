static void KeepBothSelfTest(void) {
    NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-keep-both-" stringByAppendingString:NSUUID.UUID.UUIDString]];
    SlateRepository *repo=[[SlateRepository alloc]initWithDataDirectory:root];NSString *now=Now();
    NSDictionary *local=@{@"id":@"fork-source",@"categoryId":@"inbox",@"sectionId":NSNull.null,@"title":@"local title",@"notes":@"local memo\n<!-- checklist retained -->",@"sortKey":@"a0",@"scheduledDate":@"2026-11-08",@"scheduledStartMinute":@600,@"scheduledEndMinute":@660,@"deadlineDate":@"2026-11-09",@"ddayEnabled":@YES,@"completedAt":now,@"createdAt":now,@"updatedAt":now,@"deletedAt":now};
    [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":local}]}];
    NSArray *pending=[repo pending];NSMutableDictionary *remote=[local mutableCopy];remote[@"title"]=@"remote title";remote[@"notes"]=@"remote memo";remote[@"deletedAt"]=NSNull.null;
    NSString *copyID=@"conflict_0123456789abcdef0123456789abcdef";
    NSDictionary *item=@{@"entity":@"tasks",@"ids":@[pending.lastObject[@"id"]],@"local":local,@"remote":remote,@"copyId":copyID};
    NSDictionary *args=@{@"conflicts":@[item],@"parents":@[],@"deferRemote":@NO};
    // Stale payload with the same IDs must roll back without an archive or ack.
    NSMutableDictionary *stale=[item mutableCopy],*wrong=[local mutableCopy];wrong[@"notes"]=@"stale preview";stale[@"local"]=wrong;
    BOOL rejected=NO;@try{[repo call:@"sync.keepBoth" arguments:@{@"conflicts":@[stale],@"parents":@[]}];}@catch(NSException *e){rejected=YES;}
    if(!rejected||[repo pending].count!=1||[repo.db query:@"SELECT * FROM sync_preserved_conflicts" values:@[]].count)@throw SlateFailure(@"Stale keep-both preview was not atomic");
    NSMutableDictionary *invalidParent=[remote mutableCopy],*broken=[item mutableCopy];invalidParent[@"categoryId"]=@"missing-parent";broken[@"remote"]=invalidParent;
    rejected=NO;@try{[repo call:@"sync.keepBoth" arguments:@{@"conflicts":@[broken],@"parents":@[]}];}@catch(NSException *e){rejected=YES;}
    if(!rejected||[repo pending].count!=1||[repo.db query:@"SELECT * FROM sync_preserved_conflicts" values:@[]].count)@throw SlateFailure(@"Failed copy did not roll back its archive and queue retirement");
    [repo call:@"sync.keepBoth" arguments:args];
    NSArray *after=[repo pending];if(after.count!=1||![after.firstObject[@"entityId"]isEqual:copyID])@throw SlateFailure(@"Original queue was not replaced by a durable copy");
    NSDictionary *copy=after.firstObject[@"payload"];
    for(NSString *field in [SlateRepository fields:@"tasks"])if(![@[@"id",@"title"]containsObject:field]&&![copy[field]isEqual:local[field]])@throw SlateFailure(@"Copy lost local content or state");
    NSDictionary *saved=[repo.db query:@"SELECT local_payload,remote_payload FROM sync_preserved_conflicts" values:@[]].firstObject;
    NSDictionary *savedLocal=[NSJSONSerialization JSONObjectWithData:[saved[@"local_payload"]dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    NSDictionary *savedRemote=[NSJSONSerialization JSONObjectWithData:[saved[@"remote_payload"]dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
    if(![savedLocal isEqual:local]||![savedRemote isEqual:remote])@throw SlateFailure(@"Full original versions were not preserved");
    rejected=NO;@try{[repo call:@"sync.keepBoth" arguments:args];}@catch(NSException *e){rejected=YES;}if(!rejected||[repo pending].count!=1)@throw SlateFailure(@"Keep-both retry made a duplicate");
    repo=nil;repo=[[SlateRepository alloc]initWithDataDirectory:root];
    if([repo pending].count!=1||[repo.db query:@"SELECT copy_id FROM sync_preserved_conflicts" values:@[]].count!=1)@throw SlateFailure(@"Preserved copies did not survive restart");
    if(![[repo.db query:@"SELECT title FROM tasks WHERE id='fork-source'" values:@[]].firstObject[@"title"]isEqual:@"remote title"])@throw SlateFailure(@"Server original was overwritten");
    printf("Slate keep-both atomic archive, exact content/state, stale-preview, retry and restart tests passed\n");
}
