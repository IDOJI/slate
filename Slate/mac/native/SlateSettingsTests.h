// Synthetic settings regression tests. No Security API or network is invoked.
static void SettingsAssert(BOOL condition,NSString *message) {
    if(!condition)@throw SlateFailure([@"Settings regression: " stringByAppendingString:message]);
}
static void SettingsExpectLocked(void (^operation)(void),NSString *message) {
    BOOL locked=NO;
    @try { operation(); }
    @catch(NSException *error) { locked=[error.reason hasPrefix:SlateKeychainLocked]; }
    SettingsAssert(locked,message);
}

@interface SlateFakeKeychain : SlateKeychain
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSData *> *items;
@property(nonatomic,strong) NSMutableDictionary<NSString *,NSNumber *> *statuses;
@property(nonatomic,strong) NSMutableArray<NSDictionary *> *calls;
@property(nonatomic,assign) OSStatus guardStatus;
@property(nonatomic,assign) NSUInteger guardCalls;
@property(nonatomic,assign) BOOL interactionDisabled;
- (void)seed:(NSString *)key value:(NSString *)value;
- (NSString *)stored:(NSString *)key;
@end
@implementation SlateFakeKeychain
- (instancetype)init {
    if((self=[super init])) {
        _items=[NSMutableDictionary new];_statuses=[NSMutableDictionary new];_calls=[NSMutableArray new];
        _guardStatus=errSecSuccess;
    }return self;
}
- (void)seed:(NSString *)key value:(NSString *)value { self.items[key]=[value dataUsingEncoding:NSUTF8StringEncoding]; }
- (NSString *)stored:(NSString *)key { NSData *data=self.items[key];return data?[[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding]:nil; }
- (OSStatus)disableInteraction {
    self.guardCalls++;self.interactionDisabled=self.guardStatus==errSecSuccess;return self.guardStatus;
}
- (OSStatus)perform:(NSString *)operation query:(NSDictionary *)query attributes:(NSDictionary *)attributes result:(CFTypeRef *)result {
    SettingsAssert(self.interactionDisabled,@"Security operation ran before successful UI suppression");
    SettingsAssert([query[(__bridge id)kSecUseAuthenticationUI]isEqual:(__bridge id)kSecUseAuthenticationUIFail],@"Security operation permits authentication UI");
    SettingsAssert([query[(__bridge id)kSecAttrService]isEqual:KeychainService],@"Unexpected Keychain service");
    NSString *key=query[(__bridge id)kSecAttrAccount];
    SettingsAssert([key isKindOfClass:NSString.class],@"Missing Keychain account");
    [self.calls addObject:@{@"operation":operation,@"key":key,@"query":[query copy]}];
    NSNumber *forced=self.statuses[[NSString stringWithFormat:@"%@:%@",operation,key]]?:self.statuses[operation];
    if(forced)return (OSStatus)forced.intValue;
    if([operation isEqual:@"read"]) {
        SettingsAssert([query[(__bridge id)kSecReturnData]boolValue],@"Read did not request data");
        SettingsAssert([query[(__bridge id)kSecMatchLimit]isEqual:(__bridge id)kSecMatchLimitOne],@"Read did not limit matches");
        NSData *data=self.items[key];if(!data)return errSecItemNotFound;
        if(result)*result=CFBridgingRetain(data);return errSecSuccess;
    }
    if([operation isEqual:@"update"]) {
        if(!self.items[key])return errSecItemNotFound;
        NSData *data=attributes[(__bridge id)kSecValueData];
        SettingsAssert([data isKindOfClass:NSData.class],@"Update did not provide data");
        self.items[key]=data;return errSecSuccess;
    }
    if([operation isEqual:@"add"]) {
        SettingsAssert([query[(__bridge id)kSecAttrAccessible]isEqual:(__bridge id)kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly],@"New secret accessibility changed");
        if(self.items[key])return errSecDuplicateItem;
        NSData *data=query[(__bridge id)kSecValueData];
        SettingsAssert([data isKindOfClass:NSData.class],@"Add did not provide data");
        self.items[key]=data;return errSecSuccess;
    }
    if([operation isEqual:@"delete"]) {
        if(!self.items[key])return errSecItemNotFound;
        [self.items removeObjectForKey:key];return errSecSuccess;
    }
    @throw SlateFailure(@"Unknown fake Security operation");
}
@end

static NSURL *SettingsTestDirectory(NSURL *root,NSString *name) {
    NSURL *directory=[root URLByAppendingPathComponent:name isDirectory:YES];NSError *error=nil;
    SettingsAssert([NSFileManager.defaultManager createDirectoryAtURL:directory withIntermediateDirectories:YES attributes:nil error:&error],@"Could not create synthetic directory");
    return directory;
}
static NSDictionary *SettingsReadPlist(NSURL *directory) {
    NSData *data=[NSData dataWithContentsOfURL:[directory URLByAppendingPathComponent:@"preferences.plist"]];
    return data?[NSPropertyListSerialization propertyListWithData:data options:0 format:NULL error:nil]:nil;
}
static void SettingsAssertReadsOnly(SlateFakeKeychain *keychain,NSString *message) {
    for(NSDictionary *call in keychain.calls)SettingsAssert([call[@"operation"]isEqual:@"read"],message);
}

static void SettingsSelfTest(void) {
    NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-settings-test-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
    @try {
        // Every read/update/add/delete must opt out of UI and pass the guard.
        SlateFakeKeychain *keychain=[SlateFakeKeychain new];[keychain seed:@"sync.session" value:@"old-synthetic-session"];
        SettingsAssert([[keychain get:@"sync.session"]isEqual:@"old-synthetic-session"],@"Initial secret read failed");
        NSUInteger calls=keychain.calls.count;
        SettingsAssert([[keychain get:@"sync.session"]isEqual:@"old-synthetic-session"]&&keychain.calls.count==calls,@"Successful read was not cached");
        [keychain set:@"sync.session" value:@"new-synthetic-session"];calls=keychain.calls.count;
        SettingsAssert([[keychain get:@"sync.session"]isEqual:@"new-synthetic-session"]&&keychain.calls.count==calls,@"Successful write cache is stale");
        [keychain set:@"unknown.secret" value:@"synthetic-new-secret"];
        [keychain set:@"unknown.secret" value:nil];calls=keychain.calls.count;
        SettingsAssert([keychain get:@"unknown.secret"]==nil&&keychain.calls.count==calls,@"Successful delete did not cache absence");
        [keychain set:@"already.absent" value:nil];calls=keychain.calls.count;
        SettingsAssert([keychain get:@"already.absent"]==nil&&keychain.calls.count==calls,@"Missing delete did not cache absence");
        NSMutableSet *operations=[NSMutableSet new];for(NSDictionary *call in keychain.calls)[operations addObject:call[@"operation"]];
        SettingsAssert([operations isEqual:[NSSet setWithArray:@[@"read",@"update",@"add",@"delete"]]],@"Not all Security operations were exercised");

        // A failing process-wide guard must prevent even the first backend call.
        for(NSString *operation in @[@"read",@"write",@"delete"]) {
            SlateFakeKeychain *guarded=[SlateFakeKeychain new];guarded.guardStatus=errSecNotAvailable;
            [guarded seed:@"guard.secret" value:@"original"];
            SettingsExpectLocked(^{if([operation isEqual:@"read"])[guarded get:@"guard.secret"];else[guarded set:@"guard.secret" value:[operation isEqual:@"write"]?@"replacement":nil];},@"Guard failure did not fail closed");
            SettingsAssert(guarded.calls.count==0&&guarded.guardCalls==1&&[[guarded stored:@"guard.secret"]isEqual:@"original"],@"Guard failure touched stored data");
        }

        // Denial is sticky, including attempted writes/deletes: never overwrite
        // an unreadable token or fall back to creating a replacement item.
        for(NSNumber *status in @[@(errSecAuthFailed),@(errSecInteractionNotAllowed),@(errSecNotAvailable)]) {
            SlateFakeKeychain *denied=[SlateFakeKeychain new];[denied seed:@"sync.session" value:@"preserved-session"];
            denied.statuses[@"read"]=status;
            SettingsExpectLocked(^{[denied get:@"sync.session"];},@"Read denial was treated as absence");
            for(NSUInteger i=0;i<100;i++) {
                SettingsExpectLocked(^{[denied get:@"sync.session"];},@"Repeated denial lost its blocked state");
                SettingsExpectLocked(^{[denied set:@"sync.session" value:@"replacement"];},@"Blocked write was accepted");
                SettingsExpectLocked(^{[denied set:@"sync.session" value:nil];},@"Blocked delete was accepted");
            }
            SettingsAssert(denied.calls.count==1&&denied.guardCalls==1&&[[denied stored:@"sync.session"]isEqual:@"preserved-session"],@"Repeated denial retried or modified Keychain");
            [denied.statuses removeAllObjects];[denied retry];
            SettingsAssert([[denied get:@"sync.session"]isEqual:@"preserved-session"]&&denied.calls.count==2&&denied.guardCalls==2,@"Explicit retry failed to clear sticky denial");
            [denied seed:@"sync.session" value:@"externally-refreshed"];
            SettingsAssert([[denied get:@"sync.session"]isEqual:@"preserved-session"],@"Successful cache unexpectedly reread backend");
            [denied retry];SettingsAssert([[denied get:@"sync.session"]isEqual:@"externally-refreshed"],@"Retry did not clear successful cache");
        }

        // Failed mutation must not poison cache with a value never persisted.
        for(NSString *operation in @[@"update",@"delete",@"add"]) {
            SlateFakeKeychain *failed=[SlateFakeKeychain new];BOOL adding=[operation isEqual:@"add"];
            if(!adding){[failed seed:@"sync.session" value:@"retained"];[failed get:@"sync.session"];}
            failed.statuses[operation]=@(errSecInteractionNotAllowed);
            SettingsExpectLocked(^{[failed set:@"sync.session" value:[operation isEqual:@"delete"]?nil:@"not-persisted"];},@"Write denial was not propagated");
            NSUInteger count=failed.calls.count;
            SettingsExpectLocked(^{[failed get:@"sync.session"];},@"Failed write served stale success cache");
            SettingsAssert(failed.calls.count==count,@"Failed write caused an implicit retry");
            SettingsAssert(adding?[failed stored:@"sync.session"]==nil:[[failed stored:@"sync.session"]isEqual:@"retained"],@"Failed mutation changed backend data");
            if([operation isEqual:@"update"])for(NSDictionary *call in failed.calls)SettingsAssert(![call[@"operation"]isEqual:@"add"],@"Authorization denial fell back to add");
            [failed.statuses removeAllObjects];[failed retry];
            SettingsAssert(adding?[failed get:@"sync.session"]==nil:[[failed get:@"sync.session"]isEqual:@"retained"],@"Recovery after write denial returned an uncommitted value");
        }

        // New Google display preferences must never enter the frozen helper.
        NSURL *googlePreferencesDir=SettingsTestDirectory(root,@"google-local-only");
        SlateFakeKeychain *googleBackend=[SlateFakeKeychain new];
        SlateSettings *googlePreferences=[[SlateSettings alloc]initWithDirectory:googlePreferencesDir keychain:googleBackend];
        for(NSString *key in @[@"google.calendarIds",@"google.autoSync"]) {
            SettingsAssert([googlePreferences get:key]==nil,@"New Google preference did not default");
            [googlePreferences set:key value:@"synthetic-preference"];
        }
        SettingsAssert(googleBackend.calls.count==0&&googleBackend.guardCalls==0,@"New Google preference entered credential helper");
        SlateSettings *googleRestart=[[SlateSettings alloc]initWithDirectory:googlePreferencesDir keychain:googleBackend];
        for(NSString *key in @[@"google.calendarIds",@"google.autoSync"])
            SettingsAssert([[googleRestart get:key]isEqual:@"synthetic-preference"],@"Google preference did not survive restart");
        SettingsAssert(googleBackend.calls.count==0,@"Restart entered credential helper for local preference");

        // Public values migrate only into the local allowlist. Legacy entries
        // remain intact so rollback/recovery never destroys account ownership.
        NSURL *migrationDir=SettingsTestDirectory(root,@"migration");SlateFakeKeychain *legacy=[SlateFakeKeychain new];
        NSDictionary *publicValues=@{@"ui.theme":@"dark",@"ui.language":@"ko",@"ui.zoom":@"1.2",@"ui.completedDisplay":@"hide",@"google.calendarId":@"test-calendar",@"sync.config":@"synthetic-public-config",@"sync.binding":@"synthetic-account-binding",@"sync.installation":@"synthetic-installation",@"sync.lastSyncedAt":@"2026-10-08T00:00:00Z"};
        for(NSString *key in publicValues)[legacy seed:key value:publicValues[key]];
        [legacy seed:@"sync.session" value:@"synthetic-private-session"];
        [legacy seed:@"google.ical" value:@"synthetic-private-ical-feed"];
        [legacy seed:@"future.secret" value:@"synthetic-future-secret"];
        SlateSettings *settings=[[SlateSettings alloc]initWithDirectory:migrationDir keychain:legacy];
        for(NSString *key in publicValues)SettingsAssert([[settings get:key]isEqual:publicValues[key]],@"Public setting did not migrate");
        NSDictionary *plist=SettingsReadPlist(migrationDir);
        SettingsAssert([plist[@"values"]isEqual:publicValues],@"Migration values differ from explicit allowlist");
        SettingsAssert([[NSSet setWithArray:plist[@"resolved"]]isEqual:[NSSet setWithArray:publicValues.allKeys]],@"Migration resolution set is incomplete");
        SettingsAssertReadsOnly(legacy,@"Migration modified legacy Keychain data");
        for(NSString *key in publicValues)SettingsAssert([[legacy stored:key]isEqual:publicValues[key]],@"Migration removed or changed a legacy entry");
        NSDictionary *attributes=[NSFileManager.defaultManager attributesOfItemAtPath:settings.url.path error:nil];
        SettingsAssert(([attributes[NSFilePosixPermissions]unsignedIntegerValue]&0777)==0600,@"Local preference permissions are not owner-only");
        for(NSString *key in @[@"sync.session",@"google.ical",@"future.secret"]){SettingsAssert([[settings get:key]isEqual:[legacy stored:key]],@"Secret read bypassed secure backend");[settings set:key value:@"synthetic-updated-secret"];}
        SettingsAssert([SettingsReadPlist(migrationDir)isEqual:plist],@"Secret or unknown setting leaked into local plist");

        // A local tombstone must survive restart and must never resurrect an
        // old Keychain value or re-enter Keychain on ordinary preference edits.
        [settings set:@"ui.theme" value:nil];NSUInteger beforeRestart=legacy.calls.count;
        SlateFakeKeychain *restartedBackend=[SlateFakeKeychain new];restartedBackend.items=[legacy.items mutableCopy];
        SlateSettings *restarted=[[SlateSettings alloc]initWithDirectory:migrationDir keychain:restartedBackend];
        SettingsAssert([restarted get:@"ui.theme"]==nil&&restartedBackend.calls.count==0,@"Local tombstone reread old Keychain value");
        for(NSString *key in publicValues)if(![key isEqual:@"ui.theme"])SettingsAssert([[restarted get:key]isEqual:publicValues[key]],@"Migrated setting did not survive restart");
        [restarted set:@"ui.theme" value:@"light"];
        SettingsAssert(restartedBackend.calls.count==0&&legacy.calls.count==beforeRestart&&[[legacy stored:@"ui.theme"]isEqual:@"dark"],@"Local preference edit touched legacy Keychain");

        // A denied harmless preference may default, but must remain unresolved
        // so explicit retry can recover it; a local user edit needs no Keychain.
        NSURL *preferenceDir=SettingsTestDirectory(root,@"denied-preference");SlateFakeKeychain *deniedPreference=[SlateFakeKeychain new];
        [deniedPreference seed:@"ui.zoom" value:@"1.5"];deniedPreference.statuses[@"read"]=@(errSecInteractionNotAllowed);
        SlateSettings *preference=[[SlateSettings alloc]initWithDirectory:preferenceDir keychain:deniedPreference];
        for(NSUInteger i=0;i<100;i++)SettingsAssert([preference get:@"ui.zoom"]==nil,@"Denied preference did not safely default");
        SettingsAssert(deniedPreference.calls.count==1&&![preference.resolved containsObject:@"ui.zoom"]&&SettingsReadPlist(preferenceDir)==nil,@"Denied preference was retried or incorrectly marked migrated");
        [preference set:@"ui.zoom" value:@"1.1"];
        SettingsAssert([[preference get:@"ui.zoom"]isEqual:@"1.1"]&&deniedPreference.calls.count==1&&[[deniedPreference stored:@"ui.zoom"]isEqual:@"1.5"],@"Local preference edit required authentication or replaced legacy data");

        NSURL *recoveryDir=SettingsTestDirectory(root,@"preference-recovery");SlateFakeKeychain *recoveryBackend=[SlateFakeKeychain new];
        [recoveryBackend seed:@"ui.language" value:@"en"];recoveryBackend.statuses[@"read"]=@(errSecAuthFailed);
        SlateSettings *recoverable=[[SlateSettings alloc]initWithDirectory:recoveryDir keychain:recoveryBackend];
        SettingsAssert([recoverable get:@"ui.language"]==nil,@"Denied preference did not default before retry");
        [recoveryBackend.statuses removeAllObjects];[recoverable retry];
        SettingsAssert([[recoverable get:@"ui.language"]isEqual:@"en"]&&recoveryBackend.calls.count==2,@"Explicit retry did not recover unresolved preference");

        // Account metadata must NEVER use preference fallback, even if a caller
        // tries to directly save a new account without reading the old binding.
        for(NSString *key in @[@"sync.config",@"sync.binding",@"sync.installation",@"sync.lastSyncedAt"]) {
            NSURL *directory=SettingsTestDirectory(root,key);SlateFakeKeychain *ownership=[SlateFakeKeychain new];
            [ownership seed:key value:@"preserved-owner-metadata"];ownership.statuses[@"read"]=@(errSecAuthFailed);
            SlateSettings *bound=[[SlateSettings alloc]initWithDirectory:directory keychain:ownership];
            SettingsExpectLocked(^{[bound set:key value:@"another-owner-metadata"];},@"Direct account write bypassed unreadable legacy metadata");
            for(NSUInteger i=0;i<100;i++) {
                SettingsExpectLocked(^{[bound get:key];},@"Unreadable ownership defaulted to empty");
                SettingsExpectLocked(^{[bound set:key value:nil];},@"Unreadable ownership was cleared");
            }
            SettingsAssert(ownership.calls.count==1&&SettingsReadPlist(directory)==nil&&![bound.resolved containsObject:key]&&[[ownership stored:key]isEqual:@"preserved-owner-metadata"],@"Unreadable account metadata was modified or retried");
            [ownership.statuses removeAllObjects];[bound retry];
            SettingsAssert([[bound get:key]isEqual:@"preserved-owner-metadata"],@"Ownership metadata failed to recover after explicit retry");
            SettingsAssertReadsOnly(ownership,@"Ownership migration wrote into legacy Keychain");
        }

        // Main-window and calendar-queue reads share the same sticky cache.
        SlateFakeKeychain *concurrent=[SlateFakeKeychain new];[concurrent seed:@"google.ical" value:@"synthetic-feed"];
        dispatch_apply(100,dispatch_get_global_queue(QOS_CLASS_DEFAULT,0),^(size_t index){@autoreleasepool{SettingsAssert([[concurrent get:@"google.ical"]isEqual:@"synthetic-feed"],@"Concurrent reads returned inconsistent data");}});
        SettingsAssert(concurrent.calls.count==1&&concurrent.guardCalls==1,@"Concurrent reads escaped synchronization/cache");
        printf("Slate Mac settings no-prompt/migration/fail-closed/cache/concurrency tests passed\n");
    } @finally {
        // This UUID directory contains only this test's synthetic fixtures.
        [NSFileManager.defaultManager removeItemAtURL:root error:nil];
    }
}
