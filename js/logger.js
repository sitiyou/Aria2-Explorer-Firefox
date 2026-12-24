export function reportError(operation, error) {
    const kind = error instanceof Error ? error.name : 'Error';
    console.error(`[Aria2 Explorer] ${operation} (${kind})`);
}
