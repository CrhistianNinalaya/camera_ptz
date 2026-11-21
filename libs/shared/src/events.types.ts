export interface MotionEventPayload {
  topic: string;
  isMotion: boolean;
  utcTime: string;
  source: string;
}

export interface CameraCapabilities {
  ptzContinuousMove: boolean;
  ptzAbsoluteMove: boolean;
  ptzPresetsSupported: boolean;
  ptzPresetNote: string;
  motionEventsSupported: boolean;
  twoWayAudioSupported: boolean;
  twoWayAudioNote: string;
  auxiliaryCommandsSupported: boolean;
  auxiliaryCommandsNote: string;
}
