import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlatformAdapter } from '../src/lib/game/platform.ts';

test('self-hosted adapter exposes four safe no-op calls', async () => {
  const adapter = createPlatformAdapter(null);
  assert.deepEqual(Object.keys(adapter).sort(), [
    'gameReady',
    'gameplayStart',
    'gameplayStop',
    'showAd',
  ]);
  await adapter.gameReady();
  await adapter.gameplayStart();
  await adapter.gameplayStop();
  assert.equal(await adapter.showAd('interstitial'), false);
  assert.equal(await adapter.showAd('rewarded'), false);
});

test('adapter forwards lifecycle and ad calls and preserves the host receiver', async () => {
  const calls: string[] = [];
  const implementation = {
    label: 'host',
    gameReady() {
      calls.push(`${this.label}:ready`);
    },
    gameplayStart() {
      calls.push(`${this.label}:start`);
    },
    gameplayStop() {
      calls.push(`${this.label}:stop`);
    },
    async showAd(type: 'interstitial' | 'rewarded') {
      calls.push(`${this.label}:ad:${type}`);
      return type === 'rewarded';
    },
  };
  const adapter = createPlatformAdapter(implementation);

  await adapter.gameReady();
  await adapter.gameplayStart();
  await adapter.gameplayStop();
  assert.equal(await adapter.showAd('interstitial'), false);
  assert.equal(await adapter.showAd('rewarded'), true);
  assert.deepEqual(calls, [
    'host:ready',
    'host:start',
    'host:stop',
    'host:ad:interstitial',
    'host:ad:rewarded',
  ]);
});

test('host exceptions do not escape into the game', async () => {
  const adapter = createPlatformAdapter({
    gameReady() {
      throw new Error('offline');
    },
    gameplayStart() {
      throw new Error('offline');
    },
    gameplayStop() {
      throw new Error('offline');
    },
    showAd() {
      throw new Error('offline');
    },
  });

  await assert.doesNotReject(adapter.gameReady());
  await assert.doesNotReject(adapter.gameplayStart());
  await assert.doesNotReject(adapter.gameplayStop());
  assert.equal(await adapter.showAd('interstitial'), false);
});
