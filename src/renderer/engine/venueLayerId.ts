/**
 * The hidden surface a TIMELINE LAYER is composited into for the engine (`venuelayer:<id>`) — nativeLink appends one per
 * layer a calibrated venue, the virtual world or the open engine 3D window shows, and a screen bound to that layer names
 * it as its source. Its own module so the editor's scene builder (Simulator3D/engineView) and venueLink — which imports
 * engineView — share the one spelling without an import cycle.
 */
export const venueLayerSurface = (layerId: string) => `venuelayer:${layerId}`;
