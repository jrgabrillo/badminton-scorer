import {
  get,
  onDisconnect,
  onValue,
  ref,
  remove,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database';
import { ensureAnonymousUid } from '../lib/firebase';
import type { TeamId } from '../types/score';
import { isValidSessionCode } from '../utils/sessionCode';
import { DEFAULT_TEAM_NAMES, MAX_SCORE, MIN_SCORE, normalizeTeamName } from '../utils/storage';

export interface SessionLastAction {
  id: string;
  actorUid: string;
  type: 'score' | 'reset' | 'swap' | 'teamName';
  team?: TeamId;
  delta?: 1 | -1;
}

export interface SessionStatePayload {
  scores: Record<TeamId, number>;
  teamNames: Record<TeamId, string>;
  swapped: boolean;
  servingTeam: TeamId | null;
}

export interface SessionRecord extends SessionStatePayload {
  hostUid: string;
  remote?: { uid: string; connectedAt: number } | null;
  lastAction?: SessionLastAction | null;
  updatedAt: number;
}

export type SyncConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline' | 'error';

export interface HostSyncHandle {
  uid: string;
  pushState: (
    nextState: SessionStatePayload,
    action: Omit<SessionLastAction, 'actorUid'>
  ) => Promise<void>;
  kickRemote: () => Promise<void>;
  destroySession: () => Promise<void>;
  cleanup: () => void;
}

export interface RemoteSyncHandle {
  uid: string;
  code: string;
  initialState: SessionStatePayload;
  pushState: (
    nextState: SessionStatePayload,
    action: Omit<SessionLastAction, 'actorUid'>
  ) => Promise<void>;
  leave: () => Promise<void>;
}

function clampScore(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return 0;
  return Math.min(MAX_SCORE, Math.max(MIN_SCORE, value));
}

function sanitizeSessionState(raw: Partial<SessionRecord> | null | undefined): SessionStatePayload {
  return {
    scores: {
      red: clampScore(raw?.scores?.red),
      blue: clampScore(raw?.scores?.blue),
    },
    teamNames: {
      red:
        typeof raw?.teamNames?.red === 'string'
          ? normalizeTeamName(raw.teamNames.red, 'red')
          : DEFAULT_TEAM_NAMES.red,
      blue:
        typeof raw?.teamNames?.blue === 'string'
          ? normalizeTeamName(raw.teamNames.blue, 'blue')
          : DEFAULT_TEAM_NAMES.blue,
    },
    swapped: raw?.swapped === true,
    servingTeam:
      raw?.servingTeam === 'red' || raw?.servingTeam === 'blue' ? raw.servingTeam : null,
  };
}

export async function startHostSession(
  code: string,
  initialState: SessionStatePayload,
  callbacks: {
    onExternalUpdate: (state: SessionStatePayload, action: SessionLastAction | null) => void;
    onRemotePresenceChange: (connected: boolean) => void;
    onConnectionStatus: (status: SyncConnectionStatus, errorMessage?: string) => void;
  }
): Promise<HostSyncHandle> {
  if (!isValidSessionCode(code)) {
    throw new Error('Invalid host session code.');
  }

  callbacks.onConnectionStatus('connecting');
  const { uid, db } = await ensureAnonymousUid();
  const sessionRef = ref(db, `sessions/${code}`);
  const remoteRef = ref(db, `sessions/${code}/remote`);
  const connectedRef = ref(db, '.info/connected');

  // Check if session already exists and belongs to a different hostUid
  const existingSnap = await get(sessionRef);
  if (existingSnap.exists()) {
    const existing = existingSnap.val() as Partial<SessionRecord>;
    if (existing.hostUid && existing.hostUid !== uid) {
      throw new Error('SESSION_OWNED_BY_OTHER_HOST');
    }
    // Preserve any currently connected remote if the host merely refreshed
    await update(sessionRef, {
      scores: initialState.scores,
      teamNames: initialState.teamNames,
      swapped: initialState.swapped,
      servingTeam: initialState.servingTeam,
      updatedAt: Date.now(),
    });
  } else {
    const record: SessionRecord = {
      hostUid: uid,
      scores: initialState.scores,
      teamNames: initialState.teamNames,
      swapped: initialState.swapped,
      servingTeam: initialState.servingTeam,
      remote: null,
      lastAction: null,
      updatedAt: Date.now(),
    };
    await set(sessionRef, record);
  }

  let lastProcessedActionId: string | null = null;
  let initialized = false;

  const unsubConnected: Unsubscribe = onValue(connectedRef, (snap) => {
    const isOnline = snap.val() === true;
    callbacks.onConnectionStatus(isOnline ? 'connected' : 'offline');
  });

  const unsubSession: Unsubscribe = onValue(
    sessionRef,
    (snap) => {
      if (!snap.exists()) {
        callbacks.onRemotePresenceChange(false);
        return;
      }

      const data = snap.val() as Partial<SessionRecord>;
      callbacks.onRemotePresenceChange(Boolean(data.remote?.uid));

      const action = data.lastAction ?? null;
      if (!initialized) {
        initialized = true;
        if (action?.id) {
          lastProcessedActionId = action.id;
        }
        return;
      }

      if (action && action.actorUid !== uid && action.id !== lastProcessedActionId) {
        lastProcessedActionId = action.id;
        callbacks.onExternalUpdate(sanitizeSessionState(data), action);
      }
    },
    (err) => {
      callbacks.onConnectionStatus('error', err.message);
    }
  );

  return {
    uid,
    async pushState(nextState, action) {
      const fullAction: SessionLastAction = { ...action, actorUid: uid };
      lastProcessedActionId = fullAction.id;
      await update(sessionRef, {
        scores: nextState.scores,
        teamNames: nextState.teamNames,
        swapped: nextState.swapped,
        servingTeam: nextState.servingTeam,
        lastAction: fullAction,
        updatedAt: Date.now(),
      });
    },
    async kickRemote() {
      await remove(remoteRef);
    },
    async destroySession() {
      unsubSession();
      unsubConnected();
      try {
        await remove(sessionRef);
      } catch {
        // Ignore cleanup errors if offline
      }
    },
    cleanup() {
      unsubSession();
      unsubConnected();
    },
  };
}

export async function joinRemoteSession(
  rawCode: string,
  callbacks: {
    onExternalUpdate: (state: SessionStatePayload, action: SessionLastAction | null) => void;
    onSessionEnded: (reason: string) => void;
    onConnectionStatus: (status: SyncConnectionStatus, errorMessage?: string) => void;
  }
): Promise<RemoteSyncHandle> {
  if (!isValidSessionCode(rawCode)) {
    throw new Error('Please enter a valid 8-character alphanumeric code.');
  }

  callbacks.onConnectionStatus('connecting');
  const { uid, db } = await ensureAnonymousUid();
  const sessionRef = ref(db, `sessions/${rawCode}`);
  const remoteRef = ref(db, `sessions/${rawCode}/remote`);
  const connectedRef = ref(db, '.info/connected');

  const sessionSnap = await get(sessionRef);
  if (!sessionSnap.exists()) {
    throw new Error('Session not found. Check the 8-character code on the host.');
  }

  const initialData = sessionSnap.val() as Partial<SessionRecord>;
  if (initialData.hostUid === uid) {
    throw new Error('You are already hosting this session on this device.');
  }

  // Atomically claim the single remote device slot
  const txResult = await runTransaction(remoteRef, (current) => {
    if (current === null || current?.uid === uid) {
      return { uid, connectedAt: Date.now() };
    }
    return undefined; // Abort: another remote device already holds the slot
  });

  if (!txResult.committed) {
    throw new Error('Another remote device is already connected to this scoreboard.');
  }

  // Auto-release the single remote slot if browser closes or loses network
  const disconnectOp = onDisconnect(remoteRef);
  await disconnectOp.remove();

  const initialState = sanitizeSessionState(initialData);
  let lastProcessedActionId: string | null = initialData.lastAction?.id ?? null;
  let hasLeft = false;

  const unsubConnected: Unsubscribe = onValue(connectedRef, (snap) => {
    if (hasLeft) return;
    const isOnline = snap.val() === true;
    callbacks.onConnectionStatus(isOnline ? 'connected' : 'reconnecting');
    if (isOnline) {
      // Re-arm onDisconnect after reconnect
      void onDisconnect(remoteRef).remove();
    }
  });

  const unsubSession: Unsubscribe = onValue(
    sessionRef,
    (snap) => {
      if (hasLeft) return;
      if (!snap.exists()) {
        hasLeft = true;
        unsubSession();
        unsubConnected();
        callbacks.onSessionEnded('The host ended or regenerated this session.');
        return;
      }

      const data = snap.val() as Partial<SessionRecord>;
      if (data.remote?.uid !== uid) {
        hasLeft = true;
        unsubSession();
        unsubConnected();
        callbacks.onSessionEnded('Disconnected by host.');
        return;
      }

      const action = data.lastAction ?? null;
      if (action && action.actorUid !== uid && action.id !== lastProcessedActionId) {
        lastProcessedActionId = action.id;
        callbacks.onExternalUpdate(sanitizeSessionState(data), action);
      }
    },
    (err) => {
      callbacks.onConnectionStatus('error', err.message);
    }
  );

  return {
    uid,
    code: rawCode,
    initialState,
    async pushState(nextState, action) {
      const fullAction: SessionLastAction = { ...action, actorUid: uid };
      lastProcessedActionId = fullAction.id;
      await update(sessionRef, {
        scores: nextState.scores,
        teamNames: nextState.teamNames,
        swapped: nextState.swapped,
        servingTeam: nextState.servingTeam,
        lastAction: fullAction,
        updatedAt: Date.now(),
      });
    },
    async leave() {
      hasLeft = true;
      unsubSession();
      unsubConnected();
      try {
        await disconnectOp.cancel();
        await remove(remoteRef);
      } catch {
        // Ignore cleanup errors if already offline
      }
    },
  };
}
