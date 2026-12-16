import test from 'node:test';
import assert from 'node:assert/strict';
import { isOfflineReviewCandidate, csvCell, googleAdsUploadCsv, santiagoTime, GOOGLE_ADS_CONVERSION_NAME } from '../../lib/offline-review.ts';
const paid={id:'synthetic',estado:'pagado',total:60000,monto_pagado:60000,pagado_at:'2026-09-01T12:00:00Z',gclid:'AbCdEfGhIj12345',deleted_at:null};
test('offline template excludes unpaid, deleted, undated and unattributed bookings',()=>{
    assert.equal(isOfflineReviewCandidate(paid),true);
    // The 50% Webpay deposit is a real sale worth the full total.
    assert.equal(isOfflineReviewCandidate({...paid,monto_pagado:30000}),true);
    for(const overrides of [{monto_pagado:0},{estado:'confirmado'},{total:0},{pagado_at:null},{gclid:null},{deleted_at:'2026-01-01'},{gclid:'=IMPORTDATA()'}]) {
        assert.equal(isOfflineReviewCandidate({...paid,...overrides}),false);
    }
});
test('offline review never restores test sales or inconsistent payment amounts',()=>{
    for(const overrides of [
        {total:500,monto_pagado:500},
        {metadata:{analytics_test:true}},
        {metadata:{is_test:true}},
        {monto_pagado:60001},
        {total:Infinity,monto_pagado:Infinity},
    ]) assert.equal(isOfflineReviewCandidate({...paid,...overrides}),false);
    assert.equal(isOfflineReviewCandidate({...paid,metadata:{analytics_test:false}}),true);
});
test('CSV escapes separators, quotes and formula prefixes',()=>{
    assert.equal(csvCell('a,"b'), '"a,""b"');
    assert.equal(csvCell('=SUM(A1)'), '"\'=SUM(A1)"');
});

test('Google Ads upload file uses the import format, Santiago time and the full sale value',()=>{
    assert.equal(santiagoTime('2026-11-29T15:04:31Z'),'2026-11-29 12:04:31');
    const csv=googleAdsUploadCsv([
        {click_id:'AbCdEfGhIj12345',click_id_tipo:'gclid',fecha_pago:'2026-11-29T15:04:31Z',valor:'570000',moneda:'CLP'},
        {click_id:'=IMPORTDATA()',click_id_tipo:'gclid',fecha_pago:'2026-11-29T15:04:31Z',valor:1,moneda:'CLP'},
        {click_id:'fbclidvalue123',click_id_tipo:'fbclid',fecha_pago:'2026-11-29T15:04:31Z',valor:1,moneda:'CLP'},
    ]).split('\r\n');
    assert.equal(csv[0],'Parameters:TimeZone=America/Santiago');
    assert.equal(csv[1],'Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency');
    assert.equal(csv.length,3);
    assert.equal(csv[2],`"AbCdEfGhIj12345","${GOOGLE_ADS_CONVERSION_NAME}","2026-11-29 12:04:31","570000","CLP"`);
});

import { basicAuthMatches } from '../../lib/offline-review.ts';
test('the scheduled Google Ads download needs the exact user and long password',()=>{
    const user='googleads-treepod', pass='x'.repeat(32);
    const header='Basic '+Buffer.from(user+':'+pass).toString('base64');
    assert.equal(basicAuthMatches(header,user,pass),true);
    assert.equal(basicAuthMatches(header,user,pass+'y'),false);
    assert.equal(basicAuthMatches('Basic '+Buffer.from(user+':nope').toString('base64'),user,pass),false);
    assert.equal(basicAuthMatches(null,user,pass),false);
    // Not configured in Vercel: the file stays closed.
    assert.equal(basicAuthMatches(header,undefined,undefined),false);
    assert.equal(basicAuthMatches(header,user,'short'),false);
});

import { googleAdsScheduledCsv, santiagoTimeWithOffset } from '../../lib/offline-review.ts';
test('daily Data Manager file starts with the column names and carries the Santiago offset',()=>{
    assert.equal(santiagoTimeWithOffset('2026-11-29T15:04:31Z'),'2026-11-29 12:04:31-03:00');
    assert.equal(santiagoTimeWithOffset('2026-07-01T15:04:31Z'),'2026-07-01 11:04:31-04:00');
    const csv=googleAdsScheduledCsv([
        {id:'row-1',click_id:'AbCdEfGhIj12345',click_id_tipo:'gclid',fecha_pago:'2026-11-29T15:04:31Z',valor:'570000',moneda:'CLP'},
        {id:'row-2',click_id:'=IMPORTDATA()',click_id_tipo:'gclid',fecha_pago:'2026-11-29T15:04:31Z',valor:1,moneda:'CLP'},
    ]).split('\r\n');
    assert.equal(csv[0],'Order ID,Google Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency');
    assert.equal(csv.length,2);
    assert.equal(csv[1],`"row-1","AbCdEfGhIj12345","${GOOGLE_ADS_CONVERSION_NAME}","2026-11-29 12:04:31-03:00","570000","CLP"`);
});
