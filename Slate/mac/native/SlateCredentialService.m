#import <Foundation/Foundation.h>
#import "SlateCredentialProtocol.h"
#import "SlateCredentialStore.h"
#import "SlateCredentialStoreTests.h"

#ifndef SLATE_CLIENT_REQUIREMENT
#define SLATE_CLIENT_REQUIREMENT ""
#endif

@interface SlateCredentialContext : NSObject
@property(nonatomic,strong) SlateCredentialStore *store;
@property(nonatomic,strong) dispatch_queue_t queue;
@property(nonatomic) BOOL migrationReserved;
@end
@implementation SlateCredentialContext
@end

@interface SlateCredentialService : NSObject <SlateCredentialProtocol>
@property(nonatomic,strong) SlateCredentialContext *context;
@property(atomic) BOOL cancelled;
@end
@implementation SlateCredentialService
- (NSString *)errorForException:(NSException *)exception {
    // Backend errors carry no data. Never return arbitrary system exception
    // descriptions that might embed inputs or credential contents.
    return [exception.name isEqual:@"SlateCredentialError"]?exception.reason:@"[SLATE_KEYCHAIN_LOCKED] Secure storage operation failed.";
}
- (void)pingWithReply:(void (^)(NSUInteger))reply { reply(1); }
- (void)readKey:(NSString *)key reply:(void (^)(NSString *,NSString *))reply {
    dispatch_async(self.context.queue, ^{
        if(self.cancelled){reply(nil,@"[SLATE_CREDENTIAL_CANCELLED] Connection closed.");return;}
        @try {reply([self.context.store readKey:key],nil);}
        @catch(NSException *exception){reply(nil,[self errorForException:exception]);}
    });
}
- (void)writeKey:(NSString *)key value:(NSString *)value reply:(void (^)(NSString *))reply {
    dispatch_async(self.context.queue, ^{
        if(self.cancelled){reply(@"[SLATE_CREDENTIAL_CANCELLED] Connection closed.");return;}
        @try {[self.context.store writeKey:key value:value];reply(nil);}
        @catch(NSException *exception){reply([self errorForException:exception]);}
    });
}
- (void)retryWithReply:(void (^)(NSString *))reply {
    dispatch_async(self.context.queue, ^{
        if(self.cancelled){reply(@"[SLATE_CREDENTIAL_CANCELLED] Connection closed.");return;}
        @try {[self.context.store retry];reply(nil);}
        @catch(NSException *exception){reply([self errorForException:exception]);}
    });
}
- (void)migrateSyncWithReply:(void (^)(NSArray<NSString *> *,NSString *))reply {
    @synchronized(self.context){
        if(self.context.migrationReserved){reply(@[],@"[SLATE_CREDENTIAL_BUSY] Recovery is already running.");return;}
        self.context.migrationReserved=YES;
    }
    dispatch_async(self.context.queue, ^{
        NSString *error=nil;NSArray<NSString *> *completed=@[];
        @try {completed=[self.context.store migrateSyncShouldCancel:^BOOL{return self.cancelled;} error:&error];}
        @catch(NSException *exception){error=[self errorForException:exception];}
        @finally {@synchronized(self.context){self.context.migrationReserved=NO;}}
        reply(completed,error);
    });
}
@end

@interface SlateCredentialListener : NSObject <NSXPCListenerDelegate>
@property(nonatomic,strong) SlateCredentialContext *context;
@property(nonatomic,copy) NSString *clientRequirement;
@end
@implementation SlateCredentialListener
- (BOOL)listener:(NSXPCListener *)listener shouldAcceptNewConnection:(NSXPCConnection *)connection {
    if(self.clientRequirement.length==0)return NO;
    // Authenticate every incoming message before any exported method runs.
    [connection setCodeSigningRequirement:self.clientRequirement];
    NSXPCInterface *interface=[NSXPCInterface interfaceWithProtocol:@protocol(SlateCredentialProtocol)];
    [interface setClasses:[NSSet setWithObjects:NSArray.class,NSString.class,nil]
              forSelector:@selector(migrateSyncWithReply:) argumentIndex:0 ofReply:YES];
    connection.exportedInterface=interface;
    SlateCredentialService *service=[SlateCredentialService new];service.context=self.context;
    connection.exportedObject=service;
    __weak SlateCredentialService *weakService=service;
    connection.invalidationHandler=^{weakService.cancelled=YES;};
    connection.interruptionHandler=^{weakService.cancelled=YES;};
    [connection resume];
    return YES;
}
@end

int main(int argc,const char *argv[]) {
    @autoreleasepool {
        // No production backend, listener, or Security call in test mode.
        if(argc==2 && strcmp(argv[1],"--self-test")==0)return SlateRunCredentialStoreTests();
        if(argc!=1)return 64;
        NSString *requirement=@SLATE_CLIENT_REQUIREMENT;
        if(requirement.length==0)return 78;
        SecRequirementRef parsed=NULL;
        OSStatus status=SecRequirementCreateWithString((__bridge CFStringRef)requirement,kSecCSDefaultFlags,&parsed);
        if(parsed)CFRelease(parsed);
        if(status!=errSecSuccess)return 78;
        SlateSecurityCredentialBackend *backend=[SlateSecurityCredentialBackend new];
        if([backend setInteractionAllowed:NO]!=errSecSuccess)return 78;
        SlateCredentialContext *context=[SlateCredentialContext new];
        context.store=[[SlateCredentialStore alloc]initWithBackend:backend];
        context.queue=dispatch_queue_create("com.idoji.slate.credentials.serial",DISPATCH_QUEUE_SERIAL);
        SlateCredentialListener *delegate=[SlateCredentialListener new];
        delegate.context=context;delegate.clientRequirement=requirement;
        NSXPCListener *listener=NSXPCListener.serviceListener;listener.delegate=delegate;
        [listener resume];
    }
    return 0;
}
