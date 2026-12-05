import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function route(env, fetchImpl) {
  const code = ts.transpileModule(readFileSync(new URL('../../app/api/reviews/google/route.ts', import.meta.url), 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
  const exports = {};
  class NextResponse extends Response { static json(data, options) { return Response.json(data, options); } }
  vm.runInNewContext(code, {exports, require: name => { if (name === 'next/server') return {NextResponse}; throw new Error(name); }, process: {env}, fetch: fetchImpl, AbortSignal, Number});
  return exports.GET;
}

test('reviews are disabled without an explicit flag and key', async () => {
  let calls = 0;
  const get = route({}, async () => { calls++; throw Error('unexpected'); });
  const response = await get();
  assert.equal(response.status, 204);
  assert.equal(calls, 0);
});

test('reviews return only a validated Google rating and count, never the key', async () => {
  let header;
  const get = route({GOOGLE_PLACES_REVIEWS_ENABLED:'true', GOOGLE_PLACES_REVIEWS_API_KEY:'private-test-key'}, async (_url, options) => {
    header = options.headers['X-Goog-FieldMask'];
    return {ok:true, json:async () => ({id:'ChIJLeBk77CVbpYROCttTaLeCpw',rating:4.9,userRatingCount:70,extra:'not returned'})};
  });
  const response = await get();
  assert.equal(response.status, 200);
  assert.equal(header, 'id,rating,userRatingCount');
  assert.deepEqual(await response.json(), {rating:4.9,count:70});
  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('invalid provider responses fail closed', async () => {
  const get = route({GOOGLE_PLACES_REVIEWS_ENABLED:'true', GOOGLE_PLACES_REVIEWS_API_KEY:'private-test-key'}, async () => ({ok:true,json:async () => ({id:'wrong-place',rating:5,userRatingCount:9})}));
  assert.equal((await get()).status, 204);
});
