// In-memory backend only. These tests never instantiate the Security backend.
@interface SlateMockCredentialBackend : NSObject <SlateCredentialBackend>
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSData *> *items;
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSNumber *> *readErrors;
@property(nonatomic,strong) NSMutableArray<NSDictionary *> *calls;
@property(nonatomic) BOOL uiEnabled;
@property(nonatomic) NSUInteger disableCount;
@property(nonatomic) NSUInteger failDisableAt;
@property(nonatomic) OSStatus enableError;
@property(nonatomic) OSStatus addError;
@property(nonatomic) OSStatus updateError;
@property(nonatomic) BOOL throwInteractive;
@property(nonatomic,copy) void (^afterInteractive)(void);
@end
@implementation SlateMockCredentialBackend
- (instancetype)init {
    if((self=[super init])){_items=[NSMutableDictionary new];_readErrors=[NSMutableDictionary new];_calls=[NSMutableArray new];}
    return self;
}
- (NSString *)identity:(NSString *)service key:(NSString *)key{return [service stringByAppendingFormat:@"/%@",key];}
- (void)record:(NSString *)operation service:(NSString *)service key:(NSString *)key interactive:(BOOL)interactive {
    [self.calls addObject:@{@"operation":operation,@"service":service?:@"",@"key":key?:@"",@"interactive":@(interactive)}];
    if(interactive!=self.uiEnabled)@throw [NSException exceptionWithName:@"MockPolicyFailure" reason:@"UI policy mismatch" userInfo:nil];
}
- (OSStatus)setInteractionAllowed:(BOOL)allowed {
    if(allowed && self.enableError)return self.enableError;
    if(!allowed){self.disableCount++;if(self.failDisableAt==self.disableCount)return errSecAuthFailed;}
    self.uiEnabled=allowed;return errSecSuccess;
}
- (OSStatus)readService:(NSString *)service key:(NSString *)key interactive:(BOOL)interactive data:(NSData **)data {
    [self record:@"read" service:service key:key interactive:interactive];
    if(interactive && self.throwInteractive)@throw [NSException exceptionWithName:@"MockFailure" reason:@"PRIVATE_MOCK_VALUE" userInfo:nil];
    if(interactive && self.afterInteractive)self.afterInteractive();
    NSString *identity=[self identity:service key:key];
    NSNumber *error=self.readErrors[[identity stringByAppendingString:interactive?@"/interactive":@"/normal"]];
    if(error)return error.intValue;
    NSData *found=self.items[identity];if(data)*data=found;return found?errSecSuccess:errSecItemNotFound;
}
- (OSStatus)addService:(NSString *)service key:(NSString *)key data:(NSData *)data {
    [self record:@"add" service:service key:key interactive:NO];
    if(self.addError)return self.addError;
    NSString *identity=[self identity:service key:key];if(self.items[identity])return errSecDuplicateItem;
    self.items[identity]=data;return errSecSuccess;
}
- (OSStatus)updateService:(NSString *)service key:(NSString *)key data:(NSData *)data {
    [self record:@"update" service:service key:key interactive:NO];
    if(self.updateError)return self.updateError;
    NSString *identity=[self identity:service key:key];if(!self.items[identity])return errSecItemNotFound;
    self.items[identity]=data;return errSecSuccess;
}
@end

static NSUInteger SlateCredentialTestChecks=0;
static NSUInteger SlateCredentialTestFailures=0;
#define SCT_CHECK(condition) do {SlateCredentialTestChecks++;if(!(condition)){SlateCredentialTestFailures++;fprintf(stderr,"credential test failed at line %d: %s\n",__LINE__,#condition);}} while(0)
static SlateCredentialStore *SlateCredentialFixture(SlateMockCredentialBackend **outBackend) {
    SlateMockCredentialBackend *backend=[SlateMockCredentialBackend new];if(outBackend)*outBackend=backend;
    return [[SlateCredentialStore alloc]initWithBackend:backend];
}
static BOOL SlateCredentialThrows(void (^action)(void)) {
    @try{action();return NO;}@catch(NSException *exception){return YES;}
}
static NSUInteger SlateCredentialCalls(SlateMockCredentialBackend *backend,NSString *operation,NSString *service,NSString *key,BOOL interactive) {
    NSUInteger count=0;
    for(NSDictionary *call in backend.calls)if([call[@"operation"]isEqual:operation] && (!service || [call[@"service"]isEqual:service]) && (!key || [call[@"key"]isEqual:key]) && [call[@"interactive"]boolValue]==interactive)count++;
    return count;
}
static NSData *SlateCredentialTestEnvelope(id value) {
    return [NSJSONSerialization dataWithJSONObject:@{@"version":@1,@"value":value?:NSNull.null} options:0 error:NULL];
}
static int SlateRunCredentialStoreTests(void) {
    @autoreleasepool {
        SlateMockCredentialBackend *backend;SlateCredentialStore *store;
        NSString *key=@"sync.config";
        NSString *legacy=[SlateCredentialLegacyService stringByAppendingFormat:@"/%@",key];
        NSString *destination=[SlateCredentialServiceName stringByAppendingFormat:@"/%@",key];
        // Exact allowlist and malformed input rejection happen before backend access.
        store=SlateCredentialFixture(&backend);
        SCT_CHECK(SlateCredentialThrows(^{[store readKey:@"unrelated.password"];}));
        SCT_CHECK(SlateCredentialThrows(^{[store readKey:(id)@1];}));
        SCT_CHECK(SlateCredentialThrows(^{[store writeKey:@"sync.session" value:(id)@{}];}));
        SCT_CHECK(backend.calls.count==0);
        for(NSString *allowed in @[@"sync.config",@"sync.binding",@"sync.installation",@"sync.lastSyncedAt",@"sync.session",@"ui.theme",@"ui.language",@"ui.zoom",@"ui.completedDisplay",@"google.calendarId",@"google.connectionMode",@"google.ical",@"google.oauth.v1"]){
            SCT_CHECK(!SlateCredentialThrows(^{[store readKey:allowed];}));
        }
        SCT_CHECK(SlateCredentialCalls(backend,@"read",nil,nil,YES)==0);
        // Legacy value copied once to encrypted envelope; old item unchanged.
        store=SlateCredentialFixture(&backend);backend.items[legacy]=[@"legacy-value" dataUsingEncoding:NSUTF8StringEncoding];
        SCT_CHECK([[store readKey:key]isEqual:@"legacy-value"]);
        SCT_CHECK([backend.items[legacy]isEqual:[@"legacy-value" dataUsingEncoding:NSUTF8StringEncoding]]);
        SCT_CHECK(SlateCredentialCalls(backend,@"add",SlateCredentialServiceName,key,NO)==1);
        SCT_CHECK([[store readKey:key]isEqual:@"legacy-value"]);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,key,NO)==1);
        // Tombstone wins over old value, including after cache reset.
        [store writeKey:key value:nil];[store retry];
        NSUInteger readsBefore=SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,key,NO);
        SCT_CHECK([store readKey:key]==nil);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,key,NO)==readsBefore);
        SCT_CHECK(backend.items[legacy]!=nil);
        // A new destination denial is never absence or legacy fallback.
        store=SlateCredentialFixture(&backend);
        backend.readErrors[[destination stringByAppendingString:@"/normal"]]=@(errSecInteractionNotAllowed);
        SCT_CHECK(SlateCredentialThrows(^{[store readKey:key];}));
        NSUInteger calls=backend.calls.count;
        SCT_CHECK(SlateCredentialThrows(^{[store writeKey:key value:@"replacement"];}));
        SCT_CHECK(backend.calls.count==calls);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,key,NO)==0);
        SCT_CHECK(backend.items.count==0);
        // A legacy denial never creates an empty destination or overwrites binding.
        store=SlateCredentialFixture(&backend);
        backend.readErrors[[legacy stringByAppendingString:@"/normal"]]=@(errSecAuthFailed);
        SCT_CHECK(SlateCredentialThrows(^{[store writeKey:key value:@"replacement"];}));
        SCT_CHECK(backend.items[destination]==nil);
        calls=backend.calls.count;[store retry];SCT_CHECK(backend.calls.count==calls);
        [backend.readErrors removeAllObjects];SCT_CHECK([store readKey:key]==nil);
        SCT_CHECK(backend.items[destination]!=nil);
        // Corrupt/unknown envelopes do not resurrect old credentials.
        for(NSData *invalid in @[[NSData data],[@"{}" dataUsingEncoding:NSUTF8StringEncoding],[@"{\"version\":true,\"value\":null}" dataUsingEncoding:NSUTF8StringEncoding],[@"{\"version\":2,\"value\":null}" dataUsingEncoding:NSUTF8StringEncoding]]){
            store=SlateCredentialFixture(&backend);backend.items[destination]=invalid;
            SCT_CHECK(SlateCredentialThrows(^{[store readKey:key];}));
            SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,key,NO)==0);
        }
        // Successful explicit recovery has <=1 interactive legacy read per key.
        store=SlateCredentialFixture(&backend);
        for(NSString *syncKey in SlateCredentialStore.syncKeys)backend.items[[backend identity:SlateCredentialLegacyService key:syncKey]]=[@"mock" dataUsingEncoding:NSUTF8StringEncoding];
        NSString *error=nil;NSArray *completed=[store migrateSyncShouldCancel:^BOOL{return NO;} error:&error];
        SCT_CHECK(error==nil && completed.count==5);
        SCT_CHECK([completed isEqual:SlateCredentialStore.syncKeys]);
        for(NSString *syncKey in SlateCredentialStore.syncKeys)SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,syncKey,YES)==1);
        SCT_CHECK(!backend.uiEnabled);
        [store retry];error=nil;completed=[store migrateSyncShouldCancel:^BOOL{return NO;} error:&error];
        SCT_CHECK(error==nil && completed.count==5);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,nil,YES)==5);
        // First cancellation/error stops subsequent keys and preserves the old item.
        store=SlateCredentialFixture(&backend);
        NSString *binding=[backend identity:SlateCredentialLegacyService key:@"sync.binding"];
        backend.readErrors[[binding stringByAppendingString:@"/interactive"]]=@(errSecUserCanceled);
        error=nil;completed=[store migrateSyncShouldCancel:^BOOL{return NO;} error:&error];
        SCT_CHECK(error!=nil && completed.count==1);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,nil,YES)==2);
        SCT_CHECK(backend.items[[backend identity:SlateCredentialServiceName key:@"sync.binding"]]==nil);
        SCT_CHECK(!backend.uiEnabled);
        // Disconnection during an OS dialog stops before destination creation.
        store=SlateCredentialFixture(&backend);__block BOOL cancelled=NO;
        backend.afterInteractive=^{cancelled=YES;};error=nil;
        completed=[store migrateSyncShouldCancel:^BOOL{return cancelled;} error:&error];
        SCT_CHECK(completed.count==0 && error!=nil && backend.items.count==0);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,nil,YES)==1);
        SCT_CHECK(!backend.uiEnabled);
        store=SlateCredentialFixture(&backend);error=nil;
        completed=[store migrateSyncShouldCancel:^BOOL{return YES;} error:&error];
        SCT_CHECK(completed.count==0 && error!=nil && backend.calls.count==0);
        // An exception restores the global UI policy and cannot expose its reason.
        store=SlateCredentialFixture(&backend);backend.throwInteractive=YES;error=nil;
        completed=[store migrateSyncShouldCancel:^BOOL{return NO;} error:&error];
        SCT_CHECK(completed.count==0 && error!=nil && ![error containsString:@"PRIVATE_MOCK_VALUE"]);
        SCT_CHECK(!backend.uiEnabled && backend.items.count==0);
        // Failed attempt to permit UI still restores disabled policy and cannot read.
        store=SlateCredentialFixture(&backend);backend.enableError=errSecAuthFailed;error=nil;
        completed=[store migrateSyncShouldCancel:^BOOL{return NO;} error:&error];
        SCT_CHECK(completed.count==0 && error!=nil && !backend.uiEnabled);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,nil,YES)==0);
        SCT_CHECK(backend.items.count==0);
        // Interactive recovery must not bypass an unreadable destination item.
        store=SlateCredentialFixture(&backend);
        backend.readErrors[[destination stringByAppendingString:@"/normal"]]=@(errSecInteractionNotAllowed);error=nil;
        completed=[store migrateSyncShouldCancel:^BOOL{return NO;} error:&error];
        SCT_CHECK(completed.count==0 && error!=nil);
        SCT_CHECK(SlateCredentialCalls(backend,@"read",SlateCredentialLegacyService,nil,YES)==0);
        // An undecodable legacy value is not absence and is never copied as null.
        store=SlateCredentialFixture(&backend);
        const unsigned char invalidUTF8[]={0xff};backend.items[legacy]=[NSData dataWithBytes:invalidUTF8 length:sizeof(invalidUTF8)];
        SCT_CHECK(SlateCredentialThrows(^{[store readKey:key];}));
        SCT_CHECK(backend.items[destination]==nil && backend.items[legacy]!=nil);
        // If restoring no-UI fails, latch a process-wide fatal condition.
        store=SlateCredentialFixture(&backend);backend.failDisableAt=3;error=nil;
        completed=[store migrateSyncShouldCancel:^BOOL{return NO;} error:&error];
        SCT_CHECK(completed.count==0 && error!=nil);
        calls=backend.calls.count;
        SCT_CHECK(SlateCredentialThrows(^{[store readKey:@"sync.session"];}));
        SCT_CHECK(SlateCredentialThrows(^{[store retry];}));
        SCT_CHECK(backend.calls.count==calls && backend.items.count==0);
        // Concurrent add and disappeared destination are never overwritten/recreated.
        store=SlateCredentialFixture(&backend);backend.addError=errSecDuplicateItem;
        SCT_CHECK(SlateCredentialThrows(^{[store readKey:key];}));
        SCT_CHECK(SlateCredentialCalls(backend,@"update",nil,nil,NO)==0);
        store=SlateCredentialFixture(&backend);backend.items[destination]=SlateCredentialTestEnvelope(@"existing");
        [store readKey:key];backend.updateError=errSecItemNotFound;
        SCT_CHECK(SlateCredentialThrows(^{[store writeKey:key value:@"replacement"];}));
        SCT_CHECK(SlateCredentialCalls(backend,@"add",nil,nil,NO)==0);
        SCT_CHECK([backend.items[destination]isEqual:SlateCredentialTestEnvelope(@"existing")]);
        // iCal cache has room for JSON around 8MiB ICS, unlike smaller token keys.
        store=SlateCredentialFixture(&backend);
        NSString *large=[@"" stringByPaddingToLength:8*1024*1024 withString:@"x" startingAtIndex:0];
        SCT_CHECK(!SlateCredentialThrows(^{[store writeKey:@"google.ical" value:large];}));
        SCT_CHECK(SlateCredentialThrows(^{[store writeKey:@"google.oauth.v1" value:large];}));
        SCT_CHECK(!SlateCredentialThrows(^{[store writeKey:@"google.ical" value:[large stringByAppendingString:@"x"]];}));
        // No mock ever permits a source write or delete operation.
        for(NSDictionary *call in backend.calls)if(![call[@"operation"]isEqual:@"read"])SCT_CHECK([call[@"service"]isEqual:SlateCredentialServiceName]);
    }
    fprintf(stdout,"credential-store tests: %lu checks, %lu failures (mock backend only)\n",(unsigned long)SlateCredentialTestChecks,(unsigned long)SlateCredentialTestFailures);
    return SlateCredentialTestFailures?1:0;
}
#undef SCT_CHECK
