export type OnvifServiceType = 'ptz' | 'device';

export interface OnvifCommand<TResponse> {
  readonly action: string;
  readonly serviceType: OnvifServiceType;

  /**
   * Builds the inner SOAP body XML for this specific command.
   */
  buildBody(): string;

  /**
   * Parses the raw SOAP response XML and returns the typed result.
   * Throws an error if the response contains a SOAP Fault.
   */
  parseResponse(rawXml: string): TResponse;
}
