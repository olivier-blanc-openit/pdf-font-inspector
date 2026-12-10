import { lockDownNetwork } from './network-lockdown';

describe('lockDownNetwork', () => {
  it('removes the network APIs from a scope', () => {
    const scope: Record<string, unknown> = { fetch: () => 'sent', XMLHttpRequest: class {}, postMessage: () => undefined };
    const removed = lockDownNetwork(scope);
    expect(removed).toContain('fetch');
    expect(scope['fetch']).toBeUndefined();
    expect(scope['XMLHttpRequest']).toBeUndefined();
    expect(scope['postMessage']).toBeTypeOf('function');
    expect(() => {
      scope['fetch'] = () => 'sent again';
    }).toThrow(TypeError);
  });
});
