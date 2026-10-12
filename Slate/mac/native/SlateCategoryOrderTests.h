// Synthetic SQLite only: no real tasks, account or Keychain access.
static void CategoryOrderPersistenceSelfTest(void) {
 NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-category-order-test-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
 @try {
  SlateRepository *repo=[[SlateRepository alloc]initWithDataDirectory:root];NSString *now=Now();NSMutableArray *changes=[NSMutableArray array];
  for(NSInteger index=0;index<3;index++){NSString *identity=[NSString stringWithFormat:@"category_order_%ld",(long)index],*key=[NSString stringWithFormat:@"~category-order-v1:%030ld",(long)(index+1)];NSDictionary *row=@{@"id":identity,@"name":[NSString stringWithFormat:@"Synthetic %ld",(long)index],@"sortKey":key,@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null};[changes addObject:@{@"entity":@"categories",@"value":row}];}
  [repo call:@"mutation" arguments:@{@"changes":changes}];
  NSArray *pending=[repo call:@"sync.pending" arguments:@{}];if(pending.count!=3)@throw SlateFailure(@"Category order outbox count failed");
  for(NSDictionary *entry in pending){NSDictionary *value=entry[@"payload"];if(![entry[@"entity"]isEqual:@"categories"]||![value[@"sortKey"]hasPrefix:@"~category-order-v1:"])@throw SlateFailure(@"Category order prefix lost in outbox");}
  SlateRepository *reopened=[[SlateRepository alloc]initWithDataDirectory:root];NSDictionary *saved=[reopened snapshot];NSArray *rows=saved[@"categories"];if(rows.count!=4||[saved[@"tasks"]count]||[saved[@"sections"]count])@throw SlateFailure(@"Category order restart/identity failed");
  for(NSDictionary *change in changes){BOOL found=NO;for(NSDictionary *row in rows)if([row[@"id"]isEqual:change[@"value"][@"id"]]&&[row[@"sortKey"]isEqual:change[@"value"][@"sortKey"]])found=YES;if(!found)@throw SlateFailure(@"Category order rank lost on restart");}
  NSMutableDictionary *valid=[changes[0][@"value"]mutableCopy];valid[@"name"]=@"Must roll back";NSDictionary *invalid=@{@"id":@"order_invalid_section",@"categoryId":@"order_missing_parent",@"name":@"Synthetic FK failure",@"sortKey":@"1",@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null};BOOL failed=NO;
  @try{[reopened call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"categories",@"value":valid},@{@"entity":@"sections",@"value":invalid}]}];}@catch(NSException *error){failed=YES;}
  if(!failed||![[reopened snapshot]isEqual:saved]||[[reopened call:@"sync.pending" arguments:@{}]count]!=3)@throw SlateFailure(@"Category reorder must roll back all rows/outbox on failure");
  printf("Slate category order SQLite restart/atomic rollback/outbox tests passed\n");
 } @finally {[NSFileManager.defaultManager removeItemAtURL:root error:nil];}
}
