#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <Security/Security.h>
#import <sqlite3.h>

static NSString * const SlateVersion = @"0.10.42";
static NSString * const KeychainService = @"com.idoji.slate.settings";
static NSException *SlateFailure(NSString *message) { return [NSException exceptionWithName:@"SlateError" reason:message userInfo:nil]; }
#import "SlateSettings.h"
#import "SlateCredentialClient.h"
#import "SlateLocalOnly.h"
static BOOL SlateTrustedDocumentURL(NSURL *candidate,NSURL *expected) {
    return candidate.isFileURL&&expected.isFileURL&&!candidate.host.length&&!candidate.user.length&&!candidate.password.length&&
        [candidate.URLByResolvingSymlinksInPath.URLByStandardizingPath.path isEqual:expected.URLByResolvingSymlinksInPath.URLByStandardizingPath.path];
}
static void SlateValidateAppResources(void) {
    // The local-only marker is sealed by the signature and must match the binary.
    if([[NSBundle.mainBundle objectForInfoDictionaryKey:@"SlateLocalOnly"]boolValue]!=SlateIsLocalOnlyBuild())@throw SlateFailure(@"앱의 로컬 전용 표시와 실행 파일이 일치하지 않습니다.");
    // A valid native binary alone must not become a deputy for replaced HTML.
    SecStaticCodeRef code=NULL;OSStatus status=SecStaticCodeCreateWithPath((__bridge CFURLRef)NSBundle.mainBundle.bundleURL,kSecCSDefaultFlags,&code);
    if(status==errSecSuccess)status=SecStaticCodeCheckValidity(code,kSecCSStrictValidate,NULL);
    if(code)CFRelease(code);
    if(status!=errSecSuccess)@throw SlateFailure(@"앱 서명 또는 화면 리소스가 변경되어 보안 연결을 시작하지 않았습니다. 검증된 Slate 앱을 다시 설치하세요.");
}
static void SlateDocumentBoundarySelfTest(void) {
    NSURL *expected=[NSURL fileURLWithPath:@"/private/tmp/slate-document-boundary/web/index.html"];
    if(!SlateTrustedDocumentURL(expected,expected))@throw SlateFailure(@"Signed document boundary rejected its own URL");
    for(NSString *candidate in @[@"https://example.com/index.html",@"file:///private/tmp/other/index.html",@"file:///private/tmp/slate-document-boundary/web/frame.html",@"file://remote/private/tmp/slate-document-boundary/web/index.html",@"about:blank",@"data:text/html,test"])
        if(SlateTrustedDocumentURL([NSURL URLWithString:candidate],expected))@throw SlateFailure(@"Untrusted document accepted by credential bridge");
    if(SlateTrustedDocumentURL(nil,expected)||SlateTrustedDocumentURL(expected,nil))@throw SlateFailure(@"Missing document accepted by credential bridge");
    printf("Slate signed-document boundary tests passed\n");
}
static NSString *Now(void) {
    NSISO8601DateFormatter *formatter=[NSISO8601DateFormatter new];
    formatter.formatOptions=NSISO8601DateFormatWithInternetDateTime|NSISO8601DateFormatWithFractionalSeconds;
    return [formatter stringFromDate:NSDate.date];
}

@interface SlateDB : NSObject
@property(nonatomic,assign) sqlite3 *handle;
- (instancetype)initWithPath:(NSString *)path;
- (NSArray<NSDictionary *> *)query:(NSString *)sql values:(NSArray *)values;
- (void)execute:(NSString *)sql values:(NSArray *)values;
- (void)transaction:(void (^)(void))work;
- (void)backupTo:(NSString *)path;
@end

@implementation SlateDB
- (instancetype)initWithPath:(NSString *)path {
    if((self=[super init])) {
        int code=sqlite3_open_v2(path.fileSystemRepresentation,&_handle,SQLITE_OPEN_READWRITE|SQLITE_OPEN_CREATE|SQLITE_OPEN_FULLMUTEX,NULL);
        if(code!=SQLITE_OK) { NSString *detail=_handle?@((const char *)sqlite3_errmsg(_handle)):@"알 수 없는 오류"; if(_handle)sqlite3_close_v2(_handle);_handle=NULL;@throw SlateFailure([@"SQLite 열기 실패: " stringByAppendingString:detail]); }
        sqlite3_busy_timeout(_handle,5000);
        [self query:@"PRAGMA journal_mode=WAL" values:@[]];
        [self execute:@"PRAGMA foreign_keys=ON" values:@[]];
        [self execute:@"PRAGMA synchronous=FULL" values:@[]];
    }
    return self;
}
- (void)dealloc { if(_handle)sqlite3_close_v2(_handle); }
- (sqlite3_stmt *)prepare:(NSString *)sql values:(NSArray *)values {
    sqlite3_stmt *statement=NULL;
    if(sqlite3_prepare_v2(_handle,sql.UTF8String,-1,&statement,NULL)!=SQLITE_OK) @throw SlateFailure([NSString stringWithFormat:@"SQLite 준비 실패: %s",sqlite3_errmsg(_handle)]);
    @try {
        [values enumerateObjectsUsingBlock:^(id value,NSUInteger offset,BOOL *stop){ int index=(int)offset+1,code;
            if(value==NSNull.null)code=sqlite3_bind_null(statement,index);
            else if([value isKindOfClass:NSNumber.class])code=sqlite3_bind_int64(statement,index,[value longLongValue]);
            else code=sqlite3_bind_text(statement,index,[value description].UTF8String,-1,SQLITE_TRANSIENT);
            if(code!=SQLITE_OK)@throw SlateFailure([NSString stringWithFormat:@"SQLite 매개변수 실패: %s",sqlite3_errmsg(self.handle)]);
        }];
        return statement;
    } @catch(id error) { sqlite3_finalize(statement);@throw; }
}
- (NSArray<NSDictionary *> *)query:(NSString *)sql values:(NSArray *)values {
    sqlite3_stmt *statement=[self prepare:sql values:values];
    NSMutableArray *rows=[NSMutableArray array];
    @try { for(;;) { int code=sqlite3_step(statement);if(code==SQLITE_DONE)break;if(code!=SQLITE_ROW)@throw SlateFailure([NSString stringWithFormat:@"SQLite 실행 실패: %s",sqlite3_errmsg(_handle)]);
        NSMutableDictionary *row=[NSMutableDictionary dictionary];
        for(int column=0;column<sqlite3_column_count(statement);column++) { NSString *name=@(sqlite3_column_name(statement,column));int type=sqlite3_column_type(statement,column);id value;
            if(type==SQLITE_NULL)value=NSNull.null;else if(type==SQLITE_INTEGER)value=@(sqlite3_column_int64(statement,column));else if(type==SQLITE_FLOAT)value=@(sqlite3_column_double(statement,column));else if(type==SQLITE_BLOB)value=[NSData dataWithBytes:sqlite3_column_blob(statement,column) length:sqlite3_column_bytes(statement,column)];else value=@((const char *)sqlite3_column_text(statement,column));row[name]=value;
        } [rows addObject:row];
    }} @finally { sqlite3_finalize(statement); }
    return rows;
}
- (void)execute:(NSString *)sql values:(NSArray *)values { [self query:sql values:values]; }
- (void)transaction:(void (^)(void))work { [self execute:@"BEGIN IMMEDIATE" values:@[]];@try{work();[self execute:@"COMMIT" values:@[]];}@catch(id error){@try{[self execute:@"ROLLBACK" values:@[]];}@catch(id ignored){}@throw;} }
- (void)backupTo:(NSString *)path {
    if([NSFileManager.defaultManager fileExistsAtPath:path])@throw SlateFailure(@"백업 파일이 이미 존재합니다.");sqlite3 *target=NULL;
    if(sqlite3_open_v2(path.fileSystemRepresentation,&target,SQLITE_OPEN_READWRITE|SQLITE_OPEN_CREATE,NULL)!=SQLITE_OK){if(target)sqlite3_close_v2(target);@throw SlateFailure(@"백업 데이터베이스를 만들 수 없습니다.");}
    sqlite3_backup *backup=sqlite3_backup_init(target,"main",_handle,"main");if(!backup){sqlite3_close_v2(target);@throw SlateFailure(@"SQLite 백업을 시작할 수 없습니다.");}
    int code=sqlite3_backup_step(backup,-1);sqlite3_backup_finish(backup);sqlite3_close_v2(target);if(code!=SQLITE_DONE)@throw SlateFailure([NSString stringWithFormat:@"SQLite 백업이 완료되지 않았습니다. 코드 %d",code]);
}
@end

@interface SlateRepository : NSObject
@property(nonatomic,strong) NSURL *dataDirectory;
@property(nonatomic,strong) NSURL *databaseURL;
@property(nonatomic,strong) SlateDB *db;
@property(nonatomic,strong) SlateSettings *settings;
- (instancetype)initWithDataDirectory:(NSURL *)directory;
- (id)call:(NSString *)method arguments:(NSDictionary *)arguments;
- (NSDictionary *)snapshot;
@end

@implementation SlateRepository
#import "SlateSyncStore.h"
#import "SlateKeepBoth.h"
+ (NSArray *)tables{return @[@"categories",@"sections",@"tasks"];}
+ (NSArray *)fields:(NSString *)entity { if([entity isEqual:@"categories"])return @[@"id",@"name",@"sortKey",@"createdAt",@"updatedAt",@"deletedAt"];if([entity isEqual:@"sections"])return @[@"id",@"categoryId",@"name",@"sortKey",@"createdAt",@"updatedAt",@"deletedAt"];if([entity isEqual:@"tasks"])return @[@"id",@"categoryId",@"sectionId",@"title",@"notes",@"sortKey",@"scheduledDate",@"scheduledStartMinute",@"scheduledEndMinute",@"deadlineDate",@"ddayEnabled",@"completedAt",@"createdAt",@"updatedAt",@"deletedAt"];@throw SlateFailure(@"허용되지 않은 entity입니다.");}
+ (NSString *)dbName:(NSString *)key { NSMutableString *result=[NSMutableString string];for(NSUInteger i=0;i<key.length;i++){unichar c=[key characterAtIndex:i];if([[NSCharacterSet uppercaseLetterCharacterSet] characterIsMember:c]){[result appendString:@"_"];[result appendString:[[NSString stringWithCharacters:&c length:1] lowercaseString]];}else[result appendFormat:@"%C",c];}return result;}
- (instancetype)initWithDataDirectory:(NSURL *)directory { if((self=[super init])){_dataDirectory=directory.URLByStandardizingPath;NSError *error=nil;if(![NSFileManager.defaultManager createDirectoryAtURL:_dataDirectory withIntermediateDirectories:YES attributes:nil error:&error])@throw SlateFailure(error.localizedDescription);_databaseURL=[_dataDirectory URLByAppendingPathComponent:@"slate.db"];_db=[[SlateDB alloc]initWithPath:_databaseURL.path];_settings=[[SlateSettings alloc]initWithDirectory:_dataDirectory keychain:SlateCredentialBackend()];[self initializeSchema];}return self;}
- (void)initializeSchema {
    NSInteger version=[[_db query:@"PRAGMA user_version" values:@[]].firstObject[@"user_version"] integerValue];if(version>3)@throw SlateFailure(@"이 데이터베이스는 더 최신 Slate 버전에서 저장되었습니다. 최신 버전으로 실행하세요.");
    BOOL existing=[_db query:@"SELECT name FROM sqlite_master WHERE type='table' AND name IN ('categories','sections','tasks','sync_outbox','sync_state') LIMIT 1" values:@[]].count>0;if(version<3&&existing)[self createBackup:[NSString stringWithFormat:@"before-v%ld-to-v3-",(long)version]];
    if (version == 3 && existing && ![_db query:@"SELECT name FROM sqlite_master WHERE type='table' AND name='sync_cache'" values:@[]].count)
        [self createBackup:@"before-incremental-sync-"];
    [_db transaction:^{
        [self.db execute:@"CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_key TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)" values:@[]];
        [self.db execute:@"CREATE TABLE IF NOT EXISTS sections (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id), name TEXT NOT NULL, sort_key TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)" values:@[]];
        [self.db execute:@"CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, category_id TEXT NOT NULL REFERENCES categories(id), section_id TEXT REFERENCES sections(id), title TEXT NOT NULL, notes TEXT NOT NULL, sort_key TEXT NOT NULL, scheduled_date TEXT, deadline_date TEXT, dday_enabled INTEGER NOT NULL DEFAULT 0 CHECK(dday_enabled IN (0,1) AND (dday_enabled=0 OR deadline_date IS NOT NULL)), completed_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, scheduled_start_minute INTEGER, scheduled_end_minute INTEGER, CHECK((scheduled_start_minute IS NULL AND scheduled_end_minute IS NULL) OR (scheduled_start_minute IS NOT NULL AND scheduled_end_minute IS NOT NULL AND typeof(scheduled_start_minute)='integer' AND typeof(scheduled_end_minute)='integer' AND scheduled_start_minute>=0 AND scheduled_start_minute<scheduled_end_minute AND scheduled_end_minute<=1440 AND scheduled_date IS NOT NULL)))" values:@[]];
        [self.db execute:@"CREATE TABLE IF NOT EXISTS sync_outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, entity TEXT NOT NULL, entity_id TEXT NOT NULL, payload TEXT NOT NULL, created_at TEXT NOT NULL, acknowledged_at TEXT)" values:@[]];
        [self.db execute:@"CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY, protected_value TEXT)" values:@[]];
        [self initializeSyncStore];[self initializeKeepBothStore];
        [self.db execute:@"CREATE INDEX IF NOT EXISTS ix_outbox_pending ON sync_outbox(acknowledged_at,entity,entity_id)" values:@[]];[self.db execute:@"CREATE INDEX IF NOT EXISTS ix_tasks_category ON tasks(category_id,section_id,sort_key)" values:@[]];[self.db execute:@"CREATE INDEX IF NOT EXISTS ix_tasks_dates ON tasks(scheduled_date,deadline_date)" values:@[]];
        NSArray *columns=[self.db query:@"PRAGMA table_info(tasks)" values:@[]];NSMutableSet *names=[NSMutableSet set];for(NSDictionary *column in columns)[names addObject:column[@"name"]];
        if(![names containsObject:@"dday_enabled"]){if(version>=2)@throw SlateFailure(@"Slate 데이터베이스 스키마가 올바르지 않습니다: D-Day 필드가 없습니다.");[self.db execute:@"ALTER TABLE tasks ADD COLUMN dday_enabled INTEGER NOT NULL DEFAULT 0 CHECK(dday_enabled IN (0,1) AND (dday_enabled=0 OR deadline_date IS NOT NULL))" values:@[]];}
        BOOL start=[names containsObject:@"scheduled_start_minute"],end=[names containsObject:@"scheduled_end_minute"];if(start!=end)@throw SlateFailure(@"Slate 데이터베이스에 시간표 필드가 일부만 있습니다.");if(!start){if(version>=3)@throw SlateFailure(@"Slate 데이터베이스 스키마가 올바르지 않습니다: 시간표 필드가 없습니다.");[self.db execute:@"ALTER TABLE tasks ADD COLUMN scheduled_start_minute INTEGER" values:@[]];[self.db execute:@"ALTER TABLE tasks ADD COLUMN scheduled_end_minute INTEGER CHECK((scheduled_start_minute IS NULL AND scheduled_end_minute IS NULL) OR (scheduled_start_minute IS NOT NULL AND scheduled_end_minute IS NOT NULL AND scheduled_start_minute>=0 AND scheduled_start_minute<scheduled_end_minute AND scheduled_end_minute<=1440 AND scheduled_date IS NOT NULL))" values:@[]];}
        if(version<3)[self.db execute:@"PRAGMA user_version=3" values:@[]];NSString *now=Now();[self.db execute:@"INSERT OR IGNORE INTO categories(id,name,sort_key,created_at,updated_at,deleted_at) VALUES(?,?,?,?,?,NULL)" values:@[@"inbox",@"수집함",@"a0",now,now]];
    }];
}
- (NSString *)string:(NSDictionary *)row key:(NSString *)key max:(NSUInteger)max nullable:(BOOL)nullable { id raw=row[key];if(!raw)@throw SlateFailure([@"필수 필드가 없습니다: " stringByAppendingString:key]);if(raw==NSNull.null&&nullable)return nil;if(![raw isKindOfClass:NSString.class]||[raw length]>max||[raw rangeOfString:@"\0"].location!=NSNotFound)@throw SlateFailure([@"잘못된 필드: " stringByAppendingString:key]);return raw;}
- (void)validateID:(NSDictionary *)row key:(NSString *)key nullable:(BOOL)nullable { NSString *value=[self string:row key:key max:128 nullable:nullable];if(value&&[value rangeOfString:@"^[A-Za-z0-9_-]{1,128}$" options:NSRegularExpressionSearch].location==NSNotFound)@throw SlateFailure([@"잘못된 ID: " stringByAppendingString:key]);}
- (void)validate:(NSString *)entity row:(NSDictionary *)row { if(![[SlateRepository tables]containsObject:entity])@throw SlateFailure(@"허용되지 않은 entity입니다.");for(NSString *field in @[@"id",@"sortKey",@"createdAt",@"updatedAt",@"deletedAt"])if(!row[field])@throw SlateFailure([@"필수 필드가 없습니다: " stringByAppendingString:field]);[self validateID:row key:@"id" nullable:NO];if([[self string:row key:@"sortKey" max:512 nullable:NO]stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet].length==0)@throw SlateFailure(@"sortKey 값이 비어 있습니다.");
    if([entity isEqual:@"categories"]){if([[self string:row key:@"name" max:300 nullable:NO]stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet].length==0)@throw SlateFailure(@"name 값이 비어 있습니다.");if([row[@"id"]isEqual:@"inbox"]&&row[@"deletedAt"]!=NSNull.null)@throw SlateFailure(@"수집함은 보관할 수 없습니다.");}
    else if([entity isEqual:@"sections"]){[self validateID:row key:@"categoryId" nullable:NO];if([[self string:row key:@"name" max:300 nullable:NO]stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet].length==0)@throw SlateFailure(@"name 값이 비어 있습니다.");}
    else {[self validateID:row key:@"categoryId" nullable:NO];[self validateID:row key:@"sectionId" nullable:YES];if([[self string:row key:@"title" max:1000 nullable:NO]stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet].length==0)@throw SlateFailure(@"title 값이 비어 있습니다.");[self string:row key:@"notes" max:200000 nullable:NO];if(![row[@"ddayEnabled"]isKindOfClass:NSNumber.class])@throw SlateFailure(@"D-Day 사용 여부는 true 또는 false여야 합니다.");if([row[@"ddayEnabled"]boolValue]&&row[@"deadlineDate"]==NSNull.null)@throw SlateFailure(@"D-Day를 사용하려면 마감일이 필요합니다.");id start=row[@"scheduledStartMinute"],end=row[@"scheduledEndMinute"];if(start!=NSNull.null||end!=NSNull.null){if(![start isKindOfClass:NSNumber.class]||![end isKindOfClass:NSNumber.class]||[start integerValue]<0||[start integerValue]>=[end integerValue]||[end integerValue]>1440||row[@"scheduledDate"]==NSNull.null)@throw SlateFailure(@"시간표에는 예정일과 0~1440분 범위의 시작보다 늦은 종료 시간이 필요합니다.");}}
}
- (NSArray *)rows:(NSString *)entity { NSArray *fields=[SlateRepository fields:entity];NSMutableArray *names=[NSMutableArray array];for(NSString *field in fields)[names addObject:[NSString stringWithFormat:@"%@ AS %@",[SlateRepository dbName:field],field]];NSMutableArray *rows=[[_db query:[NSString stringWithFormat:@"SELECT %@ FROM %@ ORDER BY sort_key COLLATE BINARY,id",[names componentsJoinedByString:@","],entity]values:@[]]mutableCopy];if([entity isEqual:@"tasks"])for(NSMutableDictionary *row in rows)row[@"ddayEnabled"]=@([row[@"ddayEnabled"]boolValue]);return rows;}
- (NSDictionary *)snapshot { return @{@"categories":[self rows:@"categories"],@"sections":[self rows:@"sections"],@"tasks":[self rows:@"tasks"]}; }
- (void)upsert:(NSString *)entity row:(NSDictionary *)row { NSArray *fields=[SlateRepository fields:entity];NSMutableArray *columns=[NSMutableArray array],*marks=[NSMutableArray array],*updates=[NSMutableArray array],*values=[NSMutableArray array];for(NSUInteger i=0;i<fields.count;i++){NSString *field=fields[i],*column=[SlateRepository dbName:field];[columns addObject:column];[marks addObject:@"?"];if(i)[updates addObject:[NSString stringWithFormat:@"%@=excluded.%@",column,column]];id value=row[field]?:NSNull.null;if([field isEqual:@"ddayEnabled"])value=@([value boolValue]);[values addObject:value];}NSString *sql=[NSString stringWithFormat:@"INSERT INTO %@(%@) VALUES(%@) ON CONFLICT(id) DO UPDATE SET %@",entity,[columns componentsJoinedByString:@","],[marks componentsJoinedByString:@","],[updates componentsJoinedByString:@","]];[_db execute:sql values:values];}
- (void)checkRelationships:(NSArray *)changes remote:(BOOL)remote { for(NSDictionary *change in changes){NSString *table=change[@"entity"];id identity=change[@"value"][@"id"];if([table isEqual:@"tasks"]&&[_db query:@"SELECT t.id FROM tasks t JOIN sections s ON s.id=t.section_id WHERE t.id=? AND s.category_id<>t.category_id LIMIT 1" values:@[identity]].count)@throw SlateFailure(@"할 일의 섹션과 카테고리가 일치하지 않습니다.");if(remote)continue;if([table isEqual:@"sections"]&&[_db query:@"SELECT t.id FROM tasks t JOIN sections s ON s.id=t.section_id WHERE s.id=? AND s.category_id<>t.category_id LIMIT 1" values:@[identity]].count)@throw SlateFailure(@"섹션 이동 시 자식 할 일의 카테고리도 함께 변경해야 합니다.");if([table isEqual:@"tasks"]&&[_db query:@"SELECT t.id FROM tasks t JOIN categories c ON c.id=t.category_id LEFT JOIN sections s ON s.id=t.section_id WHERE t.id=? AND t.deleted_at IS NULL AND (c.deleted_at IS NOT NULL OR s.deleted_at IS NOT NULL) LIMIT 1" values:@[identity]].count)@throw SlateFailure(@"보관한 상위 항목에 활성 할 일을 저장할 수 없습니다.");if([table isEqual:@"sections"]&&[_db query:@"SELECT t.id FROM tasks t JOIN sections s ON s.id=t.section_id WHERE s.id=? AND s.deleted_at IS NOT NULL AND t.deleted_at IS NULL LIMIT 1" values:@[identity]].count)@throw SlateFailure(@"보관한 섹션에 활성 할 일이 남아 있습니다.");}}
#import "SlateProjectLifecycle.h"
#import "SlateActivityExport.h"
- (NSDictionary *)mutate:(NSDictionary *)arguments remote:(BOOL)remote { NSArray *raw=arguments[@"changes"];if(![raw isKindOfClass:NSArray.class]||raw.count>5000)@throw SlateFailure(@"changes 배열이 필요합니다(최대 5000개).");NSMutableArray *changes=[NSMutableArray array];for(NSDictionary *item in raw){NSString *entity=item[@"entity"];NSMutableDictionary *row=[item[@"value"]mutableCopy];if(![entity isKindOfClass:NSString.class]||!row)@throw SlateFailure(@"올바른 변경 개체가 필요합니다.");if([entity isEqual:@"tasks"]&&!row[@"ddayEnabled"]){NSArray *current=remote?[_db query:@"SELECT dday_enabled FROM tasks WHERE id=?" values:@[row[@"id"]?:NSNull.null]]:@[];row[@"ddayEnabled"]=@([current.firstObject[@"dday_enabled"]boolValue]);}if([entity isEqual:@"tasks"]&&!row[@"scheduledStartMinute"]&&!row[@"scheduledEndMinute"]){NSDictionary *current=[_db query:@"SELECT scheduled_start_minute,scheduled_end_minute FROM tasks WHERE id=?" values:@[row[@"id"]?:NSNull.null]].firstObject;row[@"scheduledStartMinute"]=current?current[@"scheduled_start_minute"]:NSNull.null;row[@"scheduledEndMinute"]=current?current[@"scheduled_end_minute"]:NSNull.null;}[self validate:entity row:row];[changes addObject:@{@"entity":entity,@"value":row}];}
    [_db transaction:^{NSMutableSet *archived=[NSMutableSet new];if(!remote)for(NSDictionary *category in [self rows:@"categories"])if(category[@"deletedAt"]==NSNull.null&&[self isLegacyProject:category])[archived addObject:category[@"id"]];for(NSString *table in SlateRepository.tables)for(NSDictionary *change in changes)if([change[@"entity"]isEqual:table]){NSDictionary *row=change[@"value"];if(remote&&[self.db query:@"SELECT id FROM sync_outbox WHERE entity=? AND entity_id=? AND acknowledged_at IS NULL LIMIT 1" values:@[table,row[@"id"]]].count)continue;NSDictionary *syncBase=remote?nil:[self syncRow:table identity:row[@"id"]];[self upsert:table row:row];if(!remote){NSMutableDictionary *payload=[NSMutableDictionary dictionary];for(NSString *field in [SlateRepository fields:table])payload[field]=row[field]?:NSNull.null;NSData *json=[NSJSONSerialization dataWithJSONObject:payload options:NSJSONWritingSortedKeys error:nil];[self.db execute:@"INSERT INTO sync_outbox(entity,entity_id,payload,created_at) VALUES(?,?,?,?)" values:@[table,row[@"id"],[[NSString alloc]initWithData:json encoding:NSUTF8StringEncoding],Now()]];[self captureSyncBase:syncBase];}}[self checkRelationships:changes remote:remote];if(!remote)[self validateProjectLifecycle:changes archived:archived];}];return self.snapshot;
}
- (NSArray *)pending { NSMutableArray *result=[NSMutableArray array];for(NSDictionary *source in [_db query:@"SELECT id,entity,entity_id AS entityId,payload FROM sync_outbox WHERE acknowledged_at IS NULL ORDER BY id" values:@[]]){NSMutableDictionary *row=[source mutableCopy];NSData *data=[row[@"payload"]dataUsingEncoding:NSUTF8StringEncoding];NSMutableDictionary *payload=[[NSJSONSerialization JSONObjectWithData:data options:NSJSONReadingMutableContainers error:nil]mutableCopy];if(!payload)@throw SlateFailure(@"동기화 대기열을 읽을 수 없습니다.");if([row[@"entity"]isEqual:@"tasks"]&&!payload[@"ddayEnabled"]){row[@"legacyDdayMissing"]=@YES;payload[@"ddayEnabled"]=@NO;}if([row[@"entity"]isEqual:@"tasks"]&&!payload[@"scheduledStartMinute"]&&!payload[@"scheduledEndMinute"]){row[@"legacyScheduleTimeMissing"]=@YES;payload[@"scheduledStartMinute"]=NSNull.null;payload[@"scheduledEndMinute"]=NSNull.null;}row[@"payload"]=payload;NSArray *bases=[self.db query:@"SELECT payload FROM sync_bases WHERE outbox_id=?" values:@[row[@"id"]]];row[@"baseKnown"]=@(bases.count>0);id base=bases.firstObject[@"payload"];row[@"base"]=base&&base!=NSNull.null?[NSJSONSerialization JSONObjectWithData:[base dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil]:NSNull.null;[result addObject:row];}return result;}
- (NSString *)keychainGet:(NSString *)key { return [self.settings get:key]; }
- (void)keychainSet:(NSString *)key value:(NSString *)value { SlateGuardLocalAccountWrite(key);[self.settings set:key value:value]; }
- (void)retrySecureAccess { [self.settings retry]; }
- (NSString *)createBackup:(NSString *)prefix { NSURL *folder=[_dataDirectory URLByAppendingPathComponent:@"backups" isDirectory:YES];[NSFileManager.defaultManager createDirectoryAtURL:folder withIntermediateDirectories:YES attributes:nil error:nil];NSDateFormatter *formatter=[NSDateFormatter new];formatter.locale=[NSLocale localeWithLocaleIdentifier:@"en_US_POSIX"];formatter.timeZone=[NSTimeZone timeZoneForSecondsFromGMT:0];formatter.dateFormat=@"yyyyMMdd-HHmmss-SSS";NSString *name=[NSString stringWithFormat:@"slate-%@%@-%@.db",prefix,[formatter stringFromDate:NSDate.date],[[NSUUID.UUID.UUIDString substringToIndex:8]lowercaseString]];NSURL *url=[folder URLByAppendingPathComponent:name];[_db backupTo:url.path];return url.path;}
- (id)call:(NSString *)method arguments:(NSDictionary *)arguments { if([method isEqual:@"activity.export"])return [self exportActivity:arguments];if([method isEqual:@"activity.copy"]){NSString *text=[self activityText:arguments];[NSPasteboard.generalPasteboard clearContents];if(![NSPasteboard.generalPasteboard setString:text forType:NSPasteboardTypeString])@throw SlateFailure(@"활동 기록을 복사하지 못했습니다.");return @YES;} if([method isEqual:@"sync.cache.get"])return [self syncCache:arguments write:NO];if([method isEqual:@"sync.cache.set"])return [self syncCache:arguments write:YES];if([method isEqual:@"sync.keepBoth"])return [self keepBoth:arguments];if([method isEqual:@"sync.resolve"])return [self resolveSync:arguments];if([method isEqual:@"settings.retrySecureAccess"]){[self retrySecureAccess];return @YES;}if([method isEqual:@"snapshot"])return self.snapshot;if([method isEqual:@"mutation"])return [self mutate:arguments remote:NO];if([method isEqual:@"sync.merge"])return [self mutate:arguments remote:YES];if([method isEqual:@"sync.pending"])return self.pending;if([method isEqual:@"sync.ack"]){NSArray *ids=arguments[@"ids"];if(![ids isKindOfClass:NSArray.class]||ids.count>10000)@throw SlateFailure(@"유효한 ids 배열이 필요합니다.");[_db transaction:^{for(id identity in ids){if(![identity isKindOfClass:NSNumber.class]||[identity longLongValue]<1)@throw SlateFailure(@"잘못된 outbox ID입니다.");[self.db execute:@"UPDATE sync_outbox SET acknowledged_at=COALESCE(acknowledged_at,?) WHERE id=?" values:@[Now(),identity]];}}];return @{@"acknowledged":@(ids.count)};}if([method isEqual:@"settings.get"]){NSString *key=arguments[@"key"];if(![key isKindOfClass:NSString.class]||key.length>200)@throw SlateFailure(@"잘못된 설정 키입니다.");return [self keychainGet:key]?:NSNull.null;}if([method isEqual:@"settings.set"]){NSString *key=arguments[@"key"];id value=arguments[@"value"];if(![key isKindOfClass:NSString.class]||key.length>200||value!=NSNull.null&&![value isKindOfClass:NSString.class])@throw SlateFailure(@"잘못된 설정입니다.");[self keychainSet:key value:value==NSNull.null?nil:value];return @YES;}if([method isEqual:@"metadata"]){NSNumber *count=[_db query:@"SELECT count(*) AS n FROM sync_outbox WHERE acknowledged_at IS NULL" values:@[]].firstObject[@"n"];return @{@"dataDirectory":_dataDirectory.path,@"databasePath":_databaseURL.path,@"version":SlateVersion,@"localOnly":@(SlateIsLocalOnlyBuild()),@"windowsBaseline":@"0.6.166",@"pendingCount":count,@"syncProtocol":@4,@"keepBoth":@0,@"calendarSharing":@(SlateIsLocalOnlyBuild()?0:1),@"conflictPolicy":@"manual-review",@"preservedConflictCount":[self.db query:@"SELECT count(*) AS n FROM sync_preserved_conflicts" values:@[]].firstObject[@"n"]};}if([method isEqual:@"backup"])return @{@"path":[self createBackup:@""]};@throw SlateFailure([@"지원하지 않는 메서드: " stringByAppendingString:method]);}
@end

#import "SlateSyncTests.h"
#import "SlateKeepBothTests.h"
#import "SlateIcal.h"
#import "SlateGoogle.h"
#import "SlateExternalLinks.h"
#import "SlateRecoveryTests.h"
#import "SlateDailyStudy.h"

@interface SlateWindowController : NSWindowController <NSWindowDelegate,WKNavigationDelegate,WKScriptMessageHandlerWithReply>
@property(nonatomic,strong) SlateGoogleConnection *calendarService;
@property(nonatomic,strong) NSURL *appDocumentURL;
@property(nonatomic,strong) SlateRepository *repository;@property(nonatomic,strong) WKWebView *webView;@property(nonatomic,assign) BOOL closeApproved;@property(nonatomic,assign) BOOL closePending;
- (instancetype)initWithRepository:(SlateRepository *)repository webRoot:(NSURL *)root;
@end
@implementation SlateWindowController
- (instancetype)initWithRepository:(SlateRepository *)repository webRoot:(NSURL *)root { NSWindow *window=[[NSWindow alloc]initWithContentRect:NSMakeRect(0,0,1360,900) styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskMiniaturizable|NSWindowStyleMaskResizable backing:NSBackingStoreBuffered defer:NO];if((self=[super initWithWindow:window])){WKWebViewConfiguration *configuration=[WKWebViewConfiguration new];[configuration.userContentController addScriptMessageHandlerWithReply:self contentWorld:WKContentWorld.pageWorld name:@"slate"];WKWebView *view=[[WKWebView alloc]initWithFrame:NSZeroRect configuration:configuration];_repository=repository;_webView=view;window.title=SlateIsLocalOnlyBuild()?[NSString stringWithFormat:@"Slate %@ · 로컬 전용 · Windows UI 0.6.166",SlateVersion]:@"Slate · 생각을 가볍게, 하루를 선명하게";window.minSize=NSMakeSize(900,620);window.contentView=view;window.delegate=self;view.navigationDelegate=self;[window center];NSURL *index=[root URLByAppendingPathComponent:@"index.html"];_appDocumentURL=index.URLByResolvingSymlinksInPath.URLByStandardizingPath;[view loadFileURL:index allowingReadAccessToURL:root];
    [NSDistributedNotificationCenter.defaultCenter addObserver:self selector:@selector(dailyStudyChanged:) name:SlateDailyStudyChanged object:nil];
}return self;}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id _Nullable,NSString * _Nullable))replyHandler { NSURL *source=message.frameInfo.request.URL;BOOL trusted=message.frameInfo.isMainFrame&&SlateTrustedDocumentURL(source,self.appDocumentURL);if(!trusted){replyHandler(nil,@"신뢰할 수 없는 문서의 앱 접근을 차단했습니다.");return;}NSDictionary *envelope=message.body;if(![envelope isKindOfClass:NSDictionary.class]||!envelope[@"id"]||![envelope[@"method"]isKindOfClass:NSString.class]){replyHandler(nil,@"유효한 Slate 요청이 아닙니다.");return;}id identity=envelope[@"id"];NSString *method=envelope[@"method"];NSDictionary *args=[envelope[@"args"]isKindOfClass:NSDictionary.class]?envelope[@"args"]:@{};if ([method hasPrefix:@"study."]) {
      SlateDailyStudyCall(method,args,^(id value,NSString *issue) {
          replyHandler(issue?@{@"id":identity,@"error":issue}:@{@"id":identity,@"result":value?:NSNull.null},nil);
      });return;
  }BOOL setting=[@[@"settings.get",@"settings.set"]containsObject:method];if([method hasPrefix:@"google."]||(setting&&SlateCalendarPreference(args[@"key"])&&!SlateIsLocalOnlyBuild())){if(SlateIsLocalOnlyBuild()){replyHandler([method isEqual:@"google.status"]?@{@"id":identity,@"result":SlateLocalOnlyGoogleStatus()}:@{@"id":identity,@"error":SlateLocalOnlyIssue()},nil);return;}if(!self.calendarService)self.calendarService=[[SlateGoogleConnection alloc]initWithRepository:self.repository];[self.calendarService call:method arguments:args completion:^(id value,NSString *issue){replyHandler(issue?@{@"id":identity,@"error":issue}:@{@"id":identity,@"result":value?:NSNull.null},nil);}];return;}@try{if(setting&&SlateCalendarPrivateSetting(args[@"key"]))@throw SlateFailure(@"Google 인증정보는 앱 내부에서만 접근할 수 있습니다.");id result;if([method isEqual:@"app.closeReady"]){BOOL saved=[args[@"saved"]boolValue];if(saved){_closeApproved=YES;_closePending=NO;dispatch_async(dispatch_get_main_queue(),^{[self.window performClose:nil];});}else{_closePending=NO;[self alert:@"Slate · 저장 실패" message:@"변경사항을 저장하지 못해 창을 닫지 않았습니다."];}result=@(saved);}else if([method isEqual:@"shell.openUrl"]){NSURL *url=SlateExternalWebURL(args[@"url"]);if(![NSWorkspace.sharedWorkspace openURL:url])@throw SlateFailure(@"기본 브라우저에서 주소를 열지 못했습니다.");result=@{@"openedUrl":url.absoluteString};}else if([method isEqual:@"ui.zoom.get"])result=@(_webView.pageZoom);else if([method isEqual:@"ui.zoom.step"]){NSInteger step=[args[@"step"]integerValue];if(step< -1||step>1)@throw SlateFailure(@"화면 배율 값이 올바르지 않습니다.");CGFloat factor=step==0?1.0:MIN(2.0,MAX(0.5,round((_webView.pageZoom+step*0.1)*10)/10));_webView.pageZoom=factor;[_repository call:@"settings.set" arguments:@{@"key":@"ui.zoom",@"value":[NSString stringWithFormat:@"%.1f",factor]}];result=@(factor);}else result=[_repository call:method arguments:args];replyHandler(@{@"id":identity,@"result":result?:NSNull.null},nil);}@catch(NSException *error){replyHandler(@{@"id":identity,@"error":error.reason?:@"요청 처리 실패"},nil);}}
- (void)dailyStudyChanged:(NSNotification *)notification {
    dispatch_async(dispatch_get_main_queue(), ^{
        [self.webView evaluateJavaScript:@"window.dispatchEvent(new Event('slate-daily-study-changed'))" completionHandler:nil];
    });
}
- (void)dealloc { [NSDistributedNotificationCenter.defaultCenter removeObserver:self]; }
- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation { @try{id raw=[_repository call:@"settings.get" arguments:@{@"key":@"ui.zoom"}];if([raw isKindOfClass:NSString.class]){double zoom=[raw doubleValue];if(zoom>=0.5&&zoom<=2.0)webView.pageZoom=zoom;}}@catch(NSException *error){webView.pageZoom=1.0;} }
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler { NSURL *url=action.request.URL;if(action.navigationType==WKNavigationTypeLinkActivated&&[url.scheme isEqual:@"https"]){[NSWorkspace.sharedWorkspace openURL:url];decisionHandler(WKNavigationActionPolicyCancel);return;}BOOL trusted=SlateTrustedDocumentURL(url,self.appDocumentURL);decisionHandler(trusted?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);}
- (BOOL)windowShouldClose:(NSWindow *)sender { if(_closeApproved)return YES;if(_closePending)return NO;_closePending=YES;[_webView evaluateJavaScript:@"window.dispatchEvent(new Event('slate-closing'))" completionHandler:^(id value,NSError *error){if(error){self.closePending=NO;[self alert:@"Slate" message:@"저장 완료를 확인할 수 없어 창을 닫지 않았습니다."];}}];return NO;}
- (void)windowWillClose:(NSNotification *)notification { [NSApp terminate:nil]; }
- (void)alert:(NSString *)title message:(NSString *)message { dispatch_async(dispatch_get_main_queue(),^{NSAlert *alert=[NSAlert new];alert.messageText=title;alert.informativeText=message;alert.alertStyle=NSAlertStyleWarning;[alert beginSheetModalForWindow:self.window completionHandler:nil];}); }
@end

@interface SlateAppDelegate : NSObject <NSApplicationDelegate>
@property(nonatomic,strong) SlateWindowController *controller;
@property(nonatomic,assign) BOOL credentialMigrationPending;
@end
@implementation SlateAppDelegate
- (void)applicationDidFinishLaunching:(NSNotification *)notification { @try{SlateValidateAppResources();[self installMainMenu];NSURL *base=[NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject;NSURL *data=[base URLByAppendingPathComponent:@"Slate" isDirectory:YES];NSURL *web=[NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"web" isDirectory:YES];if(![NSFileManager.defaultManager fileExistsAtPath:[web URLByAppendingPathComponent:@"index.html"].path])@throw SlateFailure(@"앱 화면 리소스를 찾을 수 없습니다. build-app.sh로 다시 빌드하세요.");_controller=[[SlateWindowController alloc]initWithRepository:[[SlateRepository alloc]initWithDataDirectory:data] webRoot:web];if ([NSProcessInfo.processInfo.arguments containsObject:@"--background"]) { [_controller.window orderBack:nil]; } else { [_controller showWindow:nil]; [NSApp activateIgnoringOtherApps:YES]; }}@catch(NSException *error){NSAlert *alert=[NSAlert new];alert.messageText=@"Slate를 시작할 수 없습니다";alert.informativeText=error.reason;alert.alertStyle=NSAlertStyleCritical;[alert runModal];[NSApp terminate:nil];}}
- (void)installMainMenu {
 NSMenu *main=[NSMenu new];NSMenuItem *applicationItem=[NSMenuItem new];[main addItem:applicationItem];NSMenu *applicationMenu=[[NSMenu alloc]initWithTitle:@"Slate"];
 NSMenuItem *settings=[[NSMenuItem alloc]initWithTitle:@"설정…" action:@selector(openSettings:) keyEquivalent:@","];settings.target=self;[applicationMenu addItem:settings];[applicationMenu addItem:NSMenuItem.separatorItem];
 NSMenuItem *migration=[[NSMenuItem alloc]initWithTitle:@"기존 동기화 로그인 이관…" action:@selector(migrateSyncCredentials:) keyEquivalent:@""];migration.target=self;migration.enabled=!SlateIsLocalOnlyBuild();[applicationMenu addItem:migration];applicationMenu.autoenablesItems=NO;[applicationMenu addItem:NSMenuItem.separatorItem];
 NSMenuItem *quit=[[NSMenuItem alloc]initWithTitle:@"Slate 종료" action:@selector(requestQuit:) keyEquivalent:@"q"];quit.target=self;[applicationMenu addItem:quit];applicationItem.submenu=applicationMenu;
 // WKWebView text editing uses the first-responder chain. Do not implement
 // clipboard reads in JavaScript or intercept password-field contents.
 NSMenuItem *editItem=[NSMenuItem new];[main addItem:editItem];NSMenu *edit=[[NSMenu alloc]initWithTitle:@"편집"];
 [edit addItemWithTitle:@"잘라내기" action:@selector(cut:) keyEquivalent:@"x"];
 [edit addItemWithTitle:@"복사" action:@selector(copy:) keyEquivalent:@"c"];
 [edit addItemWithTitle:@"붙여넣기" action:@selector(paste:) keyEquivalent:@"v"];
 [edit addItem:NSMenuItem.separatorItem];[edit addItemWithTitle:@"모두 선택" action:@selector(selectAll:) keyEquivalent:@"a"];
 editItem.submenu=edit;NSApp.mainMenu=main;
}
- (void)openSettings:(id)sender { [_controller.webView evaluateJavaScript:@"window.dispatchEvent(new Event('slate-settings'))" completionHandler:nil]; }
- (void)migrateSyncCredentials:(id)sender {
 // This entry point is a native menu action, never a WKWebView bridge method,
 // timer, startup handler, or the noninteractive "retry access" button.
 if(SlateIsLocalOnlyBuild()||self.credentialMigrationPending||!self.controller.window)return;
 self.credentialMigrationPending=YES;
 NSAlert *confirmation=[NSAlert new];confirmation.messageText=@"기존 동기화 로그인 이관";
 confirmation.informativeText=@"기존 동기화 설정·로그인 항목 5개를 Slate 전용 보관 모듈로 안전하게 복사합니다. 기존 항목과 할 일은 삭제하지 않습니다.\n\nmacOS가 각 기존 항목의 접근을 확인할 수 있습니다. 비밀번호는 macOS 확인창에만 입력하세요. 취소 또는 오류가 발생하면 즉시 중단하며, 이미 이관된 항목은 다시 요청하지 않습니다. 평소 실행과 자동 동기화는 확인창을 열지 않습니다.";
 [confirmation addButtonWithTitle:@"이관 시작"];[confirmation addButtonWithTitle:@"취소"];
 [confirmation beginSheetModalForWindow:self.controller.window completionHandler:^(NSModalResponse response){
  if(response!=NSAlertFirstButtonReturn){self.credentialMigrationPending=NO;return;}
  SlateCredentialClient *broker=(SlateCredentialClient *)self.controller.repository.settings.keychain;
  [broker migrateSyncWithCompletion:^(NSArray *completed,NSString *issue){
   dispatch_async(dispatch_get_main_queue(),^{
    self.credentialMigrationPending=NO;
    if(issue){[self.controller alert:@"로그인 이관 중단" message:[NSString stringWithFormat:@"완료한 항목: %lu / 5\n%@\n\n기존 로그인 항목과 할 일은 보존되었습니다. 자동으로 다시 시도하지 않습니다.",(unsigned long)completed.count,issue]];return;}
    [self openSettings:nil];
    [self.controller alert:@"로그인 보관함 이관 완료" message:@"기존 동기화 항목을 안전하게 복사했습니다. 설정 → 동기화에서 ‘접근 상태 다시 확인’을 눌러 온라인 연결을 확인하세요. 이관 완료 자체가 서버 동기화 성공을 뜻하지는 않습니다."];
   });
  }];
 }];
}
- (void)requestQuit:(id)sender { if(_controller.window)[_controller.window performClose:sender];else[NSApp terminate:sender]; }
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender{return YES;}
@end

static void SelfTest(void) { NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-mac-self-test-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];@try{SlateRepository *repository=[[SlateRepository alloc]initWithDataDirectory:root];BOOL inbox=NO;for(NSDictionary *category in [repository snapshot][@"categories"])if([category[@"id"]isEqual:@"inbox"])inbox=YES;if(!inbox)@throw SlateFailure(@"수집함 초기화 실패");NSString *now=Now(),*identity=[@"selftest_" stringByAppendingString:[NSUUID.UUID.UUIDString stringByReplacingOccurrencesOfString:@"-" withString:@""]];NSDictionary *task=@{@"id":identity,@"categoryId":@"inbox",@"sectionId":NSNull.null,@"title":@"Mac 자체 검사",@"notes":@"",@"sortKey":@"m0",@"scheduledDate":NSNull.null,@"scheduledStartMinute":NSNull.null,@"scheduledEndMinute":NSNull.null,@"deadlineDate":NSNull.null,@"ddayEnabled":@NO,@"completedAt":NSNull.null,@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null};[repository call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":task}]}];NSArray *pending=[repository call:@"sync.pending" arguments:@{}];if(pending.count!=1)@throw SlateFailure(@"동기화 대기열 검사 실패");[repository call:@"sync.ack" arguments:@{@"ids":@[pending.firstObject[@"id"]]}];NSDictionary *metadata=[repository call:@"metadata" arguments:@{}];if([metadata[@"pendingCount"]integerValue]!=0)@throw SlateFailure(@"동기화 확인 처리 실패");NSDictionary *backup=[repository call:@"backup" arguments:@{}];if(![NSFileManager.defaultManager fileExistsAtPath:backup[@"path"]])@throw SlateFailure(@"백업 생성 실패");printf("Slate Mac self-test passed\n");}@finally{[NSFileManager.defaultManager removeItemAtURL:root error:nil];}}

static void ProjectHistorySelfTest(void) {
 NSURL *root=[NSFileManager.defaultManager.temporaryDirectory URLByAppendingPathComponent:[@"slate-history-test-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
 @try {
  SlateRepository *repo=[[SlateRepository alloc]initWithDataDirectory:root];NSString *now=Now();
  NSDictionary *category=@{@"id":@"slate_history_v1",@"name":@"History test",@"sortKey":@"1",@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null};
  NSDictionary *event=@{@"kind":@"slate-project-event",@"version":@1,@"taskId":@"history_test_task",@"projectId":@"inbox",@"projectName":@"Inbox",@"sectionName":NSNull.null,@"title":@"Synthetic completion",@"action":@"completed",@"occurredAt":now,@"completionAt":now};
  NSString *notes=[[NSString alloc]initWithData:[NSJSONSerialization dataWithJSONObject:event options:0 error:nil] encoding:NSUTF8StringEncoding];
  NSDictionary *task=@{@"id":@"history_test_task",@"categoryId":@"inbox",@"sectionId":NSNull.null,@"title":@"Synthetic completion",@"notes":@"",@"sortKey":@"1",@"createdAt":now,@"updatedAt":now,@"deletedAt":NSNull.null,@"scheduledDate":NSNull.null,@"scheduledStartMinute":NSNull.null,@"scheduledEndMinute":NSNull.null,@"deadlineDate":NSNull.null,@"ddayEnabled":@NO,@"completedAt":now};
  NSMutableDictionary *row=[task mutableCopy];row[@"id"]=@"history_test_event";row[@"categoryId"]=@"slate_history_v1";row[@"notes"]=notes;row[@"completedAt"]=NSNull.null;
  [repo call:@"mutation" arguments:@{@"changes":@[@{@"entity":@"tasks",@"value":task},@{@"entity":@"categories",@"value":category},@{@"entity":@"tasks",@"value":row}]}];
  if([[repo call:@"sync.pending" arguments:@{}]count]!=3)@throw SlateFailure(@"History atomic outbox failed");
  SlateRepository *reopened=[[SlateRepository alloc]initWithDataDirectory:root];NSArray *rows=[reopened snapshot][@"tasks"];
  if(rows.count!=2)@throw SlateFailure(@"History persistence failed");BOOL found=NO;
  for(NSDictionary *saved in rows)if([saved[@"id"]isEqual:@"history_test_event"]&&[saved[@"notes"]isEqual:notes])found=YES;
  if(!found)@throw SlateFailure(@"History snapshot failed");printf("Slate project history persistence/outbox test passed\n");
 } @finally {[NSFileManager.defaultManager removeItemAtURL:root error:nil];}
}
static void IcalSelfTest(void) {
 NSString *valid=@"https://calendar.google.com/calendar/ical/test%40example.com/private-Ab123/basic.ics";
 if(!SlateValidIcalURL(valid)||![SlateIcalIdentity(valid)isEqual:SlateIcalIdentity(valid)])@throw SlateFailure(@"iCal identity validation failed");
 for(NSString *bad in @[@"http://calendar.google.com/calendar/ical/x/private-Ab123/basic.ics",@"https://localhost/calendar/ical/x/private-Ab123/basic.ics",@"https://calendar.google.com.evil.test/calendar/ical/x/private-Ab123/basic.ics",[valid stringByAppendingString:@"?token=x"],[valid stringByAppendingString:@"#fragment"],@"https://calendar.google.com:443/calendar/ical/x/private-Ab123/basic.ics",@"https://user@calendar.google.com/calendar/ical/x/private-Ab123/basic.ics",@"https://calendar.google.com/calendar/ical/x/public/basic.ics"])if(SlateValidIcalURL(bad))@throw SlateFailure(@"Unsafe iCal URL accepted");
 NSString *feed=@"BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";
 if(![SlateValidateIcal([@"\uFEFF" stringByAppendingString:feed])isEqual:feed])@throw SlateFailure(@"iCal BOM validation failed");
 BOOL rejected=NO;@try{SlateValidateIcal(@"<html>not a calendar</html>");}@catch(NSException *e){rejected=YES;}if(!rejected)@throw SlateFailure(@"Invalid iCal accepted");
 SlateIcalDownload *download=[SlateIcalDownload new];download.data=[NSMutableData dataWithLength:8*1024*1024];
 NSURLSession *testSession=[NSURLSession sessionWithConfiguration:NSURLSessionConfiguration.ephemeralSessionConfiguration];
 NSURLSessionDataTask *testTask=[testSession dataTaskWithURL:[NSURL URLWithString:valid]]; // Never resumed: no network request.
 NSHTTPURLResponse *response=[[NSHTTPURLResponse alloc]initWithURL:[NSURL URLWithString:valid] statusCode:404 HTTPVersion:@"HTTP/1.1" headerFields:@{}];
 [download URLSession:testSession dataTask:testTask didReceiveData:[@"x" dataUsingEncoding:NSUTF8StringEncoding]];
 if(download.data.length!=8*1024*1024||!download.issue)@throw SlateFailure(@"iCal streaming size limit failed");
 __block NSURLRequest *redirect=[NSURLRequest requestWithURL:[NSURL URLWithString:valid]];
 [download URLSession:testSession task:testTask willPerformHTTPRedirection:response newRequest:redirect completionHandler:^(NSURLRequest *request){redirect=request;}];
 if(redirect)@throw SlateFailure(@"iCal redirect was accepted");
 __block NSURLSessionResponseDisposition disposition=NSURLSessionResponseAllow;
 [download URLSession:testSession dataTask:testTask didReceiveResponse:response completionHandler:^(NSURLSessionResponseDisposition value){disposition=value;}];
 if(disposition!=NSURLSessionResponseCancel)@throw SlateFailure(@"iCal error response was accepted");
 [testSession invalidateAndCancel];
 printf("Slate Mac iCal URL/identity/content/size/redirect/HTTP tests passed\n");
}
#import "SlateSettingsTests.h"
#import "SlateCredentialClientTests.h"
#import "SlateLocalOnlyTests.h"
#import "SlateCategoryOrderTests.h"
#import "SlateProjectLifecycleTests.h"
int main(int argc,const char *argv[]){@autoreleasepool{@try{if(argc>1&&strcmp(argv[1],"--self-test")==0){SelfTest();KeepBothSelfTest();ProjectLifecycleSelfTest();ExternalLinksSelfTest();SyncStoreSelfTest();CategoryOrderPersistenceSelfTest();ProjectHistorySelfTest();RecoveryPersistenceSelfTest();IcalSelfTest();GoogleSelfTest();CalendarSharingSelfTest();SettingsSelfTest();CredentialClientSelfTest();LocalOnlySelfTest();SlateDocumentBoundarySelfTest();return 0;}
if(argc>1&&strcmp(argv[1],"--credential-self-check")==0){SlateValidateAppResources();[SlateCredentialBackend() verifyConnection];printf("Slate credential IPC authentication passed (no Keychain access)\n");return 0;}
// Establish the legacy Keychain policy before AppKit/WebKit start. Every actual
// Keychain operation also checks this policy and fails closed if it cannot set it.
if(!SlateIsLocalOnlyBuild())[[SlateKeychain new]disableInteraction];
NSApplication *application=NSApplication.sharedApplication;SlateAppDelegate *delegate=[SlateAppDelegate new];application.delegate=delegate;[application setActivationPolicy:NSApplicationActivationPolicyRegular];[application run];}@catch(NSException *error){fprintf(stderr,"Slate Mac failed: %s\n",error.reason.UTF8String);return 1;}}return 0;}
