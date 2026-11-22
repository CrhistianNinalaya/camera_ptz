import { describe, it, expect } from 'vitest';
import { Value } from '@sinclair/typebox/value';
import {
  WHEPQuerySchema,
  WHEPSessionParamsSchema,
} from '@camera/shared';

describe('WebRTC Shared Schemas', () => {
  it('WHEPQuerySchema should validate valid channels and empty query', () => {
    expect(Value.Check(WHEPQuerySchema, {})).toBe(true);
    expect(Value.Check(WHEPQuerySchema, { channel: 'main' })).toBe(true);
    expect(Value.Check(WHEPQuerySchema, { channel: 'sub' })).toBe(true);
    expect(Value.Check(WHEPQuerySchema, { channel: 'invalid' })).toBe(false);
  });

  it('WHEPSessionParamsSchema should validate session ID string', () => {
    expect(Value.Check(WHEPSessionParamsSchema, { sessionId: 'session-123-abc' })).toBe(true);
    expect(Value.Check(WHEPSessionParamsSchema, {})).toBe(false);
    expect(Value.Check(WHEPSessionParamsSchema, { sessionId: 123 })).toBe(false);
  });
});
