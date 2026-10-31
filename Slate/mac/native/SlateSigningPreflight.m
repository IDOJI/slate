// Build tooling only. Read existing authorization with Keychain UI disabled.
// The Apple signer must inherit THIS login session; a Background session has
// its own locked-keychain state even when the logged-in user's keychain is open.
#import <Foundation/Foundation.h>
#import <Security/Security.h>
#import <Security/AuthSession.h>
#import <CommonCrypto/CommonDigest.h>
#import <dlfcn.h>
#include <unistd.h>

static int fail(const char *reason) { fprintf(stderr,"Signing preflight refused: %s. No unlock or authorization request was made.\n",reason); return 77; }
int main(int argc,const char *argv[]) { @autoreleasepool {
    if(getuid()==0 || getuid()!=geteuid())return fail("not the current non-root user");
    SessionAttributeBits session=0;
    if(SessionGetInfo(callerSecuritySession,NULL,&session) || !(session&sessionHasGraphicAccess))return fail("not the existing login session");
    if(argc==2 && strcmp(argv[1],"--check-session-only")==0){puts("Login session verified; no Keychain call.");return 0;}
    if(argc!=3 || strlen(argv[1])!=40 || strspn(argv[1],"0123456789abcdefABCDEF")!=40 || argv[2][0]!='/')return 64;
    Boolean allowed=true;
    if(SecKeychainSetUserInteractionAllowed(false) || SecKeychainGetUserInteractionAllowed(&allowed) || allowed)return fail("cannot disable preflight UI");
    SecKeychainRef kc=NULL;
    if(SecKeychainOpen(argv[2],&kc))return fail("login keychain missing");
    SecKeychainStatus state=0;
    OSStatus status=SecKeychainGetStatus(kc,&state);
    if(status || !(state&kSecUnlockStateStatus)){CFRelease(kc);return fail("login keychain locked");}
    NSDictionary *query=@{(__bridge id)kSecClass:(__bridge id)kSecClassIdentity,(__bridge id)kSecReturnRef:@YES,(__bridge id)kSecMatchLimit:(__bridge id)kSecMatchLimitAll,(__bridge id)kSecMatchSearchList:@[(__bridge id)kc],(__bridge id)kSecUseAuthenticationUI:(__bridge id)kSecUseAuthenticationUIFail};
    CFTypeRef result=NULL;status=SecItemCopyMatching((__bridge CFDictionaryRef)query,&result);
    if(status){CFRelease(kc);return fail("identity unavailable without interaction");}
    NSString *wanted=[[NSString stringWithUTF8String:argv[1]]uppercaseString];
    unsigned matches=0;BOOL authorized=NO;
    typedef OSStatus (*Validate)(SecTrustedApplicationRef,const char *);
    Validate validate=(Validate)dlsym(RTLD_DEFAULT,"SecTrustedApplicationValidateWithPath");
    if(!validate){CFRelease(result);CFRelease(kc);return fail("ACL validation API unavailable");}
    for(id object in (__bridge NSArray *)result){
        SecCertificateRef certificate=NULL;if(SecIdentityCopyCertificate((__bridge SecIdentityRef)object,&certificate))continue;
        NSData *der=CFBridgingRelease(SecCertificateCopyData(certificate));CFRelease(certificate);
        unsigned char hash[CC_SHA1_DIGEST_LENGTH];CC_SHA1(der.bytes,(CC_LONG)der.length,hash);
        NSMutableString *hex=[NSMutableString new];for(unsigned i=0;i<sizeof(hash);i++)[hex appendFormat:@"%02X",hash[i]];
        if(![hex isEqual:wanted])continue;matches++;
        SecKeyRef key=NULL;if(SecIdentityCopyPrivateKey((__bridge SecIdentityRef)object,&key))continue;
        SecAccessRef access=NULL;status=SecKeychainItemCopyAccess((SecKeychainItemRef)key,&access);CFRelease(key);if(status)continue;
        CFArrayRef list=NULL;status=SecAccessCopyACLList(access,&list);CFRelease(access);if(status)continue;
        BOOL signAllowed=NO,partitionAllowed=NO,readFailed=NO;
        for(id aclObject in (__bridge NSArray *)list){
            SecACLRef acl=(__bridge SecACLRef)aclObject;
            CSSM_ACL_AUTHORIZATION_TAG tags[64];uint32 count=64;
            if(SecACLGetAuthorizations(acl,tags,&count)){readFailed=YES;continue;}
            BOOL signing=NO,partition=NO;
            for(uint32 i=0;i<count;i++){signing|=tags[i]==CSSM_ACL_AUTHORIZATION_SIGN;partition|=tags[i]==CSSM_ACL_AUTHORIZATION_PARTITION_ID;}
            if(!signing&&!partition)continue;
            CFArrayRef apps=NULL;CFStringRef description=NULL;SecKeychainPromptSelector prompt=0;
            status=SecACLCopyContents(acl,&apps,&description,&prompt);
            if(status){readFailed=YES;continue;}
            if(signing && !(prompt&kSecKeychainPromptRequirePassphase)){
                // Require explicit trust matching Apple's unchanged signer.
                if(apps)for(id app in (__bridge NSArray *)apps)if(validate((__bridge SecTrustedApplicationRef)app,"/usr/bin/codesign")==0)signAllowed=YES;
            }
            if(partition && description){
                NSString *encoded=(__bridge NSString *)description;
                if(encoded.length%2==0 && encoded.length<65536){
                    NSMutableData *data=[NSMutableData new];BOOL valid=YES;
                    for(NSUInteger i=0;i<encoded.length;i+=2){
                        unsigned value=0;NSString *pair=[encoded substringWithRange:NSMakeRange(i,2)];
                        NSScanner *scanner=[NSScanner scannerWithString:pair];
                        if(![scanner scanHexInt:&value]||!scanner.isAtEnd){valid=NO;break;}
                        unsigned char byte=(unsigned char)value;[data appendBytes:&byte length:1];
                    }
                    if(valid){id decoded=[NSPropertyListSerialization propertyListWithData:data options:NSPropertyListImmutable format:NULL error:NULL];
                        id partitions=[decoded isKindOfClass:NSDictionary.class]?decoded[@"Partitions"]:nil;
                        partitionAllowed=[partitions isKindOfClass:NSArray.class]&&[partitions containsObject:@"apple:"];
                    }
                }
            }
            if(apps)CFRelease(apps);if(description)CFRelease(description);
        }
        CFRelease(list);authorized=signAllowed&&partitionAllowed&&!readFailed;
    }
    CFRelease(result);
    status=SecKeychainGetStatus(kc,&state);CFRelease(kc);
    if(matches!=1||!authorized)return fail("existing codesign authorization not established");
    if(status||!(state&kSecUnlockStateStatus))return fail("keychain locked during preflight");
    puts("Existing login session, unlocked keychain and codesign authorization verified.");return 0;
}}
