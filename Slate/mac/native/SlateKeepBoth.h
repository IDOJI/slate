// Included inside SlateRepository; available to both the deployed v3 host and v4.
- (void)initializeKeepBothStore {
    [self.db execute:@"CREATE TABLE IF NOT EXISTS sync_preserved_conflicts (copy_id TEXT PRIMARY KEY,entity TEXT NOT NULL,entity_id TEXT NOT NULL,local_payload TEXT NOT NULL,remote_payload TEXT NOT NULL,outbox_ids TEXT NOT NULL,preserved_at TEXT NOT NULL)" values:@[]];
}
- (NSString *)keepBothJSON:(id)value {
    NSData *data=[NSJSONSerialization dataWithJSONObject:value options:NSJSONWritingSortedKeys error:nil];
    if(!data)@throw SlateFailure(@"충돌 원본을 보존하지 못했습니다.");
    return [[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding];
}
- (id)keepBoth:(NSDictionary *)args {
    NSArray *items=args[@"conflicts"],*parents=args[@"parents"];
    if(![items isKindOfClass:NSArray.class]||!items.count||items.count>5000||![parents isKindOfClass:NSArray.class]||parents.count>10000)@throw SlateFailure(@"잘못된 양쪽 보존 요청입니다.");
    BOOL deferred=[args[@"deferRemote"]boolValue];
    NSMutableSet *identities=[NSMutableSet new],*copyIDs=[NSMutableSet new];
    NSMutableDictionary *copies=[NSMutableDictionary new];
    for(NSDictionary *item in items){
        NSString *entity=item[@"entity"],*copyID=item[@"copyId"];NSDictionary *local=item[@"local"],*remote=item[@"remote"];
        if(![local isKindOfClass:NSDictionary.class]||![remote isKindOfClass:NSDictionary.class])@throw SlateFailure(@"충돌 원본이 없습니다.");
        [self validate:entity row:local];[self validate:entity row:remote];
        NSString *key=[NSString stringWithFormat:@"%@:%@",entity,local[@"id"]];
        if(![local[@"id"]isEqual:remote[@"id"]]||![copyID isKindOfClass:NSString.class]||[copyID rangeOfString:@"^conflict_[a-f0-9]{32}$" options:NSRegularExpressionSearch].location==NSNotFound||[identities containsObject:key]||[copyIDs containsObject:copyID])@throw SlateFailure(@"충돌 식별자가 올바르지 않습니다.");
        [identities addObject:key];[copyIDs addObject:copyID];copies[key]=copyID;
    }
    NSMutableArray *changes=[NSMutableArray new];
    [self.db transaction:^{
        NSArray *pending=[self pending];
        // Validate the whole batch before archiving, copying or retiring anything.
        for(NSDictionary *item in items){
            NSString *entity=item[@"entity"],*identity=item[@"local"][@"id"];
            NSMutableArray *matching=[NSMutableArray new];for(NSDictionary *p in pending)if([p[@"entity"]isEqual:entity]&&[p[@"entityId"]isEqual:identity])[matching addObject:p];
            NSArray *ids=item[@"ids"];
            if(![ids isKindOfClass:NSArray.class]||!ids.count||![[matching valueForKey:@"id"]isEqual:ids]||![matching.lastObject[@"payload"]isEqual:item[@"local"]])@throw SlateFailure(@"그동안 항목이 변경되었습니다. 다음 동기화에서 양쪽을 다시 보존합니다.");
            if([self.db query:[NSString stringWithFormat:@"SELECT id FROM %@ WHERE id=?",entity] values:@[item[@"copyId"]]].count||[self.db query:@"SELECT copy_id FROM sync_preserved_conflicts WHERE copy_id=?" values:@[item[@"copyId"]]].count)@throw SlateFailure(@"이미 존재하는 충돌 사본입니다.");
        }
        for(NSDictionary *parent in parents){NSString *entity=parent[@"entity"];if(![@[@"categories",@"sections"]containsObject:entity])@throw SlateFailure(@"잘못된 상위 항목입니다.");[self validate:entity row:parent[@"value"]];}
        NSString *now=Now();
        for(NSDictionary *item in items){
            [self.db execute:@"INSERT INTO sync_preserved_conflicts(copy_id,entity,entity_id,local_payload,remote_payload,outbox_ids,preserved_at) VALUES(?,?,?,?,?,?,?)" values:@[item[@"copyId"],item[@"entity"],item[@"local"][@"id"],[self keepBothJSON:item[@"local"]],[self keepBothJSON:item[@"remote"]],[self keepBothJSON:item[@"ids"]],now]];
            for(NSNumber *identity in item[@"ids"])[self.db execute:@"UPDATE sync_outbox SET acknowledged_at=? WHERE id=?" values:@[now,identity]];
        }
        for(NSString *entity in SlateRepository.tables){
            for(NSDictionary *parent in parents)if([parent[@"entity"]isEqual:entity]&&![self.db query:@"SELECT id FROM sync_outbox WHERE entity=? AND entity_id=? AND acknowledged_at IS NULL LIMIT 1" values:@[entity,parent[@"value"][@"id"]]].count){[self upsert:entity row:parent[@"value"]];[changes addObject:parent];}
            for(NSDictionary *item in items)if([item[@"entity"]isEqual:entity]){
                if(!deferred){[self upsert:entity row:item[@"remote"]];[changes addObject:@{@"entity":entity,@"value":item[@"remote"]}];}
                NSMutableDictionary *copy=[item[@"local"]mutableCopy];copy[@"id"]=item[@"copyId"];
                NSString *label=[entity isEqual:@"tasks"]?@"title":@"name",*suffix=@" (충돌 사본)";NSUInteger limit=[entity isEqual:@"tasks"]?1000:300;
                NSString *title=copy[label];if(title.length+suffix.length>limit){NSRange range=[title rangeOfComposedCharacterSequenceAtIndex:limit-suffix.length];title=[title substringToIndex:range.location];}copy[label]=[title stringByAppendingString:suffix];
                NSString *category=copy[@"categoryId"],*section=copy[@"sectionId"];
                if(category&&category!=(id)NSNull.null&&copies[[@"categories:" stringByAppendingString:category]])copy[@"categoryId"]=copies[[@"categories:" stringByAppendingString:category]];
                if(section&&section!=(id)NSNull.null&&copies[[@"sections:" stringByAppendingString:section]])copy[@"sectionId"]=copies[[@"sections:" stringByAppendingString:section]];
                [self validate:entity row:copy];[self upsert:entity row:copy];[changes addObject:@{@"entity":entity,@"value":copy}];
                [self.db execute:@"INSERT INTO sync_outbox(entity,entity_id,payload,created_at) VALUES(?,?,?,?)" values:@[entity,copy[@"id"],[self keepBothJSON:copy],now]];
                if([self.db query:@"SELECT name FROM sqlite_master WHERE type='table' AND name='sync_bases'" values:@[]].count)[self.db execute:@"INSERT INTO sync_bases(outbox_id,payload) VALUES(last_insert_rowid(),NULL)" values:@[]];
            }
        }
        [self checkRelationships:changes remote:YES];
        if(deferred)[self.db execute:@"INSERT INTO sync_cache(key,value) VALUES('cursor','0') ON CONFLICT(key) DO UPDATE SET value='0'" values:@[]];
    }];return @YES;
}
