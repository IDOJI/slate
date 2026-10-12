// Methods included inside SlateRepository. All sync metadata lives with its DB.
- (void)initializeSyncStore {
    [self.db execute:@"CREATE TABLE IF NOT EXISTS sync_bases (outbox_id INTEGER PRIMARY KEY REFERENCES sync_outbox(id), payload TEXT)" values:@[]];
    [self.db execute:@"CREATE TABLE IF NOT EXISTS sync_cache (key TEXT PRIMARY KEY, value TEXT NOT NULL)" values:@[]];
}
- (NSDictionary *)syncRow:(NSString *)entity identity:(NSString *)identity {
    if(![SlateRepository.tables containsObject:entity])@throw SlateFailure(@"잘못된 동기화 항목입니다.");
    NSMutableArray *names=[NSMutableArray new];for(NSString *field in [SlateRepository fields:entity])[names addObject:[NSString stringWithFormat:@"%@ AS %@",[SlateRepository dbName:field],field]];
    NSMutableDictionary *row=[[[self.db query:[NSString stringWithFormat:@"SELECT %@ FROM %@ WHERE id=?",[names componentsJoinedByString:@","],entity] values:@[identity]]firstObject]mutableCopy];
    if(row&&[entity isEqual:@"tasks"])row[@"ddayEnabled"]=@([row[@"ddayEnabled"]boolValue]);return row;
}
- (NSString *)syncJSON:(id)value { NSData *data=[NSJSONSerialization dataWithJSONObject:value options:NSJSONWritingSortedKeys error:nil];if(!data)@throw SlateFailure(@"동기화 데이터를 저장하지 못했습니다.");return [[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding]; }
- (void)captureSyncBase:(NSDictionary *)base {
    [self.db execute:@"INSERT INTO sync_bases(outbox_id,payload) VALUES(last_insert_rowid(),?)" values:@[base?[self syncJSON:base]:NSNull.null]];
}
- (id)syncCache:(NSDictionary *)args write:(BOOL)write {
    NSString *key=args[@"key"];if(![@[@"cursor",@"conflicts"]containsObject:key])@throw SlateFailure(@"잘못된 동기화 저장 키입니다.");
    if(write){NSString *value=[self string:args key:@"value" max:16000000 nullable:NO];
        if([key isEqual:@"cursor"]&&[value rangeOfString:@"^[0-9]{1,19}$" options:NSRegularExpressionSearch].location==NSNotFound)@throw SlateFailure(@"잘못된 동기화 위치입니다.");
        [self.db execute:@"INSERT INTO sync_cache(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value" values:@[key,value]];return @YES;}
    return [self.db query:@"SELECT value FROM sync_cache WHERE key=?" values:@[key]].firstObject[@"value"]?:NSNull.null;
}
- (id)resolveSync:(NSDictionary *)args {
    NSString *entity=args[@"entity"],*identity=args[@"entityId"],*choice=args[@"choice"];NSArray *ids=args[@"ids"];NSDictionary *remote=args[@"remote"],*candidate=args[@"candidate"];
    if(![SlateRepository.tables containsObject:entity]||![identity isKindOfClass:NSString.class]||![ids isKindOfClass:NSArray.class]||!ids.count||![@[@"local",@"remote"]containsObject:choice])@throw SlateFailure(@"잘못된 충돌 해결 요청입니다.");
    [self validate:entity row:remote];[self validate:entity row:candidate];
    if(![remote[@"id"]isEqual:identity]||![candidate[@"id"]isEqual:identity])@throw SlateFailure(@"충돌 항목이 일치하지 않습니다.");
    [self.db transaction:^{
        NSArray *pending=[self.db query:@"SELECT id FROM sync_outbox WHERE entity=? AND entity_id=? AND acknowledged_at IS NULL ORDER BY id" values:@[entity,identity]];
        if(![[pending valueForKey:@"id"]isEqual:ids])@throw SlateFailure(@"그동안 항목이 변경되었습니다. 다시 동기화한 뒤 선택하세요.");
        NSDictionary *value=[choice isEqual:@"local"]?candidate:remote;
        [self upsert:entity row:value];
        for(NSNumber *item in ids)[self.db execute:@"UPDATE sync_outbox SET acknowledged_at=? WHERE id=?" values:@[Now(),item]];
        if([choice isEqual:@"local"]){[self.db execute:@"INSERT INTO sync_outbox(entity,entity_id,payload,created_at) VALUES(?,?,?,?)" values:@[entity,identity,[self syncJSON:value],Now()]];[self captureSyncBase:remote];}
        [self checkRelationships:@[@{@"entity":entity,@"value":value}] remote:YES];
        // A newer server row may have been skipped while this item was pending.
        // Replay the feed after choosing, so an old preview cannot hide it.
        [self.db execute:@"INSERT INTO sync_cache(key,value) VALUES('cursor','0') ON CONFLICT(key) DO UPDATE SET value='0'" values:@[]];
    }];return @YES;
}
