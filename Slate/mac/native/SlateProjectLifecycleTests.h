static void ProjectLifecycleSelfTest(void) {
 NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-project-lifecycle-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
 @try{
  SlateRepository *repo=[[SlateRepository alloc]initWithDataDirectory:root];NSString *at=Now();
  NSMutableDictionary *project=[@{@"id":@"lifecycle_project",@"name":@"Synthetic project",@"sortKey":@"~project-auto-color-v1:blue|001",@"createdAt":at,@"updatedAt":at,@"deletedAt":NSNull.null}mutableCopy];
  NSMutableDictionary *task=[@{@"id":@"lifecycle_task",@"categoryId":@"lifecycle_project",@"sectionId":NSNull.null,@"title":@"Synthetic task",@"notes":@"",@"sortKey":@"001",@"scheduledDate":NSNull.null,@"scheduledStartMinute":NSNull.null,@"scheduledEndMinute":NSNull.null,@"deadlineDate":NSNull.null,@"ddayEnabled":@NO,@"completedAt":NSNull.null,@"createdAt":at,@"updatedAt":at,@"deletedAt":NSNull.null}mutableCopy];
  [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"categories",@"value":project},@{@"entity":@"tasks",@"value":task}]}];
  NSString *order=project[@"sortKey"];project[@"sortKey"]=[NSString stringWithFormat:@"~project-legacy-v1:%@|%@",at,order];
  NSUInteger pending=repo.pending.count;
  [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"categories",@"value":project}]}];
  NSDictionary *archived=repo.snapshot;
  if(repo.pending.count!=pending+1||![archived[@"tasks"] containsObject:task])@throw SlateFailure(@"Unfinished project archive must preserve the task and enqueue only the project");
  SlateRepository *archivedReopened=[[SlateRepository alloc]initWithDataDirectory:root];
  if(![archivedReopened.snapshot isEqual:archived])@throw SlateFailure(@"Unfinished project archive must survive restart");
  NSDictionary *before=repo.snapshot;pending=repo.pending.count;task[@"title"]=@"Must not change";BOOL failed=NO;
  @try{[repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":task}]}];}@catch(NSException *e){failed=YES;}
  if(!failed||![repo.snapshot isEqual:before]||repo.pending.count!=pending)@throw SlateFailure(@"Legacy child edit must roll back");
  project[@"sortKey"]=order;[repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"categories",@"value":project}]}];
  [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":task}]}];
  before=repo.snapshot;pending=repo.pending.count;NSString *text=@"활동 기록\r\n한글·English\r\n";
  NSDictionary *result=[repo call:@"activity.export" arguments:@{@"text":text}];NSData *bytes=[NSData dataWithContentsOfFile:result[@"path"]];
  if(bytes.length<3||memcmp(bytes.bytes,"\357\273\277",3)||![[[NSString alloc]initWithData:[bytes subdataWithRange:NSMakeRange(3,bytes.length-3)] encoding:NSUTF8StringEncoding]isEqual:text])@throw SlateFailure(@"Activity UTF-8 BOM export mismatch");
  if(![repo.snapshot isEqual:before]||repo.pending.count!=pending)@throw SlateFailure(@"Activity export must not mutate data/outbox");
  NSDictionary *again=[repo call:@"activity.export" arguments:@{@"text":text}];if([again[@"path"]isEqual:result[@"path"]])@throw SlateFailure(@"Activity exports must be unique");
  for(id invalid in @[@"",@"   ",@42]){failed=NO;@try{[repo call:@"activity.export" arguments:@{@"text":invalid}];}@catch(NSException *e){failed=YES;}if(!failed)@throw SlateFailure(@"Invalid activity export accepted");}
  SlateRepository *reopened=[[SlateRepository alloc]initWithDataDirectory:root];if(![reopened.snapshot isEqual:before])@throw SlateFailure(@"Project lifecycle restart mismatch");
  printf("Slate project lifecycle rollback/restart and activity export tests passed\n");
 }@finally{[NSFileManager.defaultManager removeItemAtURL:root error:NULL];}
}
