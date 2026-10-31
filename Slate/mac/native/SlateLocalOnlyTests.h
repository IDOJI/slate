// Synthetic local-only boundary checks. No Keychain, XPC or network is used.
static void LocalOnlySelfTest(void) {
 SlateLocalOnlyCredentialClient *client=[SlateLocalOnlyCredentialClient new];
 client.cached[@"sync.session"]=@"synthetic-unreadable-secret";
 NSUInteger checks=0;
 NSArray<void (^)(void)> *operations=@[^{[client get:@"sync.session"];},^{[client set:@"sync.session" value:@"replacement"];},^{[client set:@"sync.session" value:nil];},^{[client retry];},^{[client verifyConnection];},^{[client newVerifiedConnection];}];
 for(NSUInteger i=0;i<100;i++)for(void (^operation)(void) in operations){
  BOOL blocked=NO;@try{operation();}@catch(NSException *error){blocked=[error.reason isEqual:SlateLocalOnlyIssue()];}
  if(!blocked)@throw SlateFailure(@"Local-only release allowed credential access");checks++;
 }
 __block BOOL migrationBlocked=NO;
 [client migrateSyncWithCompletion:^(NSArray *keys,NSString *issue){migrationBlocked=keys.count==0&&[issue isEqual:SlateLocalOnlyIssue()];}];
 if(!migrationBlocked||client.credentialConnection||client.migrationConnection||client.blocked.count||![client.cached[@"sync.session"]isEqual:@"synthetic-unreadable-secret"])@throw SlateFailure(@"Local-only release touched IPC or credential state");checks++;
 if(([SlateCredentialBackend() isKindOfClass:SlateLocalOnlyCredentialClient.class])!=SlateIsLocalOnlyBuild())@throw SlateFailure(@"Wrong compiled credential backend");checks++;
 NSDictionary *status=SlateLocalOnlyGoogleStatus();
 for(NSString *key in @[@"sync.config",@"sync.binding",@"sync.installation",@"sync.lastSyncedAt",@"sync.session"]){
  BOOL blocked=NO;@try{SlateGuardLocalAccountWrite(key);}@catch(NSException *error){blocked=[error.reason isEqual:SlateLocalOnlyIssue()];}
  if(blocked!=SlateIsLocalOnlyBuild())@throw SlateFailure(@"Local-only account metadata write guard failed");checks++;
 }
 if([status[@"connected"]boolValue]||[status[@"oauth"][@"connected"]boolValue]||![status[@"lastError"]isEqual:SlateLocalOnlyIssue()])@throw SlateFailure(@"Local-only Google state claimed a connection");checks++;
 NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-local-only-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
 [NSFileManager.defaultManager createDirectoryAtURL:root withIntermediateDirectories:YES attributes:nil error:nil];
 @try {
  SlateSettings *settings=[[SlateSettings alloc]initWithDirectory:root keychain:client];
  [settings set:@"ui.theme" value:@"Eros"];
  SlateSettings *reopened=[[SlateSettings alloc]initWithDirectory:root keychain:client];
  if(![[reopened get:@"ui.theme"]isEqual:@"Eros"])@throw SlateFailure(@"Local-only preferences failed persistence");checks++;
  BOOL blocked=NO;@try{[reopened get:@"sync.session"];}@catch(NSException *error){blocked=[error.reason isEqual:SlateLocalOnlyIssue()];}
  if(!blocked)@throw SlateFailure(@"Local settings bypassed disabled credentials");checks++;
 }@finally{[NSFileManager.defaultManager removeItemAtURL:root error:nil];}
 printf("Slate local-only credential boundary passed (%lu checks; no IPC/Keychain/network)\n",(unsigned long)checks);
}
