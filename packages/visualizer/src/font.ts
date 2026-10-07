export const FONT_FAMILIES = [
    '"JetBrains Mono"',
    '"Liberation Mono"',
    '"Roboto Mono"',
    '"IBM Plex Mono"',
    'monospace',
];
export const FONT_STACK = FONT_FAMILIES.join(', ');
export const MAX_MONO_ADVANCE = 0.6;

export function textWidth(text: string, fontSize: number): number {
    return text.length * fontSize * MAX_MONO_ADVANCE;
}
