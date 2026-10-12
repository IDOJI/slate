// Synthetic SQLite/outbox tests only. Never opens the installed user's database.
static void RecoveryPersistenceSelfTest(void) {
 NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-recovery-test-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
 @try {
  SlateRepository *repo=[[SlateRepository alloc]initWithDataDirectory:root];NSString *now=Now();
  NSDictionary *category=@{@"id":@"slate_recovery_v1",@"name":@"Recovery test",@"sortKey":@"1",@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null};
  NSMutableDictionary *source=[@{@"id":@"recovery_source",@"categoryId":@"inbox",@"sectionId":NSNull.null,@"title":@"Synthetic recovery",@"notes":@"Keep this memo",@"sortKey":@"1",@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null,@"scheduledDate":NSNull.null,@"scheduledStartMinute":NSNull.null,@"scheduledEndMinute":NSNull.null,@"deadlineDate":@"2026-10-30",@"ddayEnabled":@NO,@"completedAt":NSNull.null} mutableCopy];
  NSMutableDictionary *record=[source mutableCopy];record[@"id"]=@"recovery_event";record[@"categoryId"]=@"slate_recovery_v1";record[@"deadlineDate"]=NSNull.null;record[@"notes"]=@"{\"kind\":\"slate-recovery\",\"restoredAt\":null}";
  [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"categories",@"value":category},@{@"entity":@"tasks",@"value":source},@{@"entity":@"tasks",@"value":record}]}];
  if([[repo call:@"sync.pending" arguments:@{}]count]!=3)@throw SlateFailure(@"Recovery atomic outbox failed");
  repo=[[SlateRepository alloc]initWithDataDirectory:root];
  NSArray *rows=[repo snapshot][@"tasks"];if(rows.count!=2)@throw SlateFailure(@"Recovery restart persistence failed");
  BOOL found=NO;for(NSDictionary *row in rows)if([row[@"id"]isEqual:@"recovery_event"]&&[row[@"notes"]isEqual:record[@"notes"]])found=YES;
  if(!found)@throw SlateFailure(@"Recovery notes lost on restart");
  NSMutableDictionary *consumed=[record mutableCopy];consumed[@"notes"]=@"{\"kind\":\"slate-recovery\",\"restoredAt\":\"saved\"}";
  NSMutableDictionary *bad=[source mutableCopy];bad[@"categoryId"]=@"missing_parent";bad[@"ddayEnabled"]=@YES;
  BOOL rejected=NO;@try{[repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":consumed},@{@"entity":@"tasks",@"value":bad}]}];}@catch(id error){rejected=YES;}
  if(!rejected||[[repo call:@"sync.pending" arguments:@{}]count]!=3)@throw SlateFailure(@"Recovery rollback/outbox failed");
  found=NO;for(NSDictionary *row in [repo snapshot][@"tasks"])if([row[@"id"]isEqual:@"recovery_event"]&&[row[@"notes"]isEqual:record[@"notes"]])found=YES;
  if(!found)@throw SlateFailure(@"Failed recovery consumed the record");
  source[@"ddayEnabled"]=@YES;
  [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":source},@{@"entity":@"tasks",@"value":consumed}]}];
  repo=[[SlateRepository alloc]initWithDataDirectory:root];rows=[repo snapshot][@"tasks"];
  if(rows.count!=2||[[repo call:@"sync.pending" arguments:@{}]count]!=5)@throw SlateFailure(@"Recovery duplicate or outbox failure");
  for(NSDictionary *row in rows)if([row[@"id"]isEqual:@"recovery_source"]&&(![row[@"ddayEnabled"]boolValue]||![row[@"notes"]isEqual:@"Keep this memo"]||![row[@"deadlineDate"]isEqual:@"2026-10-30"]))@throw SlateFailure(@"Recovery original task state lost");
  printf("Slate recovery restart/atomic rollback/restore/outbox tests passed\n");
 } @finally {[NSFileManager.defaultManager removeItemAtURL:root error:nil];}
}
