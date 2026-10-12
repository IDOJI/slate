#import <Foundation/Foundation.h>
#import <Security/Security.h>

static NSString * const SlateCredentialLegacyService = @"com.idoji.slate.settings";
static NSString * const SlateCredentialServiceName = @"com.idoji.slate.credentials.v1";
static NSString * const SlateCredentialLockedPrefix = @"[SLATE_KEYCHAIN_LOCKED]";

// The injected backend is also used by the self-tests. The store owns policy;
// only this production backend owns Security.framework entry points.
@protocol SlateCredentialBackend <NSObject>
- (OSStatus)setInteractionAllowed:(BOOL)allowed;
- (OSStatus)readService:(NSString *)service key:(NSString *)key interactive:(BOOL)interactive data:(NSData **)data;
- (OSStatus)addService:(NSString *)service key:(NSString *)key data:(NSData *)data;
- (OSStatus)updateService:(NSString *)service key:(NSString *)key data:(NSData *)data;
@end

@interface SlateSecurityCredentialBackend : NSObject <SlateCredentialBackend>
@end
@implementation SlateSecurityCredentialBackend
- (OSStatus)setInteractionAllowed:(BOOL)allowed {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
    return SecKeychainSetUserInteractionAllowed(allowed);
#pragma clang diagnostic pop
}
- (NSMutableDictionary *)identity:(NSString *)service key:(NSString *)key interactive:(BOOL)interactive {
    return [@{(__bridge id)kSecClass:(__bridge id)kSecClassGenericPassword,
              (__bridge id)kSecAttrService:service, (__bridge id)kSecAttrAccount:key,
              (__bridge id)kSecUseAuthenticationUI:interactive?(__bridge id)kSecUseAuthenticationUIAllow:(__bridge id)kSecUseAuthenticationUIFail} mutableCopy];
}
- (OSStatus)readService:(NSString *)service key:(NSString *)key interactive:(BOOL)interactive data:(NSData **)data {
    NSMutableDictionary *query=[self identity:service key:key interactive:interactive];
    query[(__bridge id)kSecReturnData]=@YES;
    query[(__bridge id)kSecMatchLimit]=(__bridge id)kSecMatchLimitOne;
    CFTypeRef result=NULL; OSStatus status=SecItemCopyMatching((__bridge CFDictionaryRef)query,&result);
    id object=CFBridgingRelease(result);
    if(status==errSecSuccess && ![object isKindOfClass:NSData.class])return errSecDecode;
    if(data)*data=status==errSecSuccess?object:nil;
    return status;
}
- (OSStatus)addService:(NSString *)service key:(NSString *)key data:(NSData *)data {
    NSMutableDictionary *query=[self identity:service key:key interactive:NO];
    query[(__bridge id)kSecValueData]=data;
    query[(__bridge id)kSecAttrAccessible]=(__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly;
    return SecItemAdd((__bridge CFDictionaryRef)query,NULL);
}
- (OSStatus)updateService:(NSString *)service key:(NSString *)key data:(NSData *)data {
    return SecItemUpdate((__bridge CFDictionaryRef)[self identity:service key:key interactive:NO],
                         (__bridge CFDictionaryRef)@{(__bridge id)kSecValueData:data});
}
@end

@interface SlateCredentialStore : NSObject
@property(nonatomic,strong) id<SlateCredentialBackend> backend;
@property(nonatomic,strong) NSMutableDictionary<NSString *,id> *cached;
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSString *> *blocked;
@property(nonatomic,copy) NSString *fatalError;
- (instancetype)initWithBackend:(id<SlateCredentialBackend>)backend;
- (NSString *)readKey:(NSString *)key;
- (void)writeKey:(NSString *)key value:(NSString *)value;
- (void)retry;
- (NSArray<NSString *> *)migrateSyncShouldCancel:(BOOL (^)(void))shouldCancel error:(NSString **)error;
+ (NSArray<NSString *> *)syncKeys;
@end

@implementation SlateCredentialStore
+ (NSArray<NSString *> *)syncKeys {
    // Ownership must resolve before any session can become active.
    return @[@"sync.config",@"sync.binding",@"sync.installation",@"sync.lastSyncedAt",@"sync.session"];
}
+ (BOOL)allowsKey:(id)key {
    return [key isKindOfClass:NSString.class] &&
        [@[@"sync.config",@"sync.binding",@"sync.installation",@"sync.lastSyncedAt",@"sync.session",
           @"ui.theme",@"ui.language",@"ui.zoom",@"ui.completedDisplay",
           @"google.calendarId",@"google.connectionMode",@"google.ical",@"google.oauth.v1"] containsObject:key];
}
- (instancetype)initWithBackend:(id<SlateCredentialBackend>)backend {
    if((self=[super init])){_backend=backend;_cached=[NSMutableDictionary new];_blocked=[NSMutableDictionary new];}
    return self;
}
- (void)raise:(NSString *)message { @throw [NSException exceptionWithName:@"SlateCredentialError" reason:message userInfo:nil]; }
- (void)validateKey:(id)key {
    if(![SlateCredentialStore allowsKey:key])[self raise:@"[SLATE_CREDENTIAL_INVALID] Unsupported credential key."];
}
- (void)checkValue:(id)value key:(NSString *)key {
    // iCal stores a JSON cache around an ICS payload (whose own cap is 8MiB).
    // Leave room for JSON escaping and metadata without enlarging token limits.
    NSUInteger limit=[key isEqual:@"google.ical"]?64*1024*1024:1024*1024;
    if(value && (![value isKindOfClass:NSString.class] || [value lengthOfBytesUsingEncoding:NSUTF8StringEncoding]>limit))
        [self raise:@"[SLATE_CREDENTIAL_INVALID] Invalid or oversized credential value."];
}
- (void)failStatus:(OSStatus)status key:(NSString *)key {
    NSString *message=[NSString stringWithFormat:@"%@ Secure storage paused; existing data is preserved. (%d)",SlateCredentialLockedPrefix,(int)status];
    self.blocked[key]=message;[self.cached removeObjectForKey:key];[self raise:message];
}
- (void)noUI {
    if(self.fatalError)[self raise:self.fatalError];
    OSStatus status=[self.backend setInteractionAllowed:NO];
    if(status!=errSecSuccess){self.fatalError=[NSString stringWithFormat:@"%@ Cannot enforce noninteractive secure storage. (%d)",SlateCredentialLockedPrefix,(int)status];[self raise:self.fatalError];}
}
- (void)prepare:(NSString *)key {
    [self validateKey:key];
    if(self.fatalError)[self raise:self.fatalError];
    if(self.blocked[key])[self raise:self.blocked[key]];
    [self noUI];
}
- (NSString *)decodeEnvelope:(NSData *)data key:(NSString *)key {
    // JSON null is a durable tombstone, not permission to fall back to legacy.
    if(data.length>128*1024*1024)[self failStatus:errSecDecode key:key];
    NSDictionary *envelope=[NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
    id version=[envelope isKindOfClass:NSDictionary.class]?envelope[@"version"]:nil;
    id value=[envelope isKindOfClass:NSDictionary.class]?envelope[@"value"]:nil;
    if(![envelope isKindOfClass:NSDictionary.class] || envelope.count!=2 ||
       ![version isKindOfClass:NSNumber.class] || CFGetTypeID((__bridge CFTypeRef)version)==CFBooleanGetTypeID() ||
       ![version isEqual:@1] || !(value==NSNull.null || [value isKindOfClass:NSString.class]))
        [self failStatus:errSecDecode key:key];
    @try {[self checkValue:value==NSNull.null?nil:value key:key];}
    @catch(NSException *error){[self failStatus:errSecDecode key:key];}
    return value==NSNull.null?nil:value;
}
- (NSData *)envelopeForValue:(NSString *)value key:(NSString *)key {
    [self checkValue:value key:key];
    NSData *data=[NSJSONSerialization dataWithJSONObject:@{@"version":@1,@"value":value?:NSNull.null} options:0 error:NULL];
    if(!data)[self failStatus:errSecParam key:key];
    if(data.length>128*1024*1024)[self raise:@"[SLATE_CREDENTIAL_INVALID] Oversized credential envelope."];
    return data;
}
- (void)createValue:(NSString *)value key:(NSString *)key {
    [self noUI];
    OSStatus status=[self.backend addService:SlateCredentialServiceName key:key data:[self envelopeForValue:value key:key]];
    // A concurrent add/duplicate is NOT permission to overwrite an unseen value.
    if(status!=errSecSuccess)[self failStatus:status key:key];
    self.cached[key]=value?:NSNull.null;
}
- (NSString *)resolveKey:(NSString *)key interactiveLegacy:(BOOL)interactive shouldCancel:(BOOL (^)(void))shouldCancel {
    [self prepare:key];
    id cached=self.cached[key];if(cached)return cached==NSNull.null?nil:cached;
    NSData *data=nil;
    OSStatus status=[self.backend readService:SlateCredentialServiceName key:key interactive:NO data:&data];
    if(status==errSecSuccess){NSString *value=[self decodeEnvelope:data key:key];self.cached[key]=value?:NSNull.null;return value;}
    if(status!=errSecItemNotFound)[self failStatus:status key:key];
    if(shouldCancel && shouldCancel())[self raise:@"[SLATE_CREDENTIAL_CANCELLED] Recovery was cancelled."];
    if(interactive){
        if(![[SlateCredentialStore syncKeys] containsObject:key])[self raise:@"[SLATE_CREDENTIAL_INVALID] Interactive recovery is not permitted for this key."];
        // The one SecurityAgent-capable call. Nothing else executes while UI is
        // enabled; this store is used only on the service's single serial queue.
        @try {
            status=[self.backend setInteractionAllowed:YES];
            if(status==errSecSuccess)status=[self.backend readService:SlateCredentialLegacyService key:key interactive:YES data:&data];
        } @finally { [self noUI]; }
    } else {
        status=[self.backend readService:SlateCredentialLegacyService key:key interactive:NO data:&data];
    }
    if(status!=errSecSuccess && status!=errSecItemNotFound)[self failStatus:status key:key];
    if(shouldCancel && shouldCancel())[self raise:@"[SLATE_CREDENTIAL_CANCELLED] Recovery was cancelled."];
    NSString *value=status==errSecItemNotFound?nil:[[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding];
    if(status==errSecSuccess && !value)[self failStatus:errSecDecode key:key];
    @try {[self checkValue:value key:key];}
    @catch(NSException *error){[self failStatus:errSecDecode key:key];}
    [self createValue:value key:key]; // encrypted destination; source is untouched
    return value;
}
- (NSString *)readKey:(NSString *)key {
    return [self resolveKey:key interactiveLegacy:NO shouldCancel:nil];
}
- (void)writeKey:(NSString *)key value:(NSString *)value {
    [self validateKey:key];[self checkValue:value key:key];
    // Resolving first protects unreadable bindings and existing credentials.
    [self readKey:key];[self prepare:key];
    OSStatus status=[self.backend updateService:SlateCredentialServiceName key:key data:[self envelopeForValue:value key:key]];
    // Even not-found here is a race; do not recreate or touch the old item.
    if(status!=errSecSuccess)[self failStatus:status key:key];
    self.cached[key]=value?:NSNull.null;
}
- (void)retry {
    [self noUI];[self.blocked removeAllObjects];[self.cached removeAllObjects];
}
- (NSArray<NSString *> *)migrateSyncShouldCancel:(BOOL (^)(void))shouldCancel error:(NSString **)error {
    NSMutableArray<NSString *> *completed=[NSMutableArray new];
    @try {
        [self noUI];
        for(NSString *key in [SlateCredentialStore syncKeys]){
            if(shouldCancel && shouldCancel())[self raise:@"[SLATE_CREDENTIAL_CANCELLED] Recovery was cancelled."];
            // Explicit recovery alone may retry a blocked key. Clear no others.
            [self.blocked removeObjectForKey:key];
            [self resolveKey:key interactiveLegacy:YES shouldCancel:shouldCancel];
            [completed addObject:key];
        }
    } @catch(NSException *exception) {
        if(error)*error=[exception.name isEqual:@"SlateCredentialError"]?exception.reason:@"[SLATE_KEYCHAIN_LOCKED] Secure storage recovery failed.";
    }
    return completed;
}
@end
