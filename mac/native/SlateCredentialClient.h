// Included after SlateSettings.h. This client never calls a Keychain API.
#import "SlateCredentialProtocol.h"

static NSString *SlateCredentialIssue(NSString *detail) {
    return [NSString stringWithFormat:@"[SLATE_KEYCHAIN_LOCKED] %@ 기존 계정과 로컬 할 일은 보존됩니다. 인증창은 자동으로 열지 않습니다.",detail];
}

// XPC callbacks use this isolated state, not client caches. Once a request has
// completed/timed out, a late callback cannot overwrite its result or cache.
@interface SlateCredentialPending : NSObject
@property(nonatomic,strong) NSLock *lock;
@property(nonatomic,strong) dispatch_semaphore_t semaphore;
@property(nonatomic) BOOL finished;
@property(nonatomic,strong) id value;
@property(nonatomic,copy) NSString *issue;
- (BOOL)finish:(id)value issue:(NSString *)issue;
- (NSDictionary *)wait:(NSTimeInterval)seconds;
@end

@implementation SlateCredentialPending
- (instancetype)init { if((self=[super init])){_lock=[NSLock new];_semaphore=dispatch_semaphore_create(0);}return self; }
- (BOOL)finish:(id)value issue:(NSString *)issue {
    [self.lock lock];
    if(self.finished){[self.lock unlock];return NO;}
    self.finished=YES;self.value=value;self.issue=[issue copy];
    [self.lock unlock];dispatch_semaphore_signal(self.semaphore);return YES;
}
- (NSDictionary *)wait:(NSTimeInterval)seconds {
    long timedOut=dispatch_semaphore_wait(self.semaphore,dispatch_time(DISPATCH_TIME_NOW,(int64_t)(seconds*NSEC_PER_SEC)));
    if(timedOut)[self finish:nil issue:SlateCredentialIssue(@"보안 저장소 응답 시간이 초과되어 연결을 중단했습니다.")];
    [self.lock lock];NSDictionary *result=@{@"value":self.value?:NSNull.null,@"error":self.issue?:NSNull.null};[self.lock unlock];return result;
}
@end

@interface SlateCredentialClient : SlateKeychain
@property(nonatomic,strong) NSXPCConnection *credentialConnection;
@property(nonatomic,strong) NSXPCConnection *migrationConnection;
@property(nonatomic) BOOL migrationActive;
+ (NSString *)verifiedPeerRequirementForBundle:(NSBundle *)bundle;
- (void)verifyConnection;
- (void)migrateSyncWithCompletion:(void (^)(NSArray<NSString *> *completedKeys,NSString *error))completion;
@end

@implementation SlateCredentialClient
+ (NSString *)verifiedPeerRequirementForBundle:(NSBundle *)bundle {
    NSString *hash=[bundle objectForInfoDictionaryKey:@"SlateCredentialServiceCDHash"];
    if(![hash isKindOfClass:NSString.class]||hash.length!=40||[hash rangeOfString:@"^[0-9a-f]{40}$" options:NSRegularExpressionSearch].location==NSNotFound)
        @throw SlateFailure(SlateCredentialIssue(@"고정 보안 helper의 서명 기준이 없습니다."));
    NSURL *url=[bundle.bundleURL URLByAppendingPathComponent:@"Contents/XPCServices/SlateCredentials.xpc" isDirectory:YES];
    NSString *requirement=[NSString stringWithFormat:@"identifier \"com.idoji.slate.credentials.v1\" and cdhash H\"%@\"",hash];
    SecStaticCodeRef code=NULL;SecRequirementRef expected=NULL;
    OSStatus status=SecStaticCodeCreateWithPath((__bridge CFURLRef)url,kSecCSDefaultFlags,&code);
    if(status==errSecSuccess)status=SecRequirementCreateWithString((__bridge CFStringRef)requirement,kSecCSDefaultFlags,&expected);
    if(status==errSecSuccess)status=SecStaticCodeCheckValidity(code,kSecCSStrictValidate|kSecCSCheckAllArchitectures,expected);
    if(expected)CFRelease(expected);if(code)CFRelease(code);
    if(status!=errSecSuccess)@throw SlateFailure(SlateCredentialIssue(@"보안 helper가 누락되었거나 서명이 변경되어 실행하지 않았습니다."));
    return requirement;
}
- (NSXPCConnection *)newVerifiedConnection {
    NSString *requirement=[SlateCredentialClient verifiedPeerRequirementForBundle:NSBundle.mainBundle];
    NSXPCConnection *connection=[[NSXPCConnection alloc]initWithServiceName:@"com.idoji.slate.credentials.v1"];
    NSXPCInterface *interface=[NSXPCInterface interfaceWithProtocol:@protocol(SlateCredentialProtocol)];
    [interface setClasses:[NSSet setWithObjects:NSArray.class,NSString.class,nil] forSelector:@selector(migrateSyncWithReply:) argumentIndex:0 ofReply:YES];
    connection.remoteObjectInterface=interface;
    [connection setCodeSigningRequirement:requirement];
    return connection;
}
- (void)ensureNotMigrating {
    if(self.migrationActive)@throw SlateFailure(SlateCredentialIssue(@"마스터가 시작한 계정 접근 복구가 진행 중입니다."));
}
- (id)request:(void (^)(id<SlateCredentialProtocol> proxy,SlateCredentialPending *pending))send {
    [self ensureNotMigrating];
    // All callers hold @synchronized(self); no callback takes this lock.
    if(!self.credentialConnection){self.credentialConnection=[self newVerifiedConnection];[self.credentialConnection resume];}
    SlateCredentialPending *pending=[SlateCredentialPending new];
    id<SlateCredentialProtocol> proxy=[self.credentialConnection remoteObjectProxyWithErrorHandler:^(NSError *error){
        [pending finish:nil issue:SlateCredentialIssue(@"보안 helper 연결을 검증하거나 유지하지 못했습니다.")];
    }];
    send(proxy,pending);
    NSDictionary *result=[pending wait:8.0];
    if(result[@"error"]!=NSNull.null){
        [self.credentialConnection invalidate];self.credentialConnection=nil;
        @throw SlateFailure(result[@"error"]);
    }
    return result[@"value"]==NSNull.null?nil:result[@"value"];
}
- (NSString *)get:(NSString *)key {
    @synchronized(self) {
        [self ensureNotMigrating];if(self.blocked[key])@throw self.blocked[key];
        id cached=self.cached[key];if(cached)return cached==NSNull.null?nil:cached;
        @try {
            NSString *value=[self request:^(id<SlateCredentialProtocol> proxy,SlateCredentialPending *pending){
                [proxy readKey:key reply:^(NSString *value,NSString *error){[pending finish:value issue:error];}];
            }];
            if(value&&![value isKindOfClass:NSString.class])@throw SlateFailure(SlateCredentialIssue(@"보안 helper 응답 형식이 올바르지 않습니다."));
            self.cached[key]=value?:NSNull.null;return value;
        } @catch(NSException *error){self.blocked[key]=error;[self.cached removeObjectForKey:key];@throw;}
    }
}
- (void)set:(NSString *)key value:(NSString *)value {
    @synchronized(self) {
        [self ensureNotMigrating];if(self.blocked[key])@throw self.blocked[key];
        @try {
            [self request:^(id<SlateCredentialProtocol> proxy,SlateCredentialPending *pending){
                [proxy writeKey:key value:value reply:^(NSString *error){[pending finish:@YES issue:error];}];
            }];
            self.cached[key]=value?:NSNull.null;
        } @catch(NSException *error){self.blocked[key]=error;[self.cached removeObjectForKey:key];@throw;}
    }
}
- (void)retry {
    @synchronized(self) {
        [self ensureNotMigrating];
        [self.credentialConnection invalidate];self.credentialConnection=nil;
        [self request:^(id<SlateCredentialProtocol> proxy,SlateCredentialPending *pending){
            [proxy retryWithReply:^(NSString *error){[pending finish:@YES issue:error];}];
        }];
        [self.cached removeAllObjects];[self.blocked removeAllObjects];
    }
}
- (void)verifyConnection {
    @synchronized(self) {
        id version=[self request:^(id<SlateCredentialProtocol> proxy,SlateCredentialPending *pending){
            [proxy pingWithReply:^(NSUInteger value){[pending finish:@(value) issue:nil];}];
        }];
        if(![version isKindOfClass:NSNumber.class]||[version unsignedIntegerValue]!=1){
            [self.credentialConnection invalidate];self.credentialConnection=nil;
            @throw SlateFailure(SlateCredentialIssue(@"보안 helper protocol 버전이 다릅니다."));
        }
    }
}
- (void)migrateSyncWithCompletion:(void (^)(NSArray<NSString *> *,NSString *))completion {
    NSXPCConnection *connection=nil;
    @synchronized(self) {
        if(self.migrationActive){dispatch_async(dispatch_get_main_queue(),^{completion(@[],SlateCredentialIssue(@"계정 접근 복구가 이미 진행 중입니다."));});return;}
        @try {connection=[self newVerifiedConnection];}
        @catch(NSException *error){dispatch_async(dispatch_get_main_queue(),^{completion(@[],error.reason);});return;}
        self.migrationActive=YES;self.migrationConnection=connection;
        [self.credentialConnection invalidate];self.credentialConnection=nil;
    }
    SlateCredentialPending *pending=[SlateCredentialPending new];
    __weak NSXPCConnection *weakConnection=connection;
    void (^finish)(NSArray<NSString *> *,NSString *)=^(NSArray<NSString *> *completed,NSString *issue){
        if(![pending finish:completed?:@[] issue:issue])return;
        @synchronized(self){
            self.migrationActive=NO;self.migrationConnection=nil;
            [self.cached removeAllObjects];[self.blocked removeAllObjects];
        }
        [weakConnection invalidate];
        dispatch_async(dispatch_get_main_queue(),^{completion(completed?:@[],issue);});
    };
    connection.invalidationHandler=^{finish(@[],SlateCredentialIssue(@"계정 접근 복구 연결이 종료되었습니다."));};
    connection.interruptionHandler=^{finish(@[],SlateCredentialIssue(@"계정 접근 복구 연결이 중단되었습니다."));};
    [connection resume];
    id<SlateCredentialProtocol> proxy=[connection remoteObjectProxyWithErrorHandler:^(NSError *error){finish(@[],SlateCredentialIssue(@"계정 접근 복구 요청을 전달하지 못했습니다."));}];
    [proxy migrateSyncWithReply:^(NSArray<NSString *> *completed,NSString *error){finish(completed,error);}];
    // No main-thread wait while macOS may be asking the user for approval.
    // Disconnection cancels subsequent migration keys in the service.
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,300*NSEC_PER_SEC),dispatch_get_global_queue(QOS_CLASS_UTILITY,0),^{
        finish(@[],SlateCredentialIssue(@"계정 접근 복구 대기 시간이 초과되어 추가 항목 요청을 중단했습니다."));
    });
}
- (void)dealloc { [_credentialConnection invalidate];[_migrationConnection invalidate]; }
@end
