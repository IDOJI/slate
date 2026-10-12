// Include after SlateCredentialClient.h. All inputs are synthetic. The throwing
// connection factory and fake bundle prevent IPC, Security calls, or file access.
static NSUInteger SlateClientTestChecks=0;
static void SlateClientAssert(BOOL condition,NSString *message) {
    SlateClientTestChecks++;
    if(!condition)@throw SlateFailure([@"Credential client regression: " stringByAppendingString:message]);
}
static BOOL SlateClientIsLocked(void (^operation)(void)) {
    @try {operation();return NO;}
    @catch(NSException *exception){return [exception.reason hasPrefix:SlateKeychainLocked];}
}

@interface SlateNoIPCCredentialClient : SlateCredentialClient
@property(nonatomic) NSUInteger connectionAttempts;
- (NSXPCConnection *)newVerifiedConnection;
@end
@implementation SlateNoIPCCredentialClient
- (NSXPCConnection *)newVerifiedConnection {
    self.connectionAttempts++;
    @throw SlateFailure(@"[SLATE_KEYCHAIN_LOCKED] Synthetic connection failure; no IPC attempted.");
}
@end

@interface SlateSyntheticCredentialBundle : NSObject
@property(nonatomic,strong) id pin;
@property(nonatomic) NSUInteger pathRequests;
- (id)objectForInfoDictionaryKey:(NSString *)key;
- (NSURL *)bundleURL;
@end
@implementation SlateSyntheticCredentialBundle
- (id)objectForInfoDictionaryKey:(NSString *)key {
    SlateClientAssert([key isEqual:@"SlateCredentialServiceCDHash"],@"Unexpected bundle metadata requested");
    return self.pin;
}
- (NSURL *)bundleURL {
    self.pathRequests++;
    // Must throw before the production code can call SecStaticCodeCreateWithPath.
    @throw SlateFailure(@"[CLIENT_TEST_ONLY] Malformed helper pin reached filesystem preflight.");
}
@end

static void CredentialClientSelfTest(void) {
    // One-shot successful completion, including rejection of conflicting errors.
    SlateCredentialPending *success=[SlateCredentialPending new];
    SlateClientAssert([success finish:@"synthetic" issue:nil],@"First completion was rejected");
    SlateClientAssert(![success finish:@"replacement" issue:@"later error"],@"Second completion was accepted");
    NSDictionary *result=[success wait:0.001];
    SlateClientAssert([result[@"value"]isEqual:@"synthetic"] && result[@"error"]==NSNull.null,@"First successful result changed");
    SlateCredentialPending *failed=[SlateCredentialPending new];
    SlateClientAssert([failed finish:nil issue:@"synthetic-error"],@"First error was rejected");
    SlateClientAssert(![failed finish:@"late-value" issue:nil],@"Late success replaced failure");
    result=[failed wait:0.001];
    SlateClientAssert(result[@"value"]==NSNull.null && [result[@"error"]isEqual:@"synthetic-error"],@"First error result changed");
    // Timeout permanently completes its isolated state; late callback cannot win.
    SlateCredentialPending *timeout=[SlateCredentialPending new];
    result=[timeout wait:0.001];
    NSString *timeoutIssue=result[@"error"];
    SlateClientAssert([timeoutIssue isKindOfClass:NSString.class] && [timeoutIssue hasPrefix:SlateKeychainLocked],@"Timeout did not fail closed");
    SlateClientAssert(![timeout finish:@"late-value" issue:nil],@"Timeout accepted a late callback");
    [timeout.lock lock];BOOL unchanged=timeout.finished && timeout.value==nil && [timeout.issue isEqual:timeoutIssue];[timeout.lock unlock];
    SlateClientAssert(unchanged,@"Timeout state was changed by a late callback");
    // Concurrent completions race only over the request-local lock, never caches.
    SlateCredentialPending *racing=[SlateCredentialPending new];
    dispatch_group_t group=dispatch_group_create();__block NSUInteger winners=0;
    for(NSUInteger index=0;index<32;index++)dispatch_group_async(group,dispatch_get_global_queue(QOS_CLASS_DEFAULT,0),^{
        if([racing finish:@(index) issue:nil])@synchronized(racing){winners++;}
    });
    SlateClientAssert(dispatch_group_wait(group,dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC))==0,@"Synthetic callback race did not finish");
    result=[racing wait:0.001];
    SlateClientAssert(winners==1 && [result[@"value"]isKindOfClass:NSNumber.class] && result[@"error"]==NSNull.null,@"Concurrent callback did not finish exactly once");
    // Constructing a repository/client must not start the broker or touch Keychain.
    SlateNoIPCCredentialClient *client=[SlateNoIPCCredentialClient new];
    SlateClientAssert(client.connectionAttempts==0 && client.credentialConnection==nil && client.migrationConnection==nil,@"Constructor eagerly created IPC");
    SlateClientAssert(client.cached.count==0 && client.blocked.count==0,@"Constructor unexpectedly changed credential state");
    // A failed key stays blocked through 100 background get/set attempts.
    SlateClientAssert(SlateClientIsLocked(^{[client get:@"sync.session"];}),@"Synthetic first read was not blocked");
    NSException *originalError=client.blocked[@"sync.session"];
    SlateClientAssert(client.connectionAttempts==1 && originalError!=nil,@"First failure was not latched");
    for(NSUInteger index=0;index<100;index++){
        SlateClientAssert(SlateClientIsLocked(^{[client get:@"sync.session"];}),@"Blocked read unexpectedly succeeded");
        SlateClientAssert(SlateClientIsLocked(^{[client set:@"sync.session" value:@"synthetic"];}),@"Blocked write unexpectedly succeeded");
    }
    SlateClientAssert(client.connectionAttempts==1 && client.blocked[@"sync.session"]==originalError && client.cached[@"sync.session"]==nil,@"Blocked key retried IPC or changed state");
    SlateClientAssert(SlateClientIsLocked(^{[client retry];}),@"Synthetic retry unexpectedly succeeded");
    SlateClientAssert(client.connectionAttempts==2 && client.blocked[@"sync.session"]==originalError,@"Failed explicit retry removed the key's safety latch");
    SlateClientAssert(SlateClientIsLocked(^{[client get:@"sync.session"];}) && client.connectionAttempts==2,@"Background read retried after failed explicit retry");
    // A write failure is also sticky, even if a stale success was cached before it.
    client=[SlateNoIPCCredentialClient new];client.cached[@"sync.session"]=@"old-synthetic";
    SlateClientAssert(SlateClientIsLocked(^{[client set:@"sync.session" value:@"synthetic"];}),@"Synthetic write did not fail");
    SlateClientAssert(client.cached[@"sync.session"]==nil && client.blocked[@"sync.session"]!=nil && client.connectionAttempts==1,@"Failed write left stale cache or failed to latch");
    SlateClientAssert(SlateClientIsLocked(^{[client get:@"sync.session"];}) && client.connectionAttempts==1,@"Failed write allowed a background read retry");
    // Explicit migration must not be joined by synchronous operations on main UI.
    client=[SlateNoIPCCredentialClient new];client.migrationActive=YES;
    NSArray<void (^)(void)> *guarded=@[^{[client get:@"sync.session"];},^{[client set:@"sync.session" value:@"synthetic"];},^{[client retry];},^{[client verifyConnection];}];
    for(void (^operation)(void) in guarded)SlateClientAssert(SlateClientIsLocked(operation),@"Synchronous operation did not fail fast during migration");
    SlateClientAssert(client.connectionAttempts==0 && client.cached.count==0 && client.blocked.count==0 && client.credentialConnection==nil && client.migrationConnection==nil,@"Migration guard created IPC or changed credential state");
    // Reject malformed signed metadata before any filesystem/Security operation.
    SlateClientAssert(SlateClientIsLocked(^{[SlateCredentialClient verifiedPeerRequirementForBundle:nil];}),@"Missing helper metadata accepted");
    NSArray *malformed=@[NSNull.null,@1,@[],@{},@"",@"abc",@"012345678901234567890123456789012345678",@"012345678901234567890123456789012345678901234",@"AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",@"gggggggggggggggggggggggggggggggggggggggg",@"0123456789012345678901234567890123456789\n",@"\n0123456789012345678901234567890123456789"];
    for(id pin in malformed){
        SlateSyntheticCredentialBundle *bundle=[SlateSyntheticCredentialBundle new];bundle.pin=pin;
        SlateClientAssert(SlateClientIsLocked(^{[SlateCredentialClient verifiedPeerRequirementForBundle:(id)bundle];}),@"Malformed helper hash did not fail validation");
        SlateClientAssert(bundle.pathRequests==0,@"Malformed helper hash reached file/signature access");
    }
    printf("Slate credential client mock tests passed (%lu checks; no IPC/Keychain)\n",(unsigned long)SlateClientTestChecks);
}
