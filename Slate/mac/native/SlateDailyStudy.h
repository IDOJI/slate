#import <fcntl.h>

static NSString *const SlateDailyStudyChanged = @"com.idoji.daily-study.slateChanged";
static NSString *const SlateStudyChanged = @"com.idoji.slate.studyChanged";

static void SlateOpenStudyMaterial(NSDictionary *args, void (^finish)(id, NSString *)) {
    NSString *material = args[@"material"];
    if (![material isKindOfClass:NSString.class] || !material.length || material.length > 200) {
        finish(nil, @"Daily Study 자료를 선택해 주세요.");
        return;
    }
    NSWorkspace *workspace = NSWorkspace.sharedWorkspace;
    NSURL *application = [workspace URLForApplicationWithBundleIdentifier:@"com.idoji.daily-study"];
    if (!application) {
        finish(nil, @"Daily Study Mac 앱을 찾지 못했습니다.");
        return;
    }
    NSURLComponents *link = [NSURLComponents new];
    link.scheme = @"daily-study";
    link.host = @"slate-material";
    link.queryItems = @[[NSURLQueryItem queryItemWithName:@"id" value:material]];
    NSWorkspaceOpenConfiguration *configuration = [NSWorkspaceOpenConfiguration configuration];
    [workspace openURLs:@[link.URL] withApplicationAtURL:application configuration:configuration completionHandler:^(NSRunningApplication *app, NSError *error) {
        dispatch_async(dispatch_get_main_queue(), ^{
            finish(error ? nil : @YES, error ? @"Daily Study 자료를 열지 못했습니다." : nil);
        });
    }];
}

// Only the registered commands are callable. The application never runs a shell,
// reads the other database directly, or receives any original study material.
static void SlateDailyStudyCall(NSString *method, NSDictionary *args, void (^finish)(id, NSString *)) {
    if ([method isEqual:@"study.openMaterial"]) {
        SlateOpenStudyMaterial(args, finish);
        return;
    }
    NSDictionary *commands = @{
        @"study.catalog": @"slate_catalog", @"study.materials": @"slate_materials", @"study.exchange": @"slate_exchange",
    };
    NSString *command = commands[method];
    if (!command) {
        finish(nil, @"지원하지 않는 공부 연결입니다.");
        return;
    }
    static dispatch_queue_t queue;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ queue = dispatch_queue_create("com.idoji.slate.daily-study", DISPATCH_QUEUE_SERIAL); });
    dispatch_async(queue, ^{
        id result = nil;
        NSString *issue = nil;
        @try {
            NSMutableDictionary *request = [args mutableCopy];
            request[@"command"] = command;
            NSData *input = [NSJSONSerialization dataWithJSONObject:request options:0 error:nil];
            if (!input || input.length > 32 * 1024 * 1024) @throw SlateFailure(@"공부 연결 요청이 너무 큽니다.");
            NSString *root = NSProcessInfo.processInfo.environment[@"DAILY_STUDY_ROOT"];
            if (!root.length) root = [NSHomeDirectory() stringByAppendingPathComponent:@"Documents/github/apps/daily-study"];
            NSTask *task = [NSTask new];
            task.executableURL = [NSURL fileURLWithPath:[root stringByAppendingPathComponent:@"daily-study-sync/.venv/bin/python"]];
            task.arguments = @[[root stringByAppendingPathComponent:@"daily-study-mac/backend/bridge.py"]];
            NSMutableDictionary *environment = [NSProcessInfo.processInfo.environment mutableCopy];
            environment[@"DAILY_STUDY_BUSY_MS"] = @"1000";
            environment[@"PYTHONDONTWRITEBYTECODE"] = @"1";
            task.environment = environment;
            NSPipe *stdinPipe = [NSPipe pipe], *stdoutPipe = [NSPipe pipe];
            task.standardInput = stdinPipe;
            task.standardOutput = stdoutPipe;
            task.standardError = NSFileHandle.fileHandleWithNullDevice;
            if (![task launchAndReturnError:nil]) @throw SlateFailure(@"Daily Study 앱의 로컬 연결을 찾지 못했습니다.");
            dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 15 * NSEC_PER_SEC), dispatch_get_global_queue(QOS_CLASS_UTILITY, 0), ^{
                if (task.running) [task terminate];
            });
            fcntl(stdinPipe.fileHandleForWriting.fileDescriptor,F_SETNOSIGPIPE,1);
            BOOL written = [stdinPipe.fileHandleForWriting writeData:input error:nil];
            [stdinPipe.fileHandleForWriting closeFile];
            NSData *answer = [stdoutPipe.fileHandleForReading readDataToEndOfFile];
            [task waitUntilExit];
            if (!written || task.terminationStatus != 0 || answer.length > 32 * 1024 * 1024) {
                @throw SlateFailure(@"Daily Study 요청을 완료하지 못했습니다.");
            }
            id envelope = [NSJSONSerialization JSONObjectWithData:answer options:0 error:nil];
            if ([envelope isKindOfClass:NSDictionary.class] && [envelope[@"ok"] isEqual:@YES]) {
                result = envelope[@"data"];
                if ([method isEqual:@"study.exchange"] && [result isKindOfClass:NSDictionary.class] && [result[@"changed"] isEqual:@YES]) {
                    [NSDistributedNotificationCenter.defaultCenter postNotificationName:SlateStudyChanged object:nil userInfo:nil deliverImmediately:YES];
                }
            } else {
                @throw SlateFailure(@"Daily Study에서 공부 연결을 처리하지 못했습니다.");
            }
        } @catch (NSException *error) {
            issue = [error.name isEqual:@"SlateError"] ? error.reason : @"Daily Study 요청을 완료하지 못했습니다.";
        }
        dispatch_async(dispatch_get_main_queue(), ^{ finish(result, issue); });
    });
}
