// Included after SlateFailure. Legacy noninteractive adapter and local settings.
// Production uses SlateCredentialClient; this adapter is retained for regression
// tests. Only the frozen helper's explicit native-menu migration may request UI.
#include <fcntl.h>
#include <unistd.h>
#include <errno.h>
static NSString * const SlateKeychainLocked = @"[SLATE_KEYCHAIN_LOCKED]";

@interface SlateKeychain : NSObject
@property(nonatomic,strong) NSMutableDictionary<NSString *,id> *cached;
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSException *> *blocked;
- (NSString *)get:(NSString *)key;
- (void)set:(NSString *)key value:(NSString *)value;
- (void)retry;
- (OSStatus)disableInteraction;
- (OSStatus)perform:(NSString *)operation query:(NSDictionary *)query attributes:(NSDictionary *)attributes result:(CFTypeRef *)result;
@end

@implementation SlateKeychain
- (instancetype)init { if((self=[super init])){_cached=[NSMutableDictionary new];_blocked=[NSMutableDictionary new];}return self; }
- (OSStatus)disableInteraction {
    // SecItem's query flag alone DOES NOT suppress legacy file-keychain UI.
    // Keep the process-wide setting disabled; no other Slate path may enable it.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    return SecKeychainSetUserInteractionAllowed(false);
#pragma clang diagnostic pop
}
- (OSStatus)perform:(NSString *)operation query:(NSDictionary *)query attributes:(NSDictionary *)attributes result:(CFTypeRef *)result {
    if([operation isEqual:@"read"])return SecItemCopyMatching((__bridge CFDictionaryRef)query,result);
    if([operation isEqual:@"update"])return SecItemUpdate((__bridge CFDictionaryRef)query,(__bridge CFDictionaryRef)attributes);
    if([operation isEqual:@"add"])return SecItemAdd((__bridge CFDictionaryRef)query,NULL);
    if([operation isEqual:@"delete"])return SecItemDelete((__bridge CFDictionaryRef)query);
    return errSecParam;
}
- (NSMutableDictionary *)identity:(NSString *)key {
    return [@{(__bridge id)kSecClass:(__bridge id)kSecClassGenericPassword,
              (__bridge id)kSecAttrService:KeychainService,(__bridge id)kSecAttrAccount:key,
              (__bridge id)kSecUseAuthenticationUI:(__bridge id)kSecUseAuthenticationUIFail} mutableCopy];
}
- (void)fail:(OSStatus)status key:(NSString *)key {
    NSException *error=SlateFailure([NSString stringWithFormat:@"%@ 보안 저장소 접근이 중단되어 온라인 연결을 일시 정지했습니다. 비밀번호 창은 자동으로 요청하지 않습니다. 로컬 할 일과 기존 키체인 항목은 보존됩니다. 설정에서 보안 저장소 접근을 다시 확인할 수 있습니다. (%d)",SlateKeychainLocked,(int)status]);
    self.blocked[key]=error;[self.cached removeObjectForKey:key];@throw error;
}
- (void)prepare:(NSString *)key {
    if(self.blocked[key])@throw self.blocked[key];
    OSStatus status=[self disableInteraction];if(status!=errSecSuccess)[self fail:status key:key];
}
- (NSString *)get:(NSString *)key {
    // Main-thread sync and background iCal share a process-wide Security policy.
    @synchronized(SlateKeychain.class) {
        if(self.blocked[key])@throw self.blocked[key];
        id cached=self.cached[key];if(cached)return cached==NSNull.null?nil:cached;
        [self prepare:key];NSMutableDictionary *query=[self identity:key];
        query[(__bridge id)kSecReturnData]=@YES;query[(__bridge id)kSecMatchLimit]=(__bridge id)kSecMatchLimitOne;
        CFTypeRef result=NULL;OSStatus status=[self perform:@"read" query:query attributes:nil result:&result];
        id item=CFBridgingRelease(result);
        if(status==errSecItemNotFound){self.cached[key]=NSNull.null;return nil;}
        if(status!=errSecSuccess)[self fail:status key:key];
        NSString *value=[item isKindOfClass:NSData.class]?[[NSString alloc]initWithData:item encoding:NSUTF8StringEncoding]:nil;
        if(!value)[self fail:errSecDecode key:key];
        self.cached[key]=value;return value;
    }
}
- (void)set:(NSString *)key value:(NSString *)value {
    @synchronized(SlateKeychain.class) {
        [self prepare:key];NSMutableDictionary *query=[self identity:key];OSStatus status;
        if(!value){status=[self perform:@"delete" query:query attributes:nil result:NULL];if(status==errSecItemNotFound)status=errSecSuccess;}
        else {
            NSData *data=[value dataUsingEncoding:NSUTF8StringEncoding];
            status=[self perform:@"update" query:query attributes:@{(__bridge id)kSecValueData:data} result:NULL];
            // Authorization failures are NEVER absence, and NEVER cause replacement.
            if(status==errSecItemNotFound){query[(__bridge id)kSecValueData]=data;query[(__bridge id)kSecAttrAccessible]=(__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;status=[self perform:@"add" query:query attributes:nil result:NULL];}
        }
        if(status!=errSecSuccess)[self fail:status key:key];
        self.cached[key]=value?:NSNull.null;
    }
}
- (void)retry { @synchronized(SlateKeychain.class){[self.blocked removeAllObjects];[self.cached removeAllObjects];} }
@end

@interface SlateSettings : NSObject
@property(nonatomic,strong) NSURL *url;
@property(nonatomic,strong) SlateKeychain *keychain;
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSString *> *values;
@property(nonatomic,strong) NSMutableSet<NSString *> *resolved;
- (instancetype)initWithDirectory:(NSURL *)directory keychain:(SlateKeychain *)keychain;
- (NSString *)get:(NSString *)key;
- (void)set:(NSString *)key value:(NSString *)value;
- (void)retry;
@end

@implementation SlateSettings
+ (NSSet *)preferences { return [NSSet setWithArray:@[@"ui.theme",@"ui.language",@"ui.zoom",@"ui.completedDisplay",@"google.calendarIds",@"google.autoSync",@"google.calendarId",@"google.connectionMode"]]; }
+ (BOOL)isLocal:(NSString *)key {
    // Explicit allowlist: new/unknown keys stay encrypted by default.
    return [[self preferences]containsObject:key]||[@[@"sync.config",@"sync.binding",@"sync.installation",@"sync.lastSyncedAt"]containsObject:key];
}
- (instancetype)initWithDirectory:(NSURL *)directory keychain:(SlateKeychain *)keychain {
    if((self=[super init])) {
        _url=[directory URLByAppendingPathComponent:@"preferences.plist"];_keychain=keychain;
        _values=[NSMutableDictionary new];_resolved=[NSMutableSet new];
        if([NSFileManager.defaultManager fileExistsAtPath:_url.path]) {
            NSError *error=nil;NSData *data=[NSData dataWithContentsOfURL:_url options:0 error:&error];
            NSDictionary *stored=data?[NSPropertyListSerialization propertyListWithData:data options:0 format:NULL error:&error]:nil;
            if(![stored isKindOfClass:NSDictionary.class]||![stored[@"version"]isEqual:@1]||![stored[@"values"]isKindOfClass:NSDictionary.class]||![stored[@"resolved"]isKindOfClass:NSArray.class])@throw SlateFailure(@"일반 설정 파일을 읽을 수 없습니다. 기존 파일을 보존했습니다.");
            for(id key in stored[@"resolved"]){if(![key isKindOfClass:NSString.class]||![SlateSettings isLocal:key])@throw SlateFailure(@"일반 설정 파일에 허용되지 않은 키가 있습니다.");[_resolved addObject:key];}
            for(id key in stored[@"values"]){id value=stored[@"values"][key];if(![_resolved containsObject:key]||![value isKindOfClass:NSString.class])@throw SlateFailure(@"일반 설정 파일의 값이 올바르지 않습니다.");_values[key]=value;}
        }
    }return self;
}
- (void)save:(NSDictionary *)values resolved:(NSSet *)resolved {
    NSError *error=nil;NSData *data=[NSPropertyListSerialization dataWithPropertyList:@{@"version":@1,@"values":values,@"resolved":[resolved.allObjects sortedArrayUsingSelector:@selector(compare:)]} format:NSPropertyListBinaryFormat_v1_0 options:0 error:&error];
    if(!data)@throw SlateFailure(@"일반 설정을 직렬화하지 못했습니다.");
    // Create owner-only from the outset, then replace atomically. There is no
    // post-commit chmod that can leave memory and the durable state disagreeing.
    NSString *temporary=[self.url.path stringByAppendingFormat:@".%@.tmp",NSUUID.UUID.UUIDString];
    int descriptor=open(temporary.fileSystemRepresentation,O_WRONLY|O_CREAT|O_EXCL,0600);
    if(descriptor<0)@throw SlateFailure(@"일반 설정 임시 파일을 만들지 못했습니다.");
    const uint8_t *bytes=data.bytes;NSUInteger remaining=data.length;BOOL written=YES;
    while(remaining){ssize_t count=write(descriptor,bytes,remaining);if(count<0&&errno==EINTR)continue;if(count<=0){written=NO;break;}bytes+=count;remaining-=count;}
    if(fsync(descriptor)!=0)written=NO;if(close(descriptor)!=0)written=NO;
    if(!written||rename(temporary.fileSystemRepresentation,self.url.path.fileSystemRepresentation)!=0)@throw SlateFailure(@"일반 설정을 저장하지 못했습니다. 이전 설정과 복구용 임시 파일은 유지됩니다.");
    self.values=[values mutableCopy];self.resolved=[resolved mutableCopy];
}
- (NSString *)get:(NSString *)key {
    @synchronized(self) {
        if(![SlateSettings isLocal:key])return [self.keychain get:key];
        if([self.resolved containsObject:key])return self.values[key];
        // These preferences were introduced after the frozen credential helper.
        // They have never been Keychain items; do not ask that helper to migrate them.
        if([@[@"google.calendarIds",@"google.autoSync"]containsObject:key]) {
            [self set:key value:nil];return nil;
        }
        NSString *legacy=nil;
        @try { legacy=[self.keychain get:key]; }
        @catch(NSException *error) {
            // UI defaults may be used while old items remain untouched. Ownership
            // metadata may NOT default: that could upload tasks to another account.
            if([[SlateSettings preferences]containsObject:key]&&[error.reason hasPrefix:SlateKeychainLocked])return nil;
            @throw;
        }
        [self set:key value:legacy];return legacy;
    }
}
- (void)set:(NSString *)key value:(NSString *)value {
    @synchronized(self) {
        if(![SlateSettings isLocal:key]){[self.keychain set:key value:value];return;}
        // Ownership metadata cannot overwrite an unreadable legacy binding.
        if(![[SlateSettings preferences]containsObject:key]&&![self.resolved containsObject:key]){
            NSString *legacy=[self.keychain get:key];
            NSMutableDictionary *prior=[self.values mutableCopy];if(legacy)prior[key]=legacy;
            NSMutableSet *resolved=[self.resolved mutableCopy];[resolved addObject:key];[self save:prior resolved:resolved];
        }
        NSMutableDictionary *next=[self.values mutableCopy];if(value)next[key]=value;else[next removeObjectForKey:key];
        NSMutableSet *resolved=[self.resolved mutableCopy];[resolved addObject:key];[self save:next resolved:resolved];
        // Never delete legacy items after copying public settings.
    }
}
- (void)retry { @synchronized(self){[self.keychain retry];} }
@end
