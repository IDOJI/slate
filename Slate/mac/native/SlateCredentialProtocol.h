#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN
// Versioned, deliberately small wire protocol. No service name, path, ACL, or
// arbitrary Keychain query is ever accepted from the client.
@protocol SlateCredentialProtocol
- (void)pingWithReply:(void (^)(NSUInteger version))reply;
- (void)readKey:(NSString *)key reply:(void (^)(NSString * _Nullable value, NSString * _Nullable error))reply;
- (void)writeKey:(NSString *)key value:(NSString * _Nullable)value reply:(void (^)(NSString * _Nullable error))reply;
- (void)retryWithReply:(void (^)(NSString * _Nullable error))reply;
- (void)migrateSyncWithReply:(void (^)(NSArray<NSString *> *completedKeys, NSString * _Nullable error))reply;
@end
NS_ASSUME_NONNULL_END
