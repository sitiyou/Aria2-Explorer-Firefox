export interface HeightDefaults {
    active: number;
    done: number;
}

export class VirtualLayout {
    activeHeight: number;
    doneHeight: number;
    private activeSamples = new Map<string, number>();
    private doneSamples = new Map<string, number>();
    private activeSum = 0;
    private doneSum = 0;

    constructor(defaults: HeightDefaults) {
        this.activeHeight = defaults.active;
        this.doneHeight = defaults.done;
    }

    reset(defaults: HeightDefaults) {
        this.activeHeight = defaults.active;
        this.doneHeight = defaults.done;
        this.activeSamples.clear();
        this.doneSamples.clear();
        this.activeSum = 0;
        this.doneSum = 0;
    }

    measure(key: string, kind: number, height: number): boolean {
        if (!(height > 0)) return false;
        const isActive = kind === 1;
        const map = isActive ? this.activeSamples : this.doneSamples;
        const other = isActive ? this.doneSamples : this.activeSamples;

        const removed = other.get(key);
        if (removed !== undefined) {
            other.delete(key);
            if (isActive) this.doneSum -= removed;
            else this.activeSum -= removed;
        }

        const prev = map.get(key);
        if (prev !== undefined && Math.abs(height - prev) < 0.5) return false;

        if (prev === undefined && map.size >= 64) {
            const oldestKey = map.keys().next().value;
            if (oldestKey !== undefined) {
                const oldestVal = map.get(oldestKey) ?? 0;
                map.delete(oldestKey);
                if (isActive) this.activeSum -= oldestVal;
                else this.doneSum -= oldestVal;
            }
        }

        map.set(key, height);
        if (isActive) {
            this.activeSum += prev === undefined ? height : height - prev;
            const next = this.activeSum / map.size;
            if (Math.abs(next - this.activeHeight) >= 0.5) {
                this.activeHeight = next;
                return true;
            }
        } else {
            this.doneSum += prev === undefined ? height : height - prev;
            const next = this.doneSum / map.size;
            if (Math.abs(next - this.doneHeight) >= 0.5) {
                this.doneHeight = next;
                return true;
            }
        }
        return false;
    }

    split(total: number, finishedFrom: number): number {
        return Math.min(total, Math.max(0, finishedFrom));
    }

    rowHeight(index: number, total: number, finishedFrom: number): number {
        return index < this.split(total, finishedFrom) ? this.activeHeight : this.doneHeight;
    }

    totalHeight(total: number, finishedFrom: number): number {
        if (total <= 0) return 0;
        const s = this.split(total, finishedFrom);
        return s * this.activeHeight + (total - s) * this.doneHeight;
    }

    offsetOf(index: number, total: number, finishedFrom: number): number {
        if (total <= 0 || index <= 0) return 0;
        const i = Math.min(total, index);
        const s = this.split(total, finishedFrom);
        const activeCount = Math.min(i, s);
        const doneCount = Math.max(0, i - s);
        return activeCount * this.activeHeight + doneCount * this.doneHeight;
    }

    findIndex(offset: number, total: number, finishedFrom: number): number {
        if (total <= 0 || offset <= 0) return 0;
        const s = this.split(total, finishedFrom);
        const splitY = s * this.activeHeight;
        if (offset < splitY) {
            return Math.min(total - 1, Math.floor(offset / this.activeHeight));
        }
        return Math.min(total - 1, s + Math.floor((offset - splitY) / this.doneHeight));
    }
}
