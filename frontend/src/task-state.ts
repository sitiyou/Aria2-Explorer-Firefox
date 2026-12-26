import type { Task } from './rpc';
import type { ProgressTone, TaskStatus } from './ui';

const tones: Record<TaskStatus, ProgressTone> = {
    active: 'active', seeding: 'complete', complete: 'complete', paused: 'paused',
    waiting: 'waiting', removed: 'waiting', error: 'error'
};

export function taskState(task: Pick<Task, 'status' | 'totalLength' | 'completedLength' | 'bittorrent'>) {
    const progress = task.status === 'complete' ? 100
        : +task.totalLength ? Math.min(100, Math.max(0, +task.completedLength * 100 / +task.totalLength)) : null;
    const status: TaskStatus = task.status === 'active' && task.bittorrent && progress === 100 ? 'seeding' : task.status;
    return { status, progress, progressTone: tones[status] } as const;
}
