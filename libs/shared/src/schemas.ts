import { Static, Type } from '@sinclair/typebox';

export const DirectionSchema = Type.Union([
  Type.Literal('up'),
  Type.Literal('down'),
  Type.Literal('left'),
  Type.Literal('right'),
]);

export const SpeedModeSchema = Type.Union([
  Type.Literal('gentle'),
  Type.Literal('normal'),
  Type.Literal('fast'),
]);

export const PTZMoveSchema = Type.Object(
  {
    direction: DirectionSchema,
    speedMode: Type.Optional(SpeedModeSchema),
    speed: Type.Optional(Type.Number({ minimum: 0.05, maximum: 1.0 })),
    duration: Type.Optional(Type.Number({ minimum: 0.05, maximum: 10.0 })),
  },
  { additionalProperties: false }
);

export const PTZMoveResponseSchema = Type.Object({
  success: Type.Boolean(),
  direction: DirectionSchema,
  speed: Type.Number(),
  duration: Type.Number(),
  timestamp: Type.String(),
});

export const PTZStopResponseSchema = Type.Object({
  success: Type.Boolean(),
  timestamp: Type.String(),
});

export const StreamChannelSchema = Type.Union([
  Type.Literal('main'),
  Type.Literal('sub'),
]);

export const SwitchChannelSchema = Type.Object(
  {
    channel: StreamChannelSchema,
  },
  { additionalProperties: false }
);

export const AuxiliaryPayloadSchema = Type.Object(
  {
    command: Type.String({ minLength: 1, maxLength: 64 }),
  },
  { additionalProperties: false }
);

export const StandbyPayloadSchema = Type.Object(
  {
    enabled: Type.Boolean(),
  },
  { additionalProperties: false }
);

export type StandbyPayload = Static<typeof StandbyPayloadSchema>;

export const StandbyResponseSchema = Type.Object({
  success: Type.Boolean(),
  enabled: Type.Boolean(),
  isStandby: Type.Optional(Type.Boolean()),
});

export type StandbyResponse = Static<typeof StandbyResponseSchema>;

export const CameraRebootResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
  estimatedSeconds: Type.Number(),
});

export type CameraRebootResponse = Static<typeof CameraRebootResponseSchema>;

export const ErrorResponseSchema = Type.Object({
  error: Type.String(),
  message: Type.Optional(Type.String()),
  statusCode: Type.Optional(Type.Number()),
});

export const WHEPQuerySchema = Type.Object(
  {
    channel: Type.Optional(StreamChannelSchema),
  },
  { additionalProperties: false }
);

export type WHEPQuery = Static<typeof WHEPQuerySchema>;

export const WHEPSessionParamsSchema = Type.Object(
  {
    sessionId: Type.String({ minLength: 1 }),
  },
  { additionalProperties: false }
);

export type WHEPSessionParams = Static<typeof WHEPSessionParamsSchema>;


