// Explicit local-only release: never read/write credentials, create XPC or migrate.
// The switch is compiled into the host; a web request/preference cannot enable it.
#ifndef SLATE_LOCAL_ONLY
#define SLATE_LOCAL_ONLY 0
#endif
static BOOL SlateIsLocalOnlyBuild(void) { return SLATE_LOCAL_ONLY==1; }
static NSString *SlateLocalOnlyIssue(void) {
 return @"[SLATE_KEYCHAIN_LOCKED] 현재 앱은 키체인에 접근하지 않는 로컬 전용 업데이트입니다. 온라인·Google 계정 연동은 일시 중지되며 기존 로그인 정보와 미전송 할 일은 보존됩니다.";
}
static void SlateGuardLocalAccountWrite(NSString *key) {
 if(SlateIsLocalOnlyBuild()&&[key hasPrefix:@"sync."])@throw SlateFailure(SlateLocalOnlyIssue());
}
@interface SlateLocalOnlyCredentialClient : SlateCredentialClient
@end
@implementation SlateLocalOnlyCredentialClient
- (OSStatus)disableInteraction { return errSecSuccess; }
- (NSString *)get:(NSString *)key { @throw SlateFailure(SlateLocalOnlyIssue()); }
- (void)set:(NSString *)key value:(NSString *)value { @throw SlateFailure(SlateLocalOnlyIssue()); }
- (void)retry { @throw SlateFailure(SlateLocalOnlyIssue()); }
- (void)verifyConnection { @throw SlateFailure(SlateLocalOnlyIssue()); }
- (NSXPCConnection *)newVerifiedConnection { @throw SlateFailure(SlateLocalOnlyIssue()); }
- (void)migrateSyncWithCompletion:(void (^)(NSArray<NSString *> *,NSString *))completion { completion(@[],SlateLocalOnlyIssue()); }
@end
static SlateCredentialClient *SlateCredentialBackend(void) {
 return SlateIsLocalOnlyBuild()?[SlateLocalOnlyCredentialClient new]:[SlateCredentialClient new];
}
static NSDictionary *SlateLocalOnlyGoogleStatus(void) {
 NSDictionary *oauth=@{@"configured":@NO,@"connected":@NO,@"connecting":@NO,@"lastError":SlateLocalOnlyIssue()};
 return @{@"mode":@"ical",@"configured":@NO,@"connected":@NO,@"connecting":@NO,@"lastError":SlateLocalOnlyIssue(),@"oauth":oauth};
}
