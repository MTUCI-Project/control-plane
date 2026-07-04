export type TransitionTypeDTO = 'cut' | 'fade' | 'crossfade';
export type PlaybackModeDTO = 'sequential' | 'shuffle';
export type PlaylistSwitchModeDTO = 'after_current' | 'immediate';
export type StationDesiredStateDTO = 'idle' | 'on_air' | 'stopped';
export type AnnouncementKindDTO = 'uploaded_audio' | 'tts';
export type AnnouncementStatusDTO = 'queued' | 'generating' | 'ready' | 'failed' | 'sent';
export type EngineEventStatusDTO = 'received' | 'processed' | 'failed';

export type TransitionDTO = {
    type: TransitionTypeDTO;
    durationMs: number;
    curve?: string;
};

export type BandProfileDTO = {
    enabled: boolean;
    gainDb: number;
};

export type AnnouncementProfileDTO = {
    musicGainDb: number;
    announcementGainDb: number;
    attackMs: number;
    releaseMs: number;
    lowCutHz: number;
    highCutHz: number;
    low: BandProfileDTO;
    mid: BandProfileDTO;
    high: BandProfileDTO;
    limiterThresholdDb: number;
};

export type StationOutputDTO = {
    bitrateKbps: number;
};

export type CreateStationBodyDTO = {
    name: string;
    slug?: string;
    description?: string;
    genre?: string;
    timezone?: string;
    isPublic?: boolean;
    playbackMode?: PlaybackModeDTO;
    output?: StationOutputDTO;
    transitionDefaults?: TransitionDTO;
    announcementProfile?: AnnouncementProfileDTO;
};

export type UpdateStationBodyDTO = Partial<CreateStationBodyDTO>;

export type CreatePlaylistBodyDTO = {
    name: string;
    description?: string;
};

export type UpdatePlaylistBodyDTO = Partial<CreatePlaylistBodyDTO>;

export type ReorderPlaylistItemsBodyDTO = {
    itemIds: string[];
};

export type SetActivePlaylistBodyDTO = {
    playlistId: string;
    switchMode: PlaylistSwitchModeDTO;
};

export type DailyScheduleSlotInputDTO = {
    playlistId: string;
    startMinute: number;
    label?: string;
};

export type PutDailyScheduleBodyDTO = {
    slots: DailyScheduleSlotInputDTO[];
};

export type CreateTtsAnnouncementBodyDTO = {
    text: string;
    voiceId: string;
    title?: string;
};

export type CurrentTrackDTO = {
    itemId: string | null;
    title: string | null;
    artist: string | null;
    startedAt: string | null;
    durationMs: number | null;
    elapsedMs: number | null;
    progress: number | null;
    metadata: Record<string, any>;
};

export type VisibleStationErrorDTO = {
    code: string;
    message: string;
    itemId?: string | null;
    title?: string | null;
    occurredAt?: string | null;
};

export type StationRuntimeDTO = {
    stationId: string;
    desiredState: StationDesiredStateDTO;
    state: string | null;
    streamUrl: string | null;
    currentTrack: CurrentTrackDTO | null;
    previousTrack: CurrentTrackDTO | null;
    queueLength: number | null;
    queue: any[];
    visibleError: VisibleStationErrorDTO | null;
    lastEvent: string | null;
    updatedAt: string | null;
    source: 'redis' | 'snapshot' | 'none';
};

export type PublicStationDTO = {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    genre: string | null;
    desiredState: StationDesiredStateDTO;
    streamUrl: string | null;
    runtimeSnapshot?: any;
};

export type StationDTO = {
    id: string;
    ownerId: string;
    name: string;
    slug: string;
    description: string | null;
    genre: string | null;
    timezone: string;
    isPublic: boolean;
    mount: string | null;
    streamUrl: string | null;
    desiredState: StationDesiredStateDTO;
    playbackMode: PlaybackModeDTO;
    outputBitrateKbps: number;
    transitionDefaults?: any;
    announcementProfile?: any;
    activePlaylistId: string | null;
    pendingPlaylistId: string | null;
    pendingSwitchMode: PlaylistSwitchModeDTO | null;
    queueRevision: number;
    shuffleCursor?: any;
    runtimeSnapshot?: any;
    lastEngineEventId: string | null;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    activePlaylist?: PlaylistDTO | null;
};

export type PlaylistItemDTO = {
    id: string;
    playlistId: string;
    position: number;
    title: string | null;
    artist: string | null;
    durationMs: number | null;
    mimeType: string | null;
    sizeBytes: number | null;
    bucket: string;
    objectKey: string;
    versionId: string | null;
    metadata?: any;
    createdAt: Date;
    updatedAt: Date;
};

export type PlaylistDTO = {
    id: string;
    stationId: string;
    name: string;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
    deletedAt: Date | null;
    items?: PlaylistItemDTO[];
};

export type DailyScheduleSlotDTO = {
    id: string;
    stationId: string;
    playlistId: string;
    startMinute: number;
    label: string | null;
    createdAt: Date;
    updatedAt: Date;
    playlist?: PlaylistDTO;
};

export type AnnouncementJobDTO = {
    id: string;
    stationId: string;
    kind: AnnouncementKindDTO;
    status: AnnouncementStatusDTO;
    autoplay: boolean;
    title: string | null;
    text: string | null;
    voiceId: string | null;
    language: string;
    bucket: string | null;
    objectKey: string | null;
    versionId: string | null;
    mimeType: string | null;
    sizeBytes: number | null;
    durationMs: number | null;
    errorCode: string | null;
    errorMessage: string | null;
    sentAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
};


export type LibraryTrackDTO = PlaylistItemDTO & {
    stationId: string;
    stationName: string;
    stationSlug: string;
    playlistName: string;
};

export type LibraryTrackListDTO = {
    items: LibraryTrackDTO[];
    total: number;
    limit: number;
    offset: number;
};

export type UpdateTrackBodyDTO = {
    title?: string;
    artist?: string;
    metadata?: Record<string, any>;
};

export type QueueTrackDTO = PlaylistItemDTO;

export type QueueDTO = {
    stationId: string;
    playlistId: string;
    items: QueueTrackDTO[];
};

export type AddTrackNextBodyDTO = {
    trackId: string;
};

export type ShuffleQueueResultDTO = {
    status: 'ok';
    seed: string;
    itemIds: string[];
};

export type RadioWsMessageDTO =
    | { type: 'hello'; stationId: string; public: boolean }
    | { type: 'runtime'; stationId: string; data: StationRuntimeDTO }
    | { type: 'station.error'; stationId: string; error: VisibleStationErrorDTO }
    | { type: 'ping'; ts: string };

export type EngineEventDTO = {
    id: string;
    eventId: string;
    type: string;
    stationId: string | null;
    engineStationId: string | null;
    instanceId: string | null;
    sequence: number | null;
    correlationId: string | null;
    payload?: any;
    status: EngineEventStatusDTO;
    errorMessage: string | null;
    occurredAt: Date | null;
    createdAt: Date;
    processedAt: Date | null;
};

export type StationDashboardDTO = {
    station: StationDTO;
    runtime: StationRuntimeDTO;
    activePlaylist: PlaylistDTO | null;
    dailySchedule: DailyScheduleSlotDTO[];
    stats: {
        playlistsCount: number;
        tracksCount: number;
        announcementsCount: number;
    };
};
