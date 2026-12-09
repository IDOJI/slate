#import <Foundation/Foundation.h>
#import <Security/Security.h>
#import "../native/SlateCredentialProtocol.h"

// Standalone integration probe. Package it as an app with a verified copy of
// SlateCredentials.xpc, then vary ONLY its signing identity/identifier or the
// expected peer requirement. Never calls read/write/retry/migrate, never opens
// the user's database, and never requests Keychain data or authentication UI.
// A rejection is meaningful only alongside a successful positive control made
// from the same helper artifact. Timeouts are inconclusive and always fail.
static int finishProbe(BOOL expectAllowed, BOOL allowed, NSUInteger version,
                       NSError *error) {
    if (allowed) {
        printf("PING_OK protocol=%lu\n", (unsigned long)version);
        return expectAllowed && version == 1 ? 0 : 2;
    }
    printf("PING_REJECTED domain=%s code=%ld\n",
           error.domain.UTF8String ?: "unknown", (long)error.code);
    return expectAllowed ? 3 : 0;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 3 || (strcmp(argv[1], "--expect-allowed") != 0 &&
                          strcmp(argv[1], "--expect-denied") != 0)) {
            fprintf(stderr, "usage: credential-peer-probe --expect-allowed|--expect-denied '<peer requirement>'\n");
            return 64;
        }
        BOOL expectAllowed = strcmp(argv[1], "--expect-allowed") == 0;
        NSString *requirement = [NSString stringWithUTF8String:argv[2]];
        SecRequirementRef parsed = NULL;
        OSStatus parseStatus = SecRequirementCreateWithString(
            (__bridge CFStringRef)requirement, kSecCSDefaultFlags, &parsed);
        if (parsed) CFRelease(parsed);
        if (parseStatus != errSecSuccess) {
            fprintf(stderr, "INVALID_REQUIREMENT status=%d\n", (int)parseStatus);
            return 65;
        }
        NSURL *helper = [NSBundle.mainBundle.bundleURL URLByAppendingPathComponent:
                        @"Contents/XPCServices/SlateCredentials.xpc"];
        SecStaticCodeRef helperCode = NULL;
        OSStatus validity = SecStaticCodeCreateWithPath(
            (__bridge CFURLRef)helper, kSecCSDefaultFlags, &helperCode);
        if (validity == errSecSuccess) {
            validity = SecStaticCodeCheckValidity(helperCode,
                kSecCSStrictValidate | kSecCSCheckAllArchitectures, NULL);
        }
        if (helperCode) CFRelease(helperCode);
        if (validity != errSecSuccess) {
            fprintf(stderr, "HELPER_INVALID status=%d\n", (int)validity);
            return 66;
        }
        NSXPCConnection *connection = [[NSXPCConnection alloc]
            initWithServiceName:@"com.idoji.slate.credentials.v1"];
        connection.remoteObjectInterface = [NSXPCInterface
            interfaceWithProtocol:@protocol(SlateCredentialProtocol)];
        [connection setCodeSigningRequirement:requirement];
        [connection resume];
        NSObject *stateLock = [NSObject new];
        dispatch_semaphore_t completion = dispatch_semaphore_create(0);
        __block BOOL finished = NO;
        __block BOOL allowed = NO;
        __block NSUInteger version = 0;
        __block NSError *failure = nil;
        void (^complete)(BOOL, NSUInteger, NSError *) = ^(BOOL result, NSUInteger received, NSError *error) {
            @synchronized(stateLock) {
                if (finished) return;
                finished = YES; allowed = result; version = received; failure = error;
            }
            dispatch_semaphore_signal(completion);
        };
        id<SlateCredentialProtocol> proxy = [connection remoteObjectProxyWithErrorHandler:^(NSError *error) {
            complete(NO, 0, error);
        }];
        [proxy pingWithReply:^(NSUInteger received) { complete(YES, received, nil); }];
        long timedOut = dispatch_semaphore_wait(completion,
            dispatch_time(DISPATCH_TIME_NOW, 12 * NSEC_PER_SEC));
        [connection invalidate];
        if (timedOut) {
            fprintf(stderr, "PING_TIMEOUT inconclusive\n");
            return 70;
        }
        @synchronized(stateLock) {
            return finishProbe(expectAllowed, allowed, version, failure);
        }
    }
}
